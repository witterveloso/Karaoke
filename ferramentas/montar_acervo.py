"""Monta acervo.json (músicas prontas para cantar) a partir de vídeos de karaokê do YouTube.
Uso: montar_acervo.py <titulos.json> <listas_todas.json> [catalogo.json]
titulos.json: {id: [título, canal]} dos vídeos que podem ser incorporados (oEmbed do YouTube).
listas_todas.json: {lista: [ids]}; listas "UULP..." vêm do mais visto para o menos visto.
catalogo.json (opcional): só ajuda a reconhecer quem é artista e quem é música.
"""
import collections
import json
import re
import sys
import unicodedata
from pathlib import Path

T = {v: x for v, x in json.load(open(sys.argv[1], encoding="utf-8")).items() if isinstance(x, list)}
LISTAS = json.load(open(sys.argv[2], encoding="utf-8"))
ESTILOS = ["Sertanejo", "Samba e pagode", "MPB e românticas", "Rock e pop nacional", "Forró e brega", "Católicas", "Gospel", "Internacional"]
# canal: (ordem dos nomes no título, estilo padrão, peso)
AM, MA = "artista-musica", "musica-artista"
CANAIS = {
    "Clubinho do Karaokê": (AM, None), "JJ Karaokê": (MA, None), "Singer! Karaokê": (MA, None), "Karaokê Line": (MA, None),
    "Karaokê no Tom": (MA, None), "Canal Okê Karaokê": (AM, None), "JBR Alianças Karaokês": (MA, None),
    "DOM Produções e Eventos": (AM, 1), "Karaoke Brasil": (MA, None), "Karaokê Acústico Brasil": (AM, None),
    "KARAOKÊ CATÓLICO": (MA, 5), "GOOD HOPE BRAZIL": (MA, None), "Karaokê Divino": (MA, 6), "Genno Karaokê": (AM, None),
    "KARAOKÊ TV": (MA, None), "Karaokê do Sertão": (MA, 4), "Sua Voz e Violão": (AM, None), "Lux Verbum": (MA, 5),
    "Zoom Karaoke Official": (AM, 7),
}
ARTISTAS = {
 0: "chitãozinho,zezé di camargo,leandro e leonardo,leonardo,bruno e marrone,jorge e mateus,henrique e juliano,marília mendonça,zé neto,gusttavo lima,gustavo lima,luan santana,maiara,simone mendes,simone e simaria,milionário,tião carreiro,trio parada dura,matogrosso,joão mineiro,gian e giovani,rionegro,joão paulo e daniel,daniel,sérgio reis,césar menotti,victor e leo,michel teló,fernando e sorocaba,cristiano araújo,eduardo costa,edson e hudson,ana castela,lauana prado,hugo e guilherme,israel e rodolffo,guilherme e benuto,marcos e belutti,matheus e kauan,joão bosco e vinícius,chrystian,cezar e paulinho,gino e geno,rick e renner,di paullo,teodoro e sampaio,almir sater,chico rey,cascatinha,roberta miranda,paula fernandes,naiara azevedo,felipe araújo,felipe e rodrigo,zé felipe,murilo huff,diego e victor hugo,fred e fabrício,jads e jadson,joão neto,george henrique,humberto e ronaldo,clayton e romário,joão carreiro,lourenço,tonico e tinoco,liu e léo,mato grosso,peão carreiro,gilberto e gilmar,guilherme e santiago,panda,luiz cláudio,us agroboy,antony e gabriel,nando moreno,léo canhoto,duduca,zilo,durval e davi,ataíde,jayne,sula miranda,hugo e tiago,munhoz,thaeme,maria cecília,zé henrique,jorge,mococa,craveiro,pedro bento,belmonte,brenno e matheus,luan pereira,loubet,bruna viola,menotti,christian e ralf,ralf,renato teixeira,rolando boldrin,inezita,nalva aguiar,mayck,rio negro,continental,goiano,brasão,valderi,cleiton e camargo,marlon e maicon,bruno e barretto,joão moreno,carlos e jader,lucas e luan,pardinho,di camargo,nelson moreira,milton josé,gustavo mioto,ronaldo viola,di paulo,luiza e maurílio,bison,felipe e falcão,joaquim e manuel,hugo pena,marcos beluti,joão paulo,kell",
 1: "zeca pagodinho,raça negra,alcione,jorge aragão,fundo de quintal,só pra contrariar,alexandre pires,exaltasamba,péricles,thiaguinho,belo,sorriso maroto,pixote,turma do pagode,ferrugem,dilsinho,menos é mais,grupo revelação,revelação,arlindo cruz,martinho da vila,beth carvalho,cartola,clara nunes,art popular,katinguelê,negritude,os travessos,molejo,soweto,inimigos da hp,jeito moleque,bezerra da silva,almir guineto,leci brandão,agepê,benito di paula,demônios da garoa,adoniran,joão nogueira,diogo nogueira,mumuzinho,imaginasamba,bokaloka,raghatoni,karametade,sensação,xande de pilares,pique novo,luiz carlos,royce,originais do samba,ataulfo,noel rosa,paulinho da viola,noriel,moacyr luz,gustavo lins,rodriguinho,vou pro sereno,marvvila,ludmilla,roberto ribeiro,jovelina,reinaldo,dudu nobre,samba,swing e simpatia,sampa crew,grupo raça,malícia,suel,tiee,kamisa 10,grupo clareou,vitinho,atitude 67,araketu,ary barroso",
 2: "roberto carlos,erasmo,djavan,tim maia,fábio jr,fabio jr,caetano,gal costa,gilberto gil,maria bethânia,chico buarque,elis regina,milton nascimento,marisa monte,ana carolina,adriana calcanhotto,vanessa da mata,maria gadu,maria gadú,seu jorge,jorge ben,jorge vercillo,guilherme arantes,zé ramalho,alceu,fagner,belchior,geraldo azevedo,elba,oswaldo montenegro,emílio santiago,ivan lins,simone,joanna,fafá,rosana,wando,josé augusto,nelson gonçalves,altemar,jessé,peninha,moacyr franco,ronnie von,wanderley cardoso,jerry adriani,wanderléa,antônio marcos,vanusa,agnaldo timóteo,agnaldo rayol,dalva de oliveira,ângela maria,cauby,tom jobim,vinicius,toquinho,joão gilberto,nando reis,zélia duncan,cássia eller,ney matogrosso,secos,raimundo,sandra de sá,cláudia telles,sandy,kátia,gilliard,odair josé,paulo sérgio,nilton cesar,fernando mendes,evaldo braga,lindomar,waldik,núbia,diana,the fevers,renato e seus,golden boys,os incríveis,trio esperança,14 bis,boca livre,flávio venturini,beto guedes,lô borges,taiguara,luiz melodia,zizi possi,leila pinheiro,verônica sabino,dalto,byafra,biafra,nico rezende,markinhos moura,sylvinho,ritchie,marina lima,lulu santos,kleiton,tetê,tiago iorc,anavitória,melim,silva,liniker,rita lee,nara leão,orlando silva,francisco alves,carlos gonzaga,celly campello,sérgio endrigo,martinha,sidney magal,perla,jane e herondy,carmen silva,dick farney,maysa,lupicínio,jamelão,amelinha,maurício manieri,frejat,claudio zoli,elizeth,almir rogério,waldick,kell smith,ana vilela,giulia be",
 3: "legião urbana,titãs,paralamas,capital inicial,barão vermelho,cazuza,raul seixas,skank,jota quest,charlie brown,o rappa,kid abelha,engenheiros,ira,rpm,ultraje,biquini,nenhum de nós,cpm 22,nx zero,fresno,pitty,detonautas,mamonas,raimundos,los hermanos,natiruts,cidade negra,planet hemp,plebe,blitz,joão penca,leo jaime,léo jaime,lobão,magazine,camisa de vênus,ls jack,tihuana,roupa nova,pato fu,tianastácia,jão,anitta,iza,luísa sonza,rouge,kelly key,p9,br'oz,wanessa,latino,claudinho,armandinho,maneva,vitor kley,lagum,gabriel o pensador,projota,tribalistas,catedral,uns e outros,heróis da resistência,hanoi,metrô,egotrip,radio taxi,rádio táxi,absyntho,dr. silvana,inimigos do rei,penélope,strike,restart,supercombo,malta,sepultura,mc ,nando cordel e,marcelo d2,racionais,ivete,netinho,daniela mercury,banda eva,chiclete,asa de águia,claudia leitte,é o tchan,terra samba,luiz caldas,kaoma,timbalada,olodum,cheiro de amor,xuxa,balão mágico,trem da alegria,eliana,pabllo,gloria groove,manu gavassi,klb,naldo,edson gomes,jovem dionisio,lexa,matuê,filipe ret,pedro sampaio,kevinho,dennis,nego do borel,cidinho,rael",
 4: "luiz gonzaga,dominguinhos,wesley safadão,xand,aviões,falamansa,calcinha preta,mastruz,limão com mel,magníficos,cavaleiros,barões da pisadinha,joão gomes,tarcísio,mari fernandez,nattan,zé vaqueiro,vitor fernandes,pablo,silvano sales,amado batista,reginaldo rossi,bartô galeno,léo magalhães,leo magalhães,calypso,joelma,tierry,unha pintada,natanzinho,natanzin,jonas esticado,gabriel diniz,raí saia,márcia fellipe,solange almeida,flávio josé,santanna,trio nordestino,jackson do pandeiro,genival lacerda,rastapé,forróçacana,alcymar,frank aguiar,kara véia,edigar mão branca,adelino nascimento,júlio nascimento,josé ribeiro,balthazar,carlos alexandre,genival santos,henry freitas,devinho,thiago aquino,toque dez,nadson,manim vaqueiro,banda magnificos,desejo de menina,garota safada,saia rodada,rita de cássia,cicinho,eliane,noda de cajú,capim com mel,mano walter,iguinho,felipe amorim,zé cantor,grelo,heitor costa,nando cordel,batista lima,canários do reino,labaredas,conde do forró,assisão,beto barbosa,tayrone,silvanno,banda djavu,parangolé,léo santana,psirico,harmonia do samba,márcio greyck,lairton,nenho,zezo,chicão dos teclados,vicente nery,raphaela santos,alemão do forró,manu bahtidão,netto brito,tropykália,forró,amado edilson,roberto villar,dan ventura,biu do piseiro,cachorrão,flávio leandro,alanzim,kysha",
 5: "padre,pe.,frei ,rosa de saron,comunidade,anjos de resgate,adoração e vida,eliana ribeiro,dunga,colo de deus,vida reluz,ziza fernandes,thiago brado,tony allysson,adriana arydes,walmir alencar,fraternidade,missionário shalom,irmã,ir kelly,celina borges,eugênio jorge,toca de assis",
 6: "aline barros,fernandinho,anderson freire,bruna karla,damares,cassiane,fernanda brum,gabriela rocha,isaias saad,diante do trono,ana paula valadão,thalles,kleber lucas,oficina g3,eyshila,regis danese,ludmila ferber,isadora pompeo,morada,preto no branco,midian lima,sarah beatriz,maria marçal,mattos nascimento,shirley carvalhaes,rose nascimento,lauriete,elaine de jesus,ministério,trazendo a arca,voz da verdade,j neto,sérgio lopes,vineyard,casa worship,kailane,valesca mayssa,theo rubia,harpa cristã,jefferson e suellen,delino,leandro borges",
}


