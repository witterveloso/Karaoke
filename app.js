import * as navegador from './navegador.js';
const $ = s => document.getElementById(s);
const el = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const rel = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const reld = s => { const d = Math.round(s * 10); return `${Math.floor(d / 600)}:${(d % 600 / 10).toFixed(1).padStart(4, '0')}`; };
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

let estado = {};
async function api(caminho, metodo = 'GET', corpo) {
  if (estado.online) return navegador.api(caminho, metodo, corpo);
  let r;
  const bruto = corpo instanceof Blob;
  try { r = await fetch('/api/' + caminho, { method: metodo, body: corpo && !bruto ? JSON.stringify(corpo) : corpo }); }
  catch { throw new Error('O Videokê foi fechado. Abra de novo o arquivo "Abrir Videoke.bat".'); }
  const d = await r.json();
  if (!r.ok) throw new Error(d.erro || 'Algo deu errado.');
  return d;
}

/* ---------- Letra e tempo ---------- */
const silabas = w => Math.max(1, (norm(w).match(/[aeiouy]+/g) || []).length);
const palavras = txt => txt.trim().split(/\s+/).filter(Boolean);

/** Reparte uma frase entre ini e fim conforme as sílabas de cada palavra. */
function repartir(ws, ini, fim) {
  const total = ws.reduce((s, w) => s + silabas(w), 0);
  let t = ini;
  return ws.map(w => { const d = (fim - ini) * silabas(w) / total, p = { w, t, f: t + d }; t += d; return p; });
}
function fimEstimado(ws, ini, prox = Infinity) {
  const s = ws.reduce((a, w) => a + silabas(w), 0);
  return Math.max(ini + .1, Math.min(prox - .05, ini + Math.max(1, s * .45)));
}
/** Lê LRC comum e LRC estendido (tempo por palavra). Devolve null se o texto não tem tempos. */
function lerLRC(txt) {
  const seg = (m, s) => +m * 60 + +s.replace(',', '.');
  const desl = +(txt.match(/\[offset:\s*([+-]?\d+)\s*\]/i)?.[1] || 0) / 1000;
  const marcas = [];
  for (const l of txt.split(/\r?\n/)) {
    const ts = [...l.matchAll(/\[(\d+):(\d+(?:[.,:]\d+)?)\]/g)];
    if (!ts.length) continue;
    const resto = l.replace(/\[[^\]]*\]/g, '').trim();
    const t0 = seg(ts[0][1], ts[0][2].replace(':', '.'));
    for (const m of ts) {
      const t = seg(m[1], m[2].replace(':', '.')), p = [];
      let cur = t, ult = null;
      for (const parte of resto.split(/(<\d+:\d+(?:[.,]\d+)?>)/)) {
        const k = parte.match(/^<(\d+):(.+)>$/);
        if (k) { cur = seg(k[1], k[2]) + t - t0; if (ult) ult.f = cur; ult = null; continue; }
        const ws = palavras(parte);
        if (!ws.length) continue;
        ws.forEach(w => p.push({ w, t: cur })); ult = p.at(-1);
      }
      marcas.push({ t, p, palavra: /<\d+:/.test(resto) });
    }
  }
  if (!marcas.some(m => m.p.length)) return null;
  marcas.sort((a, b) => a.t - b.t);
  const linhas = [];
  marcas.forEach((m, i) => {
    if (!m.p.length) return;
    const prox = marcas[i + 1]?.t ?? Infinity, ws = m.p.map(p => p.w);
    if (m.palavra) {
      // palavras que dividem a mesma marca repartem o intervalo entre si
      for (let a = 0; a < m.p.length;) {
        let b = a; while (b + 1 < m.p.length && m.p[b + 1].t === m.p[a].t) b++;
        const ate = m.p[b].f ?? m.p[b + 1]?.t ?? fimEstimado(ws.slice(a, b + 1), m.p[a].t, prox);
        repartir(ws.slice(a, b + 1), m.p[a].t, ate).forEach((x, k) => m.p[a + k] = x);
        a = b + 1;
      }
    } else m.p = repartir(ws, m.t, fimEstimado(ws, m.t, prox));
    m.p.forEach(p => { p.t = Math.max(0, p.t - desl); p.f = Math.max(p.t, p.f - desl); });
    linhas.push({ t: m.p[0].t, fim: m.p.at(-1).f, p: m.p });
  });
  return { linhas, sinc: marcas.some(m => m.palavra) ? 'palavra' : 'linha' };
}
const linhasTexto = txt => txt.split(/\r?\n/).map(l => l.trim()).filter(l => l && !/^\[.*\]$/.test(l));
function gerarLRC(m) {
  const c = t => { const x = Math.round(Math.max(0, t + (m.ajuste || 0)) * 100); return `${String(Math.floor(x / 6000)).padStart(2, '0')}:${(x % 6000 / 100).toFixed(2).padStart(5, '0')}`; };
  return `[ti:${m.titulo}]\n[ar:${m.artista}]\n` + m.linhas.map(l => `[${c(l.t)}] ` + l.p.map(p => `<${c(p.t)}> ${p.w}`).join(' ') + ` <${c(l.fim)}>`).join('\n') + '\n';
}
const pronta = m => !!m.sinc && m.linhas.length > 0;

