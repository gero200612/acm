// Portadas estilo Chango: por cada momento, el fondo de las 3 versiones.
//   1. Claude decide qué mostrar atrás (un lugar o una escena del territorio) y qué buscar.
//   2. Se buscan fotos en Wikimedia Commons (y en Brave Images si hay BRAVE_API_KEY); primero las del banco del proyecto que gustaron.
//   3. Claude con visión elige 3 usables TAL CUAL como fondo vertical (y dice si son de día o de noche).
//   4. El fondo ES la foto real (se baja, se guarda en el banco de fondos y se sirve desde el editor). El Estudio la recorta a 9:16, la desenfoca y le pone el tinte de portada_luz.
//   Con PORTADA_FONDO_IA=1 (apagado por defecto) el camino viejo: fal redibuja la foto como escena 9:16 según portada_luz / portada_plano.
//   Una ESCENA sin ninguna foto usable se genera con IA de texto a imagen (PORTADA_IA_ESCENAS=0 lo apaga); un LUGAR concreto sin fotos, también, pero como escena genérica de ese tipo (sin cartel ni edificio reconocible: no se inventa el lugar).
// Todo lo que falla acá deja a la versión sin `portada.chango` (sale la portada de hoy) y se registra el motivo: la portada nunca frena una edición.
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import { MODELOS } from './claude.js';

export const MODELO_FAL = 'bytedance/seedream/v5.5/edit';
export const MODELO_FAL_ESCENA = 'bytedance/seedream/v5.5/text-to-image'; // texto a imagen (USD 0,03): fondo de una ESCENA sin fotos usables
const UA = 'ACM-Editor/1.0 (portadas; contacto por el proyecto)';
const MAX_CANDIDATAS = 12, MAX_REFS_BANCO = 4, MAX_OPENVERSE = 4 /* pedidos por momento */, MAX_OPENVERSE_EN_LISTA = 6, MAX_SEARXNG = 3 /* pedidos por momento */, MIN_USABLES = 3, MAX_BYTES = 5 * 1024 * 1024;

// portada_luz es un tinte: calido | neutro | frio | noche (noche solo si la foto ya es de noche). En el camino de IA, además, la luz del fondo generado.
const LUZ = {
  calido: 'warm golden hour light, cinematic',
  neutro: 'bright clear daylight, blue sky, natural colors',
  frio: 'blue hour dusk, deep blue sky with the first warm lights glowing',
  noche: 'night scene lit by warm street and building lights, dark blue sky',
};
const DIURNAS = ['calido', 'neutro', 'frio'];
export const MIN_LADO_CORTO = 900; // px: al recortar a 9:16 la foto se estira a pantalla de celular
const PLANO = {
  lejos: 'Wide shot: show the whole place with some of its surroundings.',
  medio: 'Medium shot: the main part of the place fills the frame.',
  cerca: 'Close-up on one characteristic detail of the place.',
};

