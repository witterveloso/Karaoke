/* Catálogo do videokê: escolher a música, ver o código para digitar no aparelho e, se quiser, acompanhar a letra. */
const $ = s => document.getElementById(s);
const el = (tag, props = {}, ...f) => { const e = Object.assign(document.createElement(tag), props); e.append(...f); return e; };
const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' e ').replace(/[^a-z0-9]+/g, ' ').trim();
const guardar = (k, v) => { try { localStorage.setItem('letra-' + k, JSON.stringify(v)); return true; } catch { return false; } };
const ler = (k, p = null) => { try { return JSON.parse(localStorage.getItem('letra-' + k)) ?? p; } catch { return p; } };

/* ---------- Lista ---------- */
const convite = new URLSearchParams(location.search).get('desafio'); let revide = false;
let lista = [], porCod = new Map(), padrao = [], ordemCart = [], carregou = false;
let meus = new Set(ler('cartuchos', [])), fav = ler('fav', []), fila = ler('fila', []);
const comp = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' }).compare;
const NOMES = { M: 'Memória do aparelho', INF1: 'Infantil', INT1: 'Internacional', ITA1: 'Italianas', EVG141: 'Evangélicas 1 a 4', EVG2: 'Evangélicas 2', EVG3: 'Evangélicas 3' };
const nomeCart = k => NOMES[k] || (/^\d+$/.test(k) ? 'Cartucho ' + k : k.replace(/^USA/, 'Internacional USA ').replace(/^A4/, 'Internacional A4').replace(/^ARG/, 'Espanhol ').replace(/^JAP/, 'Japonesas ').trim());
const tenho = m => m.k.some(k => meus.has(k));
const inicial = s => { const c = norm(s)[0] || '#'; return /[a-z]/.test(c) ? c.toUpperCase() : '#'; };
const baixar = (n = 0) => fetch('musicas.json', { signal: AbortSignal.timeout(45000) }).then(r => { if (!r.ok) throw 0; return r.json(); }).catch(e => { if (n === 3) throw e; return new Promise(ok => setTimeout(ok, 800 * (n + 1))).then(() => baixar(n + 1)); });
baixar().then(d => {
  lista = d.musicas.map(([c, t, a, i, l, k]) => ({ c: String(c), t, a, i, l, k: k.split(','), nt: norm(t), na: norm(a), ni: norm(i) })).sort((x, y) => comp(x.t, y.t) || comp(x.a, y.a));
  porCod = new Map(lista.map(m => [m.c, m])); padrao = d.meus; if (!meus.size) meus = new Set(padrao);
  ordemCart = [...new Set(lista.flatMap(m => m.k))].sort((a, b) => (b === 'M') - (a === 'M') || /^\d/.test(b) - /^\d/.test(a) || comp(a, b));
  carregou = true; desenhar(); receberDesafio();
}).catch(() => { $('aviso').textContent = 'A lista não carregou. Confira a internet e abra a página de novo.'; });

