"""Cria a música de demonstração (melodia tradicional em domínio público, letra original)."""
import json
import math
import struct
import subprocess
import wave
from pathlib import Path

PASTA = Path(__file__).resolve().parent.parent / "biblioteca" / "demo0001"
SR, B = 44100, 0.6  # B = segundos por tempo (100 bpm)
N = {"C": 261.63, "D": 293.66, "E": 329.63, "F": 349.23, "G": 392.0, "A": 440.0}
FRASES = ["CCGGAAG", "FFEEDDC", "GGFFEED", "GGFFEED", "CCGGAAG", "FFEEDDC"]
BAIXO = ["CCFC", "FCGC", "CFCG", "CFCG", "CCFC", "FCGC"]
LETRA = [
    [("Solta", 1.5), ("a", .5), ("voz,", 1), ("vem", 1), ("cá", 1), ("cantar", 3)],
    [("que", .5), ("a", .5), ("letra", 2), ("vai", 1), ("te", 1), ("guiar", 3)],
    [("Quando", 1.5), ("a", .5), ("cor", 1), ("chegar", 2), ("aqui", 3)],
    [("é", 1), ("a", 1), ("hora", 2), ("de", 1), ("seguir", 3)],
    [("Solta", 1.5), ("a", .5), ("voz,", 1), ("vem", 1), ("cá", 1), ("cantar", 3)],
    [("que", .5), ("a", .5), ("festa", 2), ("vai", 1), ("começar", 4 - 0)],
]
total = 8 + 48 + 12 + 48 + 4
som = [0.0] * int(total * B * SR)


def nota(freq, tempo, dur, vol, queda):
    ini, n = int(tempo * B * SR), int(dur * B * SR)
    for i in range(min(n, len(som) - ini)):
        t = i / SR
        env = min(1, t / 0.008) * math.exp(-t * queda) * min(1, (n - i) / 900)
        w = 2 * math.pi * freq * t
        som[ini + i] += vol * env * (math.sin(w) + .35 * math.sin(2 * w) + .15 * math.sin(3 * w))


linhas = []
for inicio in (8, 68):
    for k, (mel, bx, let) in enumerate(zip(FRASES, BAIXO, LETRA)):
        t0 = inicio + k * 8
        for i, c in enumerate(mel):
            nota(N[c] * 2, t0 + i, 2 if i == 6 else 1, .30, 2.2)
        for i, c in enumerate(bx):
            nota(N[c] / 2, t0 + 2 * i, 2, .28, 1.6)
        assert sum(d for _, d in let) == 8, let
        t, ps = t0, []
        for w, d in let:
            ps.append({"w": w, "t": round(t * B, 3), "f": round((t + d) * B, 3)})
            t += d
        linhas.append({"t": ps[0]["t"], "fim": ps[-1]["f"], "p": ps})
for tempo in list(range(0, 8)) + list(range(56, 68)):
    nota(N["C" if tempo % 4 < 2 else "G"] / 2, tempo, 1, .28, 3)

PASTA.mkdir(parents=True, exist_ok=True)
wav = PASTA / "demo.wav"
with wave.open(str(wav), "wb") as f:
    f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR)
    f.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, s)) * 30000)) for s in som))
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-ac", "2", "-b:a", "160k", str(PASTA / "midia.mp3")], check=True)
wav.unlink()
(PASTA / "musica.json").write_text(json.dumps({
    "id": "demo0001", "codigo": 1001, "titulo": "Solta a voz", "artista": "Demonstração",
    "fonte": {"tipo": "arquivo", "arquivo": "midia.mp3", "video": False},
    "letra": "\n".join(" ".join(p["w"] for p in l["p"]) for l in linhas),
    "linhas": linhas, "sinc": "palavra", "metodo": "exata", "confianca": 1, "ajuste": 0}, ensure_ascii=False, indent=1), "utf-8")
print("Demonstração criada em", PASTA)
