/* Início: parede de cartazes, busca, fila de cantores e o palco das músicas prontas (YouTube). */
const $ = s => document.getElementById(s);
const el = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' e ').replace(/[^a-z0-9]+/g, ' ').trim();
const guardar = (k, v) => { try { localStorage.setItem('videoke-' + k, JSON.stringify(v)); } catch { /* sem espaço ou navegação privada */ } };
const ler = (k, padrao) => { try { return JSON.parse(localStorage.getItem('videoke-' + k)) ?? padrao; } catch { return padrao; } };

let app, estilos = [], acervo = [], minhas = [], coladas = ler('coladas', []), falhou = false;
let filtro = -1, quantos = 0;
let fila = ler('fila', []), nomes = ler('nomes', []);

/* ---------- Músicas ---------- */
const montar = ([t, a, e, v, c]) => ({ t, a, e, v, c, chave: norm(`${t} ${a}`), nt: norm(t) });
const deMinha = m => ({ t: m.titulo, a: m.artista, e: -1, c: m.codigo, minha: m, chave: norm(`${m.titulo} ${m.artista}`), nt: norm(m.titulo) });
const deColada = x => ({ ...montar([x.t, x.a, -1, [x.v], 0]), colada: true });
const todas = () => [...minhas, ...coladas.map(deColada), ...acervo];
export const idYT = u => u.trim().match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})/)?.[1] || null;

export async function iniciar(ligacoes) {
  app = ligacoes;
  try {
    const d = await (await fetch('acervo.json')).json();
    estilos = d.estilos; acervo = d.musicas.map(montar);
  } catch { falhou = true; }
  // os títulos são ajustados à largura do cartaz: espera a letra carregar, mas não para sempre
  await Promise.race([Promise.all(LARGURAS.map(l => document.fonts.load(`900 ${l}% 20px Archivo`))), new Promise(r => setTimeout(r, 2000))]).catch(() => {});
  medirLetras();
  $('estilos').replaceChildren(...[['Todas', -1], ...estilos.map((n, i) => [n, i])].map(([n, i]) => {
    const b = el('button', { type: 'button', textContent: n, onclick: () => { filtro = i; $('procurar').value = ''; mostrar(); } });
    b.dataset.estilo = i; return b;
  }));
  mostrarFila();
  prepararPlayer().catch(() => {}); // se falhar agora, tenta de novo ao cantar
}
export function verInicio(lista) { minhas = lista.map(deMinha); mostrar(); }

/* ---------- Cartaz: cada linha do título é esticada até a borda, como nos tipos de madeira ---------- */
const LARGURAS = [62, 80, 100, 125];
const tabela = LARGURAS.map(() => ({}));
function medirLetras() {
  const letras = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZÁÀÂÃÉÊÍÓÔÕÚÜÇÑ0123456789\'’"!?.,:;-–/+*ºª&°$%#@'];
  const cx = el('div', { style: 'position:absolute;visibility:hidden;white-space:pre;font:900 100px Archivo,Impact,sans-serif' });
  const s = LARGURAS.map(l => letras.map(c => { const x = el('span', { textContent: c }); x.style.fontStretch = l + '%'; cx.append(x); return x; }));
  document.body.append(cx);
  s.forEach((ls, i) => { ls.forEach((x, k) => tabela[i][letras[k]] = x.getBoundingClientRect().width / 100); tabela[i][' '] = .22; });
  cx.remove();
}
const largura = (txt, i) => { let s = 0; for (const c of txt) s += tabela[i][c] ?? .6; return s; };
function dividir(ps, n) {
  // reparte as palavras em n linhas com a maior linha o mais curta possível
  let melhor = null;
  const total = ps.join(' ').length;
  for (let alvo = Math.max(...ps.map(p => p.length)); alvo <= total; alvo++) {
    const ls = ['']; for (const p of ps) { const l = ls.at(-1); if (!l || (l + ' ' + p).length <= alvo) ls[ls.length - 1] = l ? l + ' ' + p : p; else ls.push(p); }
    if (ls.length <= n) { melhor = ls; break; }
  }
  return melhor || [ps.join(' ')];
}
const ACENTO = /[ÁÀÂÃÉÊÍÓÔÕÚÜ]/;
function compor(titulo, alto) {
  const ps = (titulo.replace(/\s*\(.*?\)/g, '').trim() || titulo).toUpperCase().split(/\s+/);
  let melhor = null;
  for (let n = 1; n <= Math.min(6, ps.length); n++) {
    const ls = dividir(ps, n);
    LARGURAS.forEach((l, i) => {
      const t = ls.map(x => Math.min(100 / Math.max(.1, largura(x, i)), 90)), folga = ls.map((x, j) => j && ACENTO.test(x) ? .2 : 0);
      const h = t.reduce((a, b, j) => a + b * (.76 + folga[j]) + 2.5, 0);
      const k = Math.min(1, alto / h), nota = Math.min(h, alto) * k - Math.abs(l - 80) * .06;
      if (!melhor || nota > melhor.nota) melhor = { nota, l, h: h * k, linhas: ls.map((x, j) => [x, t[j] * k, folga[j]]) };
    });
  }
  return melhor;
}
function cartaz(m, i) {
  const { l, h, linhas } = compor(m.t, 86);
  const tit = el('span', { className: 'letreiro' }, ...linhas.map(([x, t, f]) => { const s = el('span', { textContent: x }); s.style.fontSize = (t * .87).toFixed(2) + 'cqw'; if (f) s.style.paddingTop = f + 'em'; return s; }));
  tit.style.transform = `scaleY(${Math.min(2.1, 80 / h).toFixed(2)})`; // título curto ganha letra mais alta
  tit.style.fontStretch = l + '%'; tit.ariaHidden = 'true';
  const c = el('button', { className: 'colar', type: 'button', ariaLabel: `Cantar ${m.t}, ${m.a}`, onclick: () => cantar(m) },
    el('span', { className: 'quem', textContent: m.a, ariaHidden: 'true' }), tit);
  const li = el('li', { className: 'cartaz' }, c, el('div', { className: 'pe' },
    el('span', { className: 'num', textContent: m.c || '' }), el('button', { type: 'button', textContent: 'Pôr na fila', ariaLabel: `Pôr ${m.t} na fila`, onclick: () => pedirNome(m) })));
  vestir(li, m, i);
  return li;
}
function vestir(e, m, i = m.c || 0) { e.dataset.estilo = m.e; e.dataset.tinta = (i * 7 + (i >> 2)) % 5; }