/* ---------- Catálogo ---------- */
let aba = 'musicas', letraIni = '', cantor = null, mostrar = [], feitos = 0, fora = false;
const linha = (m, extra, semCantor) => el('li', {}, el('button', { type: 'button', className: 'musica', onclick: () => abrirMusica(m) }, el('b', { textContent: m.t }), el('i', { textContent: m.c }), el('span', { hidden: !!semCantor, textContent: m.a + (tenho(m) ? '' : `, ${nomeCart(m.k[0]).toLowerCase()}`) })), ...(extra ? [extra] : []));
/** Nota da busca: título primeiro, depois cantor, depois o começo da letra. */
function nota(m, q, ps) {
  if (/^\d+$/.test(q)) return m.c === q ? 0 : m.c.startsWith(q) ? 1 : m.nt.split(' ').includes(q) ? 2 : 9;
  if (m.nt === q) return 0; if (m.nt.startsWith(q)) return 1; if (m.na === q) return 2;
  const t = ' ' + m.nt, a = ' ' + m.na;
  if (ps.every(p => t.includes(' ' + p))) return 3; if (ps.every(p => a.includes(' ' + p))) return 4;
  if (ps.every(p => t.includes(' ' + p) || a.includes(' ' + p))) return 5;
  return ps.join('').length > 3 && (' ' + m.ni).includes(' ' + q) ? 6 : 9;
}
function desenhar() {
  if (!carregou) return;
  const q = norm($('busca').value), ps = q.split(' ').filter(Boolean), minhas = lista.filter(tenho), aviso = $('aviso'); aviso.replaceChildren();
  $('ir-cartuchos').textContent = `${minhas.length.toLocaleString('pt-BR')} músicas nos cartuchos marcados`;
  for (const b of $('abas').children) b.setAttribute('aria-pressed', b.dataset.aba === aba);
  $('do-cantor').hidden = !cantor; $('nome-cantor').textContent = cantor?.nome || '';
  $('form-busca').hidden = !!cantor || ['fila', 'fav', 'ideias'].includes(aba); $('ir-cartuchos').hidden = $('form-busca').hidden; $('letras').hidden = !!cantor || aba === 'fila' || aba === 'fav' || !!q; $('sorteio').hidden = aba !== 'ideias' || !!cantor;
  for (const b of $('letras').children) b.setAttribute('aria-pressed', b.textContent === letraIni);
  if (cantor) mostrar = minhas.filter(m => m.na === cantor.chave).map(m => () => linha(m));
  else if (aba === 'cantores') {
    const g = new Map(); for (const m of minhas) { const x = g.get(m.na) || g.set(m.na, { nome: m.a, chave: m.na, n: 0 }).get(m.na); x.n++; }
    const l = [...g.values()].filter(x => q ? ps.every(p => (' ' + x.chave).includes(' ' + p)) : !letraIni || inicial(x.nome) === letraIni).sort((a, b) => comp(a.nome, b.nome));
    mostrar = l.map(x => () => el('li', {}, el('button', { type: 'button', className: 'musica', onclick: () => ir('cantor', () => { cantor = x; }) }, el('b', { textContent: x.nome }), el('span', { textContent: x.n === 1 ? '1 música' : `${x.n} músicas` }))));
    if (!l.length) aviso.textContent = q ? 'Nenhum cantor com esse nome.' : `Nenhum cantor com ${letraIni}.`;
  } else if (aba === 'ideias') { // cantores de A a Z, com as músicas de cada um logo abaixo
    const l = minhas.filter(m => !letraIni || inicial(m.a) === letraIni).sort((x, y) => comp(x.na, y.na) || comp(x.t, y.t));
    mostrar = l.flatMap((m, i) => [...(i && l[i - 1].na === m.na ? [] : [() => el('li', { className: 'grupo' }, el('h3', { textContent: m.a }))]), () => linha(m, null, true)]);
    if (!l.length) aviso.textContent = letraIni ? `Nenhum cantor com ${letraIni}.` : 'Nenhum cartucho marcado.';
  } else if (aba === 'fila' || aba === 'fav') {
    const l = (aba === 'fila' ? fila : fav).map(c => porCod.get(c)).filter(Boolean); if (aba === 'fav') l.sort((a, b) => comp(a.t, b.t));
    mostrar = l.map(m => () => linha(m, aba === 'fila' ? el('button', { type: 'button', className: 'cantei', textContent: 'Já cantei', ariaLabel: `Já cantei ${m.t}`, onclick: () => { alternar('fila', m.c); desenhar(); } }) : null));
    aviso.textContent = l.length ? aba === 'fila' ? 'As próximas que você vai cantar' : 'Suas favoritas' : aba === 'fila' ? 'Abra uma música e toque em “Vou cantar” para guardar aqui.' : 'Abra uma música e toque em “Favoritar” para guardar aqui.';
  } else {
    const achar = l => l.map(m => [nota(m, q, ps), m]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    let l = !q ? minhas.filter(m => !letraIni || inicial(m.t) === letraIni) : achar(fora ? lista : minhas);
    if (q && !fora) { const o = achar(lista.filter(m => !tenho(m))).length; if (o) aviso.append(l.length ? '' : 'Não está nos seus cartuchos. ', el('button', { type: 'button', className: 'texto', textContent: `Ver ${o === 1 ? 'mais 1' : `mais ${o}`} em outros cartuchos`, onclick: () => { fora = true; desenhar(); } })); else if (!l.length) aviso.textContent = 'Não encontrei. Confira o nome ou tente só uma palavra.'; }
    else if (!l.length) aviso.textContent = meus.size ? `Nenhuma música com ${letraIni}.` : 'Nenhum cartucho marcado.';
    mostrar = l.map(m => () => linha(m));
  }
  if (revide && !cantor) aviso.prepend(el('p', { id: 'revide', textContent: 'Escolha a música do seu desafio e toque em “Desafiar alguém”.' }));
  feitos = 0; $('lista').replaceChildren(); mais(aba === 'cantores' && !cantor ? mostrar.length : 60); // os cantores entram todos de uma vez
}
let ultimas = []; // não repete as que acabaram de sair
function sortear() {
  const todas = lista.filter(tenho), novas = todas.filter(m => !ultimas.includes(m.c)), de = novas.length >= 5 ? novas : todas, saiu = [];
  while (saiu.length < Math.min(5, de.length)) { const m = de[Math.floor(Math.random() * de.length)]; if (!saiu.includes(m) && (de.length < 60 || !saiu.some(x => x.na === m.na))) saiu.push(m); }
  ultimas = [...saiu.map(m => m.c), ...ultimas].slice(0, 100);
  $('sorteadas').replaceChildren(...saiu.map(m => linha(m))); $('sortear').textContent = saiu.length ? 'Sortear outras' : 'Nenhum cartucho marcado';
}
$('sortear').onclick = sortear;
function mais(n = 60) { $('lista').append(...mostrar.slice(feitos, feitos + n).map(f => f())); feitos += n; }
new IntersectionObserver(e => { if (e[0].isIntersecting && feitos < mostrar.length) mais(); }, { rootMargin: '1200px' }).observe($('fim'));
$('letras').append(...['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(c => el('button', { type: 'button', textContent: c, onclick: () => { letraIni = letraIni === c ? '' : c; desenhar(); scrollTo(0, 0); if (aba === 'ideias') scrollTo(0, $('geral').getBoundingClientRect().top - $('catalogo').querySelector('header').offsetHeight - 8); } })));
let espera; const buscar = () => { clearTimeout(espera); fora = false; desenhar(); scrollTo(0, 0); };
$('busca').oninput = () => { clearTimeout(espera); espera = setTimeout(buscar, 120); };
$('form-busca').onsubmit = e => { e.preventDefault(); buscar(); $('busca').blur(); };
$('abas').onclick = e => { const n = e.target.dataset.aba; if (!n) return; if (location.hash === '#cantor') history.replaceState(null, '', location.pathname); cantor = null; aba = n; letraIni = ''; $('busca').value = ''; fora = false; desenhar(); scrollTo(0, 0); };

/* ---------- Telas (o botão voltar do celular fecha uma de cada vez) ---------- */
let rolagem = 0, atual = null;
function ir(h, f) { if (!location.hash) rolagem = scrollY; history.pushState(null, '', '#' + h); f?.(); rota(); if (h === 'cantor') { desenhar(); scrollTo(0, 0); } }
function rota() {
  const h = location.hash.slice(1); if (h !== 'letra' && L) sair();
  $('musica').hidden = h !== 'musica'; $('cartuchos').hidden = h !== 'cartuchos';
}
addEventListener('popstate', () => {
  const h = location.hash.slice(1); rota(); if (h === 'musica') { atual = doLink() || atual; verMusica(); }
  if (!h) { if (cantor || aba === 'fila' || aba === 'fav') { const c = cantor; cantor = null; desenhar(); if (!c) return; } while (feitos < mostrar.length && document.documentElement.scrollHeight < rolagem + innerHeight) mais(); scrollTo(0, rolagem); }
});
for (const id of ['m-voltar', 'c-voltar', 'sai-cantor']) $(id).onclick = () => history.back();

const listas = { fav, fila };
function alternar(n, c) { const l = listas[n], i = l.indexOf(c); if (i < 0) l.push(c); else l.splice(i, 1); guardar(n, l); }
function abrirMusica(m) { atual = m; verMusica(); ir('musica'); $('m-voltar').focus({ preventScroll: true }); }
function verMusica() {
  const m = atual; if (!m) return;
  $('m-codigo').textContent = m.c; $('m-titulo').textContent = m.t; $('m-artista').textContent = m.a; $('m-comeco').textContent = `Começa com: “${m.i}”`;
  $('m-cart').textContent = tenho(m) ? nomeCart(m.k.find(k => meus.has(k))) : `Atenção: esta é do ${nomeCart(m.k[0])}, que não está marcado nos seus cartuchos.`; $('m-cart').className = tenho(m) ? '' : 'alerta';
  const d = doLink() === m; $('musica').classList.toggle('desafiado', d); // quem chegou pelo link vê o desafio
  for (const id of ['m-faixa', 'm-outra']) $(id).hidden = !d; for (const id of ['m-voltar', 'm-guardar']) $(id).hidden = d;
  $('m-letra').textContent = d ? 'Aceitar e ver a letra' : 'Acompanhar a letra'; $('m-desafiar').textContent = d ? 'Desafiar de volta' : 'Desafiar alguém';
  if (d) { $('m-cart').className = ''; $('m-cart').textContent = m.k.includes('M') ? 'Está na memória do aparelho.' : `No videokê, precisa do cartucho: ${m.k.map(nomeCart).join(' ou ').replace(/Cartucho /g, '')}.`; }
  const f = fila.includes(m.c), v = fav.includes(m.c); $('m-fila').textContent = f ? 'Tirar da lista' : 'Vou cantar'; $('m-fav').textContent = v ? 'Tirar das favoritas' : 'Favoritar';
}
$('m-fila').onclick = () => { alternar('fila', atual.c); verMusica(); }; $('m-fav').onclick = () => { alternar('fav', atual.c); verMusica(); };
$('m-letra').onclick = () => abrir(atual);

/* ---------- Desafiar: o link abre direto na música ---------- */
function doLink() { return porCod.get(new URLSearchParams(location.search).get('desafio')); }
function receberDesafio() {
  if (!convite) return; const m = porCod.get(convite);
  if (!m) { $('aviso').prepend(el('p', { textContent: 'Não encontrei a música desse desafio. Escolha outra na lista.' })); return; }
  atual = m; history.pushState(null, '', `?desafio=${m.c}#musica`); rota(); verMusica();
}
async function desafiar(m) {
  const texto = `Desafio você a cantar “${m.t}”, de ${m.a}. Aceita?\n${location.origin}${location.pathname}?desafio=${m.c}`;
  if (navigator.share && matchMedia('(pointer:coarse)').matches) {
    try { await navigator.share({ text: texto }); acabouRevide(); return; } catch (x) { if (x.name === 'AbortError') return; }
  }
  acabouRevide(); const u = 'https://wa.me/?text=' + encodeURIComponent(texto); if (!window.open(u, '_blank')) location.href = u;
}
function acabouRevide() { revide = false; $('revide')?.remove(); }
$('m-desafiar').onclick = () => { if (doLink() === atual) { revide = true; desenhar(); rolagem = 0; history.back(); } else desafiar(atual); };
$('m-outra').onclick = () => history.back();

$('ir-cartuchos').onclick = () => { verCartuchos(); ir('cartuchos'); };
function verCartuchos() {
  const n = {}; for (const m of lista) for (const k of m.k) n[k] = (n[k] || 0) + 1;
  $('c-lista').replaceChildren(...ordemCart.map(k => el('label', {}, el('input', { type: 'checkbox', checked: meus.has(k), onchange: e => { e.target.checked ? meus.add(k) : meus.delete(k); mudou(); } }), el('b', { textContent: nomeCart(k) }), el('span', { textContent: `${n[k]} músicas` }))));
}
function mudou() { guardar('cartuchos', [...meus]); letraIni = ''; rolagem = 0; $('sorteadas').replaceChildren(); $('sortear').textContent = 'Sortear músicas'; desenhar(); }
$('c-todos').onclick = () => { meus = new Set(ordemCart); mudou(); verCartuchos(); }; $('c-padrao').onclick = () => { meus = new Set(padrao); mudou(); verCartuchos(); };

/* ---------- Encontrar a letra certa ---------- */
async function lrclib(p) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch('https://lrclib.net/api/search?' + new URLSearchParams(p), { signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error(r.status); return await r.json();
    } catch (x) { if (i === 2) throw x; await new Promise(r => setTimeout(r, 700 * (i + 1))); }
  }
}
const semTempo = x => x.plainLyrics || (x.syncedLyrics || '').replace(/\[[^\]]*\]|<\d+:[^>]*>/g, '');
const nomeSo = s => norm(s.replace(/\(.*?\)|\[.*?\]|\s-\s.*$/g, '')) || norm(s);
/** Nota de cada letra: o começo da letra no catálogo é a melhor prova de que é a música certa. */
function avaliar(m, r) {
  const ini = norm(m.i).split(' ').filter(Boolean).slice(0, 4).join(' '), arts = norm(m.a).split(' ').filter(p => p.length > 2);
  const l = r.filter(x => semTempo(x).trim()).map(x => {
    const txt = norm(semTempo(x)), comeca = ini.length > 5 && txt.slice(0, 260).includes(ini), tit = nomeSo(x.trackName) === nomeSo(m.t);
    const art = arts.some(p => (' ' + norm(x.artistName) + ' ').includes(` ${p} `));
    const vivo = /ao vivo|live|remix|acustic|cover|karaok|playback/i.test(`${x.trackName} ${x.albumName}`);
    return { x, certa: comeca || (tit && art), nota: comeca * 6 + tit * 3 + art * 3 + !!x.syncedLyrics * 2 - vivo * 1.5 };
  });
  // entre as iguais, prefere a duração mais comum: costuma ser a gravação original
  const ds = l.filter(o => o.certa).map(o => o.x.duration).sort((a, b) => a - b), meio = ds[ds.length >> 1] || 0;
  return l.sort((a, b) => b.nota - a.nota || Math.abs(a.x.duration - meio) - Math.abs(b.x.duration - meio));
}
async function buscarLetras(m) {
  const t = m.t.replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim() || m.t, a1 = m.a.split(/\s*[-–\/,&]\s*|\s+(?:e|part|feat)\.?\s+/i)[0].trim();
  const vistos = new Set(); let tudo = [];
  for (const p of [{ track_name: t, artist_name: m.a }, { track_name: t, artist_name: a1 }, { q: `${t} ${a1}` }, ...(m.i ? [{ track_name: t }] : [])]) {
    const k = JSON.stringify(p); if (vistos.has(k)) continue; vistos.add(k);
    tudo = tudo.concat((await lrclib(p)).filter(x => !vistos.has(x.id) && vistos.add(x.id)));
    const l = avaliar(m, tudo); if (l[0]?.certa && l[0].x.syncedLyrics) return l;
  }
  return avaliar(m, tudo);
}

/* ---------- Tempo ---------- */
const silabas = w => Math.max(1, (norm(w).match(/[aeiouy]+/g) || []).length);
function montarLinhas(txt) {
  const l = [];
  for (const bruta of txt.split(/\r?\n/)) {
    const ts = [...bruta.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)], s = bruta.replace(/\[[^\]]*\]|<\d+:[^>]*>/g, '').trim();
    if (ts.length) for (const k of ts) l.push({ t: +k[1] * 60 + +k[2].replace(':', '.'), s }); else if (s) l.push({ t: null, s });
  }
  const comTempo = l.some(x => x.t != null);
  const v = comTempo ? l.filter(x => x.t != null).sort((a, b) => a.t - b.t) : l;
  v.forEach((x, i) => { x.ate = v[i + 1] && !v[i + 1].s ? v[i + 1].t : null; }); // linha vazia marca o fim da frase
  const linhas = v.filter(x => x.s); if (comTempo) ritmo(linhas, .45, .25);
  return { comTempo, linhas };
}
/** Velocidade constante: cada música tem o seu passo (segundos por sílaba), que só muda aos poucos.
    Frase apertada pega folga das vizinhas: começa até "antes" segundos mais cedo ou até "depois" mais tarde. */
