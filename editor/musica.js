// Banco de música del Estudio, lleno desde Openverse (sin clave, USD 0): música con licencia que permite uso comercial y no pide compartir igual
// (CC BY, CC0, dominio público; CC BY-SA no: obligaría a publicar el reel con esa licencia). El Estudio lee la carpeta (`indice.json` + pistas)
// en cada edición y elige la pista del clima pedido; acá solo se mantiene llena: POR_CLIMA pistas por clima, de autores distintos.
// Cada pista guarda su licencia («CC BY 4.0 · «Título» de Autor · página»): las CC BY se acreditan solas en el texto de la publicación (creditoMusica).
import fs from 'node:fs/promises';
import path from 'node:path';

export const POR_CLIMA = 60;
const POR_AUTOR = 3, MIN_S = 60, MAX_S = 330, MAX_BYTES = 15 * 1024 * 1024, PAGINAS = 2, TOPE_DESCARGAS = 40 /* por vuelta, repartido entre los climas: si no, el primero se lo lleva todo */;
// consultas cortas en inglés (los títulos y etiquetas de Jamendo están en inglés); casi todas piden instrumental para no tapar la voz
export const CONSULTAS = {
  energico: ['upbeat instrumental', 'energetic instrumental', 'corporate upbeat', 'motivational instrumental', 'rock instrumental', 'electronic upbeat', 'pop instrumental', 'funk instrumental'],
  calido: ['acoustic instrumental', 'piano instrumental', 'warm acoustic', 'calm background', 'ambient instrumental', 'guitar instrumental', 'folk instrumental', 'inspiring piano'],
};
const BPM = { energico: 120, calido: 90 }; // el Estudio mide el pulso de verdad al mezclar; el índice solo pide un número
const GENEROS_FUERA = /rap|hip ?hop|spoken|speech|podcast|singer|vocal|a ?capella|comedy|christmas|children/i;
const NOMBRE_LICENCIA = { by: 'CC BY', cc0: 'CC0', pdm: 'Dominio público' };