/* ---------- Parede e busca ---------- */
function procurar(q) {
  if (/^\d+$/.test(q)) { const l = todas().filter(m => String(m.c).startsWith(q)); if (l.length) return l; }
  const ps = norm(q).split(' ').filter(Boolean), n = norm(q);
  if (!ps.length) return [];
  return todas().filter(m => ps.every(p => (' ' + m.chave).includes(' ' + p)) || m.chave.replace(/ /g, '').includes(n.replace(/ /g, '')))
    .map((m, i) => ({ m, i, p: m.nt === n ? 0 : m.nt.startsWith(n) ? 1 : m.nt.includes(n) ? 2 : 3 })).sort((a, b) => a.p - b.p || a.i - b.i).map(x => x.m);
}
const doFiltro = () => filtro < 0 ? acervo : acervo.filter(m => m.e === filtro);
export function mostrar() {
  const q = $('procurar').value.trim(), video = idYT(q);
  for (const b of $('estilos').children) b.ariaPressed = String(!q && +b.dataset.estilo === filtro);
  $('estilos').hidden = !!q; $('parede').hidden = !!q; $('resultado').hidden = !q; $('mais').hidden = !!q;
  if (video) return mostrarColada(video);
  if (!q) {
    quantos = 0; $('parede').replaceChildren(); colarMais();
    $('resumo').textContent = falhou ? 'Não deu para carregar as músicas. Confira a internet e atualize a página.' : '';
    return;
  }
  const l = procurar(q);
  $('resumo').textContent = !l.length ? `Nenhum karaokê pronto para "${q}".` : l.length === 1 ? '1 música. Aperte Enter para cantar.' : `${l.length} músicas`;
  $('resultado').replaceChildren(...l.slice(0, 80).map(linha), ...(l.length < 6 ? [semResultado(q)] : []));
}
function colarMais() {
  const l = doFiltro(), novos = l.slice(quantos, quantos + 48);
  $('parede').append(...novos.map((m, k) => cartaz(m, quantos + k)));
  quantos += novos.length;
  $('mais').hidden = quantos >= l.length;
}
function linha(m) {
  const faixa = el('span', { className: 'faixa' }); vestir(faixa, m);
  const pronta = !m.minha || app.pronta(m.minha);
  return el('li', {}, faixa, el('span', { className: 'num', textContent: m.c || '' }),
    el('div', { className: 'nome' }, el('b', { textContent: m.t }), el('span', { textContent: m.a })),
    el('div', { className: 'acoes' }, ...(pronta ? [el('button', { className: 'botao forte', textContent: 'Cantar', onclick: () => cantar(m) }), el('button', { className: 'botao', textContent: 'Pôr na fila', onclick: () => pedirNome(m) })]
      : [el('a', { className: 'botao', textContent: 'Sincronizar', href: '#sinc/' + m.minha.id })])));
}
function semResultado(q) {
  return el('li', { className: 'fora' }, el('div', {}, el('b', { textContent: 'Não é nenhuma dessas?' }),
    el('p', { textContent: 'Procure o karaokê no YouTube, copie o link e cole aqui na busca. Ele toca na hora e fica guardado.' })),
    el('a', { className: 'botao', target: '_blank', rel: 'noopener', textContent: 'Procurar no YouTube', href: 'https://www.youtube.com/results?' + new URLSearchParams({ search_query: q + ' karaokê' }) }));
}
let vez = 0;
async function mostrarColada(v) {
  const eu = ++vez, conhecida = todas().find(m => m.v?.includes(v));
  if (conhecida) { $('resumo').textContent = 'Este vídeo já está aqui.'; return $('resultado').replaceChildren(linha(conhecida)); }
  $('resumo').textContent = 'Abrindo o link...'; $('resultado').replaceChildren();
  let t = 'Vídeo do YouTube', a = '';
  try {
    const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + v));
    if (eu !== vez || idYT($('procurar').value) !== v) return;
    if (r.status === 401 || r.status === 403) return void ($('resumo').textContent = 'O dono deste vídeo não deixa tocar fora do YouTube. Escolha outro.');
    if (!r.ok) return void ($('resumo').textContent = 'Este vídeo não existe mais. Confira o link.');
    const d = await r.json(); t = d.title.slice(0, 120); a = d.author_name;
  } catch { if (eu !== vez) return; }
  const x = { t, a, v }; coladas = [x, ...coladas.filter(c => c.v !== v)].slice(0, 200); guardar('coladas', coladas);
  $('resumo').textContent = 'Pronto para cantar. Ficou guardado neste aparelho.';
  $('resultado').replaceChildren(linha(deColada(x)));
}