def norma(s):
    s = unicodedata.normalize("NFD", s.lower().replace("&", " e ")).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


conhecidos = set()
if len(sys.argv) > 3:
    n = collections.Counter(norma(d[1]) for d in json.load(open(sys.argv[3], encoding="utf-8")))
    conhecidos = {a for a, q in n.items() if len(a) > 3}
MAPA = [(norma(a), e) for e, l in ARTISTAS.items() for a in l.split(",")]
MAPA.sort(key=lambda x: -len(x[0]))


def estilo_de(artista):
    a = f" {norma(artista)} "
    return next((e for n, e in MAPA if a.startswith(f" {n} ")), next((e for n, e in MAPA if f" {n} " in a and len(n) > 4), None))


def conhecido(s):
    return norma(s) in conhecidos or estilo_de(s) is not None


RUIDO = re.compile(r"(?i)karaok[eêé]|playback|videok|samba-?ok|back(ing)?\s*vocal|segunda voz|2ª\s*voz|\bcover\b|arranjo|\binstrumental\b|\bletra\b|\blyrics?\b|para se divertir|para alegrar|\bhd\b|\bversion\b|exclusiv|^tom\b|\(?ao vivo\)?$|^part\.?$|^\W*$")
FORA = re.compile(r"(?i)#shorts|\bmedley\b|pout?-?\s*pou?r|sequ[eê]ncia|\bmix\b|as melhores|\bhoras?\b|como tocar|inscreva|bem-vindos|clipe oficial|official|tutorial|sem melodia|teaser|trailer|aviso|coletânea|playlist|seleção|canal\b")
MIUDAS = set("a o e as os de da do das dos em na no nas nos com por pra pro para um uma que se te me eu à ao and the of in to".split())