const FOLGA = .75; // até um terço mais rápido não se nota: só mexe no começo da frase acima disso
function ritmo(l, antes = 0, depois = 0) {
  const n = l.length, orig = l.map(x => x.t), t = [...orig];
  const sil = l.map(x => x.s.split(/\s+/).reduce((a, w) => a + silabas(w), 0));
  const meio = (a, q = .5) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * q)];
  const fim = i => Math.min(l[i].ate ?? Infinity, t[i + 1] ?? Infinity), cabe = i => (fim(i) - t[i]) / sil[i];
  const livres = l.map((_, i) => cabe(i)).filter(x => x > .08 && x < 1.5);
  const base = Math.min(.42, Math.max(.14, livres.length ? meio(livres, .25) : .3));
  const passo = l.map((_, i) => { const p = []; for (let k = Math.max(0, i - 4); k <= Math.min(n - 1, i + 4); k++) p.push(Math.min(base * 1.25, Math.max(base * .7, cabe(k)))); return p.reduce((a, b) => a + b, 0) / p.length; });
  // marcação impossível de cantar (frase inteira em um instante) é erro de quem marcou: a seguinte pode ir bem mais para a frente
  const tarde = l.map((_, i) => depois && i && orig[i] - orig[i - 1] < sil[i - 1] * passo[i - 1] * .6 ? 3 : depois);
  for (let volta = 0; volta < 40; volta++) for (let i = 1; i < n; i++) {
    const a = t[i - 1], b = l[i].ate ?? t[i + 1] ?? t[i] + sil[i] * passo[i], qa = sil[i - 1] * passo[i - 1] * FOLGA, qb = sil[i] * passo[i] * FOLGA;
    let alvo = orig[i];
    if (b - a < qa + qb) alvo = a + (b - a) * qa / (qa + qb); // falta tempo para as duas: divide por igual
    else if (alvo - a < qa) alvo = a + qa; else if (b - alvo < qb) alvo = b - qb;
    t[i] = Math.max(orig[i] - antes, Math.min(orig[i] + tarde[i], alvo));
    if (t[i] < a + .1) t[i] = a + .1;
  }
  l.forEach((x, i) => { x.t = t[i]; x.dur = Math.max(.25, Math.min(sil[i] * passo[i], fim(i) - t[i])); });
}

