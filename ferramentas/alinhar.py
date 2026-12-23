"""Ouve a música com o Whisper e encaixa a letra informada no tempo de cada palavra.
Uso: alinhar.py <midia> <letra.txt> <modelo> <idioma|auto>
Imprime "@P fração" durante a análise e "@R json" no fim.
"""
import json
import os
import re
import sys
import unicodedata
from difflib import SequenceMatcher
from functools import lru_cache

SEG_POR_SILABA = 0.35


def norma(p):
    p = unicodedata.normalize("NFD", p.lower())
    return re.sub(r"[^a-z0-9]", "", "".join(c for c in p if not unicodedata.combining(c)))


def silabas(p):
    return max(1, len(re.findall(r"[aeiouy]+", norma(p))))


@lru_cache(maxsize=None)
def parecido(a, b):
    if a == b:
        return 1.0
    if not a or not b or abs(len(a) - len(b)) > 4:
        return 0.0
    return SequenceMatcher(None, a, b).ratio()


def casar(letra, ouvido):
    """Alinhamento global (Needleman-Wunsch): índice da letra -> índice do que foi ouvido."""
    n, m, vao = len(letra), len(ouvido), -0.4
    S = [[j * vao for j in range(m + 1)]] + [[(i + 1) * vao] + [0.0] * m for i in range(n)]
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            s = parecido(letra[i - 1], ouvido[j - 1])
            ponto = 2 * s if s >= 0.6 else -1.0
            S[i][j] = max(S[i - 1][j - 1] + ponto, S[i - 1][j] + vao, S[i][j - 1] + vao)
    pares, i, j = {}, n, m
    while i and j:
        s = parecido(letra[i - 1], ouvido[j - 1])
        ponto = 2 * s if s >= 0.6 else -1.0
        if abs(S[i][j] - S[i - 1][j - 1] - ponto) < 1e-9:
            i, j = i - 1, j - 1
            if s >= 0.6:
                pares[i] = j
        elif abs(S[i][j] - S[i - 1][j] - vao) < 1e-9:
            i -= 1
        else:
            j -= 1
    return pares


def distribuir(ps, ini, fim):
    total, t = sum(p["s"] for p in ps), ini
    for p in ps:
        passo = (fim - ini) * p["s"] / total
        p["t"], p["f"] = t, t + min(passo, p["s"] * 0.6)
        t += passo


def preencher(ps, duracao):
    """Dá tempo às palavras não reconhecidas, usando as vizinhas reconhecidas."""
    i = 0
    while i < len(ps):
        if "t" in ps[i]:
            i += 1
            continue
        j = i
        while j < len(ps) and "t" not in ps[j]:
            j += 1
        vao = ps[i:j]
        ant, prox = ps[i - 1] if i else None, ps[j] if j < len(ps) else None
        soma = lambda g: sum(p["s"] for p in g)
        if ant is None and prox is None:
            distribuir(vao, 0, duracao)
        elif ant is None:
            distribuir(vao, max(0, prox["t"] - soma(vao) * SEG_POR_SILABA), prox["t"])
        elif prox is None:
            distribuir(vao, ant["f"], max(ant["f"] + 0.05, min(duracao, ant["f"] + soma(vao) * SEG_POR_SILABA)))
        else:
            A, B = ant["f"], max(ant["f"], prox["t"])
            ritmo = min(SEG_POR_SILABA, (B - A) / soma(vao))
            cabeca = [p for p in vao if p["l"] == ant["l"]]
            cauda = [p for p in vao if p["l"] == prox["l"] and p["l"] != ant["l"]]
            meio = vao[len(cabeca):len(vao) - len(cauda)]
            c, d = A + soma(cabeca) * ritmo, B - soma(cauda) * ritmo
            for grupo, x, y in ((cabeca, A, c), (meio, c, d), (cauda, d, B)):
                if grupo:
                    distribuir(grupo, x, y)
        i = j