def bonito(s):
    s = re.sub(r"\s+", " ", s).strip(" -–|:,.\"'“”*_/")
    letras = [c for c in s if c.isalpha()]
    if letras and sum(c.isupper() for c in letras) / len(letras) > .6:
        s = s.lower()
        s = re.sub(r"(^|[\s(\-/])([^\W\d_])", lambda m: m[1] + m[2].upper(), s)
        s = " ".join(p.lower() if i and p.lower() in MIUDAS else p for i, p in enumerate(s.split(" ")))
    return s[:1].upper() + s[1:]


def separar(titulo, canal):
    t = re.sub(r"[^\w\s\-–|()\[\]/&.,'’!?*:+ºª#]", " ", unicodedata.normalize("NFC", titulo))
    if FORA.search(t):
        return None
    ordem = CANAIS[canal][0]
    if canal == "Karaokê do Sertão":
        m = re.match(r"(.+?)\s*\((.+?)\)", t)
        return (m[1], m[2]) if m else None
    if canal == "Lux Verbum":
        p = [x.strip() for x in t.split("|")]
        return (p[1], p[2]) if len(p) > 3 and "Francisco" not in p[2] and "Channel" not in p[2] else None
    t = re.sub(r"\[[^\]]*\]", " ", t)
    if canal == "Karaokê Line" and "|" in t:
        return None
    t = t.split("|")[0]
    t = re.sub(r"\(([^)]*)\)", lambda m: " " if RUIDO.search(m[1]) else m[0], t)
    t = re.sub(r"#\w+", " ", t)
    t = re.sub(r"(?i)\b(with|and) lyrics.*$|\bwithout backing vocals?\b.*$|\bplayback\b|\([^)]*semitones?[^)]*\)|\(?vers[aã]o [^)\-–]*\)?", " ", t)
    if canal == "KARAOKÊ CATÓLICO":
        t = re.sub(r"\((?=[^)]*(/|Pontes|Vicente))[^)]*\)", " ", t).replace(")-", ") - ")
    t = re.sub(r"(?i)^\W*(v[ií]deo\s*)?(karaok[eêé]|samba-?ok[eêé])\b[\s\-–:]*", "", t)
    t = re.sub(r"(?i)[\s\-–]*\bkaraok[eêé]\b(\s+(em hd|acústico|violão|com violão|version|instrumental|com [^\-–]*|sem [^\-–]*))?\s*$", "", t)
    partes = [x.strip() for x in re.split(r"\s+[-–]+\s*|\s*[-–]+\s+|\s*-\s*(?=Karaoke)", t)]
    partes = [x for x in partes if x and not RUIDO.search(x)]
    if len(partes) == 1 and ordem == AM:
        # "Artista Música" sem traço: só vale quando o começo é um artista conhecido
        p = partes[0].split()
        for k in range(min(6, len(p) - 1), 0, -1):
            if norma(" ".join(p[:k])) in conhecidos and len(norma(" ".join(p[:k]))) > 4:
                return " ".join(p[k:]), " ".join(p[:k])
    if len(partes) < 2:
        return None
    a, b = partes[0], partes[1]
    if ordem == AM:
        a, b = b, a
    # se só um dos lados é artista conhecido, ele manda na ordem
    if norma(a) in conhecidos and not conhecido(b):
        a, b = b, a
    return a, b