/* ---------- Tocador: arquivo ou YouTube com a mesma interface ---------- */
let ytPronto;
function carregarYT() {
  return ytPronto ??= new Promise((ok, falha) => {
    window.onYouTubeIframeAPIReady = ok;
    document.head.append(el('script', { src: 'https://www.youtube.com/iframe_api', onerror: () => { ytPronto = null; falha(new Error('Sem conexão com o YouTube.')); } }));
  });
}
async function criarTocador(m, onde, { fim = () => {}, erro = () => {}, controles = false } = {}) {
  onde.replaceChildren();
  let bruto, t;
  const [src, liberar] = m.fonte.tipo === 'youtube' ? [] : estado.online ? await navegador.midia(m) : [`/biblioteca/${m.id}/${m.fonte.arquivo}`, () => {}];
  if (m.fonte.tipo === 'youtube') {
    await carregarYT();
    const alvo = el('div'); onde.append(alvo);
    const yt = await new Promise((ok, falha) => {
      const p = new YT.Player(alvo, {
        videoId: m.fonte.video, playerVars: { playsinline: 1, rel: 0, controls: controles ? 1 : 0, disablekb: 1, autoplay: controles ? 0 : 1, origin: location.origin },
        events: {
          onReady: () => ok(p), onStateChange: e => e.data === 0 && fim(),
          onError: e => { const x = new Error([101, 150].includes(e.data) ? 'O dono deste vídeo não permite tocá-lo fora do YouTube. Use outro vídeo ou o arquivo da música.' : `O YouTube não conseguiu abrir este vídeo (erro ${e.data}).`); falha(x); erro(x); }
        }
      });
    });
    t = { tocar: () => yt.playVideo(), pausar: () => yt.pauseVideo(), ir: s => { yt.seekTo(s, true); rebase(s); }, duracao: () => yt.getDuration() || 0,
      tocando: () => yt.getPlayerState() === 1, destruir: () => yt.destroy() };
    bruto = () => yt.getCurrentTime() || 0;
  } else {
    const v = el(m.fonte.video ? 'video' : 'audio', { src, preload: 'auto', playsInline: true });
    v.onended = fim;
    v.onerror = () => erro(new Error('Não foi possível tocar este arquivo.'));
    onde.append(v);
    let ctx, seco, molhado;
    t = { tocar: () => v.play(), pausar: () => v.pause(), ir: s => { v.currentTime = s; rebase(s); }, duracao: () => v.duration || 0,
      tocando: () => !v.paused && !v.ended && v.readyState > 2, destruir: () => { v.pause(); v.removeAttribute('src'); v.load(); ctx?.close(); liberar(); },
      /** Tira o que está igual nos dois canais (quase sempre a voz) e devolve o grave. */
      voz(reduzir) {
        if (!ctx) {
          ctx = new AudioContext();
          const f = ctx.createMediaElementSource(v), div = ctx.createChannelSplitter(2), inv = ctx.createGain(), grave = ctx.createBiquadFilter();
          seco = ctx.createGain(); molhado = ctx.createGain(); inv.gain.value = -1; grave.type = 'lowpass'; grave.frequency.value = 140;
          f.connect(seco).connect(ctx.destination); f.connect(div);
          const dif = ctx.createGain(); dif.channelCount = 1; dif.channelCountMode = 'explicit';
          div.connect(dif, 0); div.connect(inv, 1); inv.connect(dif);
          dif.connect(molhado); f.connect(grave).connect(molhado); molhado.connect(ctx.destination);
        }
        ctx.resume(); seco.gain.value = reduzir ? 0 : 1; molhado.gain.value = reduzir ? 1 : 0;
      } };
    bruto = () => v.currentTime;
  }
  // O relógio do player anda aos saltos (sobretudo no YouTube); aqui ele fica contínuo.
  let est = 0, antes = performance.now(), ultimo = -1;
  function rebase(s) { est = s; ultimo = s; antes = performance.now(); }
  t.agora = () => {
    const ag = performance.now(), dt = (ag - antes) / 1000, r = bruto(); antes = ag;
    if (!t.tocando()) { ultimo = r; return est = r; }
    est += dt;
    if (r !== ultimo) { const d = r - est; est += Math.abs(d) > .3 ? d : d * .15; ultimo = r; }
    else if (est - r > .6) est = r;
    return est;
  };
  return t;
}