def aparar_silencio(ouvidas, audio, sr=16000, passo=320):
    """O Whisper estica palavras para dentro das pausas; aqui o silêncio é retirado das pontas."""
    import numpy as np
    n = len(audio) // passo
    if not n:
        return ouvidas
    rms = np.sqrt((audio[:n * passo].reshape(n, passo) ** 2).mean(axis=1))
    som = rms > np.percentile(rms, 95) * 0.06
    saida = []
    for w, a, b in ouvidas:
        i = min(n - 1, int(a * sr / passo))
        idx = np.flatnonzero(som[i:max(i + 1, int(b * sr / passo))])
        if len(idx):
            # se há uma pausa longa no meio, a palavra é o trecho depois dela
            cortes = np.flatnonzero(np.diff(idx) > 0.4 * sr / passo)
            ini = idx[cortes[-1] + 1] if len(cortes) else idx[0]
            a, b = max(a, (i + ini) * passo / sr), min(b, (i + idx[-1] + 1) * passo / sr)
        saida.append((w, a, max(a + 0.05, b)))
    return saida


def alinhar(linhas_txt, ouvidas, duracao):
    """linhas_txt: lista de linhas; ouvidas: lista de (palavra, início, fim)."""
    ps = [{"w": w, "l": i, "s": silabas(w)} for i, l in enumerate(linhas_txt) for w in l.split()]
    ouvidas = [(norma(w), a, b) for w, a, b in ouvidas if norma(w)]
    pares = casar([norma(p["w"]) for p in ps], [o[0] for o in ouvidas])
    ult = 0.0
    for i, p in enumerate(ps):
        if i in pares:
            _, a, b = ouvidas[pares[i]]
            if i == 0 or ps[i - 1]["l"] != p["l"]:
                a = max(a, b - p["s"] * 0.6 - 0.2)  # início de frase não engole a pausa anterior
            p["t"] = max(a, ult)
            p["f"] = ult = max(p["t"] + 0.05, b)
            p["ok"] = True
    preencher(ps, duracao)
    saida = []
    for i in range(len(linhas_txt)):
        g = [p for p in ps if p["l"] == i]
        for a, b in zip(g, g[1:]):
            a["f"] = max(a["t"], min(a["f"], b["t"]))
        saida.append({"t": round(g[0]["t"], 3), "fim": round(g[-1]["f"], 3),
                      "duvida": not any(p.get("ok") for p in g),
                      "p": [{"w": p["w"], "t": round(p["t"], 3), "f": round(p["f"], 3)} for p in g]})
    return {"linhas": saida, "confianca": round(len(pares) / max(1, len(ps)), 3)}


def main():
    midia, arq_letra, modelo, idioma = sys.argv[1:5]
    bruto = open(arq_letra, encoding="utf-8").read().splitlines()
    linhas = [l.strip() for l in bruto if l.strip() and not re.fullmatch(r"\s*\[.*\]\s*", l)]
    if not linhas:
        sys.exit("a letra está vazia")
    import torch
    import whisper
    torch.set_num_threads(max(1, (os.cpu_count() or 4) // 2))
    tqdm_mod = sys.modules["whisper.transcribe"].tqdm

    class Barra(tqdm_mod.tqdm):
        def update(self, n=1):
            super().update(n)
            print(f"\n@P {min(1, self.n / max(1, self.total)):.3f}", flush=True)

    tqdm_mod.tqdm = Barra
    audio = whisper.load_audio(midia)
    r = whisper.load_model(modelo, device="cpu").transcribe(
        audio, language=None if idioma == "auto" else idioma, word_timestamps=True, fp16=False,
        verbose=False, condition_on_previous_text=False, initial_prompt=" ".join(linhas)[:400])
    ouvidas = [(w["word"], float(w["start"]), float(w["end"])) for s in r["segments"] for w in s.get("words", [])]
    if not ouvidas:
        sys.exit("não foi possível ouvir voz nesta música; marque o ritmo com a tecla Espaço")
    print("\n@R " + json.dumps(alinhar(linhas, aparar_silencio(ouvidas, audio), len(audio) / 16000), ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
