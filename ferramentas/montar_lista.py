"""Monta musicas.json a partir da planilha do videokê (já extraída em JSON por aba) e do cartucho 22, que não está nela.
Uso: python montar_lista.py lista.json codigos_antigos.json musicas.json"""
import json, re, sys, collections
R = json.load(open(sys.argv[1], encoding='utf-8')); velho = json.load(open(sys.argv[2], encoding='utf-8'))
MEUS = ['M', '1', '2', '3', '4', '20', '21', '22']
limpo = lambda v: re.sub(r'\s+', ' ', (str(int(v)) if isinstance(v, float) and v == int(v) else str(v)).replace('\xa0', ' ')).strip()
PEQ = set('a o as os e é de do da dos das em no na nos nas um uma por pra pro para com sem ao à the of and to in on y el la di'.split()) - {'é'}
def titulo(s):
    if s != s.upper(): return s
    def p(m):
        w = m.group(0); b = w.lower()
        if re.fullmatch(r'II|III|IV|VI|VII|DJ|SOS|ABC|TV', w): return w
        return b if b in PEQ and m.start() and not re.search(r'[(/:.!?-]\s*$', s[:m.start()]) else b[0].upper() + b[1:]
    return re.sub(r"[^\W\d_]+(?:['’´`][^\W\d_]+)*", p, s)
cantor = lambda s: titulo(s) if ' ' in s and len(s) > 7 else s
def cart(aba, v):
    v = limpo(v).upper().replace(' ', '')
    if aba.startswith(('JAP', 'EVG')): return aba
    return {'MEM': 'M'}.get(v, v)
LING = {'USA': 'EUA', 'EUA/BRA': 'EUA'}
M = {}
for aba, t in R.items():
    h = t[0]; c = {k: h.index(k) for k in ('CANTOR', 'CÓD', 'TÍTULO', 'INÍCIO DA LETRA', 'CART', 'IDIOMA')}
    if aba != 'Geral até o Cart 21' and not aba.startswith(('JAP', 'EVG')): continue
    for r in t[1:]:
        k = limpo(r[c['CÓD']])
        if not k.isdigit(): continue
        ct = cart(aba, r[c['CART']])
        if k in M:
            if ct not in M[k][5].split(','): M[k][5] += ',' + ct
            continue
        li = limpo(r[c['IDIOMA']]).upper()
        M[k] = [int(k), titulo(limpo(r[c['TÍTULO']])), cantor(limpo(r[c['CANTOR']])), limpo(r[c['INÍCIO DA LETRA']]), LING.get(li, li), ct]
# cartucho 22: a outra lista veio sem parte dos acentos
AC = dict(x.split(':') for x in '''Ii:II Cabeca:Cabeça Voce:Você Nao:Não Constelacoes:Constelações Dancando:Dançando Ja:Já Escuridao:Escuridão Atras:Atrás Celestino:Celestino Combinado:Combinado
Agua:Água Ceu:Céu ceu:céu Pra:Pra Mae:Mãe Memorias:Memórias Portao:Portão Terminou:Terminou Mascara:Máscara Refrao:Refrão Paixao:Paixão Nois:Nóis Fe:Fé Petala:Pétala Mes:Mês Ve:Vê Emilia:Emília Maquinas:Máquinas
Crianca:Criança Calice:Cálice Matine:Matinê Almodovar:Almodóvar Magico:Mágico Disfarcado:Disfarçado Tenis:Tênis Sao:São Ta:Tá Tche:Tchê Avioes:Aviões Cesar:César Vinicius:Vinícius Fafa:Fafá Belem:Belém Araujo:Araújo Tania:Tânia
Nubia:Núbia Kaleidoscopio:Kaleidoscópio Balao:Balão Penelope:Penélope Domino:Dominó Telo:Teló Oswaldo:Oswaldo Chico:Chico Sergio:Sérgio Naiara:Naiara Osmar:Osmar Ze:Zé Revelacão:Revelação So:Só Imoral:Imoral Tae:Taê Fa:Fá Le:Lê Deja:Déjà Bere:Berê Bara:Bara'''.split())
n = 0
for c, t, a, i, *_ in velho:
    if 2781 <= c <= 2940 and str(c) not in M:
        ac = lambda s: re.sub(r'[^\W\d_]+', lambda m: AC.get(m.group(0), m.group(0)), s)
        t = re.sub(r'\.0$', '', t); t = ac(t); t = re.sub(r'^E (?=(Ruim|Pra|Tenso|Preciso|Nois|Nóis)\b)', 'É ', t).replace('Ela e Carioca', 'Ela É Carioca').replace('Isso e Tremendo', 'Isso É Tremendo').replace('Quem E?', 'Quem É?').replace('Rindo, E?', 'Rindo, É?').replace('Voce e', 'Você É').replace('Você e Criança', 'Você É Criança').replace('Domingo a Tarde', 'Domingo à Tarde')
        t = re.sub(r' (Ou|Sou|Um) ', lambda m: m.group(0), t)
        if c == 2799: t = 'O Que Se Quer'
        M[str(c)] = [c, t, 'Funk Como Le Gusta' if 'Le Gusta' in a else ac(a).replace(' - ', ' e '), i, 'BRA', '22']; n += 1
L = sorted(M.values(), key=lambda x: x[0])
json.dump({'meus': MEUS, 'musicas': L}, open(sys.argv[3], 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
q = collections.Counter(k for x in L for k in x[5].split(','))
print(len(L), 'músicas; cartucho 22:', n); print({k: q[k] for k in MEUS}, 'nos seus:', sum(any(k in MEUS for k in x[5].split(',')) for x in L)); print('idiomas nos seus', collections.Counter(x[4] for x in L if set(x[5].split(',')) & set(MEUS))); print(sorted(q.items()))
