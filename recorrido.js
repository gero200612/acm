// Recorrido completo del banco de pruebas: levanta una copia aislada de ACM (base temporal, APIs apuntando al simulador,
// contraseña al azar) y la usa por HTTP como lo haría una persona: login, proyecto, padrón, cuentas, reels, publicación,
// Meta Ads, trazas e investigación. Nunca toca la base real ni las redes reales; al terminar la copia se borra.
import { spawn, execFileSync } from 'node:child_process';
import net from 'node:net';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { als } from './trace.js';
import { planFits } from './planner.js';
import { withinWindow, reviewMode } from './rules.js';

const APP = path.dirname(fileURLToPath(import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// MP4 mínimo con las cajas que lee mp4probe (ftyp, moov → mvhd, trak → tkhd + mdia/hdlr 'vide') y un mdat de relleno
export function fakeMp4(width, height, seconds) {
  const box = (type, ...parts) => { const body = Buffer.concat(parts); const h = Buffer.alloc(8); h.writeUInt32BE(8 + body.length); h.write(type, 4, 'latin1'); return Buffer.concat([h, body]); };
  const mvhd = Buffer.alloc(100); mvhd.writeUInt32BE(1000, 12); mvhd.writeUInt32BE(seconds * 1000, 16);
  const tkhd = Buffer.alloc(84);
  [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].forEach((v, i) => tkhd.writeInt32BE(v, 40 + i * 4)); // matriz identidad (sin rotar)
  tkhd.writeUInt32BE(width * 65536, 76); tkhd.writeUInt32BE(height * 65536, 80);
  const hdlr = Buffer.alloc(25); hdlr.write('vide', 8, 'latin1');
  return Buffer.concat([box('ftyp', Buffer.from('isom\0\0\x02\0isomiso2mp41', 'latin1')), box('moov', box('mvhd', mvhd), box('trak', box('tkhd', tkhd), box('mdia', box('hdlr', hdlr)))), box('mdat', Buffer.alloc(64 * 1024, 7))]);
}

export const EDITOR_TOKEN = 'tok-editor-prueba';
// Editor de mentira: guarda lo que ACM le manda y sirve un video para que ACM lo baje
export function startFakeEditor() {
  const jobs = [], redos = [];
  let redoStatus = 202;
  const video = fakeMp4(1080, 1920, 6);
  const server = http.createServer((req, res) => {
    const chunks = []; req.on('data', (c) => chunks.push(c)); req.on('end', () => {
      if (req.url === '/video.mp4') { res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': video.length }); return res.end(video); }
      if (req.url === '/portada.jpg') { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end(Buffer.from([0xff, 0xd8, 0xff, 0xd9])); }
      if (req.method === 'POST' && req.url === '/trabajos') {
        jobs.push({ auth: req.headers.authorization, body: JSON.parse(Buffer.concat(chunks).toString() || '{}') });
        res.writeHead(202, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ id: 'T1' }));
      }
      if (req.method === 'POST' && req.url === '/rehacer') {
        redos.push({ auth: req.headers.authorization, body: JSON.parse(Buffer.concat(chunks).toString() || '{}') });
        res.writeHead(redoStatus, { 'Content-Type': 'application/json' }); return res.end('{"ok":true}');
      }
      res.writeHead(404); res.end();
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => {
    const base = `http://127.0.0.1:${server.address().port}`;
    resolve({ base, jobs, redos, video, setRedoStatus: (n) => { redoStatus = n; }, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) });
  }));
}

// Arranca la copia aislada y devuelve un cliente HTTP con su sesión
export async function startSandbox(bases) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'acm-recorrido-'));
  const password = crypto.randomBytes(12).toString('hex');
  // puerto libre elegido antes: la vuelta de «conectar con un clic» necesita la dirección pública de la copia
  const free = await new Promise((r) => { const sv = net.createServer().listen(0, '127.0.0.1', () => { const p = sv.address().port; sv.close(() => r(p)); }); });
  const child = spawn(process.execPath, ['server.js'], {
    cwd: APP, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(free), ACM_PUBLIC_URL: `http://127.0.0.1:${free}`, ACM_DATA: data, NODE_ENV: 'test',
      ACM_TIKTOK_CLIENT_KEY: 'tt-app', ACM_TIKTOK_CLIENT_SECRET: 'tt-secret', ACM_GOOGLE_CLIENT_ID: 'g-app', ACM_GOOGLE_CLIENT_SECRET: 'g-secret',
      ACM_TIKTOK_AUTH_URL: bases.tiktokAuth, ACM_GOOGLE_AUTH_URL: bases.googleAuth, ANTHROPIC_BASE_URL: bases.anthropic, ACM_R2_ENDPOINT: bases.r2, ACM_R2_BUCKET: 'acm-test', ACM_R2_ACCESS_KEY_ID: 'r2-key', ACM_R2_SECRET_ACCESS_KEY: 'r2-secret-simulador', ACM_CLEANUP: 'off', ANTHROPIC_API_KEY: 'sk-ant-simulador', ANTHROPIC_AUTH_TOKEN: '', ACM_PASSWORD: password, ACM_SECRET: crypto.randomBytes(32).toString('hex'), ACM_TICK_MS: '1000', ACM_FILL_MS: '50', ACM_SCHEDULER: 'on',
      ACM_GRAPH_URL: bases.graph, ACM_RUPLOAD_URL: bases.rupload, ACM_TIKTOK_URL: bases.tiktok, ACM_GOOGLE_OAUTH_URL: bases.googleOauth, ACM_YOUTUBE_URL: bases.youtube, ACM_YT_UPLOAD_URL: bases.ytUpload,
      EDITOR_URL: bases.editor || '', EDITOR_PUBLIC_URL: bases.editor || '', EDITOR_TOKEN: EDITOR_TOKEN },
  });
  let log = '';
  const port = await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('la copia aislada no arrancó en 20 s: ' + log.slice(-300))), 20000);
    const read = (b) => { log += b; const m = log.match(/localhost:(\d+)/); if (m) { clearTimeout(t); resolve(Number(m[1])); } };
    child.stdout.on('data', read); child.stderr.on('data', read);
    child.on('exit', (c) => { clearTimeout(t); reject(new Error(`la copia aislada se cerró (código ${c}): ${log.slice(-300)}`)); });
  });
  const base = `http://127.0.0.1:${port}`;
  let cookie = '';
  // las llamadas a la copia no ensucian la traza del banco: se hacen fuera de la corrida
  const api = (method, url, body, isForm) => als.exit(async () => {
    const opt = { method, headers: { cookie }, signal: AbortSignal.timeout(60000) };
    if (body !== undefined && !isForm) { opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify(body); }
    if (isForm) opt.body = body;
    const r = await fetch(base + url, opt);
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    let j = null; try { j = await r.json(); } catch {}
    return { status: r.status, j };
  });
  const raw = (url, withCookie = true) => als.exit(() => fetch(url.startsWith('http') ? url : base + url, { redirect: 'manual', headers: withCookie ? { cookie } : {}, signal: AbortSignal.timeout(20000) }));
  const stop = async () => { child.kill(); await sleep(300); fs.rmSync(data, { recursive: true, force: true }); };
  const editorApi = (url, body) => als.exit(async () => { const r = await fetch(base + url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${EDITOR_TOKEN}` }, body: JSON.stringify(body) }); let j = null; try { j = await r.json(); } catch {} return { status: r.status, j }; });
  const editorGet = (url, token = EDITOR_TOKEN) => als.exit(async () => { const r = await fetch(base + url, { headers: token ? { authorization: `Bearer ${token}` } : {} }); let j = null; try { j = await r.json(); } catch {} return { status: r.status, j }; });
  const write = (q, ...a) => { const d = new DatabaseSync(path.join(data, 'acm.db')); try { return d.prepare(q).run(...a); } finally { d.close(); } };
  // otro navegador: entra con mail y contraseña y guarda su propia cookie
  const client = async (email, password) => {
    let ck = '';
    const call = (method, url, body, isForm) => als.exit(async () => {
      const opt = { method, headers: { cookie: ck }, signal: AbortSignal.timeout(60000) };
      if (body !== undefined && !isForm) { opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify(body); }
      if (isForm) opt.body = body;
      const r = await fetch(base + url, opt);
      const sc = r.headers.get('set-cookie'); if (sc) ck = sc.split(';')[0];
      let j = null; try { j = await r.json(); } catch {}
      return { status: r.status, j };
    });
    const l = await call('POST', '/api/login', { email, password });
    if (l.status !== 200) throw new Error(`no entró ${email}: ${l.status} ${l.j?.error || ''}`);
    return call;
  };
  return { api, client, raw, dataDir: data, editorApi, editorGet, write, password, stop, base, sql: (q, ...a) => { const d = new DatabaseSync(path.join(data, 'acm.db'), { readOnly: true }); try { return d.prepare(q).all(...a); } finally { d.close(); } }, simLog: () => bases.__log || [] };
}

const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: dio ${JSON.stringify(a)}, se esperaba ${JSON.stringify(b)}`); };
const yes = (cond, what) => { if (!cond) throw new Error(what); };
const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) Array.isArray(v) ? v.forEach(([b, n]) => f.append(k, b, n)) : f.set(k, v); return f; };

