/** Faz o papel do servidor quando o Videokê está online: guarda tudo no navegador da pessoa (IndexedDB). */
const DEMO = 'biblioteca/demo0001/';
let bd;
const abrir = () => bd ??= new Promise((ok, falha) => {
  const r = indexedDB.open('videoke', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('musicas', { keyPath: 'id' }); r.result.createObjectStore('midias'); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { bd = null; falha(new Error('Este navegador não deixou guardar as músicas. Saia do modo anônimo e tente de novo.')); };
});
async function no(loja, modo, f) {
  const b = await abrir();
  return new Promise((ok, falha) => {
    const t = b.transaction(loja, modo), r = f(t.objectStore(loja));
    t.oncomplete = () => ok(r.result);
    t.onabort = t.onerror = () => falha(new Error(t.error?.name === 'QuotaExceededError' ? 'Não há espaço no navegador para esta música.' : 'Não foi possível guardar a música.'));
  });
}
const gravar = async m => { await no('musicas', 'readwrite', s => s.put(m)); return m; };

let demo;
async function listar() {
  const l = await no('musicas', 'readonly', s => s.getAll());
  if (!l.some(m => m.id === 'demo0001')) {
    demo ??= await fetch(DEMO + 'musica.json').then(r => r.ok ? r.json() : null).catch(() => null);
    if (demo) l.push(structuredClone(demo));
  }
  return l.filter(m => !m.apagada).sort((a, b) => a.codigo - b.codigo);
}

/** Endereço da mídia; o segundo item libera a memória depois do uso. */
export async function midia(m) {
  const blob = await no('midias', 'readonly', s => s.get(m.id));
  if (blob) { const u = URL.createObjectURL(blob); return [u, () => URL.revokeObjectURL(u)]; }
  if (m.id === 'demo0001') return [DEMO + m.fonte.arquivo, () => {}];
  throw new Error('O arquivo desta música não está mais neste navegador.');
}

async function buscar(q) {
  if (q.length < 2) return { total: 0, itens: [] };
  let r;
  try { r = await fetch('https://lrclib.net/api/search?' + new URLSearchParams({ q })); } catch { /* sem conexão */ }
  if (!r?.ok) throw new Error('A busca não respondeu. Tente de novo.');
  const vistos = new Set(), itens = [];
  for (const x of await r.json()) {
    const k = `${x.trackName}|${x.artistName}`.toLowerCase();
    if (!vistos.has(k) && (x.plainLyrics || x.syncedLyrics)) { vistos.add(k); itens.push([x.trackName, x.artistName, 0, '', '']); }
  }
  return { total: itens.length, itens };
}

export async function api(caminho, metodo = 'GET', corpo) {
  const [rota, busca] = caminho.split('?'), q = new URLSearchParams(busca), [, id, acao] = rota.split('/');
  if (rota === 'catalogo') return buscar(q.get('q').trim());
  const todas = await listar();
  if (!id) {
    if (metodo === 'GET') return todas;
    navigator.storage?.persist?.().catch(() => {});
    const usados = await no('musicas', 'readonly', s => s.getAll());
    return gravar({ artista: '', linhas: [], sinc: '', metodo: '', confianca: null, ajuste: 0, ...corpo, titulo: corpo.titulo.trim(),
      id: crypto.randomUUID().replaceAll('-', '').slice(0, 12), criada: Date.now() / 1000, codigo: Math.max(1001, ...usados.map(m => m.codigo || 0)) + 1 });
  }
  const m = todas.find(x => x.id === id);
  if (!m) throw new Error('Música não encontrada');
  if (acao === 'alinhar') return { estado: 'nenhuma' };
  if (acao === 'midia') {
    await no('midias', 'readwrite', s => s.put(corpo, id));
    return gravar({ ...m, fonte: { tipo: 'arquivo', arquivo: 'midia.' + q.get('ext'), video: q.get('video') === '1' } });
  }
  if (metodo === 'PUT') { const { fonte, ...resto } = corpo; return gravar({ ...m, ...resto, fonte: m.fonte.arquivo || !fonte ? m.fonte : fonte }); }
  if (metodo === 'DELETE') {
    await no('midias', 'readwrite', s => s.delete(id));
    if (id === 'demo0001') await gravar({ id, codigo: 1001, apagada: true }); else await no('musicas', 'readwrite', s => s.delete(id));
    return { ok: true };
  }
  throw new Error('Não encontrado');
}