/* ---------- Tela da letra ---------- */
let L = null, trava;
const quieta = () => navigator.wakeLock?.request('screen').then(w => L ? trava = w : w.release()).catch(() => {});
document.addEventListener('visibilitychange', () => { if (L && !document.hidden) quieta(); });
const classe = c => { $('letra').className = c; };
function abrir(m) {
  const eu = L = { m };
  const raiz = document.documentElement; if (!document.fullscreenElement) raiz.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {});
  if (location.hash !== '#letra') history.pushState(null, '', '#letra');
  $('letra').hidden = false; $('l-titulo').textContent = m.t; $('l-artista').textContent = m.a; $('l-rolo').replaceChildren(); $('l-sem').hidden = true;
  quieta();
  const salva = ler('m-' + m.c);
  if (salva) return usar(salva.txt, salva);
  carregarLetra(eu, false);
}
async function carregarLetra(eu, escolher) {
  parar(); classe('carregando'); $('l-recado').textContent = 'Buscando a letra...'; $('l-rolo').replaceChildren(); $('l-sem').hidden = true;
  let l; try { l = await buscarLetras(eu.m); } catch { if (L === eu) semLetra('A busca da letra não respondeu. Confira a internet e abra de novo, ou cole a letra abaixo.', []); return; }
  if (L !== eu) return;
  if (!escolher && l[0]?.certa) return usarAchada(l[0].x);
  semLetra(!l.length ? 'Não achei a letra desta música. Se você tiver, cole abaixo.' : escolher ? 'Escolha outra letra.' : 'Não tenho certeza de qual é a letra. É alguma destas?', unicas(l).slice(0, 8));
}
const unicas = l => { const v = new Set(); return l.filter(({ x }) => { const k = norm(semTempo(x)).slice(0, 120) + !!x.syncedLyrics; return !v.has(k) && v.add(k); }); };
const usarAchada = x => usar(x.syncedLyrics || x.plainLyrics, null);
function semLetra(txt, l) {
  classe('sem'); $('l-recado').textContent = ''; $('l-sem').hidden = false; $('sem-texto').textContent = txt; $('colar').value = '';
  $('sem-opcoes').replaceChildren(...l.map(({ x }) => el('li', {}, el('button', { type: 'button', onclick: () => usarAchada(x) }, el('b', { textContent: `${x.trackName}, ${x.artistName}` }),
    el('span', { textContent: semTempo(x).trim().split('\n').slice(0, 2).join(' / ') + (x.syncedLyrics ? '' : ' (sem tempo)') })))));
}
$('colar-ok').onclick = () => { if ($('colar').value.trim()) usar($('colar').value, null); };