/* ---------- Fila ---------- */
const achar = x => x.id ? minhas.find(m => m.minha.id === x.id) : x.c ? acervo.find(m => m.c === x.c) : montar([x.t, x.a, -1, [x.v], 0]);
const resumo = (m, nome) => ({ nome, t: m.t, a: m.a, ...(m.minha ? { id: m.minha.id } : m.c ? { c: m.c } : { v: m.v[0] }) });
let pedindo = null;
function pedirNome(m) {
  pedindo = m; $('nome-musica').textContent = m.t; $('nome-artista').textContent = m.a; $('cantor').value = '';
  $('nomes-usados').replaceChildren(...nomes.slice(0, 8).map(n => el('button', { type: 'button', textContent: n, onclick: () => { $('cantor').value = n; $('form-nome').requestSubmit(); } })));
  $('dlg-nome').showModal(); $('cantor').focus();
}
function entrarNaFila(e) {
  e.preventDefault(); const nome = $('cantor').value.trim();
  fila.push(resumo(pedindo, nome));
  if (nome) { nomes = [nome, ...nomes.filter(n => norm(n) !== norm(nome))].slice(0, 20); guardar('nomes', nomes); }
  $('dlg-nome').close(); mostrarFila(); avisar(`${nome || pedindo.t} está na fila, ${fila.length === 1 ? 'é o próximo a cantar' : `posição ${fila.length}`}.`.replace('é o próximo a cantar', 'primeira posição'));
}
let tAviso;
function avisar(txt) { $('aviso').textContent = txt; $('aviso').classList.add('on'); clearTimeout(tAviso); tAviso = setTimeout(() => $('aviso').classList.remove('on'), 3200); }
function mostrarFila() {
  guardar('fila', fila);
  $('abrir-fila').textContent = fila.length ? `Fila: ${fila.length}` : 'Fila'; $('abrir-fila').classList.toggle('tem', !!fila.length);
  $('fila-vazia').hidden = !!fila.length; $('fila-comecar').hidden = !fila.length;
  const b = (txt, rotulo, f, off) => el('button', { type: 'button', textContent: txt, ariaLabel: rotulo, disabled: !!off, onclick: f });
  $('fila-lista').replaceChildren(...fila.map((x, i) => el('li', {}, el('div', { className: 'nome' }, el('b', { textContent: x.nome || 'Sem nome' }), el('span', { textContent: `${x.t}, ${x.a}` })),
    b('Subir', `Subir ${x.nome || x.t}`, () => { [fila[i - 1], fila[i]] = [fila[i], fila[i - 1]]; mostrarFila(); }, !i),
    b('Tirar', `Tirar ${x.nome || x.t} da fila`, () => { fila.splice(i, 1); mostrarFila(); }))));
  mostrarProximo();
}
function mostrarProximo() { const p = fila[0]; $('tv-proximo').textContent = p ? `Depois: ${p.nome ? p.nome + ' canta ' : ''}${p.t}` : ''; $('tv-pular').hidden = !p; }
export const tirarDaFila = id => { fila = fila.filter(x => x.id !== id); mostrarFila(); };
/** Tira o primeiro da fila que ainda existe. */
function proximo() { while (fila.length) { const x = fila.shift(), m = achar(x); mostrarFila(); if (m) return { m, nome: x.nome }; } return null; }

