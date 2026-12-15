// POST /render { files: { "ruta/relativa": "base64" } }  (Bearer ISI_RENDER_TOKEN)
//   → arma el proyecto, corre `hyperframes check` (registro) y `hyperframes render`, devuelve { id, segundos, check }
// GET  /videos/<id>.mp4  → el video (con el mismo token). Se borran solos a las 6 horas.
// GET  /videos/<id>.jpg  → el último cuadro en JPG (portadas).
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const TOKEN = process.env.ISI_RENDER_TOKEN || '', DIR = '/trabajos', MAX = 80 * 1024 * 1024;
const auth = (req) => { const a = Buffer.from(TOKEN), b = Buffer.from(String(req.headers.authorization || '').replace(/^Bearer /, '')); return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b); };
const json = (res, code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
const correr = (args, cwd, tope) => new Promise((ok) => {
  // el HTML lo escribe una IA: HyperFrames corre sin el token del servicio (el contenedor no tiene red hacia afuera, ver compose)
  const env = { PATH: process.env.PATH, HOME: process.env.HOME || '/home/node', HYPERFRAMES_CACHE_DIR: process.env.HYPERFRAMES_CACHE_DIR, NODE_ENV: 'production', HYPERFRAMES_TELEMETRY: '0', DO_NOT_TRACK: '1' };
  const p = spawn('hyperframes', args, { cwd, env });
  let out = ''; const t = setTimeout(() => p.kill('SIGKILL'), tope);
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  p.on('close', (code) => { clearTimeout(t); ok({ code, out: out.slice(-20000) }); });
});
let ocupado = false;
http.createServer(async (req, res) => {
  try {
    if (req.url === '/salud') return json(res, 200, { ok: true });
    if (!auth(req)) return json(res, 401, { error: 'Sin token' });
    const m = req.url.match(/^\/videos\/([0-9a-f-]{36})\.mp4$/);
    if (req.method === 'GET' && m) {
      const f = path.join(DIR, m[1], 'out.mp4');
      if (!fs.existsSync(f)) return json(res, 404, { error: 'No existe' });
      res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': fs.statSync(f).size });
      return fs.createReadStream(f).pipe(res);
    }
    // el último cuadro del video, en JPG (la portada de Isi se arma como video de 1 s)
    const mj = req.url.match(/^\/videos\/([0-9a-f-]{36})\.jpg$/);
    if (req.method === 'GET' && mj) {
      const f = path.join(DIR, mj[1], 'out.mp4'), jpg = path.join(DIR, mj[1], 'cuadro.jpg');
      if (!fs.existsSync(f)) return json(res, 404, { error: 'No existe' });
      if (!fs.existsSync(jpg)) await new Promise((ok) => { const p = spawn('ffmpeg', ['-y', '-v', 'error', '-sseof', '-0.3', '-i', f, '-frames:v', '1', '-q:v', '2', jpg]); p.on('close', ok); p.on('error', ok); });
      if (!fs.existsSync(jpg)) return json(res, 500, { error: 'ffmpeg no pudo sacar el cuadro' });
      res.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': fs.statSync(jpg).size });
      return fs.createReadStream(jpg).pipe(res);
    }
    if (req.method !== 'POST' || req.url !== '/render') return json(res, 404, { error: 'No existe' });
    if (ocupado) return json(res, 409, { error: 'Hay otro video armándose' });
    let body = ''; let n = 0;
    for await (const c of req) { n += c.length; if (n > MAX) return json(res, 413, { error: 'Muy grande' }); body += c; }
    const files = JSON.parse(body).files || {};
    const id = crypto.randomUUID(), raiz = path.join(DIR, id);
    for (const [rel, b64] of Object.entries(files)) {
      const destino = path.resolve(raiz, rel);
      if (!destino.startsWith(raiz + path.sep)) return json(res, 400, { error: `Ruta inválida: ${rel}` });
      fs.mkdirSync(path.dirname(destino), { recursive: true });
      fs.writeFileSync(destino, Buffer.from(String(b64), 'base64'));
    }
    ocupado = true; const t0 = Date.now();
    try {
      const check = await correr(['check', '--json', '--budget', '120s', '.'], raiz, 180e3);
      const r = await correr(['render', '-q', 'looks', '--workers', process.env.ISI_RENDER_WORKERS || '3', '-o', 'out.mp4', '--quiet', '.'], raiz, 30 * 60e3);
      if (r.code !== 0 || !fs.existsSync(path.join(raiz, 'out.mp4'))) return json(res, 500, { error: 'HyperFrames no pudo armar el video', log: r.out.slice(-4000), check: check.out.slice(-6000) });
      json(res, 200, { id, segundos: Math.round((Date.now() - t0) / 1000), check: check.out.slice(-8000) });
    } finally { ocupado = false; }
  } catch (e) { ocupado = false; json(res, 500, { error: e.message }); }
}).listen(4100, () => console.log('isi-render en :4100'));
// limpieza: trabajos de más de 6 horas
setInterval(() => { for (const d of fs.readdirSync(DIR)) { const p = path.join(DIR, d); try { if (Date.now() - fs.statSync(p).mtimeMs > 6 * 3600e3) fs.rmSync(p, { recursive: true, force: true }); } catch {} } }, 3600e3).unref();