function usar(txt, salva) {
  const { comTempo, linhas } = montarLinhas(txt);
  if (!linhas.length) return semLetra('Esta letra está vazia. Cole outra abaixo.', []);
  Object.assign(L, { txt, linhas, comTempo, i: 0, tocando: false, decorrido: 0, marcas: [], aprendido: false });
  if (salva?.tempos?.length === linhas.length) { aplicar(salva.tempos); L.aprendido = true; }
  L.toque = !(L.comTempo || L.aprendido);
  if (!salva) guardar('m-' + L.m.c, { txt });
  $('l-sem').hidden = true; classe('pronta');
  $('l-rolo').replaceChildren(...linhas.map((x, i) => { x.e = el('button', { type: 'button', onclick: e => { e.stopPropagation(); tocarLinha(i); } }, ...x.s.split(/\s+/).flatMap(w => [el('span', { textContent: w }), ' '])); x.w = [...x.e.children]; const tot = x.s.split(/\s+/).map(silabas); const soma = tot.reduce((a, b) => a + b, 0); let ac = 0; x.f = tot.map(n => { const a = ac / soma; ac += n; return [a, ac / soma]; }); return x.e; }));
  mostrarModo(); focar(0, true); botoes();
}
const aplicar = ts => { L.linhas.forEach((x, i) => { x.t = ts[i]; x.ate = null; }); ritmo(L.linhas); };
function mostrarModo() {
  $('l-rolo').classList.toggle('toque', L.toque);
  $('l-modo').hidden = !L.comTempo && !L.aprendido; $('l-modo').textContent = L.toque ? 'Seguir sozinho' : 'Passar com toque';
  $('l-recado').textContent = L.tocando ? '' : L.aprendido ? 'No ritmo que você marcou.' : L.toque && !L.comTempo ? 'Só achei a letra, sem o tempo. Toque a cada frase: na próxima vez ela segue sozinha.' : '';
}
function botoes() {
  const antes = !L.tocando && !L.decorrido;
  $('l-comecar').hidden = !antes; $('l-botoes').hidden = antes; $('l-comecar').textContent = 'Toque aqui quando começar a cantar';
  $('l-pausa').textContent = L.tocando ? 'Pausar' : 'Continuar';
}
/* relógio: "decorrido" é o tempo desde o começo; "base + decorrido" é a posição na letra */
const agora = () => performance.now() / 1000;
function andar() { const n = agora(); if (L.tocando) L.decorrido += n - L.n; L.n = n; }
function acertar(i) { // "o videokê está nesta frase agora"
  andar(); L.i = i; L.marcas = L.marcas.filter(([k]) => k < i); L.marcas.push([i, L.decorrido]);
  if (!L.toque) L.base = L.linhas[i].t - L.decorrido;
  focar(i);
}
function comecar(i = 0) { L.n = agora(); L.tocando = true; L.decorrido ||= .001; acertar(i); mostrarModo(); botoes(); if (!L.quadro) quadro(); }
function tocarLinha(i) {
  if (!L.tocando && !L.decorrido) return comecar(i);
  if (L.toque) return passar(1);
  L.corrigiu = true;
  if (!L.tocando) { L.n = agora(); L.tocando = true; botoes(); quadro(); }
  acertar(i);
}
function passar(d) { const i = Math.min(L.linhas.length - 1, Math.max(0, L.i + d)); if (i !== L.i) { L.corrigiu = true; acertar(i); } }
function parar() { if (L?.quadro) cancelAnimationFrame(L.quadro); if (L) L.quadro = 0; }
let mexeu = 0;
$('l-rolo').addEventListener('touchmove', () => mexeu = agora(), { passive: true }); $('l-rolo').addEventListener('wheel', () => mexeu = agora(), { passive: true });
$('l-rolo').onclick = () => { if (L?.toque && L.tocando) passar(1); };
function focar(i, ja) {
  L.linhas.forEach((x, k) => x.e.className = k === i ? 'atual' : k < i ? 'passou' : '');
  if (agora() - mexeu < 3) return;
  const r = $('l-rolo'), e = L.linhas[i].e; r.scrollTo({ top: e.offsetTop - r.offsetTop - r.clientHeight * .24, behavior: ja || matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}
function quadro() {
  const eu = L; if (!eu?.tocando) { if (eu) eu.quadro = 0; return; }
  andar();
  if (!L.toque) {
    const p = L.base + L.decorrido, ls = L.linhas;
    let i = Math.max(0, ls.findLastIndex(x => x.t <= p + .02));
    const fim = k => Math.min(ls[k].t + ls[k].dur, ls[k].ate ?? Infinity, ls[k + 1]?.t ?? Infinity);
    if (i < ls.length - 1 && p > fim(i) + .4 && ls[i + 1].t - p < 3.2) i++; // acabou a frase: já mostra a próxima
    if (i !== L.i) { L.i = i; focar(i); }
    ls.forEach((x, k) => { if (Math.abs(k - i) > 2) return; const q = (p - x.t) / Math.max(.3, fim(k) - x.t); x.w.forEach((s, j) => s.style.setProperty('--p', `${Math.max(0, Math.min(1, (q - x.f[j][0]) / (x.f[j][1] - x.f[j][0]))) * 100}%`)); });
    const falta = ls[i].t - p, vazio = i ? ls[i].t - fim(i - 1) : 0, conta = falta > 0 && falta <= 3 && vazio > 3;
    ls[i].e.classList.toggle('espera', conta); if (conta) ls[i].e.dataset.conta = '●'.repeat(Math.ceil(falta));
  }
  L.quadro = requestAnimationFrame(quadro);
}
/** Guarda os toques da pessoa: na próxima vez a letra segue o ritmo do videokê dela. */
function aprender() {
  const k = L?.marcas; if (!L?.linhas || !k?.length || !L.corrigiu) return;
  if (L.toque && k.length < L.linhas.length * .85) return; // só serve se passou por quase toda a música
  const b = L.linhas.map(x => x.t), ts = [];
  L.linhas.forEach((x, i) => {
    const a = k.findLast(([j]) => j <= i) || k[0], prox = k.find(([j]) => j > i);
    let t = i === a[0] ? a[1] : b[i] != null && b[a[0]] != null ? a[1] + b[i] - b[a[0]] : prox ? a[1] + (prox[1] - a[1]) * (i - a[0]) / (prox[0] - a[0]) : a[1] + (i - a[0]) * 4;
    if (prox && t > prox[1]) t = prox[1] - .3; ts.push(Math.max(t, (ts.at(-1) ?? -999) + .2));
  });
  guardar('m-' + L.m.c, { txt: L.txt, tempos: ts.map(t => +(t - ts[0]).toFixed(2)) });
}
function sair() {
  if (!L) return; aprender(); parar(); L = null; trava?.release().catch(() => {}); trava = null;
  $('letra').hidden = true;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
$('l-sair').onclick = () => { sair(); if (location.hash === '#letra') history.back(); };
$('l-comecar').onclick = () => comecar(L.i);
$('l-pausa').onclick = () => { andar(); L.tocando = !L.tocando; botoes(); if (L.tocando && !L.quadro) quadro(); };
$('l-pula').onclick = () => passar(1); $('l-volta').onclick = () => passar(-1);
$('l-modo').onclick = () => { andar(); L.toque = !L.toque; if (!L.toque && L.linhas[L.i].t != null) L.base = L.linhas[L.i].t - L.decorrido; mostrarModo(); };
$('l-outra').onclick = () => { localStorage.removeItem('letra-m-' + L.m.c); const eu = L = { m: L.m }; carregarLetra(eu, true); };
let tam = ler('tam', 1); const tamanho = d => { tam = Math.min(1.8, Math.max(.6, +(tam + d).toFixed(2))); $('letra').style.setProperty('--tam', tam); guardar('tam', tam); if (L?.linhas) focar(L.i, true); }; tamanho(0);
$('l-menor').onclick = () => tamanho(-.1); $('l-maior').onclick = () => tamanho(.1);
addEventListener('keydown', e => {
  if (e.target.matches('input,textarea') || e.ctrlKey || e.metaKey) return;
  if (L?.linhas) { if (e.key === 'ArrowDown' || e.key === 'ArrowRight') passar(1); else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') passar(-1); else return; e.preventDefault(); }
});
if (location.hash || convite) history.replaceState(null, '', location.pathname);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