// título y autor van al texto de la publicación: sin enlaces, menciones, hashtags, saltos de línea ni comillas que rompan el crédito
export const limpio = (t) => String(t || '').replace(/https?:\/\/\S+|www\.\S+/gi, '').replace(/[@#«»\n\r\t<>]/g, ' ').replace(/\s+·\s+/g, ' - ')
  .replace(/[^\p{L}\p{N} .,'’&()!?:+-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
// Una consulta a Openverse: candidatas ya filtradas (música, duración, licencia, mp3 por https).
export async function buscarMusica(consulta, { fetchFn = fetch, pagina = 1 } = {}) {
  const u = new URL('https://api.openverse.org/v1/audio/');
  for (const [k, v] of Object.entries({ q: consulta, license: 'by,cc0,pdm', category: 'music', page_size: '20', page: String(pagina), mature: 'false' })) u.searchParams.set(k, v);
  const r = await fetchFn(u, { headers: { 'User-Agent': 'acm-editor/1.0' }, signal: AbortSignal.timeout(20000) });
  if (r.status === 429) throw Object.assign(new Error('Openverse respondió 429 (límite anónimo)'), { limite: true });
  if (!r.ok) throw new Error(`Openverse respondió ${r.status}`);
  const d = await r.json();
  return (d.results || []).filter((x) => NOMBRE_LICENCIA[x.license] && /^https:\/\//.test(x.url || '') && /^mp3/.test(x.filetype || 'mp3')
    && x.duration >= MIN_S * 1000 && x.duration <= MAX_S * 1000 && !GENEROS_FUERA.test([...(x.genres || []), x.title || ''].join(' ')))
    .map((x) => ({ id: String(x.id), titulo: limpio(x.title) || 'Sin título', autor: limpio(x.creator) || 'Autor desconocido', url: x.url,
      pagina: x.foreign_landing_url || '', licencia: `${NOMBRE_LICENCIA[x.license]}${x.license === 'pdm' ? '' : ` ${x.license_version || ''}`.trimEnd()}` }));
}

export const archivoDe = (id) => `ov-${String(id).replace(/[^a-f0-9]/gi, '').slice(0, 16)}.mp3`;
const textoLicencia = (c) => `${c.licencia} · «${c.titulo.slice(0, 80)}» de ${c.autor.slice(0, 60)} · ${c.pagina}`.slice(0, 300);

// Lo que va en el texto de la publicación si la pista lo pide (CC BY); CC0 y dominio público no piden nada.
export function creditoMusica(resultado) {
  const lic = String(resultado?.musica?.licencia || ''), m = lic.match(/^(CC BY [\d.]+) · «(.+?)» de (.+?) · /);
  return m ? `🎵 «${m[2]}» de ${m[3]} (${m[1]})` : '';
}
export function conCredito(caption, resultado) {
  const c = creditoMusica(resultado), t = String(caption || '');
  if (!c || t.includes(c)) return t;
  return `${t.slice(0, 2200 - c.length - 2).trimEnd()}${t ? '\n\n' : ''}${c}`;
}

// un reintento: los servidores de Jamendo a veces tardan en aceptar la conexión
async function bajar(url, destino, fetchFn) {
  try { return await bajarUnaVez(url, destino, fetchFn); } catch (e) { if (!/fetch failed|timeout|aborted/i.test(e.message)) throw e; }
  await new Promise((r) => setTimeout(r, 3000));
  return bajarUnaVez(url, destino, fetchFn);
}
// solo se baja de los servidores de audio que publica Openverse, por https y sin seguir redirecciones a otro lado
export const HOSTS_AUDIO = /^(prod-\d+\.storage\.jamendo\.com|mp3l\.jamendo\.com|cdn\.freesound\.org|freesound\.org|ccmixter\.org|upload\.wikimedia\.org)$/i;
async function bajarUnaVez(url, destino, fetchFn) {
  let u = new URL(url), r;
  for (let salto = 0; ; salto++) {
    if (u.protocol !== 'https:' || !HOSTS_AUDIO.test(u.hostname)) throw new Error(`host no permitido (${u.hostname})`);
    r = await fetchFn(u, { headers: { 'User-Agent': 'acm-editor/1.0' }, redirect: 'manual', signal: AbortSignal.timeout(90000) });
    if (r.status < 300 || r.status >= 400) break;
    if (salto >= 3 || !r.headers.get('location')) throw new Error('demasiadas redirecciones');
    u = new URL(r.headers.get('location'), u);
  }
  if (!r.ok) throw new Error(`respondió ${r.status}`);
  if (Number(r.headers.get('content-length') || 0) > MAX_BYTES) throw new Error('muy grande');
  // se lee de a pedazos y se corta apenas pasa el tope (no se confía en content-length)
  const partes = []; let n = 0;
  for await (const p of r.body) { n += p.length; if (n > MAX_BYTES) { await r.body.cancel?.().catch(() => {}); throw new Error('muy grande'); } partes.push(p); }
  const b = Buffer.concat(partes);
  if (b.length < 100 * 1024) throw new Error(`tamaño raro (${b.length} bytes)`);
  // mp3: etiqueta ID3 o sincronismo de cuadro; una página de error no pasa
  if (!(b.subarray(0, 3).toString() === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0))) throw new Error('no es un mp3');
  await fs.writeFile(`${destino}.tmp`, b);
  await fs.rename(`${destino}.tmp`, destino);
}

// Completa el banco hasta POR_CLIMA pistas por clima. Devuelve { agregadas, por_clima, errores }.
export async function llenarBancoMusica({ dir, fetchFn = fetch, porClima = POR_CLIMA, log = () => {} } = {}) {
  await fs.mkdir(dir, { recursive: true });
  const indicePath = path.join(dir, 'indice.json');
  let indice = [];
  try { indice = JSON.parse(await fs.readFile(indicePath, 'utf8')); if (!Array.isArray(indice)) indice = []; } catch { indice = []; }
  const guardar = async () => { await fs.writeFile(`${indicePath}.tmp`, JSON.stringify(indice, null, 1)); await fs.rename(`${indicePath}.tmp`, indicePath); };
  const tiene = new Set(indice.map((p) => p.archivo)), errores = [];
  let agregadas = 0;
  const topeClima = Math.ceil(TOPE_DESCARGAS / Object.keys(CONSULTAS).length);
  for (const clima of Object.keys(CONSULTAS)) {
    const autores = new Map();
    let deEste = 0;
    for (const p of indice.filter((x) => x.clima === clima)) { const a = (String(p.licencia).match(/» de (.+?) · /) || [])[1] || ''; autores.set(a, (autores.get(a) || 0) + 1); }
    const falta = () => porClima - indice.filter((x) => x.clima === clima).length;
    buscar: for (const consulta of CONSULTAS[clima]) {
      for (let pagina = 1; pagina <= PAGINAS; pagina++) {
        if (falta() <= 0 || deEste >= topeClima) break buscar;
        let cand;
        try { cand = await buscarMusica(consulta, { fetchFn, pagina }); } catch (e) { errores.push(`«${consulta}»: ${e.message}`); if (e.limite) break buscar; break; }
        for (const c of cand) {
          if (falta() <= 0 || deEste >= topeClima) break buscar;
          const archivo = archivoDe(c.id);
          if (tiene.has(archivo) || (autores.get(c.autor) || 0) >= POR_AUTOR) continue;
          try { await bajar(c.url, path.join(dir, archivo), fetchFn); } catch (e) { errores.push(`${c.titulo}: ${e.message}`); continue; }
          indice.push({ archivo, clima, bpm: BPM[clima], licencia: textoLicencia(c) });
          tiene.add(archivo); autores.set(c.autor, (autores.get(c.autor) || 0) + 1); agregadas++; deEste++;
          await guardar(); // de a una: si se corta, lo bajado ya cuenta
          log(`[musica] ${clima}: «${c.titulo}» de ${c.autor} (${c.licencia})`);
        }
      }
    }
  }
  const por_clima = Object.fromEntries(Object.keys(CONSULTAS).map((k) => [k, indice.filter((x) => x.clima === k).length]));
  return { agregadas, por_clima, errores };
}