/* ---------- Catálogo ---------- */
let musicas = [], fila = [];
async function verCatalogo() { musicas = await api('musicas'); desenhar(); buscarGeral(); $('campo-busca').focus(); }
function filtradas() {
  const q = norm($('campo-busca').value.trim());
  if (/^\d+$/.test(q)) { const c = musicas.filter(m => String(m.codigo).startsWith(q)); if (c.length) return c; }
  return musicas.filter(m => norm(`${m.titulo} ${m.artista}`).includes(q));
}
function desenhar() {
  const l = filtradas(), q = $('campo-busca').value.trim();
  $('vazio').hidden = musicas.length > 0;
  $('dica-busca').textContent = !q ? '' : l.length === 1 ? `Enter para cantar "${l[0].titulo}"` : l.length ? `${l.length} prontas para cantar` : 'Ainda não está entre as suas músicas. Veja abaixo.';
  $('lista').replaceChildren(...l.map(m => {
    const nome = el('div', { className: 'nome' }, el('b', { textContent: m.titulo }), el('span', { textContent: m.artista }));
    if (!pronta(m)) nome.append(el('span', { className: 'falta', textContent: (m.artista ? ' · ' : '') + 'falta sincronizar' }));
    const b = (txt, cls, f) => el('button', { textContent: txt, className: cls, onclick: f });
    return el('li', {}, el('span', { className: 'cod', textContent: m.codigo }), nome, el('div', { className: 'acoes' },
      pronta(m) ? b('Cantar', 'botao azul', () => abrirPalco(m)) : b('Sincronizar', 'botao azul', () => location.hash = 'sinc/' + m.id),
      ...(pronta(m) ? [b('Pôr na fila', 'link', () => { fila.push(m); desenharFila(); }), b('Ajustar ritmo', 'link', () => location.hash = 'sinc/' + m.id)] : []),
      b('Editar', 'link', () => location.hash = 'editar/' + m.id),
      b('Excluir', 'link', async () => { if (confirm(estado.online ? `Apagar "${m.titulo}" deste navegador? Não dá para desfazer.` : `Tirar "${m.titulo}" do catálogo? Ela vai para a pasta biblioteca/_lixeira.`)) { try { await api('musicas/' + m.id, 'DELETE'); fila = fila.filter(x => x.id !== m.id); desenharFila(); verCatalogo(); } catch (e) { alert(e.message); } } })));
  }));
}
function desenharFila() { $('fila').hidden = !fila.length; $('fila-nomes').textContent = fila.map(m => m.titulo).join(', '); }
let vezBusca = 0, esperaBusca;
async function buscarGeral() {
  const q = $('campo-busca').value.trim(), vez = ++vezBusca;
  let r; try { r = await api('catalogo?q=' + encodeURIComponent(q)); } catch (e) { $('geral').hidden = false; $('geral-nota').textContent = e.message; return; }
  if (vez !== vezBusca) return;
  $('geral').hidden = !r.total && !q;
  const n = r.total.toLocaleString('pt-BR');
  $('geral-nota').textContent = !q ? `${n} músicas para procurar. Digite acima para encontrar a sua.` : !r.total ? 'Não encontrei. Você pode adicionar mesmo assim, em "Adicionar música".' : r.total > r.itens.length ? `${n} encontradas. Mostrando as primeiras ${r.itens.length}.` : r.total === 1 ? '1 encontrada' : `${n} encontradas`;
  $('geral-lista').replaceChildren(...r.itens.map(([t, a, cod, ini, idioma]) => {
    const nome = el('div', { className: 'nome' }, el('b', { textContent: t }), el('span', { textContent: a }));
    if (ini) nome.append(el('i', { textContent: ini + '...' }));
    return el('li', {}, el('span', { className: 'cod', textContent: cod || '' }), nome, el('div', { className: 'acoes' },
      el('button', { className: 'botao', textContent: 'Adicionar', onclick: () => { doCatalogo = { t, a, idioma }; location.hash = 'nova'; } })));
  }));
}
let doCatalogo = null;
$('campo-busca').oninput = () => { desenhar(); clearTimeout(esperaBusca); esperaBusca = setTimeout(buscarGeral, estado.online ? 500 : 180); };
$('fila-limpar').onclick = () => { fila = []; desenharFila(); };
$('busca').onsubmit = e => { e.preventDefault(); const l = filtradas(); if ($('campo-busca').value.trim() && l.length === 1) pronta(l[0]) ? abrirPalco(l[0]) : location.hash = 'sinc/' + l[0].id; };

/* ---------- Adicionar e editar ---------- */
let editando = null, durArquivo = 0;
const EXTS = ['mp3', 'wav', 'm4a', 'ogg', 'opus', 'flac', 'aac', 'mp4', 'webm', 'mov'];
const idYT = u => u.trim().match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})/)?.[1] || (/^[\w-]{11}$/.test(u.trim()) ? u.trim() : null);
async function verForm(id) {
  $('form').reset(); $('achados').replaceChildren(); $('form-erro').textContent = ''; durArquivo = 0; editando = null; letraBuscada = null;
  $('arquivo-nome').textContent = 'Escolha ou arraste um arquivo de áudio ou vídeo';
  if (id) {
    editando = (await api('musicas')).find(m => m.id === id);
    if (!editando) return void (location.hash = 'catalogo');
    $('titulo').value = editando.titulo; $('artista').value = editando.artista; $('letra').value = editando.letra;
  }
  if (!id && doCatalogo) {
    $('titulo').value = doCatalogo.t; $('artista').value = doCatalogo.a; if (doCatalogo.idioma) $('idioma').value = doCatalogo.idioma;
    doCatalogo = null; buscarLetra(true);
  }
  linkYT();
  $('campo-fonte').hidden = !!(editando && (editando.fonte.tipo === 'youtube' || editando.fonte.arquivo));
  $('form-titulo').textContent = editando ? 'Editar música' : 'Adicionar música';
  explicarLetra();
}
function explicarLetra() {
  const txt = $('letra').value, lrc = lerLRC(txt), arq = $('arquivo').files[0] || editando?.fonte.arquivo;
  const mesma = editando && pronta(editando) && txt === editando.letra;
  $('tipo-letra').textContent = !txt.trim() ? '' : mesma ? '' : lrc ? 'Esta letra já vem com o tempo. A música fica pronta ao salvar.'
    : arq && estado.modelo ? 'Ao salvar, o Videokê ouve a música e encaixa a letra sozinho.' : 'Com letra sem tempo, você marca o ritmo com a tecla Espaço no próximo passo.';
  $('campo-idioma').hidden = !!lrc || !arq || !!mesma || !estado.modelo;
  $('salvar').textContent = lrc || mesma ? 'Salvar' : 'Salvar e sincronizar';
}
const linkYT = () => { const q = `${$('titulo').value} ${$('artista').value}`.trim(); $('abrir-yt').hidden = !q; $('abrir-yt').href = 'https://www.youtube.com/results?' + new URLSearchParams({ search_query: q + ' karaokê' }); };
$('titulo').oninput = $('artista').oninput = linkYT;
/** Com a música escolhida, refaz a busca: agora dá para saber se a gravação é a mesma. */
let letraBuscada = null;
const rebuscar = () => { if (letraBuscada != null && $('letra').value === letraBuscada && $('titulo').value.trim()) buscarLetra(true); };
$('letra').oninput = explicarLetra;
$('youtube').oninput = () => { explicarLetra(); if (idYT($('youtube').value)) rebuscar(); };
$('arquivo').onchange = () => {
  const f = $('arquivo').files[0]; if (!f) return;
  $('arquivo-nome').textContent = f.name; $('youtube').value = '';
  if (!$('titulo').value) {
    const n = f.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/\s*[([](official|oficial|lyric|karaok|clipe|audio|áudio|ao vivo)[^)\]]*[)\]]/gi, '').trim(), k = n.split(/\s+-\s+/);
    if (k.length > 1) { $('artista').value ||= k[0]; $('titulo').value = k.slice(1).join(' - '); } else $('titulo').value = n;
  }
  const v = el('video', { preload: 'metadata', src: URL.createObjectURL(f) });
  v.onloadedmetadata = () => { durArquivo = v.duration; URL.revokeObjectURL(v.src); rebuscar(); };
  linkYT(); explicarLetra();
};
for (const ev of ['dragover', 'dragleave', 'drop']) $('solta').addEventListener(ev, e => { $('solta').classList.toggle('sobre', ev === 'dragover'); });