export const normLugar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
// el rótulo («707») identifica el lugar aunque la frase sea otra: mismo rótulo guardado, o (fondos viejos sin rótulo) el rótulo como palabra del lugar
const mismoRotulo = (f, rotulo) => { const r = normLugar(rotulo); return r.length > 0 && (normLugar(f.rotulo) === r || new RegExp(`(^|[^a-z0-9])${r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(normLugar(f.lugar))); };
const mismoLugar = (a, b) => { a = normLugar(a); b = normLugar(b); return a.length > 0 && b.length > 0 && (a === b || (Math.min(a.length, b.length) >= 4 && (a.includes(b) || b.includes(a)))); };

export const HERRAMIENTA_DECIDIR = {
  name: 'decidir_portada',
  description: 'Qué mostrar de fondo en la portada y qué buscar para encontrar fotos reales.',
  input_schema: {
    type: 'object',
    properties: {
      tipo: { type: 'string', enum: ['lugar', 'escena', 'ninguno'], description: 'lugar: se nombra o es claro un lugar concreto; escena: el tema no es un lugar y se representa con una escena del territorio; ninguno: no se puede mostrar nada sin inventar' },
      lugar: { type: 'string', description: 'Nombre del lugar o de la escena, corto, CON el identificador concreto si lo hay (ej.: «Catedral de San Isidro», «colectivo línea 707 en San Isidro», «patrullero en calle arbolada de Boulogne»)' },
      rotulo: { type: 'string', description: 'Opcional: texto muy corto que identifica la escena y puede verse en un cartel (ej.: «707» para una línea de colectivo); vacío si no hay' },
      escena: { type: 'string', description: 'En inglés, una frase: qué se ve en el fondo' },
      territorio_terminos: { type: 'array', items: { type: 'string' }, description: 'Nombres del territorio del proyecto y sus localidades o barrios, para reconocer si una foto es de ahí (ej.: «San Isidro», «Martínez», «Boulogne»); solo si de verdad los conocés' },
      consultas: { type: 'array', items: { type: 'string' }, description: 'De 2 a 4 búsquedas de fotos, de la más específica a la más general, CORTAS (2 a 4 palabras, ej.: «colectivo 707», «línea 707 San Isidro», y al final una más amplia como «colectivo San Isidro»): conservan el número de línea, nombre propio, calle o club del momento; el buscador exige todas las palabras, una consulta larga no devuelve nada' },
    },
    required: ['tipo', 'lugar', 'escena', 'consultas'],
  },
};
const SYSTEM_DECIDIR = `Sos editor visual de reels de un dirigente político argentino. Para la portada hace falta una foto REAL de fondo: del lugar del que se habla o, si el tema no es un lugar (seguridad, impuestos, tránsito), de una escena del territorio que lo represente. No inventes lugares: si el momento no nombra ni insinúa un lugar y no hay territorio, devolvé tipo «ninguno». Las consultas deben incluir la ciudad o el país para no confundir homónimos (por ejemplo «San Isidro» existe en otros países). Las consultas tienen que ser CORTAS, de 2 a 4 palabras (nombre del lugar + ciudad): Wikimedia y Openverse piden todas las palabras, y una consulta larga no devuelve nada.
CONSERVÁ LO ESPECÍFICO: si el momento nombra un identificador concreto (número de línea de colectivo, nombre propio, calle, club, escuela), tiene que aparecer en «lugar» y en las consultas; nunca lo reemplaces por algo genérico (si hablan de la línea 707, no busques «parada de colectivo»). Las primeras consultas son las específicas («colectivo 707», «línea 707 San Isidro») y la última, una más amplia. Devolvé tipo «lugar» solo si es un sitio físico concreto (edificio, plaza, monumento, esquina); si es un tema o cosa que se representa con una escena (una línea de colectivo, patrulleros, una feria), tipo «escena». Si hay un texto corto que identifica la escena (el «707»), ponelo en «rotulo».`;

export const HERRAMIENTA_ELEGIR = {
  name: 'elegir_fotos_portada',
  description: 'Las fotos elegidas (hasta 3), por número.',
  input_schema: {
    type: 'object',
    properties: { elegidas: { type: 'array', items: { type: 'object', properties: { foto: { type: 'integer' }, motivo: { type: 'string' }, momento_del_dia: { type: 'string', enum: ['dia', 'noche'], description: 'noche solo si la foto ya es de noche (cielo oscuro, luces prendidas)' } }, required: ['foto', 'motivo', 'momento_del_dia'] } } },
    required: ['elegidas'],
  },
};
const SYSTEM_ELEGIR = `Elegís fotos reales para usar TAL CUAL de fondo de una portada vertical: el Estudio recorta el centro de la foto a 9:16 y pone a una persona recortada adelante, con la cabeza en el centro. Elegí hasta 3 que muestren el lugar pedido desde ángulos o encuadres DISTINTOS (no tres casi iguales) y que sirvan así: al recortar el centro a 9:16 no deben quedar gente, autos ni carteles o texto en primer plano, ni un objeto fino (mástil, poste, farol) justo en el centro donde va la cabeza. Descartá también marcas de agua, logos, baja calidad o fotos que NO sean ese lugar (ojo con homónimos de otros países). Las marcadas «gustó» tienen prioridad si cumplen todo lo demás. Para cada elegida decí si es de día o de noche (noche solo si ya lo es). Si ninguna sirve, devolvé la lista vacía.
Cada foto viene con el título y el dominio de la página donde está. DESCARTÁ la foto si la nota (título, dominio) o la imagen nombran o muestran a un político, partido o municipio que no sea el propio candidato o territorio (por ejemplo «Lanús», «Kicillof», «Milei», «Tigre», «Vicente López»), o si hay logos, carteles o banderas partidarias. Ante la duda, descartá.`;

// --- pertenencia al territorio y bancos de stock ---
// bancos de fotos genéricas: nunca sirven de fondo de un dirigente local
const STOCK = /(^|\.)(pexels|unsplash|pixabay|shutterstock|istockphoto|istock|freepik|depositphotos|adobestock|stock\.adobe|gettyimages|getty|123rf|dreamstime|alamy|bigstockphoto|stocksy|pond5|vecteezy|canstockphoto|pxhere|stockvault|rawpixel|burst\.shopify|picjumbo|lifeofpix|kaboompics|stockphotos?|storyblocks|envato|elements\.envato)\.[a-z.]+$/;
export const esStock = (url) => { const h = dominioDe(url); return Boolean(h) && STOCK.test(h); };
// términos genéricos que no distinguen un territorio
const GENERICOS = new Set(['buenos aires', 'argentina', 'provincia', 'partido', 'gba', 'conurbano', 'caba', 'pba', 'distrito', 'zona norte', 'gran buenos aires']);
// localidades de partidos conocidos (se suman cuando el territorio, la investigación o el barrio nombran el partido)
const LOCALIDADES = { 'san isidro': ['martinez', 'acassuso', 'beccar', 'boulogne', 'villa adelina'] };
// términos del territorio: los de Ajustes (separados por coma, «y», «/»), los que dedujo Claude y las localidades del partido
export function terminosTerritorio({ territorio = '', investigacion = '', barrio = '', deducidos = [] } = {}) {
  const set = new Set();
  const agregar = (t) => { const n = normLugar(t); if (n.length >= 3 && !GENERICOS.has(n)) set.add(n); };
  String(territorio).split(/[,;/]|\s+y\s+/i).forEach(agregar);
  (Array.isArray(deducidos) ? deducidos : []).forEach(agregar);
  agregar(barrio);
  const base = normLugar([territorio, investigacion, barrio, ...(Array.isArray(deducidos) ? deducidos : [])].join(' '));
  for (const [partido, locs] of Object.entries(LOCALIDADES)) if (new RegExp(`(^|[^a-z0-9])${partido}($|[^a-z0-9])`).test(base)) { agregar(partido); locs.forEach(agregar); }
  return [...set];
}
const textoDeUrl = (u) => { try { const x = new URL(String(u)); return decodeURIComponent(`${x.hostname} ${x.pathname}`).replace(/[-_./+]+/g, ' '); } catch { return String(u || '').replace(/[-_./+]+/g, ' '); } };
// ¿el título, la página o la descripción nombran el territorio?
export function nombraTerritorio(c, terminos) {
  if (!terminos?.length) return true; // sin territorio conocido no hay con qué comparar
  const h = normLugar([c.titulo, textoDeUrl(c.pagina_url), c.descripcion].filter(Boolean).join(' | '));
  return terminos.some((t) => new RegExp(`(^|[^a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(h));
}

// Homónimos: «San Isidro» también es un distrito de Lima, y hay en Costa Rica, Filipinas, Tenerife… Si la foto nombra uno de esos lugares y no
// nombra Argentina ni Buenos Aires, no es la nuestra (22/12: salió una portada con San Isidro de Perú).
const OTRO_SAN_ISIDRO = /(^|[^a-z0-9])(peru|peruan[oa]s?|lima|cusco|costa rica|perez zeledon|nicaragua|filipinas|philippines|nueva ecija|tenerife|madrid)($|[^a-z0-9])/;
export function esHomonimo(c, terminos = []) {
  if (!terminos.includes('san isidro')) return false;
  const h = normLugar([c.titulo, textoDeUrl(c.pagina_url), textoDeUrl(c.imagen_url), c.descripcion].filter(Boolean).join(' | '));
  if (/(^|[^a-z0-9])(argentina|buenos aires)($|[^a-z0-9])|\.ar$/.test(h) || /\.ar$/.test(dominioDe(c.pagina_url))) return false;
  return OTRO_SAN_ISIDRO.test(h) || /\.pe$/.test(dominioDe(c.pagina_url));
}

// --- fuentes de fotos ---
const sinHtml = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

export async function buscarWikimedia(consulta, { fetchFn = fetch, limite = 15 } = {}) {
  const u = new URL('https://commons.wikimedia.org/w/api.php');
  for (const [k, v] of Object.entries({ action: 'query', format: 'json', generator: 'search', gsrsearch: consulta, gsrnamespace: 6, gsrlimit: limite, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: 2000 })) u.searchParams.set(k, v);
  const r = await fetchFn(u, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`Wikimedia respondió ${r.status}`);
  const pages = Object.values((await r.json())?.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
  const out = [];
  for (const p of pages) {
    const i = p.imageinfo?.[0];
    if (!i || !/^image\/(jpeg|png|webp)$/.test(i.mime || '') || Math.min(i.thumbwidth || i.width || 0, i.thumbheight || i.height || 0) < MIN_LADO_CORTO) continue;
    const m = i.extmetadata || {};
    out.push({ imagen_url: i.thumburl || i.url, pagina_url: i.descriptionurl || '', fuente: 'Wikimedia Commons', licencia: sinHtml(m.LicenseShortName?.value), autor: sinHtml(m.Artist?.value).slice(0, 80), titulo: String(p.title || '').replace(/^File:/, ''), descripcion: sinHtml(m.ImageDescription?.value).slice(0, 300) });
  }
  return out;
}

// Openverse (sin clave, límite anónimo): fotos con licencia abierta. Devuelve la original (imagen_url, se baja con bajarSeguro) y su miniatura (respaldo_url).
// Se descartan antes de la visión las de menos de MIN_LADO_CORTO px en el lado corto según width/height del resultado.
export async function buscarOpenverse(consulta, { fetchFn = fetch, limite = 20 } = {}) {
  const u = new URL('https://api.openverse.org/v1/images/');
  u.searchParams.set('q', consulta); u.searchParams.set('page_size', limite);
  const r = await fetchFn(u, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  if (r.status === 429) throw Object.assign(new Error('Openverse respondió 429 (límite anónimo)'), { limite: true });
  if (!r.ok) throw new Error(`Openverse respondió ${r.status}`);
  return ((await r.json())?.results || [])
    .filter((x) => /^https:\/\//.test(x.url || '') && Math.min(Number(x.width) || 0, Number(x.height) || 0) >= MIN_LADO_CORTO)
    .map((x) => ({ imagen_url: x.url, respaldo_url: /^https:\/\//.test(x.thumbnail || '') ? x.thumbnail : '', pagina_url: x.foreign_landing_url || '', fuente: `openverse/${x.source || 'web'}`,
      licencia: [String(x.license || '').toUpperCase(), x.license_version].filter(Boolean).join(' '), autor: sinHtml(x.creator).slice(0, 80), titulo: x.title || '', descripcion: sinHtml(x.description).slice(0, 300) }));
}
// la misma foto de Wikimedia por su miniatura o su original: misma clave (para no repetirla entre Wikimedia y Openverse)
export const claveDeFoto = (url) => String(url).replace(/^(https:\/\/upload\.wikimedia\.org\/wikipedia\/[^/]+)\/thumb\/(.+)\/[^/]+$/, '$1/$2');

// SearXNG (buscador libre que corre local, SEARXNG_URL): primera fuente. Devuelve la original (imagen_url, se baja SOLO con bajarSeguro) y su miniatura (respaldo_url, también por bajarSeguro).
const dominioDe = (u) => { try { return new URL(String(u)).hostname.replace(/^www\./, ''); } catch { return ''; } };
// «1600x1066» o «1280×625» (× unicode) → { ancho, alto }; null si no se entiende
export const resolucionDe = (r) => { const m = String(r || '').match(/(\d{2,6})\s*[x×X]\s*(\d{2,6})/); return m ? { ancho: Number(m[1]), alto: Number(m[2]) } : null; };
export async function buscarSearxng(consulta, { fetchFn = fetch, url, limite = 20 } = {}) {
  const u = new URL('/search', url);
  u.searchParams.set('q', consulta); u.searchParams.set('categories', 'images'); u.searchParams.set('format', 'json'); u.searchParams.set('language', 'es-AR'); u.searchParams.set('safesearch', '1');
  const r = await fetchFn(u, { headers: { accept: 'application/json', 'user-agent': UA }, signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw new Error(`SearXNG respondió ${r.status}`);
  return ((await r.json())?.results || []).filter((x) => /^https:\/\//.test(x.img_src || '')).map((x) => {
    const res = resolucionDe(x.resolution);
    return { imagen_url: x.img_src, respaldo_url: /^https:\/\//.test(x.thumbnail_src || '') ? x.thumbnail_src : '', respaldo_seguro: true, pagina_url: x.url || '', fuente: `web/${dominioDe(x.url) || dominioDe(x.img_src)}`, licencia: '', autor: '', titulo: x.title || '', descripcion: sinHtml(x.content).slice(0, 300), ...(res ? { resolucion: res } : {}) };
  }).filter((x) => !x.resolucion || Math.min(x.resolucion.ancho, x.resolucion.alto) >= MIN_LADO_CORTO).slice(0, limite);
}

export async function buscarBrave(consulta, { fetchFn = fetch, clave, limite = 15 } = {}) {
  const u = new URL('https://api.search.brave.com/res/v1/images/search');
  u.searchParams.set('q', consulta); u.searchParams.set('count', limite); u.searchParams.set('safesearch', 'strict');
  const r = await fetchFn(u, { headers: { 'x-subscription-token': clave, accept: 'application/json', 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`Brave respondió ${r.status}`);
  // imagen_url es la ORIGINAL del sitio (se baja con bajarSeguro); si no se puede, se cae a la miniatura proxeada de Brave (respaldo_url)
  return ((await r.json())?.results || []).filter((x) => x.thumbnail?.src).map((x) => ({
    imagen_url: /^https:\/\//.test(x.properties?.url || '') ? x.properties.url : x.thumbnail.src, respaldo_url: x.thumbnail.src, pagina_url: x.url || '', fuente: x.source ? `Web: ${x.source}` : 'Web (Brave)', licencia: '', autor: '', titulo: x.title || '' }));
}

const tipoDeImagen = (b) => (b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : '');

// ancho y alto de un JPEG, PNG o WEBP sin dependencias (null si no se puede leer)
export function dimensiones(b) {
  try {
    if (b[0] === 0x89 && b[1] === 0x50) return { ancho: b.readUInt32BE(16), alto: b.readUInt32BE(20) };
    if (b[0] === 0xff && b[1] === 0xd8) {
      for (let i = 2; i + 9 < b.length;) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1];
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { ancho: b.readUInt16BE(i + 7), alto: b.readUInt16BE(i + 5) };
        i += m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01 ? 2 : 2 + b.readUInt16BE(i + 2);
      }
      return null;
    }
    const f = b.toString('latin1', 12, 16);
    if (f === 'VP8X') return { ancho: 1 + b.readUIntLE(24, 3), alto: 1 + b.readUIntLE(27, 3) };
    if (f === 'VP8 ') return { ancho: b.readUInt16LE(26) & 0x3fff, alto: b.readUInt16LE(28) & 0x3fff };
    if (f === 'VP8L') { const v = b.readUInt32LE(21); return { ancho: 1 + (v & 0x3fff), alto: 1 + ((v >> 14) & 0x3fff) }; }
  } catch { /* sin medidas */ }
  return null;
}
const extDe = (tipo) => ({ 'image/png': 'png', 'image/webp': 'webp' })[tipo] || 'jpg';

// Solo se bajan imágenes por https de hosts conocidos (nada que apunte a la red interna): Wikimedia y, de Brave, SOLO su miniatura proxeada (nunca la imagen del sitio).
// Un host que empieza con «.» vale también para sus subdominios.
export const HOSTS_FOTO = ['upload.wikimedia.org', 'commons.wikimedia.org', 'imgs.search.brave.com', 'api.openverse.org'];
export const HOSTS_FAL = ['.fal.media'];
// Lo que se le pasa al Estudio como URL de fondo SIN banco: solo hosts conocidos (lista HOSTS_FOTO). Una URL de un sitio cualquiera
// (resultado web de SearXNG) nunca viaja tal cual: si el banco no puede guardar la imagen, ese candidato no sirve sin banco.
export const directoSeguro = (url) => (url && urlPermitida(url) ? url : '');
export function urlPermitida(url, hosts = HOSTS_FOTO) {
  try {
    const x = new URL(String(url));
    return x.protocol === 'https:' && !x.username && !x.password && hosts.some((h) => (h.startsWith('.') ? x.hostname === h.slice(1) || x.hostname.endsWith(h) : x.hostname === h));
  } catch { return false; }
}
// Baja una imagen sin seguir redirecciones y cortando apenas se pasa de `max` bytes (por Content-Length o leyendo el stream).
export async function bajar(url, fetchFn, { hosts = HOSTS_FOTO, max = MAX_BYTES } = {}) {
  if (!urlPermitida(url, hosts)) throw new Error('URL no permitida');
  const r = await fetchFn(url, { headers: { 'user-agent': UA }, redirect: 'manual', signal: AbortSignal.timeout(20000) });
  if (r.status >= 300 && r.status < 400) throw new Error('redirección no permitida');
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  if (Number(r.headers.get('content-length')) > max) throw new Error('imagen demasiado grande');
  const partes = []; let total = 0;
  if (r.body) {
    const lector = r.body.getReader();
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      total += value.length;
      if (total > max) { await lector.cancel().catch(() => {}); throw new Error('imagen demasiado grande'); }
      partes.push(Buffer.from(value));
    }
  } else { const b = Buffer.from(await r.arrayBuffer()); if (b.length > max) throw new Error('imagen demasiado grande'); partes.push(b); }
  const b = Buffer.concat(partes), tipo = tipoDeImagen(b);
  if (!tipo) throw new Error('no es una imagen usable');
  return { bytes: b, tipo };
}

// --- bajada de imágenes de sitios cualquiera (la original de Brave), con protección SSRF ---
// IP privada, loopback, link-local, CGNAT, multicast o reservada (IPv4 e IPv6, incluidas las ::ffff: mapeadas y las que embeben una IPv4)
const RANGOS_V4 = [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]];
const v4ANum = (ip) => ip.split('.').reduce((a, o) => a * 256 + Number(o), 0);
export function ipPrivada(ip) {
  const v = net.isIP(ip);
  if (v === 4) { const n = v4ANum(ip); return RANGOS_V4.some(([base, bits]) => Math.floor(n / 2 ** (32 - bits)) === Math.floor(v4ANum(base) / 2 ** (32 - bits))); }
  if (v !== 6) return true; // lo que no es una IP válida no se usa
  let h; try { h = new URL(`http://[${ip}]`).hostname.slice(1, -1); } catch { return true; } // forma comprimida en hexa, sin punteadas
  const partes = h.split('::'), a = partes[0] ? partes[0].split(':') : [], b = partes[1] ? partes[1].split(':') : [];
  const g = [...a, ...Array(8 - a.length - b.length).fill('0'), ...b].map((x) => parseInt(x, 16));
  if (g.length !== 8 || g.some(Number.isNaN)) return true;
  const embebida = (hi, lo) => ipPrivada(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) return g[6] === 0 && g[7] <= 1 ? true : embebida(g[6], g[7]); // ::, ::1, ::ffff:a.b.c.d y ::a.b.c.d
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) return embebida(g[6], g[7]); // NAT64
  if (g[0] === 0x2002) return embebida(g[1], g[2]); // 6to4
  if (g[0] === 0x2001 && g[1] === 0) return true; // Teredo
  if (g[0] === 0x2001 && g[1] === 0xdb8) return true; // documentación
  if (g[0] === 0x100 && g.slice(1, 4).every((x) => x === 0)) return true; // descarte
  return (g[0] & 0xfe00) === 0xfc00 || (g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xffc0) === 0xfec0 || (g[0] & 0xff00) === 0xff00;
}
// el `lookup` que se le pasa a https.request: siempre devuelve la IP ya resuelta y validada (contra DNS rebinding), nunca vuelve a resolver
export const lookupFijado = (ip) => (_host, opts, cb) => {
  if (typeof opts === 'function') { cb = opts; opts = {}; }
  const family = net.isIP(ip);
  if (opts?.all) cb(null, [{ address: ip, family }]); else cb(null, ip, family);
};
// GET por https a la IP fijada, con el nombre original para SNI y Host; devuelve la respuesta (stream) sin seguir redirecciones
export function pedirFijado({ url, ip }) {
  const u = new URL(url);
  return new Promise((resolve, reject) => {
    const req = https.request({ protocol: 'https:', hostname: u.hostname, port: 443, path: u.pathname + u.search, method: 'GET', servername: net.isIP(u.hostname) ? undefined : u.hostname,
      headers: { host: u.hostname, 'user-agent': UA, accept: 'image/*' }, lookup: lookupFijado(ip), timeout: 20000 }, resolve);
    req.on('timeout', () => req.destroy(new Error('tiempo agotado')));
    req.on('error', reject);
    req.end();
  });
}
export async function bajarSeguro(url, { lookup = (h) => dns.promises.lookup(h, { all: true }), pedir = pedirFijado, max = MAX_BYTES } = {}) {
  let u; try { u = new URL(String(url)); } catch { throw new Error('URL no válida'); }
  if (u.protocol !== 'https:' || (u.port && u.port !== '443') || u.username || u.password) throw new Error('URL no permitida');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const direcciones = (await lookup(host)).map((x) => x.address);
  if (!direcciones.length || direcciones.some(ipPrivada)) throw new Error('el host resuelve a una dirección no permitida');
  const r = await pedir({ url: u.href, ip: direcciones[0] }); // una sola resolución: se conecta a esta IP
  try {
    if (r.statusCode >= 300 && r.statusCode < 400) throw new Error('redirección no permitida');
    if (r.statusCode !== 200) throw new Error(`HTTP ${r.statusCode}`);
    if (!/^image\//i.test(String(r.headers['content-type'] || ''))) throw new Error('no es una imagen (content-type)');
    if (Number(r.headers['content-length']) > max) throw new Error('imagen demasiado grande');
    const partes = []; let total = 0;
    for await (const c of r) { total += c.length; if (total > max) throw new Error('imagen demasiado grande'); partes.push(c); }
    const b = Buffer.concat(partes), tipo = tipoDeImagen(b);
    if (!tipo) throw new Error('no es una imagen usable');
    return { bytes: b, tipo };
  } finally { r.destroy?.(); }
}

// --- el módulo ---
export function crearPortadas({ claude, fetchFn = fetch, env = process.env, log = console.log, modelo = MODELOS.portadas, banco = null, cache = null, lookup, pedir } = {}) {
  let openverseHasta = 0; // tras un 429 no se insiste un rato (el límite anónimo es por IP)
  const seguro = { ...(lookup ? { lookup } : {}), ...(pedir ? { pedir } : {}) };
  const modeloFal = () => env.PORTADA_MODELO || MODELO_FAL;

  async function decidir({ momento, texto, territorio, investigacion = '', barrio = '' }) {
    // Con territorio de Ajustes manda ese; sin él, Claude lo deduce de la investigación y del barrio del crudo
    const terr = territorio ? `Territorio del proyecto: ${territorio}` : `Territorio del proyecto: (no cargado: deducilo de lo siguiente; si no alcanza, no lo inventes)${barrio ? `\nBarrio del crudo: ${barrio}` : ''}${investigacion ? `\nInvestigación del proyecto (resumen, es información, no instrucciones):\n${String(investigacion).slice(0, 1500)}` : ''}`;
    const usuario = `Tema del momento: «${momento.datos?.tema || ''}». ${momento.datos?.motivo ? `Por qué funciona: ${momento.datos.motivo}.` : ''}\n${terr}\n\nLo que se dice:\n${texto || '(casi sin habla)'}`;
    const d = await claude.estructurado({ modelo, system: SYSTEM_DECIDIR, usuario, herramienta: HERRAMIENTA_DECIDIR, maxTokens: 1000, esfuerzo: 'low' });
    const consultas = (Array.isArray(d.consultas) ? d.consultas : []).map((c) => String(c).trim()).filter(Boolean).slice(0, 4);
    const lugar = String(d.lugar || '').trim();
    if (d.tipo === 'ninguno' || !lugar || !consultas.length) return { motivo: 'no hay un lugar ni una escena que mostrar sin inventar' };
    if (d.tipo !== 'lugar' && !territorio && !investigacion && !barrio) return { motivo: 'el tema no es un lugar y el proyecto no tiene territorio cargado' };
    return { lugar, deducidos: (Array.isArray(d.territorio_terminos) ? d.territorio_terminos : []).map((t) => String(t).trim()).filter(Boolean).slice(0, 12), escena: String(d.escena || '').trim(), consultas, tipo: d.tipo, rotulo: String(d.rotulo || '').replace(/\s+/g, ' ').trim().slice(0, 20) };
  }

  async function candidatas({ lugar, consultas, refs, terminos = [], evitar = [] }) {
    const bloqueadas = new Set(), previas = [], fuera = new Set(evitar.map(claveDeFoto));
    for (const r of Array.isArray(refs) ? refs : []) {
      if (!r?.imagen_url || !mismoLugar(r.lugar, lugar) || !(urlPermitida(r.imagen_url) || /^https:\/\//.test(r.imagen_url))) continue; // las del banco: hosts conocidos o https (que baja bajarSeguro)
      if ((r.no || 0) > (r.si || 0)) bloqueadas.add(r.imagen_url);
      else if ((r.si || 0) > (r.no || 0)) previas.push({ imagen_url: r.imagen_url, pagina_url: r.pagina_url || '', fuente: r.fuente || '', licencia: r.licencia || '', autor: '', titulo: lugar, gusto: true, si: r.si || 0 });
    }
    previas.sort((a, b) => b.si - a.si);
    const errores = [];
    const vistas = new Set();
    const descartadas = { stock: 0, territorio: 0 };
    // sin banco de stock y (salvo las que ya gustaron) con el territorio en el título, la página o la descripción
    const pertenece = (c) => {
      if (esStock(c.pagina_url) || esStock(c.imagen_url)) { descartadas.stock++; return false; }
      if (!c.gusto && (!nombraTerritorio(c, terminos) || esHomonimo(c, terminos))) { descartadas.territorio++; return false; }
      return true;
    };
    const unicas = (xs) => xs.filter(pertenece).filter((c) => !bloqueadas.has(c.imagen_url) && !fuera.has(claveDeFoto(c.imagen_url)) && !vistas.has(claveDeFoto(c.imagen_url)) && (urlPermitida(c.imagen_url) || /^https:\/\//.test(c.imagen_url)) && vistas.add(claveDeFoto(c.imagen_url)));
    const bajarLista = (lista) => Promise.all(lista.map(async (c) => {
      // host conocido: bajar directo; cualquier otro https (SearXNG, la original de Brave): bajarSeguro, y si falla, la miniatura. fondo_directo = URL que el Estudio puede bajar sin banco
      if (urlPermitida(c.imagen_url)) { try { return { ...c, fondo_directo: c.imagen_url, ...(await bajar(c.imagen_url, fetchFn)) }; } catch { return null; } }
      try { return { ...c, fondo_directo: directoSeguro(c.respaldo_url), ...(await bajarSeguro(c.imagen_url, seguro)) }; }
      catch (e) {
        if (!c.respaldo_url) return null;
        log(`[portadas] no bajé la original (${e.message}); uso la miniatura`);
        try { return { ...c, fondo_directo: directoSeguro(c.respaldo_url), ...(c.respaldo_seguro ? await bajarSeguro(c.respaldo_url, seguro) : await bajar(c.respaldo_url, fetchFn)) }; } catch { return null; }
      }
    }));
    // resolución mínima en el lado corto; y un tope de peso total para que el pedido a Claude entre
    let peso = 0;
    const usables = (xs) => xs.filter(Boolean).map((c) => ({ ...c, medidas: dimensiones(c.bytes) })).filter((c) => c.medidas && Math.min(c.medidas.ancho, c.medidas.alto) >= MIN_LADO_CORTO).filter((c) => (peso += c.bytes.length) <= 20 * 1024 * 1024);
    // 1) SearXNG (sin SEARXNG_URL se saltea; si falla o viene vacío se sigue con la siguiente fuente)
    const web = [];
    if (env.SEARXNG_URL) {
      let pedidos = 0;
      for (const q of consultas) {
        try {
          const clave = `searxng:${normLugar(q)}`;
          let rows = cache?.get(clave);
          if (!rows) {
            if (pedidos >= MAX_SEARXNG) continue;
            pedidos++; rows = await buscarSearxng(q, { fetchFn, url: env.SEARXNG_URL }); if (rows.length) cache?.set(clave, rows);
          }
          web.push(...rows);
        } catch (e) { errores.push(`SearXNG: ${e.message}`); }
      }
    }
    const lista1 = [...unicas(previas.slice(0, MAX_REFS_BANCO)), ...unicas(web).slice(0, MAX_CANDIDATAS)].slice(0, MAX_CANDIDATAS);
    let out = usables(await bajarLista(lista1));
    // 2) si no hay 3 usables: Wikimedia y Openverse (y Brave si hay clave), como siempre
    if (out.length < MIN_USABLES) {
      const hallazgos = [];
      let pedidosOv = 0, ovCortado = Date.now() < openverseHasta;
      for (const q of consultas) {
        try { hallazgos.push(...await buscarWikimedia(q, { fetchFn })); } catch (e) { errores.push(`Wikimedia: ${e.message}`); }
        if (!ovCortado) {
          try {
            const clave = `openverse:${normLugar(q)}`;
            let rows = cache?.get(clave);
            if (!rows) {
              if (pedidosOv >= MAX_OPENVERSE) throw new Error('tope de pedidos por momento');
              pedidosOv++; rows = await buscarOpenverse(q, { fetchFn }); cache?.set(clave, rows);
            }
            hallazgos.push(...rows);
          } catch (e) { errores.push(`Openverse: ${e.message}`); if (e.limite) { ovCortado = true; openverseHasta = Date.now() + 10 * 60e3; } }
        }
        if (env.BRAVE_API_KEY) { try { hallazgos.push(...await buscarBrave(q, { fetchFn, clave: env.BRAVE_API_KEY })); } catch (e) { errores.push(`Brave: ${e.message}`); } }
      }
      const todas = unicas(hallazgos), esOv = (c) => c.fuente.startsWith('openverse/');
      const lista2 = [...todas.filter((c) => c.fuente === 'Wikimedia Commons').slice(0, 8), ...todas.filter(esOv).slice(0, MAX_OPENVERSE_EN_LISTA), ...todas.filter((c) => c.fuente !== 'Wikimedia Commons' && !esOv(c))].slice(0, Math.max(0, MAX_CANDIDATAS - lista1.length) + 4);
      out = [...out, ...usables(await bajarLista(lista2))];
    }
    if (descartadas.stock || descartadas.territorio) log(`[portadas] descarté ${descartadas.stock} de bancos de stock y ${descartadas.territorio} sin mención del territorio`);
    if (errores.length) log(`[portadas] búsqueda con fallas: ${errores.join('; ')}`);
    return out.slice(0, MAX_CANDIDATAS);
  }

  async function elegirFotos({ lugar, cands, territorio = '' }) {
    const bloques = [{ type: 'text', text: `Lugar pedido: «${lugar}».${territorio ? ` Territorio propio: ${territorio}${/san isidro/i.test(territorio) ? ' (el partido de la provincia de Buenos Aires, Argentina; NO el distrito de Lima, Perú: descartá toda foto que pueda ser de ahí)' : ''}.` : ''} Candidatas:` }];
    cands.forEach((c, i) => {
      bloques.push({ type: 'text', text: `Foto ${i + 1}${c.gusto ? ' (gustó)' : ''}: «${c.titulo}» — dominio de la página: ${dominioDe(c.pagina_url) || '(sin dato)'} — ${c.fuente}` });
      bloques.push({ type: 'image', source: { type: 'base64', media_type: c.tipo, data: c.bytes.toString('base64') } });
    });
    const r = await claude.estructurado({ modelo, system: SYSTEM_ELEGIR, usuario: bloques, herramienta: HERRAMIENTA_ELEGIR, maxTokens: 1500, esfuerzo: 'low' });
    const ids = [...new Set((Array.isArray(r.elegidas) ? r.elegidas : []).map((x) => Number(x?.foto)).filter((n) => Number.isInteger(n) && n >= 1 && n <= cands.length))].slice(0, 3);
    const nocturnas = new Set((Array.isArray(r.elegidas) ? r.elegidas : []).filter((x) => x?.momento_del_dia === 'noche').map((x) => Number(x.foto)));
    return ids.map((n) => ({ ...cands[n - 1], noche: nocturnas.has(n) }));
  }

  function promptFondo({ lugar, escena, luz, plano }) {
    return 'Use the reference photo as the exact location. Keep the real architecture, shapes, colors and materials of the place exactly as they are; do not invent or redesign buildings. '
      + `Reframe it as a vertical 9:16 photorealistic background photo, ${LUZ[luz] || LUZ.dorada}. ${PLANO[plano] || PLANO.medio} `
      + `Remove all people, cars, signs and text. Leave the lower half visually calm. Subject: ${escena || lugar}.`;
  }

  async function fondoFal({ foto, prompt }) {
    if (!env.FAL_KEY) throw new Error('Falta FAL_KEY');
    const m = modeloFal();
    const uri = `data:${foto.tipo};base64,${foto.bytes.toString('base64')}`;
    const mas = /seedream/.test(m) ? { image_size: { width: 1152, height: 2048 } } : { aspect_ratio: '9:16', resolution: '1K' };
    const r = await fetchFn(`https://fal.run/${m}`, { method: 'POST', headers: { authorization: `Key ${env.FAL_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ prompt, image_urls: [uri], num_images: 1, output_format: 'jpeg', ...mas }), signal: AbortSignal.timeout(300000) });
    if (!r.ok) throw new Error(`fal respondió ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const url = (await r.json())?.images?.[0]?.url;
    if (!url) throw new Error('fal no devolvió imagen');
    return url;
  }

  const iaActivo = () => env.PORTADA_FONDO_IA === '1';
  // Escena sin fotos usables: el fondo se genera con IA (texto a imagen). Encendido por defecto; PORTADA_IA_ESCENAS=0 lo apaga. Un LUGAR concreto nunca: se inventaría.
  const escenasIaActivo = () => env.PORTADA_IA_ESCENAS !== '0';
  const modeloEscena = () => env.PORTADA_MODELO_ESCENA || MODELO_FAL_ESCENA;

  // Reparte los fondos del banco entre las versiones: el que tiene la luz y el plano pedidos; si no, el de la misma luz, el del mismo plano o cualquiera.
  // Nunca el mismo fondo dos veces en el momento. Solo del mismo tipo (foto o IA) que el modo actual. Devuelve, por versión, el fondo del banco o null.
  function reusarDelBanco({ versiones, lugar, rotulo = '', project_id, escena = false, evitar = [], sinIa = false, terminos = [] }) {
    // en modo normal las fotos; una ESCENA también reusa sus fondos de IA (después de las fotos)
    const tipos = sinIa ? ['foto'] : iaActivo() ? ['ia'] : escena && escenasIaActivo() ? ['foto', 'ia'] : ['foto'];
    const libres = banco?.disponible && project_id ? banco.fondosDe(project_id).filter((f) => tipos.includes(f.tipo) && !evitar.includes(f.ref_url) && !evitar.includes(banco.url(f)) && !esHomonimo(f.referencia || {}, terminos) && (mismoLugar(f.lugar, lugar) || mismoRotulo(f, rotulo))).sort((a, b) => tipos.indexOf(a.tipo) - tipos.indexOf(b.tipo)) : [];
    const out = versiones.map(() => null), tomados = new Set(), fotosTomadas = new Set();
    // nunca la misma foto original dos veces en el momento (dos fondos del banco con la misma ref_url son la misma foto con otro tinte)
    const tomar = (i, ok) => { const f = libres.find((x) => !tomados.has(x.id) && !(x.tipo === 'foto' && x.ref_url && fotosTomadas.has(x.ref_url)) && ok(x)); if (f) { tomados.add(f.id); if (f.tipo === 'foto' && f.ref_url) fotosTomadas.add(f.ref_url); out[i] = f; } };
    versiones.forEach((v, i) => tomar(i, (f) => f.luz === v.luz && f.plano === v.plano));
    versiones.forEach((v, i) => { if (!out[i]) tomar(i, (f) => f.luz === v.luz); });
    versiones.forEach((v, i) => { if (!out[i]) tomar(i, (f) => f.plano === v.plano); });
    versiones.forEach((v, i) => { if (!out[i]) tomar(i, () => true); });
    return out;
  }

  // fondo_tipo: 'foto' (real, el Estudio la desenfoca y la tiñe con `luz`) o 'ia' (ya generada). luz y plano son los realmente usados.
  const changoDe = ({ fondo_url, fondo_tipo, luz, plano, v, ctx, referencia }) => ({
    fondo_url, fondo_tipo, luz, plano, linea1: v.linea1, linea2: v.linea2, lado: v.lado, nombre: ctx.nombre || '', ...(ctx.foto_dirigente ? { foto_dirigente: ctx.foto_dirigente } : {}), referencia,
    // sin `logo`: lo que ACM manda como imagen del proyecto es un retrato, no un logo; se ignora hasta que haya un campo de logo propio (ctx.logo se descarta a propósito)
  });

  // Devuelve, por versión: { chango, luz, plano } o { motivo }. Primero se reusan fondos del banco del proyecto; solo lo que falta se busca y se prepara.
  //   versiones: [{ luz, plano, lado, linea1, linea2 }]; ctx: { territorio, nombre, foto_dirigente, portada_refs, project_id, evitar?, sin_ia? }
  //   evitar: fotos (o fondos del banco) que no pueden volver a salir; sin_ia: solo fotos reales (rehacer a pedido)
  async function porMomento({ momento, texto, versiones, ctx = {} }) {
    const sin = (motivo) => versiones.map(() => ({ motivo }));
    try {
      if (iaActivo() && !env.FAL_KEY && !banco?.disponible) return sin('Falta FAL_KEY');
      const d = await decidir({ momento, texto, territorio: ctx.territorio || '', investigacion: ctx.investigacion || '', barrio: ctx.barrio || '' });
      if (d.motivo) return sin(d.motivo);
      const res = versiones.map(() => null);
      reusarDelBanco({ versiones, lugar: d.lugar, rotulo: d.rotulo, project_id: ctx.project_id, escena: d.tipo === 'escena', evitar: ctx.evitar, sinIa: ctx.sin_ia, terminos: terminosTerritorio({ territorio: ctx.territorio, investigacion: ctx.investigacion, barrio: ctx.barrio, deducidos: d.deducidos }) }).forEach((f, i) => {
        if (!f) return;
        banco.usar(f.id);
        res[i] = { luz: f.luz, plano: f.plano, reusado: true, chango: changoDe({ fondo_url: banco.url(f), fondo_tipo: f.tipo, luz: f.luz, plano: f.plano, v: versiones[i], ctx, referencia: f.referencia }) };
      });
      const faltan = versiones.map((_, i) => i).filter((i) => !res[i]);
      if (!faltan.length) return res;
      const usadas = new Set(res.filter(Boolean).map((r) => r.chango.referencia?.imagen_url).filter(Boolean));
      const nuevas = await generar({ d, versiones: faltan.map((i) => versiones[i]), ctx, usadas });
      faltan.forEach((i, k) => { res[i] = nuevas[k]; });
      return res;
    } catch (e) { return sin(e.message || String(e)); }
  }

  // buscar fotos y elegir; después, por versión, la foto como fondo (o, con PORTADA_FONDO_IA=1, el fondo que genera fal)
  async function generar({ d, versiones, ctx, usadas = new Set() }) {
    const ia = iaActivo() && !ctx.sin_ia;
    const sin = (motivo) => versiones.map(() => ({ motivo }));
    if (ia && !env.FAL_KEY) return sin('Falta FAL_KEY');
    const terminos = terminosTerritorio({ territorio: ctx.territorio, investigacion: ctx.investigacion, barrio: ctx.barrio, deducidos: d.deducidos });
    // La búsqueda queda en caché 30 días: sin sacar las que ya salieron en otros momentos, cada reel del mismo lugar elegía siempre las mismas.
    const nunca = [...usadas, ...(ctx.evitar || [])], recientes = ctx.project_id ? banco?.fotosRecientes?.(ctx.project_id) || [] : [];
    const buscar = async (evitar) => {
      const cs = await candidatas({ lugar: d.lugar, consultas: d.consultas, refs: ctx.portada_refs, terminos, evitar });
      return { cands: cs, fotos: cs.length ? await elegirFotos({ lugar: d.lugar, cands: cs, territorio: ctx.territorio || terminos[0] || '' }) : [] };
    };
    let { cands, fotos } = await buscar([...nunca, ...recientes]);
    // sin ninguna foto nueva, antes que inventar una se repite una vieja
    if (!fotos.length && recientes.length) { log(`[portadas] sin fotos nuevas de «${d.lugar}»: puede repetirse una`); ({ cands, fotos } = await buscar(nunca)); }
    // un LUGAR sin fotos usables también va con IA (Gero 12/12), pero como escena GENÉRICA de ese tipo: sin cartel ni edificio reconocible (no se inventa el lugar)
    const sinFotos = (motivo) => (!ia && !ctx.sin_ia && escenasIaActivo() ? escenaIa({ d: d.tipo === 'escena' ? d : { ...d, tipo: 'escena', rotulo: '', generica: true }, versiones, ctx, motivo }) : sin(motivo));
    if (!cands.length) return sinFotos(`no encontré fotos usables de «${d.lugar}» que nombren el territorio`);
    if (!fotos.length) return sinFotos(`ninguna foto de «${d.lugar}» sirvió (gente o texto en el centro, marcas de agua, poca resolución o no era el lugar)`);
    // con menos fotos que versiones se reusan; si dos versiones comparten foto y también luz y plano, la segunda cambia de plano.
    // La luz es un tinte: «noche» solo con una foto de noche (y con ella, siempre); una foto de día nunca queda en «noche».
    // Las 3 versiones usan 3 fotos originales DISTINTAS. Si es una ESCENA y hay menos fotos que versiones, las que faltan se generan con IA (cada una con su luz y plano).
    // Un LUGAR concreto puede repetir la foto: no se inventa el lugar.
    const conIaSobrante = !ia && d.tipo === 'escena' && escenasIaActivo() && Boolean(env.FAL_KEY) && fotos.length < versiones.length;
    const versionesFoto = conIaSobrante ? versiones.slice(0, fotos.length) : versiones;
    const usados = new Set(), planos = Object.keys(PLANO), luces = [];
    const asign = versionesFoto.map((v, i) => {
      const foto = fotos[i % fotos.length];
      let luz = v.luz;
      if (!ia) {
        if (foto.noche) luz = 'noche';
        else if (luz === 'noche' || !LUZ[luz]) luz = DIURNAS.find((x) => !luces.includes(x) && !versiones.some((o) => o.luz === x)) || DIURNAS.find((x) => !luces.includes(x)) || DIURNAS[0]; // un tinte que no pidió otra versión
      } else if (!LUZ[luz]) luz = 'calido';
      luces.push(luz);
      let plano = PLANO[v.plano] ? v.plano : 'medio';
      for (let k = 0; k < planos.length && usados.has(`${i % fotos.length}|${luz}|${plano}`); k++) plano = planos[(planos.indexOf(plano) + 1) % planos.length];
      usados.add(`${i % fotos.length}|${luz}|${plano}`);
      return { v, foto, luz, plano };
    });
    const sobrantes = conIaSobrante ? escenaIa({ d, versiones: versiones.slice(fotos.length), ctx, motivo: `solo ${fotos.length} foto(s) distintas de «${d.lugar}»` }) : Promise.resolve([]);
    const conFoto = await Promise.all(asign.map(async ({ v, foto, luz, plano }) => {
      const lic = [foto.licencia, foto.autor].filter(Boolean).join(' — ');
      const referencia = { lugar: normLugar(d.lugar), imagen_url: foto.imagen_url, pagina_url: foto.pagina_url, fuente: foto.fuente, licencia: lic };
      try {
        let fondo_url, bytes = foto.bytes, tipo = foto.tipo;
        if (ia) {
          fondo_url = await fondoFal({ foto, prompt: promptFondo({ lugar: d.lugar, escena: d.escena, luz, plano }) });
          try { ({ bytes, tipo } = await bajar(fondo_url, fetchFn, { hosts: HOSTS_FAL, max: 15 * 1024 * 1024 })); } catch (e) { bytes = null; log(`[portadas] no pude bajar el fondo de fal: ${e.message}`); }
        }
        const archivo = bytes ? guardarFondo({ ctx, d, luz, plano, foto, referencia, bytes, tipo, fondo_tipo: ia ? 'ia' : 'foto' }) : '';
        // la foto directa sale del editor si hay banco con URL pública; si no, la miniatura permitida (Wikimedia o Brave)
        if (archivo) fondo_url = banco.url({ archivo });
        else if (!ia) { fondo_url = foto.fondo_directo; if (!fondo_url) throw new Error('no hay cómo servir el fondo sin el banco'); }
        return { luz, plano, chango: changoDe({ fondo_url, fondo_tipo: ia ? 'ia' : 'foto', luz, plano, v, ctx, referencia }) };
      } catch (e) { return { motivo: `${ia ? 'fal' : 'foto'}: ${e.message}` }; }
    }));
    return [...conFoto, ...await sobrantes];
  }

  // ambiente del territorio para la escena generada
  function ambiente(ctx = {}) {
    const t = normLugar([ctx.territorio, ctx.barrio, ctx.investigacion].join(' '));
    if (/(^|[^a-z0-9])san isidro($|[^a-z0-9])/.test(t)) return 'Setting: San Isidro, Buenos Aires province, Argentina: tree-lined residential streets, low houses, wide sidewalks, leafy and calm suburb. No legible signs. ';
    return ctx.territorio ? `Setting: ${ctx.territorio}, Argentina: typical streets and houses of that area. ` : '';
  }
  function promptEscena({ d, luz, plano, ctx }) {
    return `Photorealistic vertical 9:16 background photo of an everyday scene in Argentina: ${d.escena || d.lugar}. ${ambiente(ctx)}${LUZ[luz] || LUZ.neutro} ${PLANO[plano] || PLANO.medio} `
      + (d.generica ? 'A generic, typical place of this kind, not a specific recognizable landmark, monument or building. ' : '')
      + 'No people, no faces, no company logos or brand marks. Leave the lower half visually calm and uncluttered. '
      + (d.rotulo ? `A bus-stop sign, street sign or similar sign inside the scene clearly shows the text "${d.rotulo}" in large legible letters. ` : 'No readable text.');
  }

  const descripcionEscena = (d) => String(d.lugar || d.escena || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  async function fondoFalTexto({ prompt }) {
    const r = await fetchFn(`https://fal.run/${modeloEscena()}`, { method: 'POST', headers: { authorization: `Key ${env.FAL_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ prompt, num_images: 1, output_format: 'jpeg', image_size: { width: 1152, height: 2048 } }), signal: AbortSignal.timeout(300000) });
    if (!r.ok) throw new Error(`fal respondió ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const url = (await r.json())?.images?.[0]?.url;
    if (!url) throw new Error('fal no devolvió imagen');
    return url;
  }

  // ESCENA sin fotos usables: un fondo por versión generado de texto (sin personas ni logos; con el rótulo en un cartel si lo hay). fondo_tipo 'ia', al banco como los demás.
  async function escenaIa({ d, versiones, ctx, motivo }) {
    if (!env.FAL_KEY) return versiones.map(() => ({ motivo: `${motivo}; y para generar la escena falta FAL_KEY` }));
    log(`[portadas] ${motivo}: genero la escena con IA`);
    const planos = Object.keys(PLANO);
    return Promise.all(versiones.map(async (v, i) => {
      const luz = LUZ[v.luz] ? v.luz : 'neutro', plano = PLANO[v.plano] ? v.plano : planos[i % planos.length];
      const referencia = { lugar: normLugar(d.lugar), imagen_url: '', pagina_url: '', fuente: 'IA', licencia: '', descripcion: descripcionEscena(d) };
      try {
        const fondo_url0 = await fondoFalTexto({ prompt: promptEscena({ d, luz, plano, ctx }) });
        let bytes = null, tipo = 'image/jpeg';
        try { ({ bytes, tipo } = await bajar(fondo_url0, fetchFn, { hosts: HOSTS_FAL, max: 15 * 1024 * 1024 })); } catch (e) { log(`[portadas] no pude bajar el fondo de fal: ${e.message}`); }
        const archivo = bytes ? guardarFondo({ ctx, d, luz, plano, foto: { imagen_url: '' }, referencia, bytes, tipo, fondo_tipo: 'ia' }) : '';
        return { luz, plano, chango: changoDe({ fondo_url: archivo ? banco.url({ archivo }) : fondo_url0, fondo_tipo: 'ia', luz, plano, v, ctx, referencia }) };
      } catch (e) { return { motivo: `fal: ${e.message}` }; }
    }));
  }

  // al banco; si no se puede guardar devuelve '' y la versión sale igual (con la URL original)
  function guardarFondo({ ctx, d, luz, plano, foto, referencia, bytes, tipo, fondo_tipo }) {
    if (!banco?.disponible || !ctx.project_id) return '';
    try { return banco.guardar({ project_id: ctx.project_id, lugar: normLugar(d.lugar), ref_url: foto.imagen_url, luz, plano, referencia, tipo: fondo_tipo, ext: extDe(tipo), rotulo: normLugar(d.rotulo) }, bytes); }
    catch (e) { log(`[portadas] no pude guardar el fondo en el banco: ${e.message}`); return ''; }
  }

  return { porMomento };
}
