#!/usr/bin/env python3
"""Servidor local do Videokê. Uso: python servidor.py [porta] [--abrir]"""
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import threading
import time
import unicodedata
import urllib.request
import uuid
import webbrowser
from functools import lru_cache
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

RAIZ = Path(__file__).resolve().parent
BIB = RAIZ / "biblioteca"
LIXEIRA = BIB / "_lixeira"
EXTS = {"mp3", "wav", "m4a", "ogg", "opus", "flac", "aac", "mp4", "webm", "mov"}
MAX_MIDIA = 2 * 1024**3
MAX_JSON = 5 * 1024**2
MODELOS = [("large-v3-turbo.pt", "turbo"), ("small.pt", "small"), ("base.pt", "base"), ("tiny.pt", "tiny")]
trava = threading.RLock()
trava_catalogo = threading.Lock()
fila_ia = threading.Lock()  # uma sincronização por vez, para não travar o computador
tarefas = {}
NAO_ALFANUM = re.compile(r"[^a-z0-9]+")


def modelo_ia():
    pasta = Path.home() / ".cache" / "whisper"
    return next((nome for arq, nome in MODELOS if (pasta / arq).exists()), None)


def norma(s):
    s = unicodedata.normalize("NFD", s.lower()).encode("ascii", "ignore").decode()
    return NAO_ALFANUM.sub(" ", s).strip()


def catalogo():
    with trava_catalogo:
        return carregar_catalogo()


@lru_cache(maxsize=1)
def carregar_catalogo():
    """Catálogo de músicas que existem em videokê: (título, artista, tudo, dados)."""
    try:
        dados = json.loads((RAIZ / "catalogo.json").read_text("utf-8"))
    except (OSError, ValueError):
        return []
    return [(f" {norma(d[0])} ", f" {norma(d[1])} ", f" {norma(' '.join((d[0], d[1], d[3])))} ", d) for d in dados]


def buscar_catalogo(q, limite=40):
    q = norma(q)
    if not q:
        return {"total": len(catalogo()), "itens": []}
    if q.isdigit() and (exato := [d for *_, d in catalogo() if d[2] == int(q)]):
        return {"total": len(exato), "itens": exato}
    termos = [" " + t for t in q.split()]
    achou = [(t, a, d) for t, a, tudo, d in catalogo() if all(x in tudo for x in termos)]
    achou.sort(key=lambda x: (x[0] != f" {q} ", x[1] != f" {q} ", not x[0].startswith(" " + q),
                              x[2][4] != "pt", not x[2][2], x[0]))
    return {"total": len(achou), "itens": [d for *_, d in achou[:limite]]}


def ler(id_):
    return json.loads((BIB / id_ / "musica.json").read_text("utf-8"))


def gravar(m):
    pasta = BIB / m["id"]
    pasta.mkdir(parents=True, exist_ok=True)
    tmp = pasta / "musica.tmp"
    tmp.write_text(json.dumps(m, ensure_ascii=False, indent=1), "utf-8")
    os.replace(tmp, pasta / "musica.json")


def listar():
    saida = []
    for p in BIB.glob("*/musica.json"):
        try:
            saida.append(json.loads(p.read_text("utf-8")))
        except (OSError, ValueError):
            print("Ignorando arquivo com problema:", p)
    return sorted(saida, key=lambda m: m.get("codigo", 0))