/* ---------- Palco ---------- */
let T = null, ytPronto, trava, contador;
export function carregarYT() {
  return ytPronto ??= new Promise((ok, falha) => {
    window.onYouTubeIframeAPIReady = ok;
    document.head.append(el('script', { src: 'https://www.youtube.com/iframe_api', onerror: () => { ytPronto = null; falha(new Error('Sem conexão com o YouTube. Confira a internet.')); } }));
  });
}
export const telaCheia = () => document.documentElement.requestFullscreen ? document.documentElement.requestFullscreen({ navigationUI: 'hide' }) : Promise.reject();
function letreiro(onde, txt) {
  const { l, linhas } = compor(txt, 32);
  onde.style.fontStretch = l + '%';
  onde.replaceChildren(...linhas.map(([x, t, f]) => { const s = el('span', { textContent: x }); s.style.fontSize = `calc(var(--u) * ${t.toFixed(2)})`; if (f) s.style.paddingTop = f + 'em'; return s; }));
}
function abrirTV() {
  if ($('tv').hidden) { $('tv').hidden = false; document.body.style.overflow = 'hidden'; history.pushState(null, '', '#cantar'); }
  navigator.wakeLock?.request('screen').then(w => T ? trava = w : w.release()).catch(() => {});
}
export function cantar(m, nome = '') {
  clearInterval(contador);
  if (m.minha) { fecharTV(false); return app.cantarMinha(m.minha); }
  calar(); const eu = T = { m, nome, k: 0 };
  abrirTV(); if (!document.fullscreenElement) telaCheia().catch(() => {});
  vestir($('tv'), m); $('intervalo').hidden = true; $('tv-video').hidden = false; $('tv-erro').hidden = true;
  $('tv-musica').textContent = m.t; $('tv-artista').textContent = nome ? `${m.a}, com ${nome}` : m.a;
  $('tv-versao').hidden = m.v.length < 2; mostrarProximo(); $('tv-sair').focus({ preventScroll: true });
  tocarVersao(eu);
}
/** Um player só, criado antes do primeiro clique: o navegador barra o som em player criado depois. */
let tocador;
function prepararPlayer() {
  return tocador ??= carregarYT().then(() => new Promise((ok, falha) => {
    const alvo = el('div'); $('tv-video').replaceChildren(alvo);
    setTimeout(() => falha(new Error('O YouTube demorou para responder. Tente de novo.')), 15000);
    new YT.Player(alvo, {
      width: '100%', height: '100%', playerVars: { autoplay: 1, playsinline: 1, rel: 0, fs: 0, iv_load_policy: 3, origin: location.origin },
      events: {
        onReady: e => ok(e.target),
        onStateChange: e => { if (!T?.tocando) return; if (e.data === 1) $('tv-dica').hidden = true; if (e.data === 0) acabou(); },
        onError: () => {
          const eu = T; if (!eu?.tocando) return;
          eu.falhas = (eu.falhas || 0) + 1;
          if (eu.falhas < eu.m.v.length) { eu.k = (eu.k + 1) % eu.m.v.length; tocarVersao(eu); } else semVideo('Este karaokê saiu do ar no YouTube.');
        }
      }
    });
  })).catch(x => { tocador = null; throw x; });
}
const calar = () => { if (T) T.tocando = false; $('tv-dica').hidden = true; tocador?.then(yt => { if (!T?.tocando) yt.stopVideo(); }).catch(() => {}); };
async function tocarVersao(eu) {
  try {
    const yt = await prepararPlayer(); if (T !== eu) return;
    eu.tocando = true; yt.loadVideoById(eu.m.v[eu.k]);
    const k = eu.k; setTimeout(() => { if (T === eu && eu.tocando && eu.k === k && [-1, 2, 5].includes(yt.getPlayerState()) && !yt.getCurrentTime()) $('tv-dica').hidden = false; }, 3500);
  } catch (x) { if (T === eu) semVideo(x.message); }
}
function semVideo(txt) {
  calar(); $('tv-video').hidden = true; $('tv-erro').hidden = false; $('tv-erro-texto').textContent = txt;
  $('tv-erro-link').href = 'https://www.youtube.com/results?' + new URLSearchParams({ search_query: `${T.m.t} ${T.m.a} karaokê` });
}
/** Entre uma música e outra: chama o próximo cantor. */
export function acabou() {
  const p = proximo(), ultima = T?.m;
  calar(); T = { m: p?.m || ultima }; $('tv-video').hidden = true; $('tv-erro').hidden = true;
  if (!p && !ultima) return fecharTV();
  abrirTV(); $('intervalo').hidden = false; $('tv-versao').hidden = true;
  const m = p?.m || ultima; vestir($('tv'), m);
  $('tv-musica').textContent = p ? m.t : ''; $('tv-artista').textContent = p ? m.a : '';
  $('int-frase').textContent = p ? (p.nome ? 'Agora é a vez de' : 'A próxima música é') : 'Fim da música';
  letreiro($('int-nome'), p ? p.nome || m.t : m.t);
  $('int-musica').textContent = p ? (p.nome ? `${m.t}, ${m.a}` : m.a) : m.a;
  $('int-sim').onclick = () => cantar(m, p?.nome);
  $('int-outra').hidden = !!p; clearInterval(contador);
  let s = 12; const rotulo = () => $('int-sim').textContent = p ? `Começar (${s})` : 'Cantar de novo'; rotulo();
  if (p) contador = setInterval(() => { s--; if (s <= 0) cantar(m, p.nome); else rotulo(); }, 1000);
  $('int-sim').focus({ preventScroll: true });
}
export function fecharTV(sair = true) {
  clearInterval(contador); if ($('tv').hidden) return;
  calar(); T = null; trava?.release().catch(() => {}); trava = null;
  $('tv').hidden = true; document.body.style.overflow = '';
  if (location.hash === '#cantar') history.replaceState(null, '', '#inicio');
  if (sair && document.fullscreenElement) document.exitFullscreen();
}
export const temProximo = () => fila.length > 0;
export const cantando = () => !$('tv').hidden;