/** Duração da música escolhida (arquivo ou YouTube); 0 se ainda não dá para saber. */
async function duracaoEscolhida() {
  if ($('arquivo').files[0]) return durArquivo;
  const video = editando?.fonte.tipo === 'youtube' ? editando.fonte.video : idYT($('youtube').value);
  const m = editando?.fonte.arquivo ? editando : video ? { fonte: { tipo: 'youtube', video } } : null;
  if (!m) return 0;
  const cx = el('div', { style: 'position:fixed;left:-9999px;width:320px;height:180px' }); document.body.append(cx);
  const espera = new Promise(r => setTimeout(r, 8000));
  let toc;
  const medir = (async () => { toc = await criarTocador(m, cx, { controles: true }); for (let i = 0; i < 30; i++) { const d = toc.duracao(); if (d) return d; await new Promise(r => setTimeout(r, 200)); } return 0; })();
  try { return await Promise.race([medir, espera]) || 0; } catch { return 0; } finally { toc?.destruir(); cx.remove(); }
}
const soTexto = x => x.plainLyrics || x.syncedLyrics.replace(/\[[^\]]*\]|<\d+:[^>]*>/g, '').split('\n').map(l => l.trim()).join('\n').trim();
$('buscar-letra').onclick = () => buscarLetra(false);
let vezLetra = 0;
async function buscarLetra(usar) {
  const vez = ++vezLetra;
  const t = $('titulo').value.trim(), a = $('artista').value.trim(), cx = $('achados');
  if (!t) { cx.replaceChildren(el('p', { className: 'nota', textContent: 'Preencha o nome da música para buscar.' })); return $('titulo').focus(); }
  $('buscar-letra').disabled = true; cx.replaceChildren(el('p', { className: 'nota', textContent: 'Buscando no LRCLIB...' }));
  try {
    const lrclib = async p => { const r = await fetch('https://lrclib.net/api/search?' + new URLSearchParams(p)); if (!r.ok) throw 0; return r.json(); };
    const procurar = async () => { const l = a ? await lrclib({ track_name: t, artist_name: a }) : []; return l.length ? l : lrclib({ q: `${t} ${a}`.trim() }); };
    const [lista, dur] = await Promise.all([procurar(), duracaoEscolhida()]);
    if (vez !== vezLetra) return;
    // O tempo pronto só vale para a mesma gravação. Nas outras versões, vem só o texto.
    const vistos = new Set();
    const achou = lista.filter(x => x.syncedLyrics || x.plainLyrics)
      .map(x => ({ x, dif: dur ? Math.abs(x.duration - dur) : 1e9 })).map(o => ({ ...o, certa: !!o.x.syncedLyrics && o.dif <= 2 }))
      .sort((p, q) => q.certa - p.certa || p.dif - q.dif)
      .filter(({ x, certa }) => { const k = certa + norm(x.trackName + x.artistName); return !vistos.has(k) && vistos.add(k); }).slice(0, 8);
    if (!achou.length) return cx.replaceChildren(el('p', { className: 'nota', textContent: 'Nada encontrado. Confira o nome e o artista, ou cole a letra abaixo.' }));
    const por = ({ x, certa }) => { $('letra').value = certa ? x.syncedLyrics : soTexto(x); letraBuscada = $('letra').value; explicarLetra(); };
    // só preenche sozinho se for mesmo esta música
    const simples = s => norm(s).replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    const mesma = ({ x }) => simples(x.trackName) === simples(t) && (!a || simples(a).split(' ').some(p => p.length > 2 && simples(x.artistName).split(' ').includes(p)));
    const auto = usar && (!$('letra').value.trim() || $('letra').value === letraBuscada) && achou.find(mesma);
    if (auto) por(auto);
    cx.replaceChildren(el('p', { className: 'nota', textContent: achou[0].certa ? 'Achei a mesma gravação da sua música, com o tempo pronto.'
      : dur ? 'Nenhuma versão tem a duração da sua música, então vem só a letra. O ritmo é feito com a sua gravação.' : 'Vem só a letra. Para receber também o tempo, escolha a música antes de buscar.' }),
    ...achou.map(({ x, certa }) => el('button', { type: 'button', onclick: () => { por({ x, certa }); cx.replaceChildren(); } },
      el('span', { textContent: `${x.trackName} · ${x.artistName}` }),
      el('span', { className: certa ? 'igual' : '', textContent: certa ? `${rel(x.duration)} · letra com tempo` : 'só a letra' }))));
  } catch { if (vez === vezLetra) cx.replaceChildren(el('p', { className: 'nota', textContent: 'A busca não respondeu. Tente de novo ou cole a letra abaixo.' })); }
  finally { if (vez === vezLetra) $('buscar-letra').disabled = false; }
}

