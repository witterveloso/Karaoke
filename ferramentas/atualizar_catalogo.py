"""Junta os catálogos oficiais de videokê em catalogo.json.
Uso: atualizar_catalogo.py <repertorio.xls> <karafun.csv>   (precisa de: pip install xlrd)
Fontes: https://www.videokedelivery.com.br/institucional/processo-de-compra/lista-de-musicas-videoke
        https://www.karafun.com/karaoke-song-list.html  (uso particular)
"""
import csv
import json
import os
import re
import sys
import unicodedata
from pathlib import Path

if os.environ.get("XLRD_DIR"):
    sys.path.insert(0, os.environ["XLRD_DIR"])
import xlrd

MIUDAS = {"a", "o", "e", "as", "os", "de", "da", "do", "das", "dos", "em", "na", "no", "com", "por", "pra", "para", "um", "uma", "que", "se"}
IDIOMAS = {"English": "en", "Spanish": "es", "French": "fr", "Portuguese": "pt", "Italian": "it"}


def norma(s):
    s = "".join(c for c in unicodedata.normalize("NFD", s.lower()) if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def limpo(s):
    return re.sub(r"\s+", " ", str(s).replace("´", "'").replace("`", "'")).strip()


def titulo(s):
    s = limpo(s)
    if s != s.upper():
        return s
    ps = s.lower().split(" ")
    return " ".join(p if i and p in MIUDAS else re.sub(r"[^\W\d_]", lambda m: m[0].upper(), p, count=1) for i, p in enumerate(ps))


def chave(t, a):
    return norma(re.sub(r"\(.*?\)", "", t)) or norma(t), " ".join(sorted(set(norma(a).split()) - {"the", "e", "and", "y"}))


musicas = {}
folha = xlrd.open_workbook(sys.argv[1], ignore_workbook_corruption=True, logfile=open(os.devnull, "w")).sheet_by_index(0)
assert folha.row_values(0)[:4] == ["Interprete", "Codigo", "Titulo", "Inicio da letra"], "o formato da planilha mudou"
for i in range(1, folha.nrows):
    a, cod, t, ini, _ = folha.row_values(i)[:5]
    if not str(t).strip():
        continue
    a = re.sub(r"^(.*) \((The|Os|As|O|A)\)$", r"\2 \1", limpo(a))
    pacote = str(folha.cell_value(i, 4))
    idioma = "" if re.match(r"[A-Z]{2,}", pacote) else "pt"
    musicas.setdefault(chave(str(t), a), [titulo(t), a, int(float(cod or 0)), limpo(ini), idioma])
br = len(musicas)
for r in csv.DictReader(open(sys.argv[2], encoding="utf-8-sig"), delimiter=";"):
    musicas.setdefault(chave(r["Title"], r["Artist"]), [limpo(r["Title"]), limpo(r["Artist"]), 0, "", IDIOMAS.get(r["Languages"].split(",")[0], "")])
destino = Path(__file__).resolve().parent.parent / "catalogo.json"
destino.write_text(json.dumps(list(musicas.values()), ensure_ascii=False, separators=(",", ":")), "utf-8")
print(f"{br} do videokê + {len(musicas) - br} só do KaraFun = {len(musicas)} músicas ({destino.stat().st_size // 1024} KB)")