pos = {}
for nome, ids in LISTAS.items():
    if nome.startswith("UULP"):
        for i, v in enumerate(ids):
            pos[v] = min(pos.get(v, 999), i)
votos = collections.defaultdict(collections.Counter)
POR_LISTA = {"PLfqMCrp1JZC6gwULNccfk97qrP5M4Vkd4": 0, "PLfqMCrp1JZC7pUcN6J9UpooUoXFQjA8LI": 0, "PLfqMCrp1JZC5EnyK6pgExj3Lg_TwNyUQd": 1, "PLfqMCrp1JZC7CzGT5KfpWNu_bsri3W3pp": 4}
lista_de = {v: e for l, e in POR_LISTA.items() for v in LISTAS.get(l, [])}
musicas, rejeitados = {}, []
for v, (titulo, canal) in T.items():
    if canal not in CANAIS:
        continue
    r = separar(titulo, canal)
    if not r or not norma(r[0]) or not norma(r[1]):
        rejeitados.append((canal, titulo)); continue
    m, a = bonito(re.sub(r"\((?:part|feat|ft)[^)]*\)?|\bpart\b.*", "", r[0], flags=re.I)), bonito(re.sub(r"\(.*?\)|\b(?:part|feat|ft)\b.*", "", r[1], flags=re.I))
    if re.fullmatch(r"(?i)(cat[oó]licas?|marchinha.*|versão.*|seresta|natalina|mtg|encanto|brega rasgado|comemorativa.*|ao vivo|playback|letra)", a) or not m or not a or len(m) > 60 or len(a) > 60:
        rejeitados.append((canal, titulo)); continue
    ch = (norma(re.sub(r"\(.*?\)", "", m)) or norma(m), norma(a).split(" e ")[0])
    x = musicas.setdefault(ch, {"m": collections.Counter(), "a": collections.Counter(), "v": [], "e": collections.Counter()})
    x["m"][m] += 1; x["a"][a] += 1
    x["v"].append((pos.get(v, 300) + (150 if "Acústico" in canal or "Violão" in canal else 0), v, canal))
    e = CANAIS[canal][1]
    e = e if e in (5, 6, 7) else estilo_de(a) if estilo_de(a) is not None else lista_de.get(v, e)
    if e is not None:
        x["e"][e] += 1
        votos[norma(a)][e] += 1
