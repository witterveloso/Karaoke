/* A música toca no videokê; o celular mostra a letra. Código -> letra em tela cheia -> sair -> outro código. */
const $ = s => document.getElementById(s);
const el = (tag, props = {}, ...f) => { const e = Object.assign(document.createElement(tag), props); e.append(...f); return e; };
const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' e ').replace(/[^a-z0-9]+/g, ' ').trim();
const guardar = (k, v) => { try { localStorage.setItem('letra-' + k, JSON.stringify(v)); return true; } catch { return false; } };
const ler = (k, p = null) => { try { return JSON.parse(localStorage.getItem('letra-' + k)) ?? p; } catch { return p; } };

/* ---------- Códigos ---------- */
let codigos = new Map(), lista = [], carregou = false;
const novos = ler('novos', {}); // códigos que a pessoa ensinou neste aparelho
const juntar = ([c, t, a, i]) => ({ c: String(c), t, a, i: i || '', chave: norm(`${t} ${a}`) });
const carga = fetch('codigos.json').then(r => r.ok ? r.json() : []).catch(() => []).then(d => {
  lista = d.map(juntar); codigos = new Map(lista.map(m => [m.c, m])); carregou = true;
  for (const [c, [t, a]] of Object.entries(novos)) codigos.set(c, juntar([c, t, a]));
  mostrarCodigo(); if (!$('por-nome').hidden) procurar();
});
function mostrarCodigo() {
  const c = $('codigo').value, m = codigos.get(c);
  $('abrir').disabled = !m; $('achada').replaceChildren();
  if (m) $('achada').append(el('b', { textContent: m.t }), m.a);
  else if (c.length > 2 && !carregou) $('achada').append('Carregando a lista de músicas...');
  else if (c.length > 3 && carregou && ![...codigos.keys()].some(k => k.startsWith(c)))
    $('achada').append(lista.length ? `O código ${c} não está na lista. ` : `Ainda não conheço o código ${c}. `, el('button', { className: 'texto', style: 'padding:0', textContent: 'Buscar pelo nome', onclick: () => porNome(c) }));
}
function teclar(d) { const x = $('codigo'); if (x.value.length < 6) x.value += d; mostrarCodigo(); }
$('teclado').onclick = e => { const b = e.target.closest('button'); if (b && !b.id) teclar(b.textContent); };
$('apagar').onclick = () => { $('codigo').value = $('codigo').value.slice(0, -1); mostrarCodigo(); };
$('codigo').oninput = () => { $('codigo').value = $('codigo').value.replace(/\D/g, ''); mostrarCodigo(); };
$('codigo').onkeydown = e => { if (e.key === 'Enter') $('abrir').click(); };
$('abrir').onclick = () => { const m = codigos.get($('codigo').value); if (m) abrir(m); };

/* ---------- Pelo nome ---------- */
let ensinar = ''; // código digitado que não está na lista: fica ligado à música escolhida
function porNome(c = '') { ensinar = c; $('por-codigo').hidden = true; $('por-nome').hidden = false; $('nome').value = ''; procurar(); $('nome').focus(); }
$('ir-nome').onclick = () => porNome();
$('ir-codigo').onclick = () => { ensinar = ''; $('por-nome').hidden = true; $('por-codigo').hidden = false; };
let espera, vezNome = 0;
$('nome').oninput = () => { clearTimeout(espera); espera = setTimeout(procurar, 150); };
$('form-nome').onsubmit = e => { e.preventDefault(); clearTimeout(espera); procurar(true); $('nome').blur(); };
const item = (m, f) => el('li', {}, el('button', { type: 'button', onclick: f }, el('b', { textContent: m.t }), el('i', { textContent: m.c && !m.c.startsWith('n:') ? m.c : '' }), el('span', { textContent: m.a })));
async function procurar(internet = false) {
  const q = norm($('nome').value), eu = ++vezNome, ps = q.split(' ').filter(Boolean);
  const escolher = m => () => { if (ensinar) { novos[ensinar] = [m.t, m.a]; guardar('novos', novos); m = juntar([ensinar, m.t, m.a, m.i]); codigos.set(ensinar, m); ensinar = ''; } abrir(m); };
  if (!ps.length) {
    const ult = ler('ultimas', []);
    $('nome-aviso').textContent = ensinar ? `Qual é a música do código ${ensinar}? Ela fica guardada neste celular.` : ult.length ? 'Últimas que você abriu' : '';
    return $('nome-lista').replaceChildren(...(ensinar ? [] : ult.map(x => { const m = juntar(x); return item(m, escolher(m)); })));
  }
  const l = lista.filter(m => ps.every(p => (' ' + m.chave).includes(' ' + p))).map(m => ({ m, p: norm(m.t) === q ? 0 : norm(m.t).startsWith(q) ? 1 : 2 })).sort((a, b) => a.p - b.p).map(x => x.m);
  $('nome-aviso').textContent = l.length ? '' : !carregou ? 'Carregando a lista de músicas...' : internet ? 'Procurando na internet...' : 'Não está na lista de códigos. Aperte Buscar para procurar na internet.';
  $('nome-lista').replaceChildren(...l.slice(0, 60).map(m => item(m, escolher(m))));
  if (l.length || !internet) return;
  try {
    const r = await lrclib({ q: $('nome').value }); if (eu !== vezNome) return;
    const vistos = new Set(), u = r.filter(x => x.plainLyrics || x.syncedLyrics).map(x => juntar([`n:${norm(x.trackName + ' ' + x.artistName)}`, x.trackName, x.artistName])).filter(m => !vistos.has(m.chave) && vistos.add(m.chave));
    $('nome-aviso').textContent = u.length ? 'Achei na internet' : 'Não encontrei. Confira o nome.';
    $('nome-lista').replaceChildren(...u.slice(0, 20).map(m => item(m, escolher(m))));
  } catch { if (eu === vezNome) $('nome-aviso').textContent = 'A busca não respondeu. Confira a internet e tente de novo.'; }
}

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
  quieta(); guardar('ultimas', [[m.c, m.t, m.a, m.i], ...ler('ultimas', []).filter(x => String(x[0]) !== m.c)].slice(0, 30));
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
  $('letra').hidden = true; $('codigo').value = ''; mostrarCodigo(); $('por-nome').hidden = true; $('por-codigo').hidden = false;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
$('l-sair').onclick = () => { sair(); if (location.hash === '#letra') history.back(); };
addEventListener('popstate', () => { if (location.hash !== '#letra') sair(); });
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
  else if (!L && !$('por-codigo').hidden) { if (/^\d$/.test(e.key)) teclar(e.key); else if (e.key === 'Backspace') $('apagar').click(); }
});
if (location.hash === '#letra') history.replaceState(null, '', location.pathname);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
