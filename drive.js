// Drive de crudos: ACM lee una carpeta de Google Drive con una cuenta de servicio (ACM_DRIVE_SA = el JSON de su clave,
// tal cual o en base64) compartida como lectora en esa carpeta. Solo lee: nunca cambia ni borra nada en el Drive.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const BASE = () => (process.env.ACM_DRIVE_URL || 'https://www.googleapis.com').replace(/\/+$/, '');
const TOKEN_URL = () => process.env.ACM_DRIVE_TOKEN_URL || 'https://oauth2.googleapis.com/token';
export const VIDEO_DRIVE = /\.(mp4|mov|m4v|webm)$/i;
const CARPETA = 'application/vnd.google-apps.folder';

function cuenta() {
  const v = (process.env.ACM_DRIVE_SA || '').trim();
  if (!v) return null;
  try { return JSON.parse(v.startsWith('{') ? v : Buffer.from(v, 'base64').toString('utf8')); } catch { return null; }
}
export const driveReady = () => { const c = cuenta(); return !!(c?.client_email && c?.private_key); };
export const driveEmail = () => cuenta()?.client_email || '';

// el ID de la carpeta, venga como ID o como link de Drive
export function carpetaId(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  const m = /\/folders\/([\w-]{10,})/.exec(s) || /[?&]id=([\w-]{10,})/.exec(s) || /^([\w-]{10,})$/.exec(s);
  return m ? m[1] : null;
}

let cache = { token: '', hasta: 0 };
async function token() {
  if (cache.token && Date.now() < cache.hasta) return cache.token;
  const c = cuenta();
  if (!c) throw new Error('Falta ACM_DRIVE_SA (la clave de la cuenta de servicio de Google)');
  const ahora = Math.floor(Date.now() / 1000), b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const cuerpo = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: c.client_email, scope: 'https://www.googleapis.com/auth/drive.readonly', aud: TOKEN_URL(), iat: ahora, exp: ahora + 3600 })}`;
  const jwt = `${cuerpo}.${crypto.createSign('RSA-SHA256').update(cuerpo).sign(c.private_key, 'base64url')}`;
  const r = await fetch(TOKEN_URL(), { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }), signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`Google no dio acceso a Drive: ${j.error_description || j.error || r.status}`);
  cache = { token: j.access_token, hasta: Date.now() + (Number(j.expires_in || 3600) - 300) * 1000 };
  return cache.token;
}

async function api(ruta, q) {
  const r = await fetch(`${BASE()}/drive/v3/${ruta}?${new URLSearchParams(q)}`, { headers: { authorization: `Bearer ${await token()}` }, signal: AbortSignal.timeout(30000) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 404) throw new Error('La cuenta de servicio no ve esa carpeta: compartila con ella como lectora');
  if (!r.ok) throw new Error(`Drive respondió ${r.status}: ${j.error?.message || ''}`.trim());
  return j;
}

// todos los videos de la carpeta y de sus subcarpetas (a lo ancho, con tope para no perderse en árboles enormes)
// excluir: carpetas (y lo de adentro) que no se miran, p. ej. la de videos editados cuando está dentro de la de crudos
export async function listarVideos(raiz, { maxCarpetas = 200, excluir = new Set() } = {}) {
  // el nombre de la carpeta raíz: es el nombre del día de grabación de lo que está suelto adentro (p. ej. «14/12»)
  const nombreRaiz = (await api(`files/${encodeURIComponent(raiz)}`, { fields: 'name', supportsAllDrives: 'true' }).catch(() => ({}))).name || '';
  const out = [], vistas = new Set(), cola = [{ id: raiz, ruta: '', dia: { id: raiz, nombre: nombreRaiz } }];
  while (cola.length && vistas.size < maxCarpetas) {
    const c = cola.shift();
    if (vistas.has(c.id)) continue;
    vistas.add(c.id);
    let pageToken = '';
    do {
      const j = await api('files', { q: `'${c.id}' in parents and trashed = false`, fields: 'nextPageToken, files(id, name, mimeType, size, md5Checksum, createdTime)', pageSize: '1000', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true', ...(pageToken ? { pageToken } : {}) });
      for (const f of j.files || []) {
        // el día: lo suelto en la raíz es de la raíz; cada carpeta de primer nivel es un día y lo de adentro se suma a ese día
        if (f.mimeType === CARPETA && excluir.has(f.id)) continue;
        if (f.mimeType === CARPETA) cola.push({ id: f.id, ruta: c.ruta ? `${c.ruta}/${f.name}` : f.name, dia: c.id === raiz ? { id: f.id, nombre: f.name } : c.dia });
        else if (VIDEO_DRIVE.test(f.name || '') || String(f.mimeType || '').startsWith('video/')) out.push({ ...f, size: Number(f.size) || 0, carpeta: c.ruta, carpeta_id: c.dia.id, carpeta_nombre: c.dia.nombre });
      }
      pageToken = j.nextPageToken || '';
    } while (pageToken);
  }
  return out;
}

// baja el archivo entero al disco (los videos de celular pesan cientos de MB: va en streaming)
export async function bajar(id, destino, tope) {
  const r = await fetch(`${BASE()}/drive/v3/files/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`, { headers: { authorization: `Bearer ${await token()}` }, signal: AbortSignal.timeout(60 * 60e3) });
  if (!r.ok || !r.body) throw new Error(`No se pudo bajar de Drive (${r.status})`);
  if (Number(r.headers.get('content-length')) > tope) throw new Error('Pesa más de lo permitido');
  let n = 0; // el tope se cuenta sobre lo que llega, no sobre lo que dice el listado
  const contar = new Transform({ transform(c, _e, cb) { n += c.length; cb(n > tope ? new Error('Pesa más de lo permitido') : null, c); } });
  await pipeline(Readable.fromWeb(r.body), contar, fs.createWriteStream(destino));
  return fs.statSync(destino).size;
}

// «04_2026-12-17_una-segunda-parte-de-mi-recorrido_DhERQ1Fh9WB.mp4» → título legible y, si lo trae, el código de la publicación de Instagram
export function nombreEditado(nombre) {
  const base = String(nombre || '').replace(/\.[a-z0-9]{2,4}$/i, '');
  const m = /^(?:\d+_)?\d{4}-\d{2}-\d{2}_(.+)_([\w-]{11})$/.exec(base);
  const t = (m ? m[1].replace(/-/g, ' ') : base.replace(/[_-]+/g, ' ')).replace(/\s+/g, ' ').trim();
  return { titulo: (t.charAt(0).toUpperCase() + t.slice(1)).slice(0, 200) || 'Video de Drive', codigo: m ? m[2] : '' };
}