saida = []
for ch, x in musicas.items():
    a = x["a"].most_common(1)[0][0]
    m = max(x["m"], key=lambda k: (x["m"][k], sum(ord(c) > 127 for c in k)))
    e = x["e"].most_common(1)[0][0] if x["e"] else votos[norma(a)].most_common(1)[0][0] if votos[norma(a)] else -1
    vs = sorted(set(x["v"]))
    canais = len({c for *_, c in vs})
    saida.append((min(p for p, *_ in vs) / canais ** 1.5, [m, a, e, [v for _, v, _ in vs][:6]]))
saida.sort(key=lambda x: x[0])
# as mais pedidas abrem o site, na ordem desta lista
PEDIDAS = """Evidências/chit; É o amor/zez; Tempo perdido/legi; Boate azul/; Garçom/reginaldo; Cheia de manias/ra; Fio de cabelo/chit; Anna Júlia/hermanos; Como é grande o meu amor por você/rob; Infiel/mar; Deixa a vida me levar/zeca; Morango do nordeste/; Noites traiçoeiras/; Raridade/; Evidências/; Pais e filhos/legi; Azul da cor do mar/tim; Você me vira a cabeça/alcione; Trem das onze/; Meteoro da paixão/luan; Meteoro/luan; Pense em mim/; Entre tapas e beijos/; Telefone mudo/; Borbulhas de amor/fagner; Whisky a go go/; Dona/roupa; Menina veneno/ritchie; O sol/vitor; Fogão de lenha/; Chalana/; Romaria/; Tocando em frente/; Eva/; Não deixe o samba morrer/; Que se chama amor/; Lepo lepo/; Ai se eu te pego/; Exagerado/cazuza; Epitáfio/tit; Primeiros erros/; Metamorfose ambulante/raul; Maluco beleza/raul; Pelados em Santos/; Vou festejar/; Sinônimos/; Chão de giz/ramalho; Anunciação/alceu; Oceano/djavan; Flor de lis/djavan; Sozinho/caetano; Velha infância/; Amor perfeito/; Emoções/roberto; Detalhes/roberto; Gostava tanto de você/tim; Meu ex amor/amado; Princesa/amado; Amor I love you/marisa; Quando a chuva passar/; Fico assim sem você/; Deserto/; Ressuscita-me/; Faz um milagre em mim/; Nossa Senhora/roberto; Um certo galileu/; Oração pela família/; Humano amor de Deus/; Medo bobo/; Leão/; Facas/; Dois rios/skank; Ainda ontem chorei de saudade/; Nuvem de lágrimas/; Dormi na praça/; Seu amor ainda é tudo/; I will survive/; Dancing queen/abba; Bohemian rhapsody/queen; My way/; Let it be/; Hotel California/; Zombie/; Someone like you/; Asa branca/; Xote das meninas/; Colo de menina/; Esperando na janela/; Tieta/; Escrito nas estrelas/; Amor e sexo/; Lança perfume/; Mania de você/; Eduardo e Mônica/; Faroeste caboclo/; Será/legi; Inferno astral/; Bem que se quis/marisa; Malandragem/; Garota de Ipanema/; Aquarela/toquinho; O bêbado e a equilibrista/; Águas de março/; Sorte grande/; Milla/; Volta pra mim/roupa; Whisky a go-go/; Linda demais/roupa; Muito estranho/dalto; Fuscão preto/; Eu quero só você/; Vem fazer glu glu/; O portão/roberto; Cavalgada/roberto; Taj Mahal/; País tropical/; Do seu lado/; Só hoje/jota; Vento no litoral/; Mulher de fases/; Proibida pra mim/; Lamento sertanejo/; Cabocla Tereza/; Menino da porteira/; Saudade da minha terra/; 60 dias apaixonado/; Página de amigos/; No dia em que eu saí de casa/; Alô/; Pagode em Brasília/; Rei do gado/; Estrada da vida/; Bruto rústico e sistemático/; Largado às traças/; Propaganda/jorge; Notificação preferida/; Erro gostoso/; Leilão/; Nosso quadro/; Bombonzinho/; Coração partido/; Lapada dela/; Temporal/; Caça e caçador/; Recado/; A loba/; Lua vai/; Essa tal liberdade/; Mineirinho/; Depois do prazer/; Domingo/; Maravilha/""".split(";")
achadas, faltam = [], []
for item in PEDIDAS:
    t, a = item.strip().split("/")
    g = [x for x in saida if norma(re.sub(r"\(.*?\)", "", x[1][0])) == norma(t) and norma(a) in norma(x[1][1]) and x not in achadas]
    if g:
        achadas.append(max(g, key=lambda x: len(x[1][3])))
    else:
        faltam.append(item.strip())