$('form').onsubmit = async e => {
  e.preventDefault();
  const erro = x => $('form-erro').textContent = x; erro('');
  const f = $('arquivo').files[0], link = $('youtube').value.trim(), video = idYT(link), letra = $('letra').value;
  const precisa = !$('campo-fonte').hidden, ext = f?.name.split('.').pop().toLowerCase();
  if (precisa && !f && !link) return erro('Escolha o arquivo da música ou cole um link do YouTube.');
  if (precisa && !f && !video) return erro('Este link do YouTube não parece correto.');
  if (precisa && f && !EXTS.includes(ext)) return erro('Este formato não é aceito. Use MP3, WAV, M4A, OGG, FLAC, MP4 ou WebM.');
  const lrc = lerLRC(letra);
  if (!lrc && !linhasTexto(letra).length) return erro('Cole a letra da música.');
  const d = { titulo: $('titulo').value, artista: $('artista').value, letra };
  const mudou = !editando || letra !== editando.letra;
  if (mudou) Object.assign(d, lrc ? { ...lrc, metodo: 'lrc', confianca: null, ajuste: 0 } : { linhas: [], sinc: '', metodo: '', confianca: null, ajuste: 0 });
  if (precisa) d.fonte = f ? { tipo: 'arquivo' } : { tipo: 'youtube', video };
  $('salvar').disabled = true; $('salvar').textContent = 'Salvando...';
  try {
    let m = editando ? await api('musicas/' + editando.id, 'PUT', d) : await api('musicas', 'POST', d);
    editando = m; // se o envio falhar, tentar de novo não duplica a música
    if (precisa && f) m = await api(`musicas/${m.id}/midia?ext=${ext}&video=${+(f.type.startsWith('video/') || ['mp4', 'mov'].includes(ext))}`, 'PUT', f);
    if (pronta(m)) location.hash = 'catalogo';
    else {
      if (m.fonte.tipo === 'arquivo' && estado.modelo) await api(`musicas/${m.id}/alinhar`, 'POST', { idioma: $('idioma').value });
      location.hash = 'sinc/' + m.id;
    }
  } catch (x) { erro(x.message); }
  finally { $('salvar').disabled = false; explicarLetra(); }
};