// Casos en orden: cada uno usa lo que dejó el anterior (c guarda el estado compartido)
export function recorridoCases(sb) {
  const c = {};
  const G = (g) => `Recorrido: ${g}`;
  const api = (...a) => { if (!sb.box) throw new Error(sb.error || 'no hay copia aislada'); return sb.box.api(...a); };
  const SECRETS = ['EAAtokendeprueba123', 'EAAsecretomalo999', 'EAAadsprueba12345', 'TT_OK', 'ya29.mock'];
  return [
    [G('acceso'), 'Sin sesión no entra, con la contraseña mala tampoco', async () => {
      eq((await api('GET', '/api/projects')).status, 401, 'sin sesión');
      eq((await api('POST', '/api/login', { password: 'mala' })).status, 401, 'contraseña mala');
      eq((await api('POST', '/api/login', { password: sb.box.password })).status, 200, 'contraseña buena');
    }],
    [G('acceso'), 'Importar investigación sin sesión corta antes de leer el archivo', async () => {
      if (!sb.box) throw new Error(sb.error || 'no hay copia aislada');
      const raw = await als.exit(() => fetch(sb.box.base + '/api/projects/1/knowledge/import', { method: 'POST', headers: { 'content-type': 'application/json' }, body: 'x'.repeat(3 * 1024 * 1024) }));
      eq(raw.status, 401, 'sin sesión');
    }],
    [G('proyecto'), 'Crea el proyecto y rechaza uno sin nombre', async () => {
      const r = await api('POST', '/api/projects', form({ name: 'Recorrido', election_date: '2026-12-13', propaganda_until: '2026-12-10' }), true);
      yes(r.j?.id, 'no devolvió el proyecto'); c.p = r.j.id;
      eq((await api('POST', '/api/projects', { name: '  ' })).status, 400, 'sin nombre');
    }],
    [G('roles'), 'Usuarios: el general da de alta admin y sombra; tope de 3 generales; mail repetido y contraseña corta rechazados', async () => {
      c.otro = (await api('POST', '/api/projects', form({ name: 'Otro dirigente' }), true)).j.id;
      const mk = (b) => api('POST', '/api/users', { password: 'clave-segura-1', ...b });
      eq((await mk({ email: 'adm@x.com', name: 'Adm', role: 'admin', project_id: c.p })).status, 200, 'alta admin');
      eq((await mk({ email: 'som@x.com', name: 'Som', role: 'sombra', project_id: c.p })).status, 200, 'alta sombra');
      eq((await mk({ email: 'edi@x.com', name: 'Edi', role: 'editor', project_id: c.p })).status, 200, 'alta editor');
      eq((await mk({ email: 'som@x.com', name: 'Otra', role: 'sombra', project_id: c.p })).status, 409, 'mail repetido');
      eq((await mk({ email: 'c@x.com', name: 'C', role: 'sombra', project_id: c.p, password: 'corta' })).status, 400, 'contraseña corta');
      eq((await mk({ email: 'd@x.com', name: 'D', role: 'admin' })).status, 400, 'admin sin dirigente');
      eq((await api('POST', '/api/login', { email: 'autocompletado@x.com', password: sb.box.password })).status, 200, 'sin generales, la maestra entra aunque haya un mail autocompletado');
      eq((await mk({ email: 'g1@x.com', name: 'G1', role: 'general' })).status, 200, 'general 1');
      // con el primer general, la sesión del dueño se cae y la maestra deja de entrar
      eq((await api('GET', '/api/me')).status, 401, 'la sesión del dueño ya no vale');
      eq((await api('POST', '/api/login', { password: sb.box.password })).status, 401, 'la maestra ya no entra');
      eq((await api('POST', '/api/login', { email: 'autocompletado@x.com', password: sb.box.password })).status, 401, 'ni con un mail autocompletado');
      eq((await api('POST', '/api/login', { email: 'g1@x.com', password: 'clave-segura-1' })).status, 200, 'el general entra con su mail');
      eq((await mk({ email: 'g2@x.com', name: 'G2', role: 'general' })).status, 200, 'general 2');
      eq((await mk({ email: 'g3@x.com', name: 'G3', role: 'general' })).status, 200, 'tercer general');
      eq((await mk({ email: 'g4@x.com', name: 'G4', role: 'general' })).status, 400, 'cuarto general: pasa el tope de 3');
      eq((await api('POST', '/api/login', { email: 'som@x.com', password: 'mala-mala-1' })).status, 401, 'sombra con contraseña mala');
      eq((await api('GET', '/api/me')).j?.role, 'general', 'el general sigue adentro');
    }],
    [G('roles'), 'Administrador de dirigente: todo su proyecto, nada del otro, sin Laboratorio ni proyectos nuevos; solo da de alta editores y sombras suyos', async () => {
      const u = await sb.box.client('adm@x.com', 'clave-segura-1');
      eq((await u('GET', '/api/projects')).j?.map((p) => p.id), [c.p], 've solo su proyecto');
      eq((await u('GET', `/api/projects/${c.p}/performance`)).status, 200, 'números de su proyecto');
      eq((await u('GET', `/api/projects/${c.p}/campaigns`)).status, 200, 'campañas de su proyecto');
      eq((await u('GET', `/api/projects/${c.otro}`)).status, 404, 'proyecto ajeno');
      eq((await u('GET', `/api/projects/${c.otro}/reels`)).status, 404, 'reels ajenos');
      eq((await u('GET', '/api/lab/runs')).status, 403, 'laboratorio');
      eq((await u('POST', '/api/projects', { name: 'Nuevo' })).status, 403, 'crear proyecto');
      eq((await u('DELETE', `/api/projects/${c.p}`)).status, 403, 'borrar su proyecto');
      eq((await u('POST', '/api/users', { email: 's2@x.com', name: 'S2', password: 'clave-segura-2' })).j?.role, 'sombra', 'alta de sombra propia');
      eq((await u('POST', '/api/users', { email: 's3@x.com', name: 'S3', role: 'sombra', project_id: c.otro, password: 'clave-segura-2' })).status, 403, 'sombra de otro dirigente');
      eq((await u('POST', '/api/users', { email: 'e2@x.com', name: 'E2', role: 'editor', password: 'clave-segura-2' })).j?.role, 'editor', 'alta de editor propio');
      eq((await u('POST', '/api/users', { email: 'a2@x.com', name: 'A2', role: 'admin', project_id: c.p, password: 'clave-segura-2' })).status, 403, 'otro admin');
      eq((await u('POST', '/api/users', { email: 'g9@x.com', name: 'G9', role: 'general', password: 'clave-segura-2' })).status, 403, 'un general');
      eq((await u('GET', '/api/users')).j?.every((x) => x.project_id === c.p), true, 've solo usuarios de su proyecto');
      for (const [m, url] of [['GET', `/api/projects/${c.p}/memory`], ['PUT', `/api/projects/${c.p}/ads`], ['POST', `/api/projects/${c.p}/ads/campaign`], ['POST', `/api/projects/${c.p}/knowledge/import`]])
        eq((await u(m, url, m === 'GET' ? undefined : {})).status, 403, `lo técnico no: ${m} ${url}`);
      eq('ads' in (await u('GET', `/api/projects/${c.p}`)).j, false, 'sin credenciales de anuncios en el proyecto');
      for (const url of [`/api/projects/${c.p}/memory/`, `/api/projects/${c.p}/MEMORY`]) eq((await u('GET', url)).status, 403, `tampoco con otra forma: ${url}`);
      const gen = (await api('GET', '/api/users')).j.find((x) => x.email === 'g1@x.com');
      eq((await u('DELETE', `/api/users/${gen.id}`)).status, 404, 'borrar un general');
    }],
    [G('roles'), 'Cuentas de prueba aisladas: solo un general las crea y las ve; publican 1 por día; no entran en campañas ni en promociones; el admin, el editor y el link del dirigente no las ven', async () => {
      const ais = await api('POST', `/api/projects/${c.p}/accounts`, { network: 'instagram', aislada: true, posts_per_day: 5 });
      eq([ais.status, ais.j.aislada, ais.j.posts_per_day, ais.j.kind], [200, 1, 1, 'prueba'], 'la crea un general, con 1 por día');
      eq((await api('PUT', `/api/accounts/${ais.j.id}`, { posts_per_day: 4, aislada: 0 })).j.posts_per_day, 1, 'no se le sube el tope ni se le saca lo aislada');
      eq(sb.box.sql('SELECT aislada FROM accounts WHERE id = ?', ais.j.id)[0].aislada, 1, 'sigue aislada');
      yes((await api('GET', `/api/projects/${c.p}/accounts`)).j.some((a) => a.id === ais.j.id), 'el general la ve');
      const reel = sb.box.write("INSERT INTO reels (project_id, title, file, kind, review, duration, width, height) VALUES (?, 'P', 'p.mp4', 'listo', 'aprobado', 10, 1080, 1920)", c.p).lastInsertRowid;
      sb.box.write("INSERT INTO posts (project_id, reel_id, account_id, scheduled_at, status) VALUES (?, ?, ?, '2030-01-01 10:00', 'programado')", c.p, reel, ais.j.id);
      const adm = await sb.box.client('adm@x.com', 'clave-segura-1'), edi = await sb.box.client('edi@x.com', 'clave-segura-1');
      eq((await adm('GET', `/api/projects/${c.p}/accounts`)).j.some((a) => a.id === ais.j.id), false, 'el admin no la ve');
      eq((await adm('GET', `/api/projects/${c.p}/posts`)).j.some((x) => x.account_id === ais.j.id), false, 'ni sus publicaciones');
      eq((await adm('PUT', `/api/accounts/${ais.j.id}`, { status: 'pausada' })).status, 404, 'ni la toca');
      const postId = sb.box.sql('SELECT id FROM posts WHERE account_id = ?', ais.j.id)[0].id;
      eq((await adm('PUT', `/api/posts/${postId}`, { scheduled_at: '2030-01-02 10:00' })).status, 404, 'ni edita sus publicaciones');
      eq((await adm('DELETE', `/api/posts/${postId}`)).status, 404, 'ni las borra');
      eq((await adm('POST', `/api/accounts/${ais.j.id}/test`, {})).status, 404, 'ni prueba su conexión (subruta)');
      eq((await adm('DELETE', `/api/accounts/${ais.j.id}/connection`)).status, 404, 'ni la desconecta (subruta)');
      eq((await adm('POST', `/api/posts/${postId}/now`, {})).status, 404, 'ni publica ya (subruta)');
      yes([403, 404].includes((await adm('DELETE', `/API/POSTS/${postId}`)).status), 'ni con la ruta en mayúsculas');
      yes([403, 404].includes((await adm('PUT', `/API/Accounts/${ais.j.id}`, { status: 'pausada' })).status), 'ni la cuenta con la ruta en mayúsculas');
      eq(sb.box.sql('SELECT count(*) n FROM posts WHERE id = ?', postId)[0].n, 1, 'la publicación sigue ahí');
      eq((await adm('GET', `/api/projects/${c.p}/plan?date=2030-01-01`)).j.some((x) => x.account_id === ais.j.id), false, 'el plan del día no la muestra');
      const prog = await adm('POST', `/api/projects/${c.p}/posts`, [{ reel_id: reel, account_id: ais.j.id, scheduled_at: '2030-01-03 10:00' }]);
      eq(prog.status, 400, 'no le programa nada');
      // el general tampoco le pone 2 el mismo día
      const reel2 = sb.box.write("INSERT INTO reels (project_id, title, file, kind, review, duration, width, height) VALUES (?, 'P2', 'p2.mp4', 'listo', 'aprobado', 10, 1080, 1920)", c.p).lastInsertRowid;
      const dos = await api('POST', `/api/projects/${c.p}/posts`, [{ reel_id: reel2, account_id: ais.j.id, scheduled_at: '2030-01-01 18:00' }]);
      yes(dos.status === 400 && /1 video por día/.test(dos.j.error), `tope diario: ${dos.j?.error}`);
      sb.box.write('DELETE FROM reels WHERE id = ?', reel2);
      eq((await adm('POST', `/api/projects/${c.p}/accounts`, { network: 'facebook', aislada: true })).status, 403, 'el admin no crea aisladas');
      eq((await edi('POST', `/api/projects/${c.p}/accounts`, { network: 'facebook', aislada: true })).status, 403, 'el editor tampoco');
      const camp = await api('POST', `/api/projects/${c.p}/campaigns`, { name: 'Prueba', budget: 1, accounts: [ais.j.id] });
      yes(camp.status === 400 && /aislada/.test(camp.j.error), `no entra en una campaña: ${camp.j?.error}`);
      const rev = (await api('POST', `/api/projects/${c.p}/shares`, { can: 'ver', calendar: true })).j.path.split('/')[2];
      const g = await als.exit(async () => (await fetch(sb.box.base + `/pub/share/${rev}`)).json());
      eq((g.upcoming || []).some((x) => x.id && sb.box.sql('SELECT account_id FROM posts WHERE id = ?', x.id)[0]?.account_id === ais.j.id), false, 'el link del dirigente no la muestra');
      eq((await api('DELETE', `/api/accounts/${ais.j.id}`)).status, 200, 'se borra');
      sb.box.write('DELETE FROM posts WHERE reel_id = ?', reel); sb.box.write('DELETE FROM reels WHERE id = ?', reel); // no dejar nada para los casos que siguen
    }],
    [G('roles'), 'Cuentas a mano: sin ninguna conexión (no se conectan ni prueban), el general carga qué video subió y sus números; ACM no la publica ni la lee; el admin no la ve', async () => {
      const mn = await api('POST', `/api/projects/${c.p}/accounts`, { network: 'instagram', manual: true, handle: '@vecinos.si', followers: 3200 });
      eq([mn.status, mn.j.manual, mn.j.aislada, mn.j.status, mn.j.connected_as, mn.j.followers], [200, 1, 1, 'manual', '@vecinos.si', 3200], 'alta a mano');
      for (const [m, r, b] of [['POST', 'test', {}], ['PUT', 'connection', { pageId: '1' }], ['POST', 'meta', { code: 'xxxxxxxxxxxx' }], ['POST', 'oauth', {}]]) eq((await api(m, `/api/accounts/${mn.j.id}/${r}`, b)).status, 400, `no se conecta (${r})`);
      eq(sb.box.sql('SELECT creds FROM accounts WHERE id = ?', mn.j.id)[0].creds, '', 'sin ningún token');
      const reel = sb.box.write("INSERT INTO reels (project_id, title, file, kind, review, duration, width, height, clip_id) VALUES (?, 'A mano', 'm.mp4', 'listo', 'aprobado', 10, 1080, 1920, 'clip-mano')", c.p).lastInsertRowid;
      const info = await api('GET', `/api/accounts/${mn.j.id}/manual`);
      yes(info.j.libres.some((r) => r.id === reel), 'el video aprobado aparece para cargar');
      eq((await api('POST', `/api/accounts/${mn.j.id}/manual`, { reel_id: reel, published_at: '2026-12-02 19:00', url: 'https://evil.com/x' })).status, 400, 'link que no es de una red');
      const ok = await api('POST', `/api/accounts/${mn.j.id}/manual`, { reel_id: reel, published_at: '2026-12-02T19:00', url: 'https://www.instagram.com/reel/abc/', views: 1200, likes: 80, followers: 3250 });
      eq(ok.status, 200, 'carga el video subido');
      const po = sb.box.sql('SELECT status, external_id, external_url, published_at FROM posts WHERE id = ?', ok.j.id)[0];
      eq([po.status, po.external_id, po.published_at], ['publicado', '', '2026-12-02 19:00'], 'queda publicado y sin ID de la red (nadie lo va a leer de la red)');
      eq((await api('POST', `/api/accounts/${mn.j.id}/manual`, { reel_id: reel, published_at: '2026-12-03 19:00' })).status, 400, 'el mismo video dos veces en la red, no');
      eq((await api('POST', `/api/posts/${ok.j.id}/manual`, { views: 2500, likes: 140 })).status, 200, 'actualiza los números');
      eq(sb.box.sql('SELECT views, likes, note FROM post_metrics WHERE post_id = ? ORDER BY id DESC LIMIT 1', ok.j.id)[0], { views: 2500, likes: 140, note: 'manual' }, 'medición nueva');
      eq(sb.box.sql('SELECT followers FROM accounts WHERE id = ?', mn.j.id)[0].followers, 3250, 'seguidores al día');
      const adm = await sb.box.client('adm@x.com', 'clave-segura-1');
      eq((await adm('GET', `/api/accounts/${mn.j.id}/manual`)).status, 404, 'el admin no la ve');
      eq((await adm('POST', `/api/accounts/${mn.j.id}/test`, {})).status, 404, 'ni se entera de que es a mano (probar conexión)');
      eq((await adm('POST', `/api/posts/${ok.j.id}/manual`, { views: 1 })).status, 404, 'ni le carga números');
      eq((await adm('POST', `/api/projects/${c.p}/accounts`, { network: 'facebook', manual: true, handle: 'x' })).status, 403, 'ni la crea');
      sb.box.write('DELETE FROM posts WHERE account_id = ?', mn.j.id); sb.box.write('DELETE FROM reels WHERE id = ?', reel);
      eq((await api('DELETE', `/api/accounts/${mn.j.id}`)).status, 200, 'se borra');
    }],
    [G('roles'), 'Sombra: sube crudos (aunque pida «listo») y ve el calendario; no aprueba ni ve números, conexiones ni otro proyecto', async () => {
      const u = await sb.box.client('som@x.com', 'clave-segura-1');
      const ps = (await u('GET', '/api/projects')).j;
      eq(ps.map((p) => p.id), [c.p], 've solo su proyecto');
      eq(['padron', 'pauta', 'accounts', 'published', 'scheduled'].filter((k) => k in ps[0]), [], 'sin números en el proyecto');
      for (const url of [`/api/projects/${c.p}/performance`, `/api/projects/${c.p}/campaigns`, `/api/projects/${c.p}/memory`, '/api/overview', '/api/users', '/api/search?q=re', `/api/projects/${c.p}/knowledge`])
        eq((await u('GET', url)).status, 403, url);
      // el calendario lo ve (solo mirar): cuentas sin seguidores ni datos de conexión, y las publicaciones
      const ac = await u('GET', `/api/projects/${c.p}/accounts`);
      eq([ac.status, (ac.j || []).every((a) => a.followers === 0 && !('fields' in a) && !('last_error' in a))], [200, true], 'cuentas sin números ni conexión');
      const ps2 = await u('GET', `/api/projects/${c.p}/posts`);
      eq([ps2.status, (ps2.j || []).some((x) => 'error' in x || 'options' in x || 'external_id' in x || 'note' in x)], [200, false], 've el calendario, sin datos internos');
      eq((await u('PUT', `/api/posts/0`, { scheduled_at: '2030-01-01 10:00' })).status, 403, 'no mueve publicaciones');
      eq((await u('PUT', `/api/projects/${c.p}`, { name: 'x' })).status, 403, 'editar el proyecto');
      eq((await u('GET', `/api/projects/${c.otro}/accounts`)).status, 404, 'calendario de otro');
      eq((await u('GET', `/api/projects/${c.p}/review`)).status, 403, 'no ve Para aprobar');
      eq((await u('POST', `/api/clips/x/review`, { decision: 'aprobado' })).status, 403, 'no aprueba');
      eq((await u('GET', `/api/reels/1/comments`)).status, 403, 'no comenta');
      const up = await u('POST', `/api/projects/${c.p}/reels`, form({ kind: 'listo', files: [[new Blob([Buffer.alloc(2048)], { type: 'video/mp4' }), 'crudo.mp4']] }), true);
      eq([up.status, up.j?.[0]?.kind], [200, 'crudo'], 'sube y queda como crudo');
      const rs = (await u('GET', `/api/projects/${c.p}/reels`)).j;
      eq([rs.every((r) => r.kind === 'crudo'), rs.some((r) => 'posts' in r)], [true, false], 'solo crudos, sin publicaciones');
      eq((await u('DELETE', `/api/reels/${up.j[0].id}`)).status, 403, 'borrar un reel');
    }],
    [G('roles'), 'Borrar varios reels: un crudo arrastra sus ediciones; lo de otro proyecto no se toca; la sombra y el editor no borran', async () => {
      const sube = async (p, kind, n) => (await api('POST', `/api/projects/${p}/reels`, form({ kind, files: Array.from({ length: n }, (_, i) => [new Blob([fakeMp4(1080, 1920, 5 + i)], { type: 'video/mp4' }), `b${kind}${i}.mp4`]) }), true)).j;
      const [cr] = await sube(c.p, 'crudo', 1), [libre] = await sube(c.p, 'listo', 1), [ajeno] = await sube(c.otro, 'listo', 1), eds = await sube(c.p, 'listo', 2);
      for (const e of eds) eq((await api('PUT', `/api/reels/${e.id}`, { source_id: cr.id })).status, 200, 'la edición queda atada a su crudo');
      const ids = async () => new Set([...(await api('GET', `/api/projects/${c.p}/reels`)).j, ...(await api('GET', `/api/projects/${c.otro}/reels`)).j].map((r) => r.id));
      const dest = `/api/projects/${c.p}/reels/borrar`;
      for (const [em, pw] of [['som@x.com', 'clave-segura-1'], ['edi@x.com', 'clave-segura-1']]) eq((await (await sb.box.client(em, pw))('POST', dest, { ids: [cr.id] })).status, 403, `${em} no borra varios`);
      eq((await api('POST', dest, { ids: [] })).status, 400, 'sin ids');
      eq((await api('POST', dest, { ids: [libre.id, ajeno.id] })).status, 404, 'con un reel de otro proyecto');
      const antes = await ids();
      eq([antes.has(libre.id), antes.has(ajeno.id)], [true, true], 'no se borró ninguno, ni el propio');
      eq((await api('POST', `/api/projects/${c.otro}/reels/borrar`, { ids: [libre.id] })).status, 404, 'tampoco por la ruta del otro proyecto');
      const ok = await api('POST', dest, { ids: [cr.id, libre.id] });
      eq([ok.status, ok.j?.borrados], [200, 4], 'borra el crudo, sus 2 ediciones y el listo suelto');
      const luego = await ids();
      eq([cr, libre, ...eds, ajeno].map((r) => luego.has(r.id)), [false, false, false, false, true], 'queda solo el del otro proyecto');
      await api('DELETE', `/api/reels/${ajeno.id}`);
    }],
    [G('roles'), 'Editor: ve Para aprobar y comenta; sube crudos; no ve números, no mueve el calendario ni toca otro proyecto', async () => {
      const u = await sb.box.client('edi@x.com', 'clave-segura-1');
      eq((await u('GET', '/api/me')).j?.role, 'editor', 'entra como editor');
      const ps = (await u('GET', '/api/projects')).j;
      eq([ps.map((p) => p.id), ['padron', 'pauta', 'accounts'].filter((k) => k in ps[0])], [[c.p], []], 'su proyecto, sin números');
      eq((await u('GET', `/api/projects/${c.p}/review`)).status, 200, 'su Para aprobar');
      eq((await u('GET', `/api/projects/${c.otro}/review`)).status, 404, 'Para aprobar de otro');
      const up = await u('POST', `/api/projects/${c.p}/reels`, form({ kind: 'listo', files: [[new Blob([Buffer.alloc(2048)], { type: 'video/mp4' }), 'crudo-e.mp4']] }), true);
      eq([up.status, up.j?.[0]?.kind], [200, 'crudo'], 'sube y queda como crudo');
      eq((await u('GET', `/api/reels/${up.j[0].id}/comments`)).status, 200, 've los comentarios');
      const pu = await u('PUT', `/api/reels/${up.j[0].id}`, { caption: 'Texto corregido', hashtags: 'sanisidro', title: 'Otro título', review: 'aprobado' });
      eq([pu.status, pu.j?.caption, pu.j?.hashtags, pu.j?.title === 'Otro título', pu.j?.review === 'aprobado'], [200, 'Texto corregido', '#sanisidro', false, false], 'corrige solo texto y hashtags');
      for (const url of [`/api/projects/${c.p}/performance`, `/api/projects/${c.p}/campaigns`, '/api/users', '/api/overview'])
        eq((await u('GET', url)).status, 403, url);
      eq((await u('PUT', `/api/posts/0`, { scheduled_at: '2030-01-01 10:00' })).status, 403, 'no mueve publicaciones');
      eq((await u('POST', '/api/users', { email: 'x9@x.com', name: 'X', role: 'sombra', password: 'clave-segura-2' })).status, 403, 'no da de alta usuarios');
    }],
    [G('roles'), 'Al cambiarle la contraseña a un usuario se le cierra la sesión', async () => {
      const u = await sb.box.client('som@x.com', 'clave-segura-1');
      eq((await u('GET', '/api/me')).status, 200, 'entra');
      const som = (await api('GET', '/api/users')).j.find((x) => x.email === 'som@x.com');
      eq((await api('PUT', `/api/users/${som.id}`, { password: 'clave-nueva-123' })).status, 200, 'cambio de contraseña');
      eq((await u('GET', '/api/me')).status, 401, 'la sesión vieja ya no vale');
      eq((await (await sb.box.client('som@x.com', 'clave-nueva-123'))('GET', '/api/me')).j?.role, 'sombra', 'entra con la nueva');
    }],
    [G('circuito'), 'Proyecto político: TikTok sin pauta; el tipo inválido da 400; al cambiar de tipo vuelven los valores por defecto', async () => {
      const r = await api('POST', '/api/projects', form({ name: 'Política', kind: 'politica' }), true);
      eq([r.status, r.j?.kind, r.j?.ads_networks, r.j?.review_mode], [200, 'politica', { meta: true, youtube: true, tiktok: false }, 'manual'], 'creado');
      c.pol = r.j.id;
      const g = (await api('GET', `/api/projects/${c.pol}`)).j;
      eq([g.kind, g.ads_networks.tiktok], ['politica', false], 'leído');
      eq((await api('PUT', `/api/projects/${c.pol}`, { kind: 'otro' })).status, 400, 'tipo inválido');
      eq((await api('PUT', `/api/projects/${c.pol}`, { review_mode: 'x' })).status, 400, 'revisión inválida');
      eq((await api('POST', '/api/projects', { name: 'X', kind: 'otro' })).status, 400, 'crear con tipo inválido');
      eq((await api('PUT', `/api/projects/${c.pol}`, { kind: 'comercial' })).j?.ads_networks.tiktok, true, 'comercial con las tres');
      const m = await api('PUT', `/api/projects/${c.pol}`, { ads_networks: { meta: true, youtube: false } });
      eq(m.j?.ads_networks, { meta: true, youtube: false, tiktok: false }, 'interruptores a mano');
      eq((await api('GET', `/api/projects/${c.p}`)).j.kind, 'club', 'los proyectos existentes quedan como club');
    }],
    [G('circuito'), 'Dos versiones del mismo recorte en dos cuentas de Instagram: a +23 h 59 400, a +1 día 200', async () => {
      const mk = async (n) => (await api('POST', `/api/projects/${c.pol}/accounts`, { network: 'instagram' })).j.id;
      const [a1, a2] = [await mk(), await mk()];
      const up = await api('POST', `/api/projects/${c.pol}/reels`, form({ files: [[new Blob([fakeMp4(1080, 1920, 8)], { type: 'video/mp4' }), 'v1.mp4'], [new Blob([fakeMp4(1080, 1920, 9)], { type: 'video/mp4' }), 'v2.mp4']] }), true);
      const [r1, r2] = up.j.map((x) => x.id); c.cl = [r1, r2];
      eq((await api('PUT', `/api/reels/${r1}`, { review: 'otra' })).status, 400, 'revisión inválida');
      for (const id of [r1, r2]) await api('PUT', `/api/reels/${id}`, { clip_id: 'clip-prueba', moment: { inicio_s: 10, fin_s: 40, tema: 't', motivo: 'm' } });
      const P = (reel, acc, at) => api('POST', `/api/projects/${c.pol}/posts`, [{ reel_id: reel, account_id: acc, scheduled_at: at }]);
      const sin = await P(r1, a1, '2030-01-10 10:00');
      yes(sin.status === 400 && /aprobado/.test(sin.j?.error), `sin aprobar: ${sin.j?.error}`);
      for (const id of [r1, r2]) eq((await api('PUT', `/api/reels/${id}`, { review: 'aprobado' })).j?.review, 'aprobado', 'aprobado');
      eq((await P(r1, a1, '2030-01-10 07:00')).status, 400, 'fuera de horario');
      eq((await P(r1, a1, '2030-01-10 10:00')).status, 200, 'la primera');
      const uno = await P(r2, a2, '2030-01-11 09:59');
      yes(uno.status === 400 && /1 día/.test(uno.j?.error), `a +23 h 59: ${uno.status} ${uno.j?.error}`);
      eq((await P(r2, a2, '2030-01-11 10:00')).status, 200, 'a +1 día');
      c.clipAcc = [a1, a2];
    }],
    [G('circuito'), 'Un reel con recorte no puede cambiar ni quitar su clip_id', async () => {
      eq((await api('PUT', `/api/reels/${c.cl[0]}`, { clip_id: '' })).status, 400, 'quitar');
      eq((await api('PUT', `/api/reels/${c.cl[0]}`, { clip_id: 'otro' })).status, 400, 'cambiar');
      eq((await api('PUT', `/api/reels/${c.cl[0]}`, { clip_id: 'clip-prueba', title: 'V1' })).status, 200, 'el mismo valor sigue valiendo');
    }],
    [G('circuito'), 'Una publicación programada antes de un rechazo no sale: queda bloqueada con la nota', async () => {
      const posts = (await api('GET', `/api/projects/${c.pol}/posts`)).j;
      const p = posts.find((x) => x.reel_id === c.cl[0]); yes(p, 'no está la publicación');
      eq((await api('PUT', `/api/reels/${c.cl[0]}`, { review: 'rechazado' })).status, 200, 'rechazo');
      eq((await api('POST', `/api/posts/${p.id}/now`, {})).status, 200, 'publicar ahora');
      try {
        // dentro del horario (08:00-23:00 hora local) el tick la bloquea; fuera, la deja programada hasta que se abra la ventana
        const inside = withinWindow((await api('GET', '/api/clock')).j.now);
        let q; for (let i = 0; i < 20; i++) { await sleep(500); q = (await api('GET', `/api/projects/${c.pol}/posts`)).j.find((x) => x.id === p.id); if (q.status !== 'programado') break; }
        if (inside) yes(q.status === 'bloqueado' && /aprobado/.test(q.note), `estado ${q.status}, nota ${q.note}`);
        else eq([q.status, q.note], ['programado', ''], 'fuera de horario no se publica ni se bloquea');
      } finally { await api('DELETE', `/api/projects/${c.pol}`); } // que no queden publicaciones de este recorrido para el caso de borrar
    }],
    [G('portadas'), 'El editor recibe territorio, nombre, foto del dirigente y el banco de fotos de referencia del proyecto (solo el suyo)', async () => {
      const A = (await api('POST', '/api/projects', { name: 'Portadas A' })).j.id, B = (await api('POST', '/api/projects', { name: 'Portadas B' })).j.id;
      c.por = { A, B };
      eq((await api('PUT', `/api/projects/${A}`, { territorio: '  San Isidro, Buenos Aires ' })).j.territorio, 'San Isidro, Buenos Aires', 'territorio guardado y recortado');
      sb.box.write("UPDATE projects SET foto_dirigente = 'data:image/jpeg;base64,/9j/AAAA' WHERE id = ?", A);
      sb.box.write("INSERT INTO portada_refs (project_id, lugar, imagen_url, pagina_url, fuente, licencia, si, no) VALUES (?, 'plaza mitre', 'https://x/a.jpg', 'https://x/p', 'Wikimedia', 'CC BY', 2, 1)", A);
      sb.box.write("INSERT INTO portada_refs (project_id, lugar, imagen_url) VALUES (?, 'otro lugar', 'https://x/b.jpg')", B);
      eq((await api('GET', `/api/projects/${A}`)).j.foto_dirigente, undefined, 'el panel no recibe la foto entera');
      eq((await api('GET', `/api/projects/${A}`)).j.tiene_foto_dirigente, true, 'pero sabe que hay');
      const a = (await sb.box.editorGet(`/api/editor/aprendizajes/${A}`)).j;
      eq([a.territorio, a.nombre, a.foto_dirigente, a.portada_refs], ['San Isidro, Buenos Aires', 'Portadas A', 'data:image/jpeg;base64,/9j/AAAA', [{ lugar: 'plaza mitre', imagen_url: 'https://x/a.jpg', pagina_url: 'https://x/p', fuente: 'Wikimedia', licencia: 'CC BY', si: 2, no: 1 }]], 'lo de A');
      const b = (await sb.box.editorGet(`/api/editor/aprendizajes/${B}`)).j;
      eq([b.territorio, b.foto_dirigente, b.portada_refs.map((x) => x.lugar)], ['', '', ['otro lugar']], 'lo de B, sin mezclar');
      eq([a.logo, b.logo], ['', ''], 'sin foto de proyecto, sin logo');
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
      fs.writeFileSync(path.join(sb.box.dataDir, 'uploads', 'logo-test.png'), png);
      sb.box.write("UPDATE projects SET photo = 'logo-test.png' WHERE id = ?", A);
      const l = (await sb.box.editorGet(`/api/editor/aprendizajes/${A}`)).j.logo;
      yes(/^data:image\/(png|jpeg);base64,/.test(l) && l.length < 200 * 1024 * 1.4, 'logo = data-URI achicado ≤ 200 KB');
      eq((await sb.box.sql('SELECT count(*) n FROM portada_refs WHERE project_id = ?', A))[0].n, 1, 'una por proyecto');
      let dup = false; try { sb.box.write("INSERT INTO portada_refs (project_id, lugar, imagen_url) VALUES (?, 'x', 'https://x/a.jpg')", A); } catch { dup = true; }
      eq(dup, true, 'única por (proyecto, imagen_url)');
    }],
    [G('portadas'), 'El voto a la portada suma las variables portada_* y la foto de referencia; cambiarlo o sacarlo deshace el anterior sin acumular', async () => {
      const { A } = c.por, pid = A;
      const receta = JSON.stringify({ variables: { portada_luz: 'dorada', portada_plano: 'medio', portada_lado: 'izq', gancho: 'directo' }, portada: { chango: { referencia: { lugar: 'Plaza Mitre', imagen_url: 'https://x/ref.jpg', pagina_url: 'https://x/pag', fuente: 'Wikimedia', licencia: 'CC BY' } } } });
      const id = sb.box.write("INSERT INTO reels (project_id, title, file, kind, clip_id, recipe, review, publico) VALUES (?, 'Con portada', 'x.mp4', 'listo', 'clip-por', ?, 'pendiente', 'jovenes')", pid, receta).lastInsertRowid;
      c.por.reel = id;
      const L = () => sb.box.sql("SELECT variable, value, wins, trials, origin, publico FROM learnings WHERE project_id = ? AND variable LIKE 'portada_%' ORDER BY variable", pid);
      const R = () => sb.box.sql("SELECT lugar, si, no FROM portada_refs WHERE project_id = ? AND imagen_url = 'https://x/ref.jpg'", pid)[0];
      const V = () => sb.box.sql('SELECT portada_voto v FROM reels WHERE id = ?', id)[0].v;
      eq((await api('POST', `/api/reels/${id}/portada`, { voto: 'quizas' })).status, 400, 'voto inválido');
      eq((await api('POST', '/api/reels/999999/portada', { voto: 'si' })).status, 404, 'reel inexistente');
      eq((await api('POST', `/api/reels/${id}/portada`, { voto: 'si' })).status, 200, 'voto sí');
      eq(L().map((x) => [x.variable, x.value, x.wins, x.trials, x.origin, x.publico]), [['portada_lado', 'izq', 1, 1, 'opinion_dueno', 'jovenes'], ['portada_luz', 'dorada', 1, 1, 'opinion_dueno', 'jovenes'], ['portada_plano', 'medio', 1, 1, 'opinion_dueno', 'jovenes']], 'suma las 3 variables de la portada y no las otras');
      eq([R(), V()], [{ lugar: 'plaza mitre', si: 1, no: 0 }, 'si'], 'la referencia, con el lugar normalizado');
      await api('POST', `/api/reels/${id}/portada`, { voto: 'si' });
      eq([L()[0].wins, L()[0].trials, R().si], [1, 1, 1], 'repetir el mismo voto no acumula');
      await api('POST', `/api/reels/${id}/portada`, { voto: 'no' });
      eq([L()[0].wins, L()[0].trials, R().si, R().no, V()], [0, 1, 0, 1, 'no'], 'cambiar a no deshace el sí');
      await api('POST', `/api/reels/${id}/portada`, { voto: null });
      eq([L()[0].wins, L()[0].trials, R().si, R().no, V()], [0, 0, 0, 0, ''], 'sacar el voto deshace todo');
      eq(sb.box.sql("SELECT count(*) n FROM learnings WHERE project_id = ? AND variable = 'gancho'", pid)[0].n, 0, 'el gancho no se aprende acá');
    }],
    [G('portadas'), 'El voto a una portada que no es Chango aprende su estilo y nada de luz, plano, lado ni foto de referencia', async () => {
      const { A } = c.por;
      const receta = JSON.stringify({ variables: { portada_estilo: 'titular', portada_luz: 'calido', portada_plano: 'cerca', portada_lado: 'der' }, portada: { estilo: 'titular', chango: { referencia: { lugar: 'Plaza', imagen_url: 'https://x/otra.jpg', pagina_url: '', fuente: '', licencia: '' } } } });
      const id = sb.box.write("INSERT INTO reels (project_id, title, file, kind, clip_id, recipe, review, publico) VALUES (?, 'Titular', 'x.mp4', 'listo', 'clip-tit', ?, 'pendiente', '')", A, receta).lastInsertRowid;
      eq((await api('POST', `/api/reels/${id}/portada`, { voto: 'si' })).status, 200, 'voto');
      eq(sb.box.sql("SELECT variable, value, wins, trials FROM learnings WHERE project_id = ? AND publico = '' AND variable LIKE 'portada_%'", A).map((x) => [x.variable, x.value, x.wins, x.trials]), [['portada_estilo', 'titular', 1, 1]], 'solo el estilo');
      eq(sb.box.sql("SELECT count(*) n FROM portada_refs WHERE imagen_url = 'https://x/otra.jpg'")[0].n, 0, 'la foto de referencia no se vota');
    }],
    [G('portadas'), 'Permisos del voto: general, administrador y editor del proyecto pueden; la sombra y los de otro proyecto no', async () => {
      const { A, B, reel } = c.por;
      for (const [em, role, pr] of [['pa@x.com', 'admin', A], ['pe@x.com', 'editor', A], ['ps@x.com', 'sombra', A], ['pe2@x.com', 'editor', B]])
        eq((await api('POST', '/api/users', { email: em, name: em, role, project_id: pr, password: 'clave-segura-1' })).status, 200, `alta ${em}`);
      const voto = async (em, v) => (await (await sb.box.client(em, 'clave-segura-1'))('POST', `/api/reels/${reel}/portada`, { voto: v })).status;
      eq(await voto('pa@x.com', 'si'), 200, 'administrador'); eq(await voto('pe@x.com', null), 200, 'editor');
      eq(await voto('ps@x.com', 'si'), 403, 'sombra'); eq(await voto('pe2@x.com', 'si'), 404, 'editor de otro proyecto');
      eq(sb.box.sql('SELECT portada_voto v FROM reels WHERE id = ?', reel)[0].v, '', 'el último voto válido (sacarlo) quedó');
    }],
    [G('portadas'), 'Aprobar o rechazar un recorte no suma las variables portada_* (sí las demás)', async () => {
      const { A } = c.por;
      const receta = JSON.stringify({ variables: { portada_luz: 'azul', portada_plano: 'cerca', portada_lado: 'der', gancho: 'pregunta' } });
      sb.box.write("INSERT INTO reels (project_id, title, file, kind, clip_id, recipe, review) VALUES (?, 'Ap', 'x.mp4', 'listo', 'clip-por2', ?, 'pendiente')", A, receta);
      eq((await api('POST', '/api/clips/clip-por2/review', { decision: 'aprobar' })).status, 200, 'aprobar');
      eq(sb.box.sql("SELECT count(*) n FROM learnings WHERE project_id = ? AND variable LIKE 'portada_%' AND value IN ('azul', 'cerca', 'der')", A)[0].n, 0, 'sin variables de portada');
      eq(sb.box.sql("SELECT value FROM learnings WHERE project_id = ? AND variable = 'gancho'", A).map((x) => x.value), ['pregunta'], 'el gancho sí se aprende');
      await api('DELETE', `/api/projects/${A}`); await api('DELETE', `/api/projects/${c.por.B}`);
    }],
    [G('memoria'), 'GET /api/editor/aprendizajes sin token da 401 y con token trae solo lo del proyecto pedido (variables ganadoras e investigación)', async () => {
      const A = (await api('POST', '/api/projects', { name: 'Memoria A' })).j.id, B = (await api('POST', '/api/projects', { name: 'Memoria B' })).j.id;
      const W = (p, variable, value, wins, trials, origin = 'comparacion', network = null) => sb.box.write('INSERT INTO learnings (project_id, variable, value, network, wins, trials, origin) VALUES (?, ?, ?, ?, ?, ?, ?)', p, variable, value, network, wins, trials, origin);
      for (let i = 0; i < 12; i++) { W(A, 'gancho', 'directo', 1, 1); W(B, 'gancho', 'pregunta', 1, 1); if (i < 5) W(A, 'horario', '20:00', 1, 1, 'comparacion', 'instagram'); }
      sb.box.write("INSERT INTO knowledge (project_id, kind, title, text) VALUES (?, 'tema', 'Ficha de A', 'texto de A')", A);
      sb.box.write("INSERT INTO knowledge (project_id, kind, title, text) VALUES (?, 'tema', 'Ficha de B', 'texto de B')", B);
      eq((await sb.box.editorGet(`/api/editor/aprendizajes/${A}`, '')).status, 401, 'sin token');
      const sinSesion = await als.exit(() => fetch(`${sb.box.base}/api/projects/${A}/memory`));
      eq(sinSesion.status, 401, 'memoria sin sesión');
      eq((await sb.box.editorGet(`/api/editor/aprendizajes/${A}`, 'otro')).status, 401, 'token malo');
      const a = await sb.box.editorGet(`/api/editor/aprendizajes/${A}`);
      eq([a.status, a.j.project_id, a.j.aprendizajes, a.j.investigacion], [200, A, [{ gancho: 'directo', horario: { instagram: '20:00' } }], ['Ficha de A: texto de A']], 'solo lo de A');
      const b = await sb.box.editorGet(`/api/editor/aprendizajes/${B}`);
      eq([b.j.aprendizajes, b.j.investigacion], [[{ gancho: 'pregunta' }], ['Ficha de B: texto de B']], 'solo lo de B');
      eq((await sb.box.editorGet('/api/editor/aprendizajes/99999')).status, 404, 'proyecto inexistente');
      const m = (await api('GET', `/api/projects/${A}/memory`)).j;
      eq([m.ganadoras.gancho, m.aprendizajes.some((x) => x.value === 'pregunta'), Array.isArray(m.decisions), Array.isArray(m.comparisons)], ['directo', false, true, true], 'pestaña Memoria');
      eq((await api('GET', '/api/projects/99999/memory')).status, 404, 'memoria de un proyecto inexistente');
    }],
    [G('aprobar'), 'Modo de revisión: 19 de 20 aprobados pasa a automático; con 18 de 20 sigue manual; un rechazo en automático vuelve a manual', async () => {
      const lista = (ok, mal) => [...Array(mal).fill('rechazar'), ...Array(ok).fill('aprobar')];
      eq(reviewMode('manual', lista(19, 1)), 'auto', '19 de 20');
      eq(reviewMode('manual', lista(18, 2)), 'manual', '18 de 20');
      eq(reviewMode('manual', lista(19, 0)), 'manual', 'con 19 recortes todavía no alcanza');
      eq(reviewMode('manual', ['rechazar', 'rechazar', ...lista(19, 1)]), 'manual', 'solo cuentan los últimos 20');
      eq(reviewMode('auto', ['aprobar', 'rechazar']), 'auto', 'en auto, aprobar no lo cambia');
      eq(reviewMode('auto', ['rechazar', 'aprobar']), 'manual', 'un rechazo en auto lo vuelve a manual');
    }],
    [G('aprobar'), 'Las 3 ediciones salen juntas en «Para aprobar»; aprobar las 3 las deja aprobadas y guarda la opinión por variable', async () => {
      const r = await api('POST', '/api/projects', form({ name: 'Aprobar', kind: 'politica' }), true); c.ap = r.j.id;
      const up = await api('POST', `/api/projects/${c.ap}/reels`, form({ files: [1, 2, 3].map((n) => [new Blob([fakeMp4(1080, 1920, 5 + n)], { type: 'video/mp4' }), `e${n}.mp4`]) }), true);
      c.apReels = up.j.map((x) => x.id);
      const rec = (n) => ({ subtitulos: ['karaoke', 'placa', 'minimo'][n], ritmo: 'normal', musica: n ? { clima: 'calido' } : null, variables: { gancho: 'directo', subtitulos: ['karaoke', 'placa', 'minimo'][n], musica: n ? 'calido' : 'sin', ritmo: 'normal', largo: 'completo' } });
      for (const [n, id] of c.apReels.entries()) await api('PUT', `/api/reels/${id}`, { clip_id: 'clip-ap', moment: { inicio_s: 1, fin_s: 20 }, recipe: rec(n), caption: `Texto ${n}` });
      const g = (await api('GET', `/api/projects/${c.ap}/review`)).j;
      eq([g.review_mode, g.pending, g.clips.length, g.clips[0].reels.length], ['manual', 1, 1, 3], 'un recorte pendiente con 3 ediciones');
      eq(g.clips[0].reels[1].recipe.subtitulos, 'placa', 'trae la receta');
      eq((await api('POST', '/api/clips/clip-ap/review', { decision: 'quizas' })).status, 400, 'decisión inválida');
      eq((await api('POST', '/api/clips/no-existe/review', { decision: 'aprobar' })).status, 404, 'recorte inexistente');
      const ok = await api('POST', '/api/clips/clip-ap/review', { decision: 'aprobar' });
      eq([ok.status, ok.j.reels.map((x) => x.review)], [200, ['aprobado', 'aprobado', 'aprobado']], 'las 3 aprobadas');
      eq((await api('GET', `/api/projects/${c.ap}/review`)).j.pending, 0, 'ya no está pendiente');
      eq((await api('GET', `/api/projects/${c.ap}`)).j.review_pending, 0, 'el contador del proyecto');
    }],
    [G('aprobar'), 'Rechazar exige comentario; una o todas; el rechazo estando en automático vuelve a manual y bloquea lo programado (no sale en el tick)', async () => {
      eq((await api('PUT', `/api/projects/${c.ap}`, { review_mode: 'auto' })).j.review_mode, 'auto', 'modo automático');
      const acc = (await api('POST', `/api/projects/${c.ap}/accounts`, { network: 'instagram' })).j.id;
      const P = await api('POST', `/api/projects/${c.ap}/posts`, [{ reel_id: c.apReels[0], account_id: acc, scheduled_at: '2030-01-10 10:00' }]);
      eq(P.status, 200, 'programado con el recorte aprobado');
      const sin = await api('POST', '/api/clips/clip-ap/review', { decision: 'rechazar', rechazar_ids: [c.apReels[0]], comentario: '  ' });
      eq(sin.status, 400, 'sin comentario no rechaza');
      const mal = await api('POST', '/api/clips/clip-ap/review', { decision: 'rechazar', rechazar_ids: [999999], comentario: 'x' });
      eq(mal.status, 400, 'una edición que no es del recorte');
      const rr = await api('POST', '/api/clips/clip-ap/review', { decision: 'rechazar', rechazar_ids: [c.apReels[0]], comentario: 'Los subtítulos tapan la cara' });
      eq([rr.status, rr.j.review_mode, rr.j.reels.map((x) => x.review)], [200, 'manual', ['rechazado', 'aprobado', 'aprobado']], 'rechazo en automático');
      eq((await api('GET', `/api/projects/${c.ap}`)).j.review_mode, 'manual', 'el proyecto volvió a manual');
      const post = (await api('GET', `/api/projects/${c.ap}/posts`)).j.find((x) => x.reel_id === c.apReels[0]);
      yes(post.status === 'bloqueado' && /rechaz/.test(post.note), `la publicación quedó ${post.status} (${post.note})`);
      eq((await api('POST', `/api/posts/${post.id}/now`, {})).status === 200 && (await sleep(1500), (await api('GET', `/api/projects/${c.ap}/posts`)).j.find((x) => x.id === post.id).status !== 'publicado'), true, 'no sale en el tick');
    }],
    [G('aprobar'), 'Las opiniones quedan en learnings (origin opinion_dueno, una fila por variable) y el comentario en clip_reviews', async () => {
      const L = sb.box.sql("SELECT variable, value, network, wins, trials, origin FROM learnings WHERE project_id = ? ORDER BY id", c.ap);
      // 15 de aprobar las 3; al retirar una, se deshacen sus 5 (filas en negativo) y el rechazo «Los subtítulos tapan la cara» castiga SOLO los subtítulos
      eq(L.length, 21, 'tres ediciones × 5 variables al aprobar, 5 que deshacen la que se retiró y 1 del rechazo');
      yes(L.every((x) => x.origin === 'opinion_dueno' && x.network === null), 'origen y red');
      const neto = (variable, value) => L.filter((x) => x.variable === variable && x.value === value).reduce((a, x) => [a[0] + x.wins, a[1] + x.trials], [0, 0]);
      eq(neto('subtitulos', 'karaoke'), [0, 1], 'el karaoke queda 0 de 1 (no 1 de 2: cambiar de opinión no suma dos veces)');
      eq(neto('gancho', 'directo'), [2, 2], 'el gancho no se castiga: el comentario no lo nombra');
      eq(neto('subtitulos', 'placa'), [1, 1], 'las otras siguen aprobadas');
      const rv = sb.box.sql('SELECT decision, rechazar_ids, comentario FROM clip_reviews WHERE project_id = ? ORDER BY id', c.ap);
      eq(rv.map((x) => x.decision), ['aprobar', 'rechazar'], 'decisiones'); eq(rv[1].comentario, 'Los subtítulos tapan la cara', 'comentario');
      await api('DELETE', `/api/projects/${c.ap}`); // que no queden publicaciones de este caso para el de borrar
    }],
    [G('aprobar'), 'Repetir la misma aprobación 20 veces no cuenta 20 recortes ni pasa a automático; los aprobados recientes se pueden rechazar', async () => {
      const r = await api('POST', '/api/projects', form({ name: 'Repetir', kind: 'politica' }), true); const pid = r.j.id;
      const up = await api('POST', `/api/projects/${pid}/reels`, form({ files: [[new Blob([fakeMp4(1080, 1920, 5)], { type: 'video/mp4' }), 'z.mp4']] }), true);
      const rid = up.j[0].id; await api('PUT', `/api/reels/${rid}`, { clip_id: 'clip-rep', recipe: { subtitulos: 'karaoke', ritmo: 'normal', musica: null } });
      let last; for (let i = 0; i < 20; i++) last = await api('POST', '/api/clips/clip-rep/review', { decision: 'aprobar' });
      eq([last.j.review_mode, last.j.unchanged], ['manual', true], 'sigue manual y la repetición no cambia nada');
      eq(sb.box.sql('SELECT count(*) n FROM clip_reviews WHERE project_id = ?', pid)[0].n, 1, 'una sola decisión guardada');
      eq(sb.box.sql('SELECT count(*) n FROM learnings WHERE project_id = ?', pid)[0].n, 3, 'opiniones sin duplicar');
      const g = (await api('GET', `/api/projects/${pid}/review`)).j;
      eq([g.pending, g.recent.length, g.recent[0]?.clip_id], [0, 1, 'clip-rep'], 'aprobado reciente visible');
      eq((await api('POST', '/api/clips/clip-rep/review', { decision: 'rechazar', comentario: 'x'.repeat(2001) })).status, 400, 'comentario largo');
      eq((await api('POST', '/api/clips/clip-rep/review', { decision: 'rechazar', comentario: 'No me gusta' })).j.reels[0].review, 'rechazado', 'rechazo desde recientes');
      await api('DELETE', `/api/projects/${pid}`);
    }],
    [G('padrón'), 'CSV: cuenta socios, teléfonos y mails; rechaza .xls', async () => {
      const csv = 'Nro Socio;Apellido y Nombre;DNI;Teléfono;Email\n1;Pérez Ana;30111222;11 15 1234-5678;ANA@x.com\n2;Gómez B;30111223;;\n3;López C;30111224;0351 15 555 1234;caro@y.com.ar\n4;X;1;+54 9 11 2222 3333;malo@\n';
      const r = await api('POST', `/api/projects/${c.p}/padron`, form({ file: [[new Blob([csv], { type: 'text/csv' }), 'padron.csv']] }), true);
      eq([r.status, r.j?.padron, r.j?.padron_phones, r.j?.padron_emails, r.j?.padron_contacts], [200, 4, 3, 2, 3], 'estado, socios, teléfonos, mails, contactables');
      eq((await api('POST', `/api/projects/${c.p}/padron`, form({ file: [[new Blob(['x']), 'padron.xls']] }), true)).status, 400, '.xls');
    }],
    [G('cuentas'), 'Conecta Instagram, Facebook, TikTok y YouTube sin devolver secretos', async () => {
      eq((await api('POST', `/api/projects/${c.p}/accounts`, { network: 'x' })).status, 400, 'red inválida');
      const creds = { instagram: { pageId: 'PAGE1', pageAccessToken: SECRETS[0] }, facebook: { pageId: 'PAGE1', pageAccessToken: SECRETS[0] },
        tiktok: { accessToken: 'TT_VIEJO', refreshToken: 'R', clientKey: 'k', clientSecret: 's' }, youtube: { clientId: 'c', clientSecret: 's', refreshToken: 'r' } };
      c.acc = {};
      for (const [n, cr] of Object.entries(creds)) {
        const a = (await api('POST', `/api/projects/${c.p}/accounts`, { network: n })).j; c.acc[n] = a.id;
        await api('PUT', `/api/accounts/${a.id}/connection`, cr);
        const t = (await api('POST', `/api/accounts/${a.id}/test`, {})).j;
        eq(t.status, 'conectada', `${n} (${t.last_error})`);
        yes(!SECRETS.some((s) => JSON.stringify(t).includes(s)), `${n}: la respuesta trae un secreto`);
      }
    }],
    [G('cuentas'), 'Una conexión mala queda con error y sin mostrar el token', async () => {
      const a = (await api('POST', `/api/projects/${c.p}/accounts`, { network: 'facebook' })).j; c.bad = a.id;
      await api('PUT', `/api/accounts/${a.id}/connection`, { pageId: 'PAGEBAD', pageAccessToken: SECRETS[1] });
      const t = (await api('POST', `/api/accounts/${a.id}/test`, {})).j;
      eq(t.status, 'error', 'estado'); yes(!t.last_error.includes(SECRETS[1]), `el error muestra el token: ${t.last_error}`);
    }],
    [G('reels'), 'Sube dos reels y lee medidas y duración', async () => {
      const r = await api('POST', `/api/projects/${c.p}/reels`, form({ files: [[new Blob([fakeMp4(1080, 1920, 8)], { type: 'video/mp4' }), 'vertical.mp4'], [new Blob([fakeMp4(1920, 1080, 2)], { type: 'video/mp4' }), 'horizontal.mp4']] }), true);
      eq(r.j?.length, 2, 'reels subidos');
      const v = r.j.find((x) => x.original_name === 'vertical.mp4'); c.reel = v.id;
      // dos ediciones más del mismo crudo: un reel distinto por cada cuenta extra de la misma red
      const e = await api('POST', `/api/projects/${c.p}/reels`, form({ files: [[new Blob([fakeMp4(1080, 1920, 8)], { type: 'video/mp4' }), 'edicion-2.mp4'], [new Blob([fakeMp4(1080, 1920, 9)], { type: 'video/mp4' }), 'edicion-3.mp4']] }), true);
      [c.reel2, c.reel3] = e.j.map((x) => x.id);
      eq([v.width, v.height, v.duration], [1080, 1920, 8], 'medidas del vertical');
    }],
    [G('reels'), 'La revisión técnica rechaza el horizontal corto y aprueba el vertical', async () => {
      const L = (await api('GET', '/api/lab/reels')).j;
      const h = L.find((x) => x.original_name === 'horizontal.mp4'), v = L.find((x) => x.id === c.reel);
      yes(!h.review.instagram.ok && h.review.instagram.why.some((w) => /horizontal/.test(w)), 'el horizontal pasó la revisión');
      yes(v.review.instagram.ok, `el vertical no pasó: ${v.review.instagram.why}`);
    }],
    [G('publicación'), 'Valida fechas, proyecto y datos al programar', async () => {
      c.now = (await api('GET', '/api/clock')).j.now;
      eq((await api('POST', `/api/projects/${c.p}/posts`, [{ reel_id: c.reel }])).status, 400, 'publicación incompleta');
      eq((await api('POST', `/api/projects/${c.p}/posts`, [{ reel_id: c.reel, account_id: c.acc.instagram, scheduled_at: 'mañana' }])).status, 400, 'fecha inválida');
      const o = (await api('POST', '/api/projects', form({ name: 'Otro' }), true)).j;
      eq((await api('POST', `/api/projects/${o.id}/posts`, [{ reel_id: c.reel, account_id: c.acc.instagram, scheduled_at: c.now }])).status, 400, 'reel de otro proyecto');
      await api('DELETE', `/api/projects/${o.id}`);
    }],
    [G('publicación'), 'Publica en las 4 redes y falla la cuenta con error', async () => {
      const items = Object.values(c.acc).map((id) => ({ reel_id: c.reel, account_id: id, scheduled_at: c.now, ...(id === c.acc.tiktok ? { options: { privacy: 'SELF_ONLY' } } : {}) }));
      items.push({ reel_id: c.reel2, account_id: c.bad, scheduled_at: c.now });
      items.push({ reel_id: c.reel2, account_id: c.acc.instagram, scheduled_at: '2026-12-11T10:00' }); // con T, como el navegador
      eq((await api('POST', `/api/projects/${c.p}/posts`, items)).j?.created, 6, 'programadas');
      let P = [];
      for (let i = 0; i < 40; i++) { await sleep(1000); P = (await api('GET', `/api/projects/${c.p}/posts`)).j; if (P.filter((x) => x.scheduled_at <= c.now).every((x) => !['programado', 'publicando'].includes(x.status))) break; }
      for (const x of P.filter((x) => x.scheduled_at <= c.now)) eq(x.status, x.account_id === c.bad ? 'fallido' : 'publicado', `${x.network} (${x.error})`);
      c.future = P.find((x) => x.scheduled_at === '2026-12-11 10:00');
      yes(c.future, 'la fecha con T no se guardó como AAAA-MM-DD HH:MM');
      eq(c.future.status, 'programado', 'la de después de la fecha máxima');
    }],
    [G('publicación'), 'Un mismo reel va a una sola cuenta por red', async () => {
      const r = await api('POST', `/api/projects/${c.p}/posts`, [{ reel_id: c.reel, account_id: c.bad, scheduled_at: c.now }]);
      yes(r.status === 400 && /ya está en .* de Facebook/.test(r.j?.error), `otra cuenta de Facebook con el mismo reel: ${r.j?.error}`);
      const t = await api('POST', `/api/projects/${c.p}/posts`, [{ reel_id: c.reel3, account_id: c.acc.facebook, scheduled_at: '2026-12-11 11:00' }, { reel_id: c.reel3, account_id: c.bad, scheduled_at: '2026-12-11 12:00' }]);
      eq(t.status, 400, 'dos cuentas de la misma red en el mismo pedido');
      eq((await api('GET', `/api/projects/${c.p}/posts`)).j.filter((x) => x.reel_id === c.reel3).length, 0, 'el pedido rechazado dejó publicaciones a medias');
    }],
    [G('reels'), 'Un crudo no se publica; sus ediciones sí, con descripción y hashtags', async () => {
      const up = await api('POST', `/api/projects/${c.p}/reels`, form({ kind: 'crudo', files: [[new Blob([fakeMp4(1080, 1920, 30)], { type: 'video/mp4' }), 'crudo.mp4']] }), true);
      const crudo = up.j[0]; eq(crudo.kind, 'crudo', 'se subió como crudo');
      const p = await api('POST', `/api/projects/${c.p}/posts`, [{ reel_id: crudo.id, account_id: c.acc.instagram, scheduled_at: '2026-12-11 10:00' }]);
      yes(p.status === 400 && /es un crudo/.test(p.j?.error), `publicar un crudo: ${p.j?.error}`);
      const e = await api('PUT', `/api/reels/${c.reel3}`, { caption: 'Votá a la Azul #ListaAzul', hashtags: 'ListaAzul, #socios  elecciones', source_id: crudo.id });
      eq([e.status, e.j?.hashtags, e.j?.source_id], [200, '#ListaAzul #socios #elecciones', crudo.id], 'hashtags ordenados y edición del crudo');
      eq((await api('PUT', `/api/reels/${c.reel3}`, { source_id: c.reel })).status, 400, 'edición de algo que no es un crudo');
      eq((await api('PUT', `/api/reels/${c.reel}`, { kind: 'crudo' })).status, 400, 'pasar a crudo un reel ya publicado');
      eq((await api('PUT', `/api/reels/${c.reel3}`, { title: ' ' })).status, 400, 'sin título');
    }],
    [G('publicación'), '«Publicar ahora» la sube en el momento', async () => {
      eq((await api('POST', `/api/posts/${c.future.id}/now`)).status, 200, 'publicar ahora');
      let x; for (let i = 0; i < 20; i++) { await sleep(1000); x = (await api('GET', `/api/projects/${c.p}/posts`)).j.find((y) => y.id === c.future.id); if (x.status === 'publicado' || x.status === 'fallido') break; }
      eq(x.status, 'publicado', `estado (${x.error})`);
      eq((await api('POST', `/api/posts/${c.future.id}/now`)).status, 409, 'publicar de nuevo una ya publicada');
    }],
    [G('Meta Ads'), 'Prueba la cuenta, sube el padrón y crea la campaña en pausa', async () => {
      eq((await api('PUT', `/api/projects/${c.p}/pauta`, { budget: 3000, start_date: '2026-11-10', end_date: '2026-12-10' })).j?.budget, 3000, 'pauta');
      await api('PUT', `/api/projects/${c.p}/ads`, { adAccountId: 'act_999', accessToken: SECRETS[2], rate: 1200 });
      const t = await api('POST', `/api/projects/${c.p}/ads/test`); eq([t.status, t.j?.ads_currency], [200, 'ARS'], `cuenta publicitaria (${t.j?.error})`);
      const a = await api('POST', `/api/projects/${c.p}/ads/audience`); eq([a.status, a.j?.ads_audience_count], [200, 3], `público (${a.j?.error})`);
      const k = await api('POST', `/api/projects/${c.p}/ads/campaign`); eq([k.status, k.j?.ads_campaign_id], [200, 'CAMP1'], `campaña (${k.j?.error})`);
      yes(!JSON.stringify((await api('GET', `/api/projects/${c.p}`)).j).includes(SECRETS[2]), 'el proyecto devuelve el token de Ads');
    }],
    [G('Laboratorio'), 'Las trazas no guardan tokens ni huellas del padrón', async () => {
      const R = (await api('GET', '/api/lab/runs')).j;
      yes(R.length >= 8, `pocas corridas: ${R.length}`);
      let leak = '';
      for (const r of R) { const d = JSON.stringify((await api('GET', `/api/lab/runs/${r.id}`)).j); for (const s of SECRETS) if (d.includes(s)) leak += ` ${s} en la corrida ${r.id}`; if (/[0-9a-f]{64}/.test(d)) leak += ` huella en la corrida ${r.id}`; }
      yes(!leak, 'se filtró:' + leak);
    }],
    [G('cuentas'), 'Pausar y reanudar; el estado no se puede forzar', async () => {
      eq((await api('PUT', `/api/accounts/${c.acc.tiktok}`, { status: 'pausada' })).j?.status, 'pausada', 'pausar');
      eq((await api('PUT', `/api/accounts/${c.acc.tiktok}`, { status: 'activa' })).j?.status, 'conectada', 'reanudar');
      eq((await api('PUT', `/api/accounts/${c.bad}`, { status: 'conectada' })).j?.status, 'error', 'forzar conectada');
    }],
    [G('investigación'), 'Importa fichas y publicaciones y calcula los vectores solo', async () => {
      const r = await api('POST', `/api/projects/${c.p}/knowledge/import`, {
        items: [{ tipo: 'candidato', titulo: 'Nakis', texto: 'Prosecretario de la AFA, cercano a Tapia', confianza: 'alta' }, { tipo: 'economia', titulo: 'Deuda', texto: 'Inhibición de FIFA por la deuda con Bragantino' }, { tipo: 'x', titulo: '', texto: 'sin título no entra' }],
        instagram: [{ username: 'cuenta.prueba', followers_count: 1000, posts: [{ caption: 'Bochini asesor del fútbol', like_count: 90, comments_count: 10, timestamp: '2026-10-01T10:00:00Z', media_product_type: 'REELS' }, { caption: '', like_count: 1 }] }],
      });
      eq([r.j?.added, r.j?.posts], [2, 1], 'fichas y publicaciones (vacías afuera)');
      let pend = 99; for (let i = 0; i < 40 && pend; i++) { await sleep(1000); pend = (await api('GET', `/api/projects/${c.p}/knowledge`)).j.pending; }
      eq(pend, 0, 'vectores pendientes');
    }],
    [G('investigación'), 'Busca por significado y filtra por cuenta', async () => {
      const q = (await api('GET', `/api/projects/${c.p}/knowledge?q=${encodeURIComponent('quién tiene relación con la AFA')}`)).j;
      eq([q.mode, q.items[0]?.title], ['significado', 'Nakis'], 'modo y primer resultado');
      const h = (await api('GET', `/api/projects/${c.p}/knowledge?handle=cuenta.prueba`)).j;
      eq(h.items.map((x) => x.kind), ['publicacion'], 'filtro por cuenta');
      eq([h.accounts[0]?.handle, h.accounts[0]?.followers], ['cuenta.prueba', 1000], 'resumen de la cuenta');
    }],
    [G('investigación'), 'Volver a importar una cuenta reemplaza sus publicaciones', async () => {
      await api('POST', `/api/projects/${c.p}/knowledge/import`, { instagram: [{ username: 'cuenta.prueba', followers_count: 1200, posts: [{ caption: 'otra', like_count: 5, timestamp: '2026-11-01T10:00:00Z' }] }] });
      const h = (await api('GET', `/api/projects/${c.p}/knowledge?handle=cuenta.prueba`)).j;
      eq(h.items.map((x) => x.text), ['otra'], 'publicaciones de la cuenta');
    }],
    [G('conectar con un clic'), 'TikTok: autoriza, vuelve y queda conectada', async () => {
      const o = (await api('GET', '/api/oauth')).j;
      eq([o.tiktok, o.youtube], [true, true], 'apps cargadas');
      const a = (await api('POST', `/api/projects/${c.p}/accounts`, { network: 'tiktok' })).j; c.ttq = a.id;
      const url = (await api('POST', `/api/accounts/${a.id}/oauth`)).j?.url;
      yes(/\/v2\/auth\/authorize\/\?.*client_key=tt-app/.test(url) && /video\.publish/.test(url), `link de autorizar: ${url}`);
      const auth = await sb.box.raw(url, false);
      const back = auth.headers.get('location'); yes(back?.includes('/oauth/tiktok/callback?code=TTCODE'), `TikTok no volvió a ACM: ${back}`);
      const done = (await sb.box.raw(back)).headers.get('location') || '';
      yes(done.includes('conexion=ok') && done.includes(`#/p/${c.p}/cuentas`), `vuelta: ${decodeURIComponent(done)}`);
      const acc = (await api('GET', `/api/projects/${c.p}/accounts`)).j.find((x) => x.id === a.id);
      eq([acc.status, acc.handle, acc.fields.accessToken.set, acc.fields.clientKey.value], ['conectada', 'mock.tt', true, ''], 'estado, usuario, token y app (la app no se guarda en la cuenta)');
    }],
    [G('conectar con un clic'), 'YouTube: pide acceso sin vencimiento y queda conectado', async () => {
      const a = (await api('POST', `/api/projects/${c.p}/accounts`, { network: 'youtube' })).j; c.ytq = a.id;
      const url = (await api('POST', `/api/accounts/${a.id}/oauth`)).j?.url;
      yes(/access_type=offline/.test(url) && /prompt=consent/.test(url) && /youtube\.upload/.test(url) && /hl=en/.test(url), `link de autorizar: ${url}`);
      const back = (await sb.box.raw(url, false)).headers.get('location');
      const done = (await sb.box.raw(back)).headers.get('location') || '';
      yes(done.includes('conexion=ok'), `vuelta: ${decodeURIComponent(done)}`);
      const acc = (await api('GET', `/api/projects/${c.p}/accounts`)).j.find((x) => x.id === a.id);
      eq([acc.status, acc.handle], ['conectada', 'canalmock'], 'estado y canal');
    }],
    [G('conectar con un clic'), 'Publica en las cuentas conectadas con un clic (renueva con la app del servidor)', async () => {
      const now = (await api('GET', '/api/clock')).j.now;
      await api('POST', `/api/projects/${c.p}/posts`, [{ reel_id: c.reel3, account_id: c.ttq, scheduled_at: now, options: { privacy: 'PUBLIC_TO_EVERYONE' } }, { reel_id: c.reel3, account_id: c.ytq, scheduled_at: now }]);
      let P = []; for (let i = 0; i < 30; i++) { await sleep(1000); P = (await api('GET', `/api/projects/${c.p}/posts`)).j.filter((x) => [c.ttq, c.ytq].includes(x.account_id)); if (P.every((x) => !['programado', 'publicando'].includes(x.status))) break; }
      for (const x of P) eq(x.status, 'publicado', `${x.network} (${x.error})`);
    }],
    [G('conectar con un clic'), 'Rechaza un pedido vencido, de otra cuenta, cancelado o sin sesión', async () => {
      const bad = async (q, withCookie = true) => decodeURIComponent(((await sb.box.raw(`/oauth/tiktok/callback?${q}`, withCookie)).headers.get('location') || '').replace(/\+/g, ' '));
      yes((await bad(`code=TTCODE&state=${c.ttq}.9999999999999.ab.firmafalsa`)).includes('conexion=error'), 'aceptó un pedido con firma falsa para la cuenta correcta');
      const url = (await api('POST', `/api/accounts/${c.ytq}/oauth`)).j.url; // pedido de YouTube usado en la vuelta de TikTok
      const st = new URL(url).searchParams.get('state');
      yes((await bad(`code=TTCODE&state=${encodeURIComponent(st)}`)).includes('no es de esta cuenta'), 'aceptó el pedido de otra cuenta');
      const st2 = new URL((await api('POST', `/api/accounts/${c.ttq}/oauth`)).j.url).searchParams.get('state');
      yes((await bad(`error=access_denied&error_description=cancelado&state=${encodeURIComponent(st2)}`)).includes('No se autorizó'), 'no avisó que se canceló');
      yes((await bad(`code=TTCODE&state=${encodeURIComponent(st2)}`, false)).includes('sesión'), 'aceptó la vuelta sin sesión de ACM');
      const acc = (await api('GET', `/api/projects/${c.p}/accounts`)).j.find((x) => x.id === c.ttq);
      eq(acc.status, 'conectada', 'la cuenta tendría que seguir conectada');
    }],
    [G('conectar con un clic'), 'TikTok: muestra la cuenta y sus opciones antes de publicar', async () => {
      const r = (await api('GET', `/api/accounts/${c.ttq}/tiktok`)).j;
      eq([r.nickname, r.username, r.duetDisabled], ['Cuenta Mock', 'mock.tt', true], 'nombre, usuario y dúos apagados por la cuenta');
      yes(r.privacyOptions.includes('SELF_ONLY'), 'faltan las privacidades');
      const P = (await api('GET', `/api/projects/${c.p}/posts`)).j.find((x) => x.account_id === c.ttq);
      yes(/privado/.test(P.note), `la publicación pública tendría que haber salido privada y avisar: ${P.note}`);
    }],
    [G('páginas públicas'), 'Qué es ACM, privacidad y términos se ven sin entrar', async () => {
      for (const [u, want] of [['/acerca', 'Agentic Campaign Manager'], ['/privacidad', 'Limited Use'], ['/terminos', 'YouTube Terms of Service']]) {
        const r = await sb.box.raw(u, false); const t = await r.text();
        eq(r.status, 200, u); yes(t.includes(want), `${u} no dice «${want}»`);
      }
    }],
    [G('investigación'), 'El agente responde con las fichas y las cita', async () => {
      const r = await api('POST', `/api/projects/${c.p}/knowledge/ask`, { question: 'quién tiene relación con la AFA', history: [{ role: 'user', content: 'hola' }, { role: 'assistant', content: 'hola, ¿qué querés saber?' }] });
      eq(r.status, 200, `respuesta (${r.j?.error})`);
      yes(/\[1\]/.test(r.j.answer) && r.j.sources[0]?.title === 'Nakis', `tendría que citar la ficha de Nakis: ${JSON.stringify(r.j)}`);
      const R = (await api('GET', '/api/lab/runs?kind=agente')).j;
      yes(R[0]?.status === 'ok', 'la pregunta no quedó en el Laboratorio');
      const d = JSON.stringify((await api('GET', `/api/lab/runs/${R[0].id}`)).j);
      yes(!d.includes('sk-ant-simulador'), 'la traza guarda la clave de Claude');
    }],
    [G('investigación'), 'El agente usa el modelo, el esfuerzo y el respaldo pedidos, y avisa si se niega', async () => {
      const L = (sb.simLog?.() || []).filter((l) => l.startsWith('claude '));
      const last = JSON.parse(L.at(-1).slice(7));
      eq([last.model, last.effort, last.fallbacks, /server-side-fallback-2026-07-01/.test(last.beta), last.key, last.turns], ['claude-opus-5-5', 'medium', 'default', true, true, 3], 'modelo, esfuerzo, respaldo, cabecera, clave y turnos');
      const r = await api('POST', `/api/projects/${c.p}/knowledge/ask`, { question: 'NEGATE esto' });
      yes(r.status === 400 && /no quiso responder/.test(r.j?.error), `tendría que avisar el rechazo: ${r.j?.error}`);
      eq((await api('POST', `/api/projects/${c.p}/knowledge/ask`, { question: '  ' })).status, 400, 'pregunta vacía');
    }],
    [G('campañas'), 'Reparte el presupuesto total sin pasarse', async () => {
      await api('PUT', `/api/projects/${c.p}/pauta`, { budget: 3000 });
      const a = await api('POST', `/api/projects/${c.p}/campaigns`, { name: 'Socios jóvenes', budget: 2000, accounts: [c.acc.instagram], reels: [c.reel], start_date: '2026-11-20', end_date: '2026-12-10' });
      eq(a.status, 200, `crear (${a.j?.error})`); c.camp = a.j.id;
      const b = await api('POST', `/api/projects/${c.p}/campaigns`, { name: 'Interior', budget: 1500 });
      yes(b.status === 400 && /quedan USD 1000/.test(b.j.error), `tendría que avisar que se pasa: ${b.j?.error}`);
      const b2 = await api('POST', `/api/projects/${c.p}/campaigns`, { name: 'Interior', budget: 1000 }); eq(b2.status, 200, 'la que entra justo');
      eq((await api('PUT', `/api/campaigns/${c.camp}`, { budget: 2500 })).status, 400, 'subir una campaña por encima del total');
      eq((await api('PUT', `/api/campaigns/${c.camp}`, { start_date: '2026-12-11' })).status, 400, 'termina antes de empezar');
      eq((await api('POST', `/api/projects/${c.p}/campaigns`, { name: 'X', budget: 10, accounts: [99999] })).status, 400, 'cuenta de otro proyecto');
      await api('DELETE', `/api/campaigns/${b2.j.id}`);
      const L = (await api('GET', `/api/projects/${c.p}/campaigns`)).j;
      eq([L.total, L.campaigns.length, L.campaigns[0].accounts, L.campaigns[0].reels], [3000, 1, [c.acc.instagram], [c.reel]], 'total, campañas, cuentas y reels');
    }],
    [G('campañas'), 'Crea la campaña en Meta en pausa y trae cuánto gastó', async () => {
      const m = await api('POST', `/api/campaigns/${c.camp}/meta`);
      eq([m.status, m.j?.meta_campaign_id, m.j?.meta_ads], [200, 'CAMP1', 1], `en Meta (${m.j?.error})`);
      const s = await api('POST', `/api/projects/${c.p}/campaigns/spend`);
      eq([s.status, s.j?.updated], [200, 1], 'actualizar gasto');
      const C = (await api('GET', `/api/projects/${c.p}/campaigns`)).j.campaigns[0];
      eq([C.spent, C.impressions, C.reach], [Math.round(121000 / 1200 * 1.21 * 100) / 100, 34000, 21000], 'gasto en USD con IVA, impresiones y alcance');
    }],
    [G('demo'), 'Un proyecto de demostración no publica ni pauta nada', async () => {
      eq((await api('PUT', `/api/projects/${c.p}`, { demo: '1' })).j?.demo, 1, 'modo demo prendido');
      await api('POST', `/api/projects/${c.p}/posts`, [{ reel_id: c.reel3, account_id: c.acc.instagram, scheduled_at: c.now }]);
      const x = (await api('GET', `/api/projects/${c.p}/posts`)).j.filter((y) => y.status === 'programado').at(-1);
      await sleep(2500);
      eq((await api('GET', `/api/projects/${c.p}/posts`)).j.find((y) => y.id === x.id).status, 'programado', 'el programador la publicó igual');
      const r = await api('POST', `/api/posts/${x.id}/now`); yes(r.status === 400 && /demostración/.test(r.j?.error), `publicar ahora: ${r.j?.error}`);
      eq((await api('POST', `/api/projects/${c.p}/campaigns/spend`)).status, 400, 'actualizar gasto en Meta');
      eq((await api('POST', `/api/campaigns/${c.camp}/meta`)).status, 400, 'crear campaña en Meta');
      await api('DELETE', `/api/posts/${x.id}`);
      eq((await api('PUT', `/api/projects/${c.p}`, { demo: '0' })).j?.demo, 0, 'modo demo apagado');
    }],
    [G('almacenamiento'), 'Sube directo a R2 con link firmado, lo muestra y lo publica desde ahí', async () => {
      eq((await api('GET', '/api/storage')).j?.r2, true, 'R2 configurado');
      const mp4 = fakeMp4(1080, 1920, 12);
      const up = await api('POST', `/api/projects/${c.p}/reels/uploads`, { files: [{ name: 'edicion-r2.mp4', size: mp4.length, type: 'video/mp4' }] });
      eq(up.status, 200, `links firmados (${up.j?.error})`);
      const { key, url } = up.j[0];
      yes(/X-Amz-Signature=/.test(url) && !url.includes('r2-secret-simulador'), 'el link no está firmado o trae la clave');
      eq((await api('POST', `/api/projects/${c.p}/reels/complete`, { items: [{ key, name: 'edicion-r2.mp4' }] })).status, 400, 'avisar antes de subir');
      const put = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'video/mp4' }, body: mp4 }); eq(put.status, 200, 'subida directa del navegador');
      const done = await api('POST', `/api/projects/${c.p}/reels/complete`, { kind: 'listo', items: [{ key, name: 'edicion-r2.mp4', duration: 12, width: 1080, height: 1920 }] });
      eq([done.status, done.j?.[0]?.storage, done.j?.[0]?.size, done.j?.[0]?.duration], [200, 'r2', mp4.length, 12], `reel en R2 (${done.j?.error})`);
      c.r2reel = done.j[0].id;
      eq((await api('POST', `/api/projects/${c.p}/reels/complete`, { items: [{ key, name: 'otra.mp4' }] })).status, 400, 'el mismo archivo dos veces');
      eq((await api('POST', `/api/projects/${c.p}/reels/uploads`, { files: [{ name: 'virus.exe', size: 10 }] })).status, 400, 'archivo que no es video');
      const m = await sb.box.raw(`/media/${key}`); yes(m.status === 302 && /X-Amz-Signature=/.test(m.headers.get('location') || ''), `ver el video: ${m.status}`);
      eq((await sb.box.raw(`/media/${key}`, false)).status, 401, 'ver el video sin sesión');
      await api('POST', `/api/projects/${c.p}/posts`, [{ reel_id: c.r2reel, account_id: c.acc.facebook, scheduled_at: (await api('GET', '/api/clock')).j.now }]);
      let x; for (let i = 0; i < 20; i++) { await sleep(1000); x = (await api('GET', `/api/projects/${c.p}/posts`)).j.find((y) => y.reel_id === c.r2reel); if (x && !['programado', 'publicando'].includes(x.status)) break; }
      eq(x?.status, 'publicado', `publicar desde R2 (${x?.error})`);
    }],
    [G('vista liviana'), 'Un video pesado genera su vista liviana, el front la usa y borrar el reel la saca; el liviano no la necesita', async () => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'acm-vista-'));
      try {
        const gen = (name, args) => { execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=25:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-shortest', ...args, path.join(tmp, name)]); return fs.readFileSync(path.join(tmp, name)); };
        const pesado = gen('pesado.mp4', ['-c:v', 'mpeg4', '-q:v', '2', '-c:a', 'aac']); // no es h264: hay que convertirlo
        const liviano = gen('liviano.mp4', ['-c:v', 'libx264', '-crf', '40', '-c:a', 'aac']);
        const up = await api('POST', `/api/projects/${c.p}/reels`, form({ kind: 'listo', files: [[new Blob([pesado], { type: 'video/mp4' }), 'pesado.mp4'], [new Blob([liviano], { type: 'video/mp4' }), 'liviano.mp4']] }), true);
        eq(up.status, 200, 'subida');
        const idP = up.j.find((x) => x.original_name === 'pesado.mp4').id, idL = up.j.find((x) => x.original_name === 'liviano.mp4').id;
        let rp, rl;
        for (let i = 0; i < 60; i++) { const R = (await api('GET', `/api/projects/${c.p}/reels`)).j; rp = R.find((x) => x.id === idP); rl = R.find((x) => x.id === idL); if (rp.preview && rl.preview) break; await sleep(500); }
        yes(/\.preview\.mp4$/.test(rp.preview) && rp.preview !== rp.file, `la vista del pesado no se generó (preview=${JSON.stringify(rp.preview)})`);
        eq(rl.preview, '-', 'el liviano (h264, poco bitrate) no necesita vista');
        const m = await sb.box.raw(`/media/${rp.preview}`); eq(m.status, 200, 'la vista se sirve');
        fs.writeFileSync(path.join(tmp, 'vista.mp4'), Buffer.from(await m.arrayBuffer()));
        const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,pix_fmt,height', '-of', 'json', path.join(tmp, 'vista.mp4')]).toString()).streams[0];
        eq([info.codec_name, info.pix_fmt, info.height], ['h264', 'yuv420p', 360], 'la vista es h264 yuv420p');
        eq((await sb.box.raw(`/media/${rp.preview}`, false)).status, 401, 'la vista pide sesión');
        eq((await sb.box.raw(`/media/${rp.file}`)).status, 200, 'el original sigue ahí para publicar y descargar');
        // el front mira la vista y publica/descarga el original
        const app = fs.readFileSync(path.join(APP, 'public/app.js'), 'utf8');
        yes(/const vsrc = /.test(app) && !/<video src="\/media\/\$\{esc\([a-z_.]*file\)\}/.test(app), 'algún <video> del front sigue usando el original');
        yes(/data-src="\$\{esc\(vsrc\(r\)\)\}"/.test(app), 'ver como celular no usa la vista');
        const ver = (await sb.box.sql('SELECT preview FROM reels WHERE id = ?', idP))[0]; eq(ver.preview, rp.preview, 'la base guarda la vista');
        // borrar el reel borra la vista
        eq((await api('DELETE', `/api/reels/${idP}`)).status, 200, 'borrar el reel');
        const post = await sb.box.raw(`/media/${rp.preview}`); eq([post.status === 200 && /video/.test(post.headers.get('content-type') || ''), fs.existsSync(path.join(sb.box.dataDir, 'uploads', rp.preview))], [false, false], 'la vista se fue con el reel');
        await api('DELETE', `/api/reels/${idL}`);
      } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    }],
    [G('almacenamiento'), 'La limpieza borra los videos ya publicados y deja la ficha', async () => {
      const r = await api('POST', '/api/maintenance/cleanup', { days: 0 });
      yes(r.status === 200 && r.j.ediciones >= 1, `limpieza: ${JSON.stringify(r.j)}`);
      const R = (await api('GET', `/api/projects/${c.p}/reels`)).j;
      const a = R.find((y) => y.id === c.r2reel);
      yes(a.archived_at, 'el reel de R2 no quedó archivado');
      eq((await sb.box.raw(`/media/${a.file}`)).status, 302, 'la ficha sigue');
      yes((sb.simLog?.() || []).some((l) => l === `r2 DELETE ${a.file}`), 'no se borró de R2');
      const p = await api('POST', `/api/projects/${c.p}/posts`, [{ reel_id: c.r2reel, account_id: c.acc.youtube, scheduled_at: '2026-12-11 10:00' }]);
      yes(p.status === 400 && /ya se borró/.test(p.j?.error), `programar un video borrado: ${p.j?.error}`);
      eq((await api('POST', '/api/maintenance/cleanup', { days: 30 })).j, { ediciones: 0, crudos: 0 }, 'con 30 días no tendría que borrar nada');
    }],
    [G('editor'), 'Las rutas del editor piden la clave del editor: sin ella, 401', async () => {
      const raw = (path, body, auth) => als.exit(() => fetch(sb.box.base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : {}) }, body: JSON.stringify(body) }));
      eq((await raw('/api/editor/edicion', { crudo_id: 1, clip_id: 'x', file_url: 'http://x/y.mp4' })).status, 401, 'edicion sin token');
      eq((await raw('/api/editor/edicion', { crudo_id: 1 }, 'Bearer otro')).status, 401, 'edicion con token malo');
      eq((await raw('/api/editor/estado', { reel_id: 1, estado: 'listo' })).status, 401, 'estado sin token');
    }],
    [G('editor'), 'Completar la subida de un crudo manda el trabajo al editor con el token', async () => {
      yes(sb.editor, 'no hay editor de mentira');
      const mp4 = fakeMp4(1080, 1920, 30);
      const up = await api('POST', `/api/projects/${c.p}/reels/uploads`, { files: [{ name: 'crudo-editor.mp4', size: mp4.length, type: 'video/mp4' }] });
      const { key, url } = up.j[0];
      eq((await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'video/mp4' }, body: mp4 })).status, 200, 'subida');
      const done = await api('POST', `/api/projects/${c.p}/reels/complete`, { kind: 'crudo', items: [{ key, name: 'crudo-editor.mp4', duration: 30 }] });
      eq([done.status, done.j?.[0]?.kind, done.j?.[0]?.status], [200, 'crudo', 'en_cola'], 'crudo en cola');
      c.crudo = done.j[0].id;
      // los crudos subidos directo al servidor también van al editor: se busca el de esta subida
      const deEste = () => sb.editor.jobs.find((x) => x.body?.reel_id === c.crudo);
      for (let i = 0; i < 40 && !deEste(); i++) await sleep(100);
      const job = deEste(); yes(job, 'el editor no recibió el trabajo');
      eq(job.auth, `Bearer ${EDITOR_TOKEN}`, 'token');
      eq([job.body.project_id, job.body.reel_id, job.body.duracion_s], [c.p, c.crudo, 30], 'datos del trabajo');
      yes(/X-Amz-Signature=/.test(job.body.url), 'el link del crudo no está firmado');
      // se arma con PUBLIC_URL de oauth.js (en producción, aunque falte ACM_PUBLIC_URL, nunca queda vacío)
      eq(job.body.aprendizajes_url, `${sb.box.base}/api/editor/aprendizajes/${c.p}`, 'aprendizajes_url con la dirección pública de ACM');
    }],
    [G('editor'), 'El estado del crudo avanza con los avisos del editor y rechaza uno inventado', async () => {
      const post = (b) => sb.box.editorApi('/api/editor/estado', b);
      eq((await post({ reel_id: c.crudo, estado: 'transcribiendo', detalle: 'Escuchando' })).status, 200, 'transcribiendo');
      let r = (await api('GET', `/api/projects/${c.p}/reels`)).j.find((x) => x.id === c.crudo);
      eq([r.status, r.status_detail], ['transcribiendo', 'Escuchando'], 'estado guardado');
      eq((await post({ reel_id: c.crudo, estado: 'inventado' })).status, 400, 'estado inválido');
      eq((await post({ reel_id: 999999, estado: 'listo' })).status, 404, 'crudo inexistente');
      eq((await post({ reel_id: c.crudo, estado: 'listo' })).status, 200, 'listo');
    }],
    [G('editor'), 'editor-estado: lista en qué va cada crudo, con el avance que avisó el editor', async () => {
      await sb.box.editorApi('/api/editor/estado', { reel_id: c.crudo, estado: 'transcribiendo', detalle: '35 %' });
      const x = (await api('GET', `/api/projects/${c.p}/editor-estado`)).j?.find((y) => y.id === c.crudo);
      eq([x?.status, x?.status_detail, typeof x?.title, !!x?.status_at], ['transcribiendo', '35 %', 'string', true], 'estado, detalle, título y hora');
      yes(!('views' in x) && !('posts' in x), 'sin números de redes');
      await sb.box.editorApi('/api/editor/estado', { reel_id: c.crudo, estado: 'listo' });
    }],
    [G('editor'), 'Públicos: se cargan en el proyecto, le llegan al editor, la edición guarda el de su fragmento, la cuenta toma uno y no se programa en otra de otro público', async () => {
      eq((await api('PUT', `/api/projects/${c.p}`, { publicos: [{ nombre: 'Mayores', descripcion: '45+' }, { nombre: 'Jóvenes', descripcion: '18 a 35' }] })).j?.publicos?.map((x) => x.clave), ['mayores', 'jovenes'], 'públicos guardados');
      eq((await api('PUT', `/api/projects/${c.p}`, { publicos: [{ nombre: 'A' }, { nombre: 'a' }] })).status, 400, 'nombres repetidos');
      const conEstilo = (await api('PUT', `/api/projects/${c.p}`, { publicos: [{ nombre: 'Mayores', descripcion: '45+', estilo: { ritmo: ['normal', 'inventado'], largo: [] } }, { nombre: 'Jóvenes', descripcion: '18 a 35', estilo: { ritmo: ['rapido'], largo: ['corto'] } }] })).j;
      eq([conEstilo.publicos[0].estilo, conEstilo.publicos[1].estilo], [{ ritmo: ['normal'] }, { ritmo: ['rapido'], largo: ['corto'] }], 'el estilo se guarda limpio');
      eq((await sb.box.editorGet(`/api/editor/aprendizajes/${c.p}`)).j?.publicos?.map((x) => x.estilo?.ritmo), [['normal'], ['rapido']], 'le llegan al editor con su estilo');
      const base = { crudo_id: c.crudo, review: 'pendiente', file_url: `${sb.editor.base}/video.mp4` };
      const ej = await sb.box.editorApi('/api/editor/edicion', { ...base, clip_id: 'clip-pub-j', edicion_id: '0a1b2c3d-0000-4000-8000-000000000901', moment: { inicio_s: 1, fin_s: 9, publico: 'jovenes' } });
      const ex = await sb.box.editorApi('/api/editor/edicion', { ...base, clip_id: 'clip-pub-x', edicion_id: '0a1b2c3d-0000-4000-8000-000000000902', moment: { inicio_s: 1, fin_s: 9, publico: 'chicos' } });
      eq([ej.j?.publico, ex.j?.publico], ['jovenes', ''], 'la edición guarda el público válido');
      const ec = await sb.box.editorApi('/api/editor/edicion', { ...base, clip_id: 'clip-pub-c', edicion_id: '0a1b2c3d-0000-4000-8000-000000000903', moment: { inicio_s: 1, fin_s: 9, publico: 'jovenes', comparte: 'mayores' } });
      const ei = await sb.box.editorApi('/api/editor/edicion', { ...base, clip_id: 'clip-pub-i', edicion_id: '0a1b2c3d-0000-4000-8000-000000000904', moment: { inicio_s: 1, fin_s: 9, publico: 'jovenes', comparte: 'chicos' } });
      eq([ec.j?.publico, ei.j?.publico], ['jovenes,mayores', 'jovenes'], 'un tramo compartido queda para los dos públicos (uno inventado no)');
      const vid = () => [[new Blob([fakeMp4(1080, 1920, 7)], { type: 'video/mp4' }), 'crudo-pub.mp4']];
      const cj = (await api('POST', `/api/projects/${c.p}/reels`, form({ kind: 'crudo', publico: 'jovenes', etiqueta: 'Beccar', files: vid() }), true)).j[0];
      const cx = (await api('POST', `/api/projects/${c.p}/reels`, form({ kind: 'crudo', publico: 'chicos', files: vid() }), true)).j[0];
      eq([cj.publico, cj.etiqueta, cx.publico], ['jovenes', 'Beccar', ''], 'el crudo guarda el público elegido (opcional; uno inventado no)');
      eq((await sb.box.editorGet(`/api/editor/aprendizajes/${c.p}?crudo=${cj.id}`)).j?.publico_crudo, { clave: 'jovenes', nombre: 'Jóvenes' }, 'al editor le llega como pista');
      eq((await sb.box.editorGet(`/api/editor/aprendizajes/${c.p}?crudo=${cx.id}`)).j?.publico_crudo, null, 'sin público, nada');
      // descripción y qué buscar: se guardan recortadas y limpias; el editor las recibe
      const cd = (await api('POST', `/api/projects/${c.p}/reels`, form({ kind: 'crudo', descripcion: `  Caminando\u0007   por Beccar ${'x'.repeat(300)}`, buscar: `  Saluda al kiosco ${'y'.repeat(400)}`, files: vid() }), true)).j[0];
      eq([cd.descripcion.length, cd.descripcion.startsWith('Caminando por Beccar x'), cd.buscar.length, cd.buscar.startsWith('Saluda al kiosco y')], [200, true, 300, true], 'descripcion y buscar se guardan recortadas y sin control');
      eq([cj.descripcion, cj.buscar], ['', ''], 'son opcionales');
      const ed = (await sb.box.editorGet(`/api/editor/aprendizajes/${c.p}?crudo=${cd.id}`)).j;
      eq([ed.descripcion, ed.buscar], [cd.descripcion, cd.buscar], 'al editor le llegan descripcion y buscar');
      eq([(await sb.box.editorGet(`/api/editor/aprendizajes/${c.p}`)).j?.descripcion, (await sb.box.editorApi('/api/editor/estado', { reel_id: cd.id, estado: 'mirando', detalle: 'Mirando el video' })).status], ['', 200], 'sin crudo, vacío; estado mirando aceptado');
      // subida en partes (sin R2: el proxy corta los pedidos largos): orden, reanudar desde lo recibido y alta como crudo en cola
      const mp4 = Buffer.from(fakeMp4(1080, 1920, 7)), mitad = Math.floor(mp4.length / 2), bin = (b) => new Blob([b], { type: 'application/octet-stream' });
      const up = (await api('POST', `/api/projects/${c.p}/reels/partes`, { name: 'calle.mp4', size: mp4.length })).j;
      eq((await api('PUT', `/api/projects/${c.p}/reels/partes/${up.id}?desde=0`, bin(mp4.subarray(0, mitad)), true)).j?.recibido, mitad, 'primera parte');
      const fuera = await api('PUT', `/api/projects/${c.p}/reels/partes/${up.id}?desde=0`, bin(mp4.subarray(0, mitad)), true);
      eq([fuera.status, fuera.j?.recibido], [409, mitad], 'una parte repetida no se pega dos veces: dice desde dónde seguir');
      eq((await api('POST', `/api/projects/${c.p}/reels/partes/fin`, { ids: [up.id], kind: 'crudo' })).status, 400, 'sin terminar no se da de alta');
      await api('PUT', `/api/projects/${c.p}/reels/partes/${up.id}?desde=${mitad}`, bin(mp4.subarray(mitad)), true);
      const cp = (await api('POST', `/api/projects/${c.p}/reels/partes/fin`, { ids: [up.id], kind: 'crudo', descripcion: 'Recorrida', etiqueta: 'Boulogne' })).j?.[0];
      eq([cp?.kind, cp?.status, cp?.size, cp?.descripcion, cp?.etiqueta], ['crudo', 'en_cola', mp4.length, 'Recorrida', 'Boulogne'], 'el crudo en partes queda entero y en cola');
      // sin R2 el editor recibe un link firmado de ACM que baja el crudo; con la firma tocada, 403
      let jb; for (let i = 0; i < 40 && !(jb = sb.editor?.jobs.find((x) => x.body?.reel_id === cp.id)); i++) await sleep(100);
      yes(jb && /\/api\/editor\/crudo\/\d+\/[\w.-]+\?exp=\d+&sig=[0-9a-f]{64}$/.test(jb.body.url), `link firmado del crudo local: ${jb?.body?.url}`);
      const lk = new URL(jb.body.url), loc = sb.box.base + lk.pathname + lk.search;
      const bajado = await als.exit(() => fetch(loc));
      eq([bajado.status, (await bajado.arrayBuffer()).byteLength], [200, mp4.length], 'el link baja el crudo entero sin sesión');
      eq((await als.exit(() => fetch(loc.replace(/sig=(.)/, (_, c) => `sig=${c === '0' ? '1' : '0'}`)))).status, 403, 'firma tocada');
      eq((await api('POST', `/api/projects/${c.p}/reels/partes`, { name: 'virus.exe', size: 10 })).status, 400, 'solo videos');
      await api('DELETE', `/api/reels/${cp.id}`);
      for (const x of [cj, cx, cd]) await api('DELETE', `/api/reels/${x.id}`);
      eq(sb.box.sql("SELECT reel_id, via, user_name != '' AS quien FROM borrados WHERE reel_id = ?", cj.id).map((x) => [x.reel_id, x.via, x.quien]), [[cj.id, 'borrar uno', 1]], 'el borrado queda anotado con quién y cómo');
      const acc = (await api('POST', `/api/projects/${c.p}/accounts`, { network: 'youtube' })).j;
      eq((await api('PUT', `/api/accounts/${acc.id}`, { publico: 'chicos' })).status, 400, 'público que no existe');
      eq((await api('PUT', `/api/accounts/${acc.id}`, { publico: 'mayores' })).j?.publico, 'mayores', 'la cuenta le habla a mayores');
      const r = await api('POST', `/api/projects/${c.p}/posts`, { reel_id: ej.j.id, account_id: acc.id, scheduled_at: '2026-12-20 12:00' });
      eq([r.status, /público/.test(r.j?.error || '')], [400, true], 'una de jóvenes no va a la cuenta de mayores');
      { const rc = await api('POST', `/api/projects/${c.p}/posts`, { reel_id: ec.j.id, account_id: acc.id, scheduled_at: '2026-12-20 12:00' }); eq([/público/.test(rc.j?.error || ''), /aprobado/.test(rc.j?.error || '')], [false, true], 'la compartida pasa el control de público hacia mayores (frena solo porque falta aprobarla)'); }
      eq(planFits({ publico: 'mayores' }, { publico: 'jovenes,mayores' }) && !planFits({ publico: 'otros' }, { publico: 'jovenes,mayores' }), true, 'el reparto automático también la manda a los dos');
      await api('DELETE', `/api/accounts/${acc.id}`);
      // marca de los videos: color y largo en el proyecto, etiqueta en el crudo; al editor le llega todo junto
      eq((await api('PUT', `/api/projects/${c.p}`, { marca: { acento: 'verde' } })).status, 400, 'color inválido');
      eq((await api('PUT', `/api/projects/${c.p}`, { marca: { acento: '#c6e85a', largo_max_s: 60 } })).j?.marca, { acento: '#C6E85A', largo_max_s: 60 }, 'marca guardada');
      eq((await api('PUT', `/api/reels/${c.crudo}`, { etiqueta: '  Béccar   ❤️ ' })).status, 200, 'etiqueta del crudo');
      eq((await sb.box.editorGet(`/api/editor/aprendizajes/${c.p}?crudo=${c.crudo}`)).j?.marca, { acento: '#C6E85A', largo_max_s: 60, etiqueta: 'Béccar ❤️' }, 'al editor le llega la marca con la etiqueta');
      eq((await sb.box.editorGet(`/api/editor/aprendizajes/${c.p}`)).j?.marca?.etiqueta, undefined, 'sin crudo, sin etiqueta');
      // letra sobre el recuadro y fuente de los subtítulos: mismos controles que el color
      eq((await api('PUT', `/api/projects/${c.p}`, { marca: { acento: '#c6e85a', texto: 'negro' } })).status, 400, 'letra inválida');
      eq((await api('PUT', `/api/projects/${c.p}`, { marca: { acento: '#c6e85a', fuente: 'comic-sans' } })).status, 400, 'fuente inválida');
      eq((await api('PUT', `/api/projects/${c.p}`, { marca: { acento: '#c6e85a', texto: '#111111', fuente: 'bootzy', largo_max_s: 60 } })).j?.marca, { acento: '#C6E85A', largo_max_s: 60, texto: '#111111', fuente: 'bootzy' }, 'letra y fuente guardadas');
      eq((await sb.box.editorGet(`/api/editor/aprendizajes/${c.p}`)).j?.marca, { acento: '#C6E85A', largo_max_s: 60, texto: '#111111', fuente: 'bootzy' }, 'al editor le llegan letra y fuente');
      eq((await api('PUT', `/api/projects/${c.p}`, { marca: { acento: '#c6e85a', largo_max_s: 60 } })).j?.marca, { acento: '#C6E85A', largo_max_s: 60 }, 'sin letra ni fuente vuelve a lo de siempre');
      // tipo de público: sin estilo a mano arranca con el del tipo; el editor recibe lo aprendido de cada público
      const pt = (await api('PUT', `/api/projects/${c.p}`, { publicos: [{ nombre: 'Mayores', tipo: 'mayores' }, { nombre: 'Jóvenes', tipo: 'jovenes', estilo: { ritmo: ['normal'] } }] })).j.publicos;
      eq([pt[0].estilo.subtitulos, pt[1].estilo], [['grande', 'frase'], { ritmo: ['normal'] }], 'estilo del tipo, salvo que se toque a mano');
      eq(Object.keys((await sb.box.editorGet(`/api/editor/aprendizajes/${c.p}`)).j?.por_publico || {}), ['mayores', 'jovenes'], 'lo aprendido por público');
      // el karaoke es un modo: estilo «karaoke» guardado de antes vale como recuadro; chango existe; karaoke si/no por público
      const pk = (await api('PUT', `/api/projects/${c.p}`, { publicos: [{ nombre: 'Viejo', estilo: { subtitulos: ['karaoke', 'chango', 'inventado'], karaoke: ['no', 'tal vez'] } }, { nombre: 'Tipo', tipo: 'jovenes' }] })).j.publicos;
      eq([pk[0].estilo, pk[1].estilo.subtitulos], [{ subtitulos: ['recuadro', 'chango'], karaoke: ['no'] }, ['recuadro', 'chango', 'grande']], 'estilo con karaoke como modo y «karaoke» viejo traducido');
    }],
    [G('editor'), 'POST /api/editor/edicion con token crea el reel listo con source_id, clip_id y review pendiente', async () => {
      const b = { crudo_id: c.crudo, clip_id: 'clip-abc', moment: { inicio_s: 1, fin_s: 9 }, recipe: { id: 'rapido' }, review: 'aprobado', edicion_id: "0a1b2c3d-0000-4000-8000-000000000501", caption: 'Un corte', hashtags: 'club, deporte', file_url: `${sb.editor.base}/video.mp4`, cover_url: `${sb.editor.base}/portada.jpg`, duration: 8, expires_at: '2026-12-01 12:00' };
      const r = await sb.box.editorApi('/api/editor/edicion', b);
      eq(r.status, 200, `entrega (${r.j?.error})`);
      eq([r.j.kind, r.j.source_id, r.j.clip_id, r.j.review, r.j.storage, r.j.expires_at], ['listo', c.crudo, 'clip-abc', 'pendiente', 'r2', '2026-12-01 12:00'], 'reel creado');
      eq([JSON.parse(r.j.moment).fin_s, JSON.parse(r.j.recipe).id, r.j.hashtags, r.j.duration], [9, 'rapido', '#club #deporte', 8], 'datos');
      yes(r.j.cover && (await sb.box.raw(`/media/${r.j.cover}`)).status === 200, 'la portada no se sirve');
      eq((await sb.box.raw(`/media/${r.j.file}`)).status, 302, 'el video quedó en R2');
      yes((sb.simLog?.() || []).some((l) => l === `r2 PUT ${r.j.file}`), 'no se subió a R2');
      eq(r.j.review, 'pendiente', 'proyecto manual: sin aprobar aunque el editor mande aprobado');
      eq((await sb.box.editorApi('/api/editor/edicion', { ...b, edicion_id: undefined, crudo_id: 999999 })).status, 404, 'crudo inexistente');
      eq((await sb.box.editorApi('/api/editor/edicion', { ...b, edicion_id: undefined, clip_id: '' })).status, 400, 'sin clip_id');
      eq((await sb.box.editorApi('/api/editor/edicion', { ...b, edicion_id: undefined, review: 'x' })).status, 400, 'revisión inválida');
    }],
    [G('editor'), 'Decidir por versión: aprobar una y rechazar otra con «Rehacer» manda el pedido al editor; la versión nueva vuelve a Para aprobar con lo pedido', async () => {
      const ed = (n, extra = {}) => sb.box.editorApi('/api/editor/edicion', { crudo_id: c.crudo, clip_id: 'clip-redo', review: 'pendiente', file_url: `${sb.editor.base}/video.mp4`, edicion_id: `0a1b2c3d-0000-4000-8000-00000000070${n}`, title: `Versión ${n}`, ...extra });
      const v1 = (await ed(1)).j, v2 = (await ed(2)).j;
      const g0 = (await api('GET', `/api/projects/${c.p}/review`)).j.clips.find((x) => x.clip_id === 'clip-redo');
      eq([g0.reels.length, !!g0.crudo], [2, true], 'el recorte trae sus versiones y de qué crudo sale');
      eq((await api('POST', '/api/clips/clip-redo/review', { decisiones: [{ id: v2.id, decision: 'rechazar', comentario: '' }] })).status, 400, 'rechazar sin comentario');
      eq((await api('POST', '/api/clips/clip-redo/review', { decisiones: [{ id: v2.id, decision: 'quizas' }] })).status, 400, 'decisión inválida');
      const n0 = sb.editor.redos.length;
      const r = await api('POST', '/api/clips/clip-redo/review', { decisiones: [{ id: v1.id, decision: 'aprobar' }, { id: v2.id, decision: 'rechazar', comentario: 'Más corto y sin música', rehacer: true }] });
      eq([r.status, r.j.reels.map((x) => x.review), r.j.rehaciendo], [200, ['aprobado', 'rechazado'], 1], 'una va, la otra se rehace');
      yes(r.j.programado && 'publicaciones' in r.j.programado, 'dice dónde sale lo aprobado');
      for (let i = 0; i < 50 && sb.editor.redos.length === n0; i++) await sleep(20);
      const pedido = sb.editor.redos.at(-1);
      eq([pedido.auth, pedido.body.edicion_id, pedido.body.pedido, /^https?:/.test(pedido.body.url)], [`Bearer ${EDITOR_TOKEN}`, v2.editor_edition_id, 'Más corto y sin música', true], 'el editor recibe qué rehacer, el pedido y el crudo');
      const g1 = (await api('GET', `/api/projects/${c.p}/review`)).j;
      eq([g1.clips.some((x) => x.clip_id === 'clip-redo'), g1.rehaciendo.find((x) => x.clip_id === 'clip-redo')?.reels.find((x) => x.id === v2.id)?.redo], [false, 'pedido'], 'figura «rehaciéndose»');
      const v3 = (await ed(3, { rehace_de: v2.editor_edition_id, entendido: 'Cambio: más corto, sin música.' })).j;
      const g2 = (await api('GET', `/api/projects/${c.p}/review`)).j;
      const cl = g2.clips.find((x) => x.clip_id === 'clip-redo');
      eq([cl?.reels.find((x) => x.id === v3.id)?.review, cl?.reels.find((x) => x.id === v3.id)?.redo_pedido, cl?.reels.find((x) => x.id === v3.id)?.redo_detail], ['pendiente', 'Más corto y sin música', 'Cambio: más corto, sin música.'], 'la nueva vuelve a Para aprobar con lo pedido');
      eq([g2.rehaciendo.some((x) => x.clip_id === 'clip-redo'), cl.reels.find((x) => x.id === v2.id).redo], [false, 'hecho'], 'la rechazada ya no está rehaciéndose');
      for (const x of [v1, v2, v3]) await api('DELETE', `/api/reels/${x.id}`);
    }],
    [G('editor'), 'Rechazar sin tildar «Rehacer» no llama al editor; lo no decidido queda pendiente (no se aprueba solo); si el editor falla queda el motivo y se reintenta', async () => {
      const ed = (n) => sb.box.editorApi('/api/editor/edicion', { crudo_id: c.crudo, clip_id: 'clip-redo2', review: 'pendiente', file_url: `${sb.editor.base}/video.mp4`, edicion_id: `0a1b2c3d-0000-4000-8000-00000000080${n}` });
      const a = (await ed(1)).j, b = (await ed(2)).j, d = (await ed(3)).j;
      const n0 = sb.editor.redos.length;
      const r = await api('POST', '/api/clips/clip-redo2/review', { decisiones: [{ id: a.id, decision: 'rechazar', comentario: 'La placa tapa la cara' }] });
      eq([r.j.reels.map((x) => x.review), r.j.rehaciendo], [['rechazado', 'pendiente', 'pendiente'], 0], 'solo la elegida; las otras siguen esperando');
      await sleep(150); eq(sb.editor.redos.length, n0, 'sin casilla no se rehace');
      eq((await api('POST', '/api/clips/clip-redo2/review', { decision: 'rechazar', rechazar_ids: [b.id], comentario: 'x' })).j.reels.map((x) => x.review), ['rechazado', 'rechazado', 'pendiente'], 'formato viejo: rechazar marcadas ya no aprueba las demás');
      sb.editor.setRedoStatus(404);
      await api('POST', '/api/clips/clip-redo2/review', { decisiones: [{ id: d.id, decision: 'rechazar', comentario: 'Más corto', rehacer: true }] });
      let g; for (let i = 0; i < 50; i++) { g = (await api('GET', `/api/projects/${c.p}/review`)).j.rehaciendo.find((x) => x.clip_id === 'clip-redo2'); if (g?.reels.find((x) => x.id === d.id)?.redo === 'error') break; await sleep(20); }
      const x = g.reels.find((y) => y.id === d.id);
      yes(x.redo === 'error' && /ya no tiene/.test(x.redo_detail), `queda el motivo (${x.redo}: ${x.redo_detail})`);
      sb.editor.setRedoStatus(202);
      eq((await api('POST', `/api/reels/${d.id}/rehacer`, {})).status, 200, 'reintentar');
      eq(sb.box.sql('SELECT redo FROM reels WHERE id = ?', d.id)[0].redo, 'pedido', 'vuelve a estar pedido');
      eq((await sb.box.editorApi('/api/editor/rehecho', { edicion_id: d.editor_edition_id, ok: false, detalle: 'El Estudio no anda' })).status, 200, 'el editor avisa que falló');
      eq(sb.box.sql('SELECT redo, redo_detail FROM reels WHERE id = ?', d.id)[0], { redo: 'error', redo_detail: 'El Estudio no anda' }, 'con su motivo');
      for (const y of [a, b, d]) await api('DELETE', `/api/reels/${y.id}`);
    }],
    [G('editor'), 'El vencimiento que manda el editor en UTC (ISO con Z) se guarda en hora local; uno ya local queda igual', async () => {
      const b = { crudo_id: c.crudo, clip_id: 'clip-utc', review: 'pendiente', file_url: `${sb.editor.base}/video.mp4` };
      const r = await sb.box.editorApi('/api/editor/edicion', { ...b, edicion_id: '0a1b2c3d-0000-4000-8000-000000000601', expires_at: '2026-12-01T15:00:00.000Z' });
      eq([r.status, r.j?.expires_at], [200, '2026-12-01 12:00'], 'UTC 15:00 = 12:00 en Buenos Aires');
      const r2 = await sb.box.editorApi('/api/editor/edicion', { ...b, edicion_id: '0a1b2c3d-0000-4000-8000-000000000602', expires_at: '2026-12-01 12:00' });
      eq(r2.j?.expires_at, '2026-12-01 12:00', 'ya local: igual');
      for (const x of [r.j, r2.j]) await api('DELETE', `/api/reels/${x.id}`);
    }],
    [G('editor'), 'Un reintento con el mismo edicion_id devuelve el reel ya creado (200), sin duplicar', async () => {
      const b = { crudo_id: c.crudo, clip_id: 'clip-abc', file_url: `${sb.editor.base}/video.mp4`, edicion_id: "0a1b2c3d-0000-4000-8000-000000000501" };
      const antes = (await api('GET', `/api/projects/${c.p}/reels`)).j.length;
      const r = await sb.box.editorApi('/api/editor/edicion', b);
      eq([r.status, r.j?.editor_edition_id], [200, '0a1b2c3d-0000-4000-8000-000000000501'], 'reintento');
      eq((await api('GET', `/api/projects/${c.p}/reels`)).j.length, antes, 'no se duplicó');
    }],
    [G('editor'), 'Con revisión automática se acepta aprobado; rechazado queda rechazado', async () => {
      eq((await api('PUT', `/api/projects/${c.p}`, { review_mode: 'auto' })).status, 200, 'modo auto');
      const mk = (review, edicion_id, clip_id = 'clip-r2') => sb.box.editorApi('/api/editor/edicion', { crudo_id: c.crudo, clip_id, review, edicion_id, file_url: `${sb.editor.base}/video.mp4` });
      eq((await mk('aprobado', "0a1b2c3d-0000-4000-8000-000000000601")).j?.review, 'aprobado', 'aprobado en auto');
      eq((await mk('rechazado', "0a1b2c3d-0000-4000-8000-000000000602")).j?.review, 'rechazado', 'rechazado');
      eq((await mk('pendiente', "0a1b2c3d-0000-4000-8000-000000000603")).j?.review, 'pendiente', 'pendiente');
      // 1 de cada 4 recortes igual lo mira una persona (por el clip_id: «clip-r» cae en la muestra)
      eq((await mk('aprobado', "0a1b2c3d-0000-4000-8000-000000000604", 'clip-r')).j?.review, 'pendiente', 'muestra para una persona en automático');
      await api('PUT', `/api/projects/${c.p}`, { review_mode: 'manual' });
    }],
    [G('editor'), 'SSRF: un file_url o cover_url de otro servidor da 400 y ACM no lo pide', async () => {
      const ajeno = await new Promise((res) => { const hits = []; const s = http.createServer((q, w) => { hits.push(q.url); w.end('x'); }); s.listen(0, '127.0.0.1', () => res({ s, hits, base: `http://127.0.0.1:${s.address().port}` })); });
      try {
        const b = { crudo_id: c.crudo, clip_id: 'clip-x', edicion_id: "0a1b2c3d-0000-4000-8000-000000000701", file_url: `${ajeno.base}/video.mp4` };
        eq((await sb.box.editorApi('/api/editor/edicion', b)).status, 400, 'file_url ajeno');
        eq((await sb.box.editorApi('/api/editor/edicion', { ...b, file_url: `${sb.editor.base}/video.mp4`, cover_url: `${ajeno.base}/p.jpg` })).status, 400, 'cover_url ajeno');
        eq(ajeno.hits, [], 'ACM no tendría que haber pedido nada al servidor ajeno');
      } finally { ajeno.s.close(); }
    }],
    [G('editor'), 'Sin EDITOR_URL el crudo queda en cola y no hay error', async () => {
      const box = await startSandbox({ ...sb.bases, editor: '' });
      try {
        const p = (await box.api('POST', '/api/login', { password: box.password }), (await box.api('POST', '/api/projects', (() => { const f = new FormData(); f.set('name', 'Sin editor'); return f; })(), true)).j.id);
        const mp4 = fakeMp4(1080, 1920, 20);
        const up = await box.api('POST', `/api/projects/${p}/reels/uploads`, { files: [{ name: 'c.mp4', size: mp4.length, type: 'video/mp4' }] });
        await fetch(up.j[0].url, { method: 'PUT', headers: { 'Content-Type': 'video/mp4' }, body: mp4 });
        const done = await box.api('POST', `/api/projects/${p}/reels/complete`, { kind: 'crudo', items: [{ key: up.j[0].key, name: 'c.mp4', duration: 20 }] });
        eq([done.status, done.j?.[0]?.status], [200, 'en_cola'], 'en cola');
        await sleep(300);
        eq((await box.api('GET', `/api/projects/${p}/reels`)).j[0].status, 'en_cola', 'sigue en cola, sin error');
        eq((await box.api('POST', `/api/reels/${done.j[0].id}/editar`, { clave: '2006' })).status, 409, 'mandar al editor sin editor conectado: 409');
      } finally { await box.stop(); }
    }],
    [G('editor'), 'Borrar versiones: con la clave borra todas las ediciones del crudo y deja el crudo; sin clave 403', async () => {
      const cr = sb.box.write("INSERT INTO reels (project_id, title, file, kind) VALUES (?, 'Crudo bv', 'bv.mp4', 'crudo')", c.p).lastInsertRowid;
      for (const t of ['A', 'B', 'C']) sb.box.write("INSERT INTO reels (project_id, title, file, kind, source_id) VALUES (?, ?, ?, 'listo', ?)", c.p, `V${t}`, `v${t}.mp4`, cr);
      eq((await api('POST', `/api/reels/${cr}/borrar-versiones`, {})).status, 403, 'sin clave');
      const r = await api('POST', `/api/reels/${cr}/borrar-versiones`, { clave: '2006' });
      eq([r.status, r.j?.borrados], [200, 3], 'borra las 3');
      eq(sb.box.sql('SELECT count(*) n FROM reels WHERE source_id = ?', cr)[0].n, 0, 'sin versiones');
      eq(sb.box.sql('SELECT count(*) n FROM reels WHERE id = ?', cr)[0].n, 1, 'el crudo queda');
    }],
    [G('editor'), 'Descargar: baja el original del crudo con su nombre; uno archivado da 410 y uno inexistente 404', async () => {
      const r = await sb.box.raw(`/api/reels/${c.crudo}/descargar`);
      // en R2 redirige a un link firmado que fuerza la descarga; del disco, la manda directo como adjunto
      const disp = r.status === 302 ? decodeURIComponent(new URL(r.headers.get('location')).searchParams.get('response-content-disposition') || '') : r.headers.get('content-disposition') || '';
      yes([200, 302].includes(r.status) && /attachment/.test(disp), `descarga: ${r.status} ${disp}`);
      const arch = sb.box.write("INSERT INTO reels (project_id, title, file, kind, archived_at) VALUES (?, 'Viejo', 'v.mp4', 'crudo', '2026-01-01 00:00')", c.p).lastInsertRowid;
      eq((await api('GET', `/api/reels/${arch}/descargar`)).status, 410, 'archivado');
      eq((await api('GET', '/api/reels/999999/descargar')).status, 404, 'inexistente');
    }],
    [G('editor'), 'Mandar al editor otra vez: el general lo manda y el crudo vuelve a la cola; un reel listo o inexistente da 404', async () => {
      eq((await api('POST', `/api/reels/${c.crudo}/editar`)).status, 403, 'sin clave');
      eq((await api('POST', `/api/reels/${c.crudo}/editar`, { clave: '2005' })).status, 403, 'clave mal');
      eq((await api('POST', `/api/reels/${c.crudo}/editar`, { clave: '2006' })).status, 200, 'mandado');
      eq((await api('POST', '/api/reels/999999/editar', { clave: '2006' })).status, 404, 'inexistente');
      const listo = sb.box.write("INSERT INTO reels (project_id, title, file, kind) VALUES (?, 'L', 'l.mp4', 'listo')", c.p).lastInsertRowid;
      eq((await api('POST', `/api/reels/${listo}/editar`, { clave: '2006' })).status, 404, 'un listo no es un crudo');
    }],
    [G('editor'), 'Cuando el editor avisa «error» o ACM no logra mandarle el crudo, queda un aviso `falla` con el nombre del crudo', async () => {
      eq((await sb.box.editorApi('/api/editor/estado', { reel_id: c.crudo, estado: 'error', detalle: 'se cayó el Estudio' })).status, 200, 'error');
      const a = sb.box.sql("SELECT kind, project_id, text FROM alerts WHERE kind = 'falla' AND project_id = ?", c.p);
      yes(a.length === 1 && /se cayó el Estudio/.test(a[0].text), `aviso del editor: ${JSON.stringify(a)}`);
      await sb.box.editorApi('/api/editor/estado', { reel_id: c.crudo, estado: 'listo' });
      const box = await startSandbox({ ...sb.bases, editor: 'http://127.0.0.1:1' });
      try {
        const p = (await box.api('POST', '/api/login', { password: box.password }), (await box.api('POST', '/api/projects', (() => { const f = new FormData(); f.set('name', 'Editor caído'); return f; })(), true)).j.id);
        const mp4 = fakeMp4(1080, 1920, 20);
        const up = await box.api('POST', `/api/projects/${p}/reels/uploads`, { files: [{ name: 'c.mp4', size: mp4.length, type: 'video/mp4' }] });
        await fetch(up.j[0].url, { method: 'PUT', headers: { 'Content-Type': 'video/mp4' }, body: mp4 });
        await box.api('POST', `/api/projects/${p}/reels/complete`, { kind: 'crudo', items: [{ key: up.j[0].key, name: 'c.mp4', duration: 20 }] });
        let f = []; for (let i = 0; i < 30 && !f.length; i++) { await sleep(200); f = box.sql("SELECT text FROM alerts WHERE kind = 'falla' AND project_id = ?", p); }
        yes(f.length === 1 && /No se pudo mandar el crudo «Crudo \d+»/.test(f[0].text), `aviso al fallar el envío: ${JSON.stringify(f)}`);
      } finally { await box.stop(); }
    }],
    [G('editor'), 'Con una edición aprobada que llega en un proyecto automático, GET /plan devuelve lo programado (y no repite si llega de nuevo)', async () => {
      await api('PUT', `/api/projects/${c.p}`, { review_mode: 'auto' });
      const id = "0a1b2c3d-0000-4000-8000-000000000801";
      const r = await sb.box.editorApi('/api/editor/edicion', { crudo_id: c.crudo, clip_id: 'clip-plan', review: 'aprobado', edicion_id: id, file_url: `${sb.editor.base}/video.mp4` });
      eq([r.status, r.j?.review], [200, 'aprobado'], 'edición aprobada');
      const hoy = (await api('GET', '/api/clock')).j.now.slice(0, 10), manana = new Date(new Date(hoy + 'T12:00:00Z').getTime() + 864e5).toISOString().slice(0, 10);
      const plan = async () => [...(await api('GET', `/api/projects/${c.p}/plan?date=${hoy}`)).j, ...(await api('GET', `/api/projects/${c.p}/plan?date=${manana}`)).j].filter((x) => x.reel_id === r.j.id);
      const antes = await plan();
      yes(antes.length >= 1 && antes.every((x) => x.scheduled_at.slice(11) >= '08:00' && x.scheduled_at.slice(11) <= '23:00'), `no quedó programada en horario: ${JSON.stringify(antes)}`);
      eq(new Set(antes.map((x) => x.network)).size, antes.length, 'una vez por red');
      await sb.box.editorApi('/api/editor/edicion', { crudo_id: c.crudo, clip_id: 'clip-plan', review: 'aprobado', edicion_id: id, file_url: `${sb.editor.base}/video.mp4` });
      eq((await plan()).length, antes.length, 'el reintento no duplica');
      await api('PUT', `/api/projects/${c.p}`, { review_mode: 'manual' });
    }],
    [G('editor'), 'Una edición vencida que ya estaba programada no sale: el tick la bloquea', async () => {
      await api('PUT', `/api/projects/${c.p}`, { review_mode: 'auto' });
      const r = await sb.box.editorApi('/api/editor/edicion', { crudo_id: c.crudo, clip_id: 'clip-venc', review: 'aprobado', edicion_id: "0a1b2c3d-0000-4000-8000-000000000802", file_url: `${sb.editor.base}/video.mp4`, expires_at: '2020-01-01 00:00' });
      await api('PUT', `/api/projects/${c.p}`, { review_mode: 'manual' });
      eq(r.status, 200, 'entrega');
      eq((await api('GET', `/api/projects/${c.p}/posts`)).j.filter((x) => x.reel_id === r.j.id).length, 0, 'el planificador no programa vencidos');
      const P = await api('POST', `/api/projects/${c.p}/posts`, [{ reel_id: r.j.id, account_id: c.acc.youtube, scheduled_at: '2030-01-10 10:00' }]);
      eq(P.status, 200, `programar a mano (${P.j?.error})`);
      const p = (await api('GET', `/api/projects/${c.p}/posts`)).j.find((x) => x.reel_id === r.j.id);
      eq((await api('POST', `/api/posts/${p.id}/now`, {})).status, 200, 'publicar ahora');
      const inside = withinWindow((await api('GET', '/api/clock')).j.now);
      let q; for (let i = 0; i < 20; i++) { await sleep(500); q = (await api('GET', `/api/projects/${c.p}/posts`)).j.find((x) => x.id === p.id); if (q.status !== 'programado') break; }
      if (inside) yes(q.status === 'bloqueado' && /venci/.test(q.note), `estado ${q.status}, nota ${q.note}`);
      else eq(q.status, 'programado', 'fuera de horario espera');
    }],
    [G('compartir'), 'Link para aprobar sin cuenta: pide código, ve solo su proyecto, aprueba lo pendiente (opinión del dirigente) y no cambia lo ya decidido; «solo mirar» no aprueba; desactivado no abre', async () => {
      const pub = (method, url, body, code) => als.exit(async () => { const r = await fetch(sb.box.base + url, { method, headers: { 'content-type': 'application/json', ...(code ? { 'x-share-code': code } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch {} return { status: r.status, j }; });
      const r = await api('POST', '/api/projects', form({ name: 'Compartir', kind: 'politica' }), true); c.sh = r.j.id;
      const up = await api('POST', `/api/projects/${c.sh}/reels`, form({ files: [1, 2, 3].map((n) => [new Blob([fakeMp4(1080, 1920, 6 + n)], { type: 'video/mp4' }), `s${n}.mp4`]) }), true);
      c.shReels = up.j.map((x) => x.id);
      for (const [n, id] of c.shReels.entries()) await api('PUT', `/api/reels/${id}`, { clip_id: 'clip-sh', moment: { inicio_s: 1, fin_s: 20, tema: 'Cuota' }, recipe: { variables: { gancho: 'directo', subtitulos: ['karaoke', 'placa', 'minimo'][n], musica: 'sin', ritmo: 'normal', largo: 'completo' } } });
      eq((await api('POST', `/api/projects/${c.sh}/shares`, { code: '123' })).status, 400, 'código corto');
      const l = (await api('POST', `/api/projects/${c.sh}/shares`, { label: 'Juan', can: 'revisar', calendar: true, code: 'clave-123', days: 30 })).j;
      const t = l.path.split('/')[2];
      eq((await pub('GET', `/pub/share/${t}`)).status, 401, 'sin código');
      eq((await pub('GET', `/pub/share/${t}`, null, 'mala-123')).status, 401, 'código malo');
      const g = await pub('GET', `/pub/share/${t}`, null, 'clave-123');
      eq([g.status, g.j.pending.length, g.j.pending[0].reels.length, g.j.can], [200, 1, 3, 'revisar'], 've el recorte pendiente');
      eq(JSON.stringify(g.j).includes('recipe'), false, 'no muestra la receta interna');
      const v = g.j.pending[0].reels[0].video;
      eq((await als.exit(() => fetch(sb.box.base + v))).status, 200, 'el video de su proyecto');
      eq((await als.exit(() => fetch(sb.box.base + `/s/${t}/media/acm.db`))).status, 404, 'un archivo que no es suyo');
      eq((await pub('POST', `/pub/share/${t}/clips/clip-ap`, { decision: 'aprobar' }, 'clave-123')).status, 404, 'un recorte de otro proyecto');
      const ok = await pub('POST', `/pub/share/${t}/clips/clip-sh`, { decision: 'aprobar', nombre: 'Juan' }, 'clave-123');
      eq([ok.status, ok.j.reels.map((x) => x.review)], [200, ['aprobado', 'aprobado', 'aprobado']], 'aprobado desde el link');
      eq(sb.box.sql("SELECT count(*) n FROM learnings WHERE project_id = ? AND origin = 'opinion_dirigente'", c.sh)[0].n > 0, true, 'opinión del dirigente');
      eq(sb.box.sql('SELECT comentario FROM clip_reviews WHERE clip_id = ? ORDER BY id DESC LIMIT 1', 'clip-sh')[0].comentario, '(por link: Juan)', 'queda quién decidió');
      eq((await pub('POST', `/pub/share/${t}/clips/clip-sh`, { decision: 'rechazar', comentario: 'no' }, 'clave-123')).status, 409, 'lo ya decidido no se cambia desde el link');
      const ver = (await api('POST', `/api/projects/${c.sh}/shares`, { can: 'ver' })).j.path.split('/')[2];
      eq((await pub('POST', `/pub/share/${ver}/clips/clip-sh`, { decision: 'aprobar' })).status, 403, 'solo mirar');
      await api('DELETE', `/api/shares/${l.id}`);
      eq((await pub('GET', `/pub/share/${t}`, null, 'clave-123')).status, 404, 'desactivado');
    }],
    [G('compartir'), 'Calendario .ics: GET no crea nada, POST crea el link; el feed trae las publicaciones y un token malo da 404', async () => {
      eq((await api('GET', `/api/projects/${c.sh}/ics`)).j.path, '', 'GET solo lee');
      const acc = (await api('POST', `/api/projects/${c.sh}/accounts`, { network: 'instagram' })).j.id;
      const day = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);
      // otro recorte: dos versiones del mismo recorte no pueden salir el mismo día
      const otro = (await api('POST', `/api/projects/${c.sh}/reels`, form({ files: [[new Blob([fakeMp4(1080, 1920, 12)], { type: 'video/mp4' }), 'ics.mp4']] }), true)).j[0].id;
      await api('PUT', `/api/reels/${otro}`, { clip_id: 'clip-ics', moment: { inicio_s: 1, fin_s: 20, tema: 'Otro' } });
      await api('PUT', `/api/reels/${otro}`, { review: 'aprobado' });
      eq((await api('POST', `/api/projects/${c.sh}/posts`, [{ reel_id: c.shReels[0], account_id: acc, scheduled_at: `${day} 12:00` }, { reel_id: otro, account_id: acc, scheduled_at: `${day} 16:00` }])).status, 200, 'dos programadas');
      const path_ = (await api('POST', `/api/projects/${c.sh}/ics`, {})).j.path;
      const feed = await als.exit(async () => (await fetch(sb.box.base + path_)).text());
      eq([feed.startsWith('BEGIN:VCALENDAR'), (feed.match(/BEGIN:VEVENT/g) || []).length, feed.includes('\r\n')], [true, 2, true], 'feed con las dos');
      eq((await als.exit(() => fetch(sb.box.base + '/ics/nada.ics'))).status, 404, 'token malo');
    }],
    [G('compartir'), 'Intercambiar dos publicaciones de la misma cuenta: cada una toma la hora de la otra (se validan sin contarse entre sí)', async () => {
      const L = (await api('GET', `/api/projects/${c.sh}/posts`)).j.filter((x) => x.status === 'programado');
      const [a, b] = L;
      const s = await api('POST', '/api/posts/swap', { a: a.id, b: b.id });
      eq(s.status, 200, 'intercambio');
      const M = Object.fromEntries((await api('GET', `/api/projects/${c.sh}/posts`)).j.map((x) => [x.id, x.scheduled_at]));
      eq([M[a.id], M[b.id]], [b.scheduled_at, a.scheduled_at], 'horas cruzadas');
      eq((await api('POST', '/api/posts/swap', { a: a.id, b: a.id })).status, 404, 'consigo misma');
      // correr el día entero: las dos pasan al día siguiente con su hora; un día sin publicaciones da 400
      const day = a.scheduled_at.slice(0, 10), next = new Date(new Date(day + 'T12:00:00Z').getTime() + 864e5).toISOString().slice(0, 10);
      const mv = await api('POST', `/api/projects/${c.sh}/posts/move-day`, { from: day, to: next });
      eq([mv.status, mv.j.moved.length, mv.j.moved.every((m) => m.to.startsWith(next) && m.to.slice(11) === m.from.slice(11))], [200, 2, true], 'día corrido con las mismas horas');
      eq((await api('POST', `/api/projects/${c.sh}/posts/move-day`, { from: day, to: next })).status, 400, 'el día ya quedó vacío');
      // el informe del link: solo si se pidió
      const rep = (await api('POST', `/api/projects/${c.sh}/shares`, { can: 'ver', report: true })).j.path.split('/')[2];
      const sin = (await api('POST', `/api/projects/${c.sh}/shares`, { can: 'ver' })).j.path.split('/')[2];
      const gr = await als.exit(async () => (await fetch(sb.box.base + `/pub/share/${rep}`)).json());
      const gs = await als.exit(async () => (await fetch(sb.box.base + `/pub/share/${sin}`)).json());
      eq([gr.report?.days, gs.report], [30, null], 'el informe solo en el link que lo pide');
      eq((await api('DELETE', `/api/projects/${c.sh}`)).j?.ok, true, 'se borra el proyecto de prueba (no deja publicaciones para los casos que siguen)');
    }],
    [G('comentarios'), 'Comentarios en un segundo y referencias: el equipo y el link que revisa comentan, «solo mirar» no, otro proyecto no; le llegan al editor con las referencias', async () => {
      const pub = (method, url, body) => als.exit(async () => { const r = await fetch(sb.box.base + url, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch {} return { status: r.status, j }; });
      const p = (await api('POST', '/api/projects', form({ name: 'Comentar', kind: 'politica' }), true)).j.id;
      const q = (await api('POST', '/api/projects', form({ name: 'Otro', kind: 'politica' }), true)).j.id;
      const up = await api('POST', `/api/projects/${p}/reels`, form({ files: [1, 2].map((n) => [new Blob([fakeMp4(1080, 1920, 10)], { type: 'video/mp4' }), `k${n}.mp4`]) }), true);
      const [r1, r2] = up.j.map((x) => x.id);
      for (const id of [r1, r2]) await api('PUT', `/api/reels/${id}`, { clip_id: 'clip-tc', moment: { tema: 'Cuota' } });
      const otro = (await api('POST', `/api/projects/${q}/reels`, form({ files: [[new Blob([fakeMp4(1080, 1920, 10)], { type: 'video/mp4' }), 'o.mp4']] }), true)).j[0].id;
      await api('PUT', `/api/reels/${otro}`, { clip_id: 'clip-otro' });
      const c1 = await api('POST', `/api/reels/${r1}/comments`, { at_s: 2.46, text: 'acá tapa la cara' });
      eq([c1.status, c1.j.at_s, c1.j.author], [200, 2.5, 'G1'], 'comenta el equipo con el nombre de quien escribe (redondea a décimas)');
      eq((await api('POST', `/api/reels/${r1}/comments`, { at_s: 3, text: '  ' })).status, 400, 'sin texto');
      eq((await api('POST', `/api/reels/${r1}/comments`, { at_s: 40, text: 'x' })).status, 400, 'pasa el largo del video');
      eq((await api('POST', `/api/reels/${r1}/comments`, { at_s: -1, text: 'x' })).status, 400, 'segundo negativo');
      const rv = (await api('GET', `/api/projects/${p}/review`)).j;
      eq(rv.clips[0].reels.find((r) => r.id === r1).comments.map((x) => x.text), ['acá tapa la cara'], 'Para aprobar trae los comentarios');
      const rev = (await api('POST', `/api/projects/${p}/shares`, { can: 'revisar' })).j.path.split('/')[2];
      const ver = (await api('POST', `/api/projects/${p}/shares`, { can: 'ver' })).j.path.split('/')[2];
      const pc = await pub('POST', `/pub/share/${rev}/reels/${r2}/comments`, { at_s: 1, text: 'más rápido el arranque', nombre: 'Ana' });
      eq([pc.status, pc.j.author], [200, 'Ana'], 'comenta el dirigente desde el link');
      eq((await pub('POST', `/pub/share/${ver}/reels/${r2}/comments`, { at_s: 1, text: 'x' })).status, 403, 'solo mirar no comenta');
      eq((await pub('POST', `/pub/share/${rev}/reels/${otro}/comments`, { at_s: 1, text: 'x' })).status, 404, 'un reel de otro proyecto');
      const g = (await pub('GET', `/pub/share/${rev}`)).j;
      eq(g.pending[0].reels.map((r) => r.comments.length), [1, 1], 'el link muestra los comentarios');
      eq((await api('POST', `/api/projects/${p}/refs`, { url: 'javascript:alert(1)' })).status, 400, 'referencia que no es http');
      eq((await api('POST', `/api/projects/${p}/refs`, { url: 'https://www.tiktok.com/@x/video/1', note: 'cómo arranca' })).status, 200, 'referencia');
      eq((await api('POST', `/api/projects/${p}/refs`, { url: 'https://www.tiktok.com/@x/video/1' })).status, 409, 'la misma dos veces');
      const ed = (await sb.box.editorGet(`/api/editor/aprendizajes/${p}`)).j;
      eq([ed.pedidos.comentarios.length, ed.referencias.map((r) => [r.network, r.note])], [2, [['tiktok', 'cómo arranca']]], 'al editor le llegan comentarios y referencias');
      await api('POST', '/api/clips/clip-tc/review', { decision: 'aprobar' });
      eq((await pub('POST', `/pub/share/${rev}/reels/${r2}/comments`, { at_s: 1, text: 'tarde' })).status, 409, 'ya decidido no se comenta desde el link');
      for (const x of [p, q]) eq((await api('DELETE', `/api/projects/${x}`)).j?.ok, true, 'borrar el proyecto de prueba');
    }],
    [G('comentarios'), 'Rechazar con solo comentarios en la línea de tiempo vale (son el motivo y castigan solo lo que nombran); el dirigente vota la portada desde el link; el usuario editor borra comentarios; un rehacer trabado ofrece reintentar', async () => {
      const pub = (method, url, body) => als.exit(async () => { const r = await fetch(sb.box.base + url, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch {} return { status: r.status, j }; });
      const p = (await api('POST', '/api/projects', form({ name: 'Marcas', kind: 'politica' }), true)).j.id;
      const receta = (s) => JSON.stringify({ variables: { gancho: 'mejor', subtitulos: s, musica: 'sin', ritmo: 'normal', portada_luz: 'calido', portada_plano: 'medio', portada_lado: 'izq' } });
      const mk = (clip, s, extra = '') => sb.box.write(`INSERT INTO reels (project_id, title, file, cover, kind, clip_id, recipe, review, duration${extra ? ', redo, redo_pedido, redo_at' : ''}) VALUES (?, 'V', 'v.mp4', 'v.jpg', 'listo', ?, ?, 'pendiente', 20${extra ? `, ${extra}` : ''})`, p, clip, receta(s)).lastInsertRowid;
      const a = mk('clip-mk', 'grande'), b = mk('clip-mk', 'placa');
      eq((await api('POST', `/api/reels/${a}/comments`, { at_s: 3, text: 'los subtítulos tapan la cara' })).status, 200, 'comentario en un segundo');
      eq((await api('POST', '/api/clips/clip-mk/review', { decisiones: [{ id: b, decision: 'rechazar', comentario: '' }] })).status, 400, 'sin comentario ni marcas no se rechaza');
      const r = await api('POST', '/api/clips/clip-mk/review', { decisiones: [{ id: a, decision: 'rechazar', comentario: '' }, { id: b, decision: 'aprobar' }] });
      eq(r.status, 200, 'con marcas en la línea de tiempo sí');
      yes(/Ver comentarios: 0:03 los subtítulos tapan la cara/.test(sb.box.sql('SELECT review_note n FROM reels WHERE id = ?', a)[0].n), 'el motivo son los comentarios');
      eq(sb.box.sql("SELECT variable, trials FROM learnings WHERE project_id = ? AND wins = 0 ORDER BY variable", p).map((x) => [x.variable, x.trials]), [['subtitulos', 1]], 'castiga solo los subtítulos');
      // portada desde el link
      const c2 = mk('clip-pv', 'minimo');
      const rev = (await api('POST', `/api/projects/${p}/shares`, { can: 'revisar' })).j.path.split('/')[2];
      const ver = (await api('POST', `/api/projects/${p}/shares`, { can: 'ver' })).j.path.split('/')[2];
      eq((await pub('GET', `/pub/share/${rev}`)).j.pending.find((x) => x.clip_id === 'clip-pv').reels[0].portada_voto, '', 'el link trae el voto');
      eq((await pub('POST', `/pub/share/${ver}/reels/${c2}/portada`, { voto: 'si' })).status, 403, 'solo mirar no vota');
      eq((await pub('POST', `/pub/share/${rev}/reels/${c2}/portada`, { voto: 'quizas' })).status, 400, 'voto inválido');
      eq((await pub('POST', `/pub/share/${rev}/reels/${c2}/portada`, { voto: 'si' })).status, 200, 'vota el dirigente');
      eq(sb.box.sql("SELECT origin, wins, trials FROM learnings WHERE project_id = ? AND variable = 'portada_luz'", p), [{ origin: 'opinion_dirigente', wins: 1, trials: 1 }], 'cuenta como opinión del dirigente');
      eq((await api('POST', `/api/reels/${c2}/portada`, { voto: 'no' })).status, 200, 'el equipo lo cambia');
      eq(sb.box.sql("SELECT origin, wins, trials FROM learnings WHERE project_id = ? AND variable = 'portada_luz' ORDER BY origin", p), [{ origin: 'opinion_dirigente', wins: 0, trials: 0 }, { origin: 'opinion_dueno', wins: 0, trials: 1 }], 'deshace el del dirigente y suma el del equipo');
      // rehacer trabado
      const t = mk('clip-tr', 'grande', "'pedido', 'más corto', datetime('now', '-2 hours')");
      sb.box.write("UPDATE reels SET review = 'rechazado' WHERE id = ?", t);
      const g = (await api('GET', `/api/projects/${p}/review`)).j;
      eq(g.rehaciendo.find((x) => x.clip_id === 'clip-tr').reels[0].redo_trabado, true, 'más de 30 min: trabado');
      // el usuario editor del proyecto c.p borra un comentario de su proyecto
      const e1 = sb.box.write("INSERT INTO reels (project_id, title, file, kind, clip_id, review, duration) VALUES (?, 'E', 'e.mp4', 'listo', 'clip-ed', 'pendiente', 20)", c.p).lastInsertRowid;
      const cm = (await api('POST', `/api/reels/${e1}/comments`, { at_s: 1, text: 'borrame' })).j.id;
      const cmOtro = (await api('POST', `/api/reels/${a}/comments`, { at_s: 1, text: 'no es tuyo' })).j.id;
      const u = await sb.box.client('edi@x.com', 'clave-segura-1');
      eq((await u('DELETE', `/api/reel-comments/${cmOtro}`)).status, 404, 'no borra comentarios de otro proyecto');
      eq((await u('DELETE', `/api/reel-comments/${cm}`)).status, 200, 'borra los de su proyecto');
      for (const x of [p]) eq((await api('DELETE', `/api/projects/${x}`)).j?.ok, true, 'borrar el proyecto de prueba');
    }],
    [G('comentarios'), 'Respuestas automáticas: la regla nace apagada; activa, responde por privado y en público solo al comentario con la palabra (sin importar tildes ni mayúsculas), una sola vez y nunca a la propia cuenta', async () => {
      const p = (await api('POST', '/api/projects', form({ name: 'Responder', kind: 'politica' }), true)).j.id;
      const a = (await api('POST', `/api/projects/${p}/accounts`, { network: 'instagram' })).j.id;
      await api('PUT', `/api/accounts/${a}/connection`, { pageId: 'PAGE1', pageAccessToken: SECRETS[0] });
      eq((await api('POST', `/api/accounts/${a}/test`, {})).j.status, 'conectada', 'Instagram conectado');
      const reel = (await api('POST', `/api/projects/${p}/reels`, form({ files: [[new Blob([fakeMp4(1080, 1920, 10)], { type: 'video/mp4' }), 'ar.mp4']] }), true)).j[0].id;
      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      sb.box.write("INSERT INTO posts (project_id, reel_id, account_id, scheduled_at, status, external_id, published_at) VALUES (?, ?, ?, ?, 'publicado', 'M7', ?)", p, reel, a, now, now);
      eq((await api('POST', `/api/projects/${p}/autoreplies`, { keyword: 'propuestas' })).status, 400, 'sin mensaje');
      eq((await api('POST', `/api/projects/${p}/autoreplies`, { keyword: '  ', dm: 'x' })).status, 400, 'sin palabra');
      eq((await api('POST', `/api/projects/${p}/autoreplies`, { keyword: 'PROPUESTAS', dm: 'Hola {usuario}, acá van: https://x.test/p.pdf', public_reply: 'Te escribimos {usuario}' })).status, 200, 'regla');
      eq((await api('POST', `/api/projects/${p}/autoreplies`, { keyword: 'Propuestas', dm: 'y' })).status, 409, 'la misma palabra dos veces');
      const rule = (await api('GET', `/api/projects/${p}/inbox`)).j.rules[0];
      eq(rule.active, 0, 'nace apagada');
      const r0 = (await api('POST', '/api/inbox/run', {})).j;
      eq([r0.read >= 3, r0.replied], [true, 0], 'apagada lee pero no responde');
      sb.box.write('DELETE FROM inbox WHERE project_id = ?', p);
      await api('PUT', `/api/autoreplies/${rule.id}`, { active: true });
      const before = (sb.simLog?.() || []).length;
      const r1 = (await api('POST', '/api/inbox/run', {})).j;
      const L = (sb.simLog?.() || []).slice(before);
      eq([r1.replied, JSON.stringify(r1).includes(SECRETS[0])], [1, false], 'responde uno y no muestra el token ');
      eq(L.filter((l) => l.startsWith('dm ')), ['dm {"to":{"comment_id":"M7-CM1"},"text":"Hola @socio.uno, acá van: https://x.test/p.pdf"}'], 'mensaje privado al comentario');
      eq(L.filter((l) => l.startsWith('reply ')), ['reply M7-CM1 Te escribimos @socio.uno'], 'respuesta pública (y no a la propia cuenta)');
      eq((await api('POST', '/api/inbox/run', {})).j.replied, 0, 'el mismo comentario no se responde dos veces');
      const ib = (await api('GET', `/api/projects/${p}/inbox`)).j;
      eq([ib.rules[0].hits, ib.items.find((x) => x.comment_id === 'M7-CM1').replied, ib.items.find((x) => x.comment_id === 'M7-CM2').replied], [1, 'mensaje+respuesta', ''], 'queda en la bandeja');
      eq((await api('DELETE', `/api/projects/${p}`)).j?.ok, true, 'borrar el proyecto de prueba');
    }],
    [G('vigilar'), 'Cuentas vigiladas: relee las cuentas de la Investigación con la cuenta de Instagram del proyecto, avisa una sola vez lo que explota y una cuenta que falla no frena a las demás', async () => {
      const p = (await api('POST', '/api/projects', form({ name: 'Vigilar', kind: 'politica' }), true)).j.id;
      const a = (await api('POST', `/api/projects/${p}/accounts`, { network: 'instagram' })).j.id;
      await api('PUT', `/api/accounts/${a}/connection`, { pageId: 'PAGE1', pageAccessToken: SECRETS[0] });
      eq((await api('POST', `/api/accounts/${a}/test`, {})).j.status, 'conectada', 'Instagram conectado');
      const post = (h, i) => ({ caption: `viejo ${i}`, like_count: 50, comments_count: 1, timestamp: '2026-01-0' + (1 + (i % 9)) + 'T12:00:00+0000', permalink: `https://www.instagram.com/p/${h}v${i}/` });
      eq((await api('POST', `/api/projects/${p}/knowledge/import`, { instagram: [{ username: 'rival.uno', followers_count: 1, posts: [0, 1, 2].map((i) => post('rival.uno', i)) }, { username: 'no.existe', followers_count: 1, posts: [post('no.existe', 0)] }] })).status, 200, 'cuentas en la investigación');
      const r1 = (await api('POST', '/api/watch/run', {})).j;
      eq([r1.refreshed >= 1, r1.alerts >= 1, r1.errors.some((e) => e.startsWith('@no.existe')), JSON.stringify(r1).includes(SECRETS[0])], [true, true, true, false], 'releyó, avisó, la que falla no frena y no muestra el token');
      eq((await api('POST', '/api/watch/run', {})).j.alerts, 0, 'la misma publicación no se avisa dos veces');
      const al = sb.box.sql("SELECT text FROM alerts WHERE project_id = ? AND kind = 'rival_explota'", p);
      eq([al.length, al[0].text.includes('@rival.uno') && al[0].text.includes('https://www.instagram.com/p/rival.uno0/')], [1, true], 'el aviso dice quién y el link');
      eq((await api('DELETE', `/api/projects/${p}`)).j?.ok, true, 'borrar el proyecto de prueba');
    }],
    [G('proyecto'), 'Con anuncios activos no se puede borrar el proyecto (409, pausá la pauta primero); pausados, sí', async () => {
      if (!sb.box) throw new Error(sb.error || 'no hay copia aislada');
      const id = sb.box.write("INSERT INTO promotions (project_id, post_id, network, ad_id, daily_usd, status, started_at, updated_at) VALUES (?, 1, 'meta', 'SET-vivo', 5, 'activa', '2026-11-21 10:00', '2026-11-21 10:00')", c.p).lastInsertRowid;
      const r = await api('DELETE', `/api/projects/${c.p}`);
      eq(r.status, 409, 'con un anuncio activo'); yes(/paus[aá] la pauta primero/i.test(r.j?.error || ''), r.j?.error);
      eq((await api('GET', `/api/projects/${c.p}`)).status, 200, 'el proyecto sigue');
      sb.box.write("UPDATE promotions SET status = 'pendiente' WHERE id = ?", id);
      eq((await api('DELETE', `/api/projects/${c.p}`)).status, 409, 'uno a medio lanzar también frena');
      sb.box.write("UPDATE promotions SET status = 'pausada' WHERE id = ?", id);
    }],
    [G('proyecto'), 'Borrar el proyecto se lleva todo lo suyo', async () => {
      eq((await api('DELETE', `/api/projects/${c.p}`)).j?.ok, true, 'borrar');
      eq((await api('GET', `/api/projects/${c.p}`)).status, 404, 'el proyecto sigue');
      eq((await api('GET', '/api/overview')).j?.upcoming?.length, 0, 'quedaron publicaciones');
      eq((await api('GET', '/api/nada')).status, 404, '404 de la API');
    }],
  ];
}