def alinhar(id_, idioma):
    t = tarefas[id_]
    tmp = BIB / id_ / "letra.tmp"
    try:
        with fila_ia:
            m = ler(id_)
            letra = m["letra"]
            tmp.write_text(letra, "utf-8")
            t.update(estado="ouvindo", progresso=0)
            proc = subprocess.Popen(
                [sys.executable, "-X", "utf8", str(RAIZ / "ferramentas" / "alinhar.py"),
                 str(BIB / id_ / m["fonte"]["arquivo"]), str(tmp), modelo_ia(), idioma],
                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding="utf-8", errors="replace")
            resultado, resto = None, []
            for linha in proc.stdout:
                if linha.startswith("@P "):
                    t["progresso"] = float(linha[3:])
                elif linha.startswith("@R "):
                    resultado = json.loads(linha[3:])
                else:
                    resto.append(linha)
            if proc.wait() or not resultado:
                print("".join(resto[-25:]))
                raise RuntimeError(resto[-1].strip() if resto else "a análise parou sem resposta")
        with trava:
            m = ler(id_)
            if m["letra"] != letra:
                raise RuntimeError("a letra mudou durante a análise; sincronize de novo")
            m.update(linhas=resultado["linhas"], sinc="palavra", metodo="ia",
                     confianca=resultado["confianca"], ajuste=0)
            gravar(m)
        t.update(estado="pronto", progresso=1, confianca=resultado["confianca"])
    except Exception as e:
        t.update(estado="erro", erro=str(e))
    finally:
        tmp.unlink(missing_ok=True)


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".m4a": "audio/mp4", ".opus": "audio/ogg",
                      ".flac": "audio/flac", ".mov": "video/mp4"}

    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(RAIZ), **k)

    def log_message(self, fmt, *args):
        if len(args) > 1 and str(args[1])[:1] in "45":
            super().log_message(fmt, *args)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")  # exigido pelo YouTube
        super().end_headers()

    def responder(self, obj, codigo=200):
        corpo = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(corpo)))
        if codigo >= 400:
            self.send_header("Connection", "close")
            self.close_connection = True
        self.end_headers()
        self.wfile.write(corpo)

    def permitido(self):
        """Só aceita pedidos desta própria página, neste computador."""
        porta = self.server.server_address[1]
        hosts = {f"localhost:{porta}", f"127.0.0.1:{porta}"}
        origem = self.headers.get("Origin")
        return self.headers.get("Host") in hosts and (
            not origem or origem in {f"http://{h}" for h in hosts})

    def corpo_json(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > MAX_JSON:
            raise ValueError("letra grande demais")
        dados = json.loads(self.rfile.read(n) or b"{}")
        if not isinstance(dados, dict):
            raise ValueError("dados inválidos")
        return dados

    def rotear(self, metodo):
        if not self.permitido():
            return self.responder({"erro": "Acesso negado"}, 403)
        url = urlparse(self.path)
        if not url.path.startswith("/api/"):
            if metodo == "GET":
                return self.arquivo(url.path)
            return self.responder({"erro": "Não encontrado"}, 404)
        partes = url.path.strip("/").split("/")[1:]
        try:
            self.api(metodo, partes, parse_qs(url.query))
        except FileNotFoundError:
            self.responder({"erro": "Música não encontrada"}, 404)
        except (ValueError, KeyError) as e:
            self.responder({"erro": f"Pedido inválido: {e}"}, 400)

    def do_GET(self): self.rotear("GET")
    def do_POST(self): self.rotear("POST")
    def do_PUT(self): self.rotear("PUT")
    def do_DELETE(self): self.rotear("DELETE")

    def api(self, metodo, p, q):
        if p == ["estado"]:
            return self.responder({"app": "videoke", "modelo": modelo_ia()})
        if p == ["catalogo"] and metodo == "GET":
            return self.responder(buscar_catalogo(q.get("q", [""])[0][:200]))
        if p == ["musicas"] and metodo == "GET":
            return self.responder(listar())
        if p == ["musicas"] and metodo == "POST":
            dados = self.corpo_json()
            with trava:
                m = self.limpar(dados)
                m.update(id=uuid.uuid4().hex[:12], criada=time.time(),
                         codigo=max([x.get("codigo", 1000) for x in listar()], default=1000) + 1)
                gravar(m)
            return self.responder(m)
        if len(p) < 2 or p[0] != "musicas" or not re.fullmatch(r"[0-9a-z]{4,20}", p[1]):
            return self.responder({"erro": "Não encontrado"}, 404)
        id_, acao = p[1], p[2] if len(p) > 2 else ""
        if not acao and metodo == "PUT":
            dados = self.corpo_json()
            with trava:
                m = ler(id_)
                if m["fonte"]["tipo"] == "arquivo":
                    dados.pop("fonte", None)  # o arquivo só muda pelo envio de mídia
                m.update(self.limpar({**m, **dados}))
                gravar(m)
            return self.responder(m)
        if not acao and metodo == "DELETE":
            ler(id_)
            LIXEIRA.mkdir(exist_ok=True)
            shutil.move(str(BIB / id_), str(LIXEIRA / f"{id_}-{int(time.time())}"))
            return self.responder({"ok": True})
        if acao == "midia" and metodo == "PUT":
            return self.receber_midia(id_, q)
        if acao == "alinhar" and metodo == "GET":
            return self.responder(tarefas.get(id_) or {"estado": "nenhuma"})
        if acao == "alinhar" and metodo == "POST":
            idioma = str(self.corpo_json().get("idioma", "pt"))
            m = ler(id_)
            if m["fonte"].get("tipo") != "arquivo" or not m["fonte"].get("arquivo"):
                raise ValueError("a sincronia automática precisa do arquivo da música")
            if not modelo_ia():
                raise ValueError("nenhum modelo do Whisper está instalado")
            if not re.fullmatch(r"[a-z]{2}|auto", idioma):
                raise ValueError("idioma")
            with trava:
                if tarefas.get(id_, {}).get("estado") not in ("fila", "ouvindo"):
                    tarefas[id_] = {"estado": "fila", "progresso": 0}
                    threading.Thread(target=alinhar, args=(id_, idioma), daemon=True).start()
            return self.responder(tarefas[id_])
        self.responder({"erro": "Não encontrado"}, 404)

    @staticmethod
    def limpar(d):
        fonte = d.get("fonte") or {}
        if fonte.get("tipo") == "youtube":
            if not re.fullmatch(r"[\w-]{11}", str(fonte.get("video", ""))):
                raise ValueError("link do YouTube")
            fonte = {"tipo": "youtube", "video": fonte["video"]}
        else:
            fonte = {"tipo": "arquivo", "arquivo": fonte.get("arquivo", ""), "video": bool(fonte.get("video"))}
            if fonte["arquivo"] and not re.fullmatch(r"midia\.[a-z0-9]{2,4}", fonte["arquivo"]):
                raise ValueError("arquivo")
        titulo = str(d.get("titulo", "")).strip()
        if not titulo:
            raise ValueError("falta o nome da música")
        return {"titulo": titulo[:200], "artista": str(d.get("artista", "")).strip()[:200],
                "fonte": fonte, "letra": str(d.get("letra", "")), "linhas": list(d.get("linhas") or []),
                "sinc": d.get("sinc") if d.get("sinc") in ("palavra", "linha") else "",
                "metodo": str(d.get("metodo", ""))[:20], "confianca": d.get("confianca"),
                "ajuste": max(-30.0, min(30.0, float(d.get("ajuste") or 0)))}

    def receber_midia(self, id_, q):
        m = ler(id_)
        ext = q.get("ext", [""])[0].lower()
        n = int(self.headers.get("Content-Length") or 0)
        if ext not in EXTS:
            raise ValueError("formato de arquivo não aceito")
        if not 0 < n <= MAX_MIDIA:
            raise ValueError("arquivo vazio ou maior que 2 GB")
        tmp = BIB / id_ / "envio.tmp"
        falta = n
        with open(tmp, "wb") as f:
            while falta:
                bloco = self.rfile.read(min(1 << 20, falta))
                if not bloco:
                    break
                f.write(bloco)
                falta -= len(bloco)
        if falta:
            tmp.unlink()
            raise ValueError("envio interrompido")
        nome = f"midia.{ext}"
        with trava:
            os.replace(tmp, BIB / id_ / nome)
            m = ler(id_)
            m["fonte"] = {"tipo": "arquivo", "arquivo": nome, "video": q.get("video", [""])[0] == "1"}
            gravar(m)
        self.responder(m)

    def arquivo(self, caminho):
        """Entrega a página e as mídias, com Range (necessário para avançar a música)."""
        publico = re.fullmatch(r"/((?:index|computador)\.html|letra\.(?:js|css)|musicas\.json|app\.webmanifest|icone\.(?:svg|png)|(?:marca|capa)\.png|sw\.js|app\.js|navegador\.js|inicio\.js|acervo\.json|estilo\.css)?|/biblioteca/[0-9a-z]+/midia\.[a-z0-9]+", caminho)
        alvo = RAIZ / (caminho.lstrip("/") or "index.html")
        if not publico or not alvo.is_file():
            return self.responder({"erro": "Não encontrado"}, 404)
        total = alvo.stat().st_size
        ini, fim, codigo = 0, total - 1, 200
        r = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
        if r and (r[1] or r[2]):
            if r[1]:
                ini, fim = int(r[1]), min(int(r[2]) if r[2] else fim, fim)
            else:
                ini = max(0, total - int(r[2]))
            if ini > fim:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{total}")
                self.send_header("Content-Length", "0")
                return self.end_headers()
            codigo = 206
        self.send_response(codigo)
        self.send_header("Content-Type", self.guess_type(str(alvo)))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(fim - ini + 1))
        if codigo == 206:
            self.send_header("Content-Range", f"bytes {ini}-{fim}/{total}")
        self.end_headers()
        falta = fim - ini + 1
        try:
            with open(alvo, "rb") as f:
                f.seek(ini)
                while falta:
                    bloco = f.read(min(1 << 18, falta))
                    if not bloco:
                        break
                    self.wfile.write(bloco)
                    falta -= len(bloco)
        except ConnectionError:
            self.close_connection = True


class ServidorV6(ThreadingHTTPServer):
    """O Windows tenta "localhost" primeiro em IPv6; sem isto cada conexão espera 2 segundos."""
    address_family = socket.AF_INET6


def main():
    args = sys.argv[1:]
    porta = next((int(a) for a in args if a.isdigit()), 5530)
    endereco = f"http://localhost:{porta}"
    BIB.mkdir(exist_ok=True)
    try:
        with urllib.request.urlopen(endereco + "/api/estado", timeout=1) as r:
            if json.load(r).get("app") == "videoke":
                print("O Videokê já está aberto em", endereco)
                if "--abrir" in args:
                    webbrowser.open(endereco)
                return
    except (OSError, ValueError):
        pass
    srv = ThreadingHTTPServer(("127.0.0.1", porta), Handler)
    threading.Thread(target=catalogo, daemon=True).start()
    try:
        threading.Thread(target=ServidorV6(("::1", porta), Handler).serve_forever, daemon=True).start()
    except OSError:
        pass  # computador sem IPv6
    print(f"Videokê aberto em {endereco}\nDeixe esta janela aberta enquanto usa. Para encerrar, feche-a.", flush=True)
    if "--abrir" in args:
        webbrowser.open(endereco)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