/* ---------- Sincronizar ---------- */
let S = null; // { m, linhas, cursor, pal, toc }
async function verSinc(id) {
  const m = (await api('musicas')).find(x => x.id === id);
  if (!m) return void (location.hash = 'catalogo');
  const minha = S = { m, linhas: [], cursor: 0, pal: 0, toc: null };
  $('sinc-titulo').textContent = m.titulo; $('sinc-erro').textContent = ''; $('analise').hidden = true;
  $('sinc-ia').hidden = m.fonte.tipo !== 'arquivo' || !estado.modelo;
  carregarLinhas(); acompanhar(minha);
  try {
    const toc = await criarTocador(m, $('sinc-midia'), { controles: true, erro: x => $('sinc-erro').textContent = x.message });
    if (S !== minha) return toc.destruir();
    S.toc = toc; quadroSinc();
  } catch (x) { if (S === minha) $('sinc-erro').textContent = x.message; }
}
function carregarLinhas() {
  const m = S.m;
  S.linhas = pronta(m) ? structuredClone(m.linhas).map(l => ({ ...l, t: l.t + m.ajuste, fim: l.fim + m.ajuste, p: l.p.map(p => ({ ...p, t: p.t + m.ajuste, f: p.f + m.ajuste })) }))
    : linhasTexto(m.letra).map(l => ({ t: null, fim: null, p: palavras(l).map(w => ({ w, t: null, f: null })) }));
  S.cursor = 0; S.pal = 0;
  const d = S.linhas.filter(l => l.duvida).length;
  $('sinc-aviso').textContent = m.metodo === 'ia' ? `${Math.round(m.confianca * 100)}% das palavras foram reconhecidas na música. ` + (d ? `Confira as ${d} frases com o tempo em vermelho: clique na frase e marque de novo.` : m.confianca < .6 ? 'Ouça e confira o ritmo antes de cantar.' : 'Toque para conferir ou vá direto cantar.')
    : pronta(m) ? 'Clique em uma frase para ouvir dali. Marque de novo ou use − e + para acertar.' : 'Toque a música e marque cada frase no momento em que ela é cantada.';
  desenharLinhas();
}
async function acompanhar(minha) {
  for (;;) {
    let t; try { t = await api(`musicas/${minha.m.id}/alinhar`); } catch (x) { if (S === minha) $('sinc-erro').textContent = x.message; return; }
    if (S !== minha) return;
    const ativo = ['fila', 'ouvindo'].includes(t.estado);
    $('analise').hidden = !ativo; $('sinc-ia').disabled = ativo;
    if (ativo) {
      minha.analisou = true;
      $('analise-barra').value = t.progresso;
      $('analise-texto').textContent = t.estado === 'fila' ? 'Esperando outra música terminar...' : t.progresso ? `Ouvindo a música: ${Math.round(t.progresso * 100)}%` : 'Preparando para ouvir a música...';
      await new Promise(r => setTimeout(r, 1000)); continue;
    }
    if (minha.analisou && t.estado === 'pronto') { minha.m = (await api('musicas')).find(x => x.id === minha.m.id); if (S === minha) carregarLinhas(); }
    if (minha.analisou && t.estado === 'erro') $('sinc-erro').textContent = `Não deu para sincronizar sozinho: ${t.erro}`;
    return;
  }
}
function desenharLinhas() {
  $('sinc-linhas').replaceChildren(...S.linhas.map((l, i) => {
    const mover = d => () => { if (l.t == null) return; d = Math.max(d, -l.t); l.t += d; l.fim += d; l.p.forEach(p => { p.t += d; p.f += d; }); l.duvida = false; atualizarLinha(i); };
    return el('li', {}, el('time'), el('button', { className: 'ir', onclick: () => { cursorEm(i); S.toc?.ir(Math.max(0, (l.t ?? S.linhas[i - 1]?.t ?? 0) - 2)); } }, ...l.p.flatMap(p => [el('span', { textContent: p.w }), ' '])),
      el('span', { className: 'fino' }, el('button', { textContent: '−', title: '0,1 s antes', onclick: mover(-.1) }), el('button', { textContent: '+', title: '0,1 s depois', onclick: mover(.1) })));
  }));
  S.linhas.forEach((_, i) => atualizarLinha(i)); cursorEm(0);
}
function atualizarLinha(i) {
  const l = S.linhas[i], li = $('sinc-linhas').children[i]; if (!li) return;
  li.querySelector('time').textContent = l.t == null ? '--' : reld(l.t);
  li.classList.toggle('duvida', !!l.duvida); li.classList.toggle('cursor', i === S.cursor);
  [...li.querySelectorAll('.ir span')].forEach((s, k) => s.classList.toggle('feita', i === S.cursor && k < S.pal));
}
const modoPalavra = () => document.querySelector('[name=modo]:checked').value === 'palavra';
function cursorEm(i) {
  const a = S.cursor; S.cursor = i; S.pal = 0; atualizarLinha(a); atualizarLinha(i); textoBater();
  const li = $('sinc-linhas').children[i], ol = $('sinc-linhas');
  if (li) ol.scrollTop = li.offsetTop - ol.offsetTop - ol.clientHeight / 3;
}
function textoBater() {
  const l = S.linhas[S.cursor];
  $('bater-texto').textContent = !l ? 'Todas as frases marcadas' : modoPalavra() ? l.p[S.pal].w : l.p.map(p => p.w).join(' ');
  $('modo-ajuda').textContent = modoPalavra() ? 'Aperte no início de cada palavra.' : 'Aperte quando a frase começa e segure até ela acabar.';
}
document.querySelectorAll('[name=modo]').forEach(r => r.onchange = () => { S.pal = 0; atualizarLinha(S.cursor); textoBater(); r.blur(); });
let presa = null;
function apertar() {
  if (!S?.toc || presa) return;
  if (!S.toc.tocando()) return S.toc.tocar();
  const l = S.linhas[S.cursor], t = S.toc.agora(); if (!l) return;
  $('bater').classList.add('presa'); l.duvida = false;
  const ant = S.linhas[S.cursor - 1];
  if (ant?.t != null && ant.t < t && ant.fim > t) { ant.fim = t; ant.p.forEach(p => { p.t = Math.min(p.t, t); p.f = Math.min(p.f, t); }); }
  if (modoPalavra()) {
    if (S.pal) l.p[S.pal - 1].f = t; else l.t = t;
    l.p[S.pal].t = t; l.p[S.pal].f = l.fim = fimEstimado([l.p[S.pal].w], t);
    // palavras ainda não marcadas seguem logo depois, para a frase nunca ficar sem tempo
    const resto = l.p.slice(S.pal + 1).map(p => p.w);
    if (resto.length) { l.fim = fimEstimado(resto, l.p[S.pal].f); repartir(resto, l.p[S.pal].f, l.fim).forEach((p, k) => l.p[S.pal + 1 + k] = p); }
    presa = { fimPalavra: S.pal === l.p.length - 1 && l, t };
    if (++S.pal >= l.p.length) cursorEm(S.cursor + 1); else { atualizarLinha(S.cursor); textoBater(); }
  } else {
    marcarFrase(l, t, fimEstimado(l.p.map(p => p.w), t)); presa = { frase: l, t }; cursorEm(S.cursor + 1);
  }
}
const marcarFrase = (l, t, fim) => { l.p = repartir(l.p.map(p => p.w), t, fim); l.t = t; l.fim = fim; };
function soltar() {
  if (!presa) return; const { frase, fimPalavra, t } = presa; presa = null; $('bater').classList.remove('presa');
  const ag = S?.toc?.agora() ?? 0; if (ag - t < .4) return; // toque curto: o fim é estimado
  if (frase) marcarFrase(frase, t, ag); else if (fimPalavra) fimPalavra.fim = fimPalavra.p.at(-1).f = ag;
}
$('bater').onpointerdown = e => { e.preventDefault(); $('bater').setPointerCapture(e.pointerId); apertar(); };
$('bater').onpointerup = $('bater').onpointercancel = soltar;
$('sinc-tocar').onclick = () => { S.toc?.tocando() ? S.toc.pausar() : S.toc?.tocar(); $('sinc-tocar').blur(); };
$('sinc-voltar').onclick = () => {
  if (!S.toc) return; const t = Math.max(0, S.toc.agora() - 3); S.toc.ir(t);
  const i = S.linhas.findIndex(l => l.t == null || l.t >= t); cursorEm(i < 0 ? S.linhas.length : i); $('sinc-voltar').blur();
};
$('sinc-ia').onclick = async () => {
  if (pronta(S.m) && !confirm('Refazer a sincronia? Os tempos atuais serão trocados.')) return;
  try { const minha = S; await api(`musicas/${S.m.id}/alinhar`, 'POST', { idioma: $('idioma').value }); $('sinc-erro').textContent = ''; minha.analisou = true; acompanhar(minha); } catch (x) { $('sinc-erro').textContent = x.message; }
};
function conferir() {
  const falta = S.linhas.filter(l => l.t == null).length;
  if (falta) throw new Error(falta === 1 ? 'Falta marcar 1 frase.' : `Faltam marcar ${falta} frases.`);
  const i = S.linhas.findIndex((l, k) => k && l.t < S.linhas[k - 1].t);
  if (i > 0) { cursorEm(i); throw new Error(`A frase "${S.linhas[i].p.map(p => p.w).join(' ')}" está antes da anterior. Marque de novo.`); }
  return { linhas: S.linhas, sinc: S.m.sinc === 'palavra' || modoPalavra() ? 'palavra' : 'linha', ajuste: 0, metodo: S.m.metodo || 'manual' };
}
$('sinc-salvar').onclick = async () => {
  try { const m = await api('musicas/' + S.m.id, 'PUT', conferir()); await abrirPalco(m); } catch (x) { $('sinc-erro').textContent = x.message; }
};
$('sinc-lrc').onclick = () => {
  try { const m = { ...S.m, ...conferir() }, a = el('a', { href: URL.createObjectURL(new Blob([gerarLRC(m)], { type: 'text/plain' })), download: `${m.titulo.replace(/[\\/:*?"<>|]/g, '')}.lrc` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } catch (x) { $('sinc-erro').textContent = x.message; }
};
let tocandoAntes = -1;
function quadroSinc() {
  const minha = S; if (!minha?.toc) return;
  const t = minha.toc.agora(); $('sinc-tempo').textContent = reld(t);
  $('sinc-tocar').textContent = minha.toc.tocando() ? 'Pausar' : 'Tocar';
  const i = minha.linhas.findLastIndex(l => l.t != null && l.t <= t);
  if (i !== tocandoAntes) { $('sinc-linhas').children[tocandoAntes]?.classList.remove('tocando'); $('sinc-linhas').children[i]?.classList.add('tocando'); tocandoAntes = i; }
  requestAnimationFrame(() => S === minha && quadroSinc());
}
function fecharSinc() { S?.toc?.destruir(); S = null; presa = null; $('sinc-midia').replaceChildren(); }

/* ---------- Palco ---------- */
let P = null, quieto, trava;
async function abrirPalco(m) {
  const palco = $('palco');
  fecharPalco(false); fecharSinc();
  fila = fila.filter((x, i) => !(x.id === m.id && i === 0)); desenharFila();
  const minha = P = { m, toc: null, foco: -1, ajuste: m.ajuste || 0, voz: false };
  palco.hidden = false; document.body.style.overflow = 'hidden';
  palco.classList.toggle('yt', m.fonte.tipo === 'youtube');
  $('ab-titulo').textContent = m.titulo; $('ab-artista').textContent = m.artista; $('abertura').classList.remove('fora');
  $('palco-erro').textContent = ''; $('iniciar').hidden = true; $('p-voz').hidden = m.fonte.tipo === 'youtube'; $('p-voz').ariaPressed = 'false';
  $('p-prox').hidden = !fila.length; $('contagem').className = '';
  $('rolo').replaceChildren(...m.linhas.map(l => el('div', { className: 'verso' }, ...l.p.flatMap(p => [el('span', { textContent: p.w }), ' ']))));
  minha.versos = [...$('rolo').children].map(v => ({ v, s: [...v.querySelectorAll('span')] }));
  focar(0); mostrarAjuste(); mexeu();
  if (!document.fullscreenElement) entrarCheia();
  navigator.wakeLock?.request('screen').then(w => P === minha ? trava = w : w.release()).catch(() => {});
  const erro = x => { if (P === minha) $('palco-erro').textContent = x.message; };
  try {
    const toc = await criarTocador(m, $('palco-midia'), { fim: () => P === minha && acabou(), erro });
    if (P !== minha) return toc.destruir();
    minha.toc = toc; quadro();
    try { await toc.tocar(); } catch (x) { if (x.name === 'NotAllowedError' && P === minha) $('iniciar').hidden = false; }
    if (m.fonte.tipo === 'youtube') {
      const parado = () => P === minha && !toc.tocando() && toc.agora() < .1;
      setTimeout(() => parado() && toc.tocar(), 1000);
      setTimeout(() => parado() && ($('iniciar').hidden = false), 2500);
    }
  } catch (x) { erro(x); }
}
function acabou() { fila.length ? abrirPalco(fila[0]) : fecharPalco(); }
function fecharPalco(sair = true) {
  if (!P) return;
  const m = P.m; P.toc?.destruir(); P = null; clearTimeout(quieto); trava?.release().catch(() => {}); trava = null; $('palco-midia').replaceChildren();
  if (!sair) return;
  $('palco').hidden = true; document.body.style.overflow = '';
  if (document.fullscreenElement) document.exitFullscreen();
  if (location.hash === '#catalogo') rota(); else location.hash = 'catalogo';
}
function focar(i) {
  if (P.foco === i) return; P.foco = i;
  P.versos.forEach(({ v }, k) => v.className = 'verso' + (k === i ? ' atual' : k < i ? ' passada' : ''));
  rolar();
}
function rolar() {
  const v = P?.versos[P.foco]?.v; if (!v) return;
  const alvo = $('janela').clientHeight * (P.m.fonte.tipo === 'youtube' ? .3 : .42);
  $('contagem').style.top = `${$('janela').offsetTop + Math.max(4, alvo - v.offsetHeight / 2 - $('contagem').offsetHeight - 14)}px`;
  $('rolo').style.transform = `translateY(${alvo - v.offsetTop - v.offsetHeight / 2}px)`;
}
new ResizeObserver(rolar).observe($('janela')); document.fonts.addEventListener('loadingdone', rolar);
function pintar(i, t) {
  const L = P.m.linhas[i], { s } = P.versos[i];
  L.p.forEach((p, k) => { const x = t >= p.f ? 100 : t <= p.t ? 0 : (t - p.t) / (p.f - p.t) * 100; if (s[k].x !== x) { s[k].x = x; s[k].style.setProperty('--p', x.toFixed(1) + '%'); } });
}
function quadro() {
  const minha = P; if (!minha?.toc) return;
  const bruto = minha.toc.agora(), t = bruto - minha.ajuste, ls = minha.m.linhas;
  let i = Math.max(0, ls.findLastIndex(l => l.t <= t));
  if (t > ls[i].fim + .25 && i < ls.length - 1) i++; // acabou a frase: já mostra a próxima
  for (let k = 0; k < ls.length; k++) pintar(k, t);
  focar(i);
  const falta = ls[i].t - t, pausa = ls[i].t - (i ? ls[i - 1].fim : 0);
  const contar = falta > 0 && falta <= 3 && pausa > 4;
  $('contagem').classList.toggle('on', contar); $('palco').classList.toggle('contando', contar);
  if (contar) [...$('contagem').children].forEach((b, k) => b.classList.toggle('apagada', k >= Math.ceil(falta)));
  $('abertura').classList.toggle('fora', t > ls[0].t - 3 || t > 8);
  const d = minha.toc.duracao(), toca = minha.toc.tocando();
  if (toca) $('iniciar').hidden = true;
  if (!minha.arrasta) $('posicao').value = d ? bruto / d * 1000 : 0;
  $('p-tempo').textContent = `${rel(bruto)} / ${rel(d)}`; $('p-tocar').textContent = toca ? 'Pausar' : 'Tocar';
  requestAnimationFrame(() => P === minha && quadro());
}
function mexeu() { $('palco').classList.remove('quieto'); clearTimeout(quieto); quieto = setTimeout(() => P?.toc?.tocando() && !$('controles').matches(':focus-within:has(:focus-visible)') && $('palco').classList.add('quieto'), 2500); }
$('palco').onpointermove = $('palco').onpointerdown = mexeu;
const alternar = () => { P.toc?.tocando() ? P.toc.pausar() : P.toc?.tocar(); mexeu(); };
const mostrarAjuste = () => $('p-ajuste').textContent = `Letra ${P.ajuste > 0 ? '+' : ''}${P.ajuste.toFixed(1).replace('.', ',')} s`;
let gravaAjuste;
function ajustar(d) {
  P.ajuste = Math.round((P.ajuste + d) * 10) / 10; P.m.ajuste = P.ajuste; mostrarAjuste(); mexeu();
  const { id } = P.m, ajuste = P.ajuste; clearTimeout(gravaAjuste);
  gravaAjuste = setTimeout(() => api('musicas/' + id, 'PUT', { ajuste }).catch(x => $('palco-erro').textContent = x.message), 500);
}
async function entrarCheia() {
  try { await $('palco').requestFullscreen(); }
  catch { $('ab-artista').textContent = [P?.m.artista, 'Aperte F11 para tela cheia'].filter(Boolean).join(' · '); }
}
const cheia = () => document.fullscreenElement ? document.exitFullscreen() : entrarCheia();
document.onfullscreenchange = () => { $('p-cheia').textContent = document.fullscreenElement ? 'Sair da tela cheia' : 'Tela cheia'; rolar(); };
$('iniciar').onclick = $('p-tocar').onclick = alternar; $('p-inicio').onclick = () => P.toc?.ir(0); $('p-prox').onclick = acabou; $('p-sair').onclick = () => fecharPalco();
$('p-menos').onclick = () => ajustar(-.1); $('p-mais').onclick = () => ajustar(.1); $('p-cheia').onclick = cheia;
$('p-voz').onclick = () => { if (!P.toc) return; P.voz = !P.voz; P.toc.voz(P.voz); $('p-voz').ariaPressed = String(P.voz); };
$('posicao').oninput = () => { if (P?.toc) { P.arrasta = true; P.toc.ir($('posicao').value / 1000 * P.toc.duracao()); } };
$('posicao').onchange = () => { P.arrasta = false; $('posicao').blur(); };

/* ---------- Teclado e navegação ---------- */
addEventListener('keydown', e => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  if (P) {
    const f = { ' ': alternar, ArrowLeft: () => P.toc?.ir(Math.max(0, P.toc.agora() - 5)), ArrowRight: () => P.toc?.ir(P.toc.agora() + 5), '-': () => ajustar(-.1), '+': () => ajustar(.1), '=': () => ajustar(.1), f: cheia, F: cheia, Escape: () => fecharPalco() }[e.key];
    if (!f || (e.key === ' ' && e.target.matches?.('button:focus-visible'))) return;
    e.preventDefault(); if (!(e.repeat && e.key === ' ')) f(); mexeu();
  } else if (S && e.key === ' ' && !e.target.matches('input,textarea,select')) { e.preventDefault(); if (!e.repeat) apertar(); }
}, true);
addEventListener('keyup', e => { if (S && e.key === ' ') { e.preventDefault(); soltar(); } }, true);
async function rota() {
  const [tela, id] = (location.hash.slice(1) || 'catalogo').split('/');
  if (P) fecharPalco(false), $('palco').hidden = true, document.body.style.overflow = '';
  fecharSinc();
  const nome = { nova: 'form', editar: 'form', sinc: 'sinc' }[tela] || 'catalogo';
  for (const s of ['catalogo', 'form', 'sinc']) $('tela-' + s).hidden = s !== nome;
  scrollTo(0, 0);
  try { nome === 'form' ? await verForm(id) : nome === 'sinc' ? await verSinc(id) : await verCatalogo(); }
  catch (x) { alert(x.message); }
}
addEventListener('hashchange', rota);
// Aberto pelo programa do computador, usa o servidor; em um site, guarda tudo no navegador.
fetch('api/estado').then(r => r.json()).then(d => { if (d.app !== 'videoke') throw 0; estado = d; })
  .catch(() => { estado = { online: true }; $('onde').hidden = false; }).finally(rota);
export { lerLRC, gerarLRC };