saida = achadas + [x for x in saida if x not in achadas]
destino = Path(__file__).resolve().parent.parent / "acervo.json"
# o código de cada música não muda quando o acervo é refeito
antigos = {}
if destino.exists():
    antigos = {(norma(d[0]), norma(d[1])): d[4] for d in json.loads(destino.read_text("utf-8"))["musicas"] if len(d) > 4}
livre = max(antigos.values(), default=2000) + 1
for _, d in saida:
    c = antigos.pop((norma(d[0]), norma(d[1])), None)
    if c is None:
        c, livre = livre, livre + 1
    d.append(c)
destino.write_text(json.dumps({"estilos": ESTILOS, "musicas": [d for _, d in saida]}, ensure_ascii=False, separators=(",", ":")), "utf-8")
print(len(saida), "músicas;", sum(len(d[3]) for _, d in saida), "vídeos;", destino.stat().st_size // 1024, "KB; rejeitados", len(rejeitados))
print(collections.Counter(ESTILOS[d[2]] if d[2] >= 0 else "sem estilo" for _, d in saida))
if "-f" in sys.argv:
    print(len(achadas), "pedidas; faltam:", faltam)
if "-v" in sys.argv:
    import random
    random.seed(5)
    for e in range(-1, 8):
        g = [d for _, d in saida if d[2] == e]
        print("##", ESTILOS[e] if e >= 0 else "sem estilo", [f"{d[0]} / {d[1]} ({len(d[3])})" for d in g[:6] + random.sample(g, min(8, len(g)))])
    print("SEM ESTILO:", collections.Counter(d[1] for _, d in saida if d[2] < 0).most_common(90))
    print("REJ:", random.sample(rejeitados, min(25, len(rejeitados))))