/* ---------- Ligações da página ---------- */
let espera;
$('procurar').oninput = () => { clearTimeout(espera); espera = setTimeout(mostrar, 90); };
$('form-procurar').onsubmit = e => { e.preventDefault(); clearTimeout(espera); mostrar(); const q = $('procurar').value.trim(); if (!q || idYT(q)) return; const l = procurar(q); if (l.length === 1 || (/^\d+$/.test(q) && String(l[0]?.c) === q)) $('resultado').querySelector('.forte')?.click(); else $('procurar').blur(); };
$('sortear').onclick = () => { const l = doFiltro().slice(0, 400); if (l.length) cantar(l[Math.floor(Math.random() * l.length)]); };
$('mais').onclick = () => { const n = quantos; colarMais(); $('parede').children[n]?.querySelector('button').focus({ preventScroll: true }); };
$('form-nome').onsubmit = entrarNaFila;
$('nome-cancelar').onclick = () => $('dlg-nome').close();
$('abrir-fila').onclick = () => $('dlg-fila').showModal();
$('fila-fechar').onclick = () => $('dlg-fila').close();
$('fila-comecar').onclick = () => { $('dlg-fila').close(); const p = proximo(); if (p) cantar(p.m, p.nome); };
for (const d of document.querySelectorAll('dialog')) d.onclick = e => { if (e.target === d) d.close(); };
$('tv-sair').onclick = $('int-outra').onclick = () => fecharTV();
$('tv-pular').onclick = $('tv-erro-pular').onclick = () => acabou();
$('tv-versao').onclick = () => { if (!T) return; T.k = (T.k + 1) % T.m.v.length; T.falhas = 0; tocarVersao(T); };
$('tv-cheia').onclick = () => document.fullscreenElement ? document.exitFullscreen() : telaCheia().catch(() => $('tv-cheia').textContent = 'Aperte F11');
document.addEventListener('fullscreenchange', () => $('tv-cheia').textContent = document.fullscreenElement ? 'Sair da tela cheia' : 'Tela cheia');
addEventListener('popstate', () => { if (location.hash !== '#cantar') fecharTV(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && cantando() && !document.fullscreenElement) fecharTV(); });
