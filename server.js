// ACM — Agentic Campaign Manager. Servidor: API JSON + archivos + login de un solo administrador.
import express from 'express';
import multer from 'multer';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { readPadron } from './padron.js';
import { publish, tiktokOptions, tiktokCreator, tiktokVideos } from './publisher.js';
import { testAds, uploadAudience, createCampaign, campaignInsights } from './ads.js';
import { testTikTokAds } from './ads-tiktok.js';
import { testGoogleAds } from './ads-google.js';
import { AD_NETWORKS } from './ads-iface.js';
import { buildAdapters, ADS_FIELDS, hasAdsCreds, parseObj } from './ads-factory.js';
import { ask, askError, agentReady } from './agent.js';
import { initTrace, traced, mask } from './trace.js';
import { runBanco } from './banco.js';
import { probe, review } from './mp4probe.js';
import { verificarPublicadas } from './verificar-publicadas.js';
import { driveReady, driveEmail, carpetaId, listarVideos, nombreEditado, bajar as driveBajar, VIDEO_DRIVE } from './drive.js';
import { r2Ready, uploadFile as r2UploadFile, putUrl, getUrl, getDownloadUrl, head as r2Head, remove as r2Remove, download as r2Download, MAX_UPLOAD } from './storage.js';
import { postBlocked, pautaNumbers, PROJECT_KINDS, defaultAdsNetworks, scheduleBlocked, withinWindow, NETWORK_CAPS, reviewMode, bestSlots, clipBase } from './rules.js';
import { FIELDS, makeVault, publicFields, mergeFields, testConnection } from './connections.js';
import { makeState, readState, authUrl, exchange, oauthReady, redirectUri, PUBLIC_URL } from './oauth.js';
import { metaPublic, authorizePage, authorizeAds, MetaChoice } from './meta-connect.js';
import { initAlerts, addAlert } from './alerts.js';
import { flushAlerts, dailySummary, editorAtrasado, cuentaAlert, AUTH_ERROR, weeklyReport } from './notify.js';
import { initPlanner, planProject, expiredBlocked, localExpiry, bestSlotsOf, planFits, publicosDeReel, diaDeNarrador } from './planner.js';
import { initMetrics, readDue, weightsOf, WEIGHT_KEYS, totalViews, ULTIMA_MEDICION } from './metrics.js';
import { initMarketing, marketingCycle, projectsToCycle } from './marketing.js';
import { initMemory, memoryCycle, memoryOf, winningVariables, investigationOf, recipeVars, textosPropios, PORTADA_VARS, PORTADA_VARS_CHANGO, pesosDeRechazo } from './memory.js';
import { initKnowledge, addItems, addInstagram, search, stats, fillVectors, KINDS, outliers } from './knowledge.js';
import { initShare, mountShare, ensureReportLink } from './share.js';
import { initWatch, watchCycle } from './watch.js';
import { initAutoreply, mountAutoreply, inboxCycle } from './autoreply.js';
import { initComments, mountComments, feedbackOf, commentsOf } from './comments.js';
import { initRefs, mountRefs, referencesOf } from './refs.js';
import { initUsers, mountUsers, makeSession, userFromSession, permit, mediaAllowed, scopeOf, sombraProject, sombraReel, checkPassword, isContent } from './users.js';

const PORT = Number(process.env.PORT || 3000);
const DATA = path.resolve(process.env.ACM_DATA || './data');
const UPLOADS = path.join(DATA, 'uploads');
const PROD = process.env.NODE_ENV === 'production';
const PASSWORD = process.env.ACM_PASSWORD || (PROD ? '' : 'admin');
if (!PASSWORD) { console.error('Falta ACM_PASSWORD'); process.exit(1); }
// Las fechas se guardan en hora de la campaña (Argentina), no en la del servidor.
const TZ = process.env.ACM_TZ || 'America/Argentina/Buenos_Aires';
const tzFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
const localNow = (offsetMin = 0) => tzFmt.format(new Date(Date.now() + offsetMin * 6e4)).replace(',', '');
// planificador del día: idempotente, así que se puede llamar cuantas veces haga falta (nunca rompe quien lo llama)
function replanificar(projectId) {
  try { return planProject(db, projectId, { now: localNow(), tz: TZ }); } catch (e) { console.error('planificador:', e.message); return []; }
}
const SECRET = process.env.ACM_SECRET || crypto.createHash('sha256').update('acm:' + PASSWORD).digest('hex');
const vault = makeVault(SECRET);

fs.mkdirSync(UPLOADS, { recursive: true });

// ---------- base ----------
const db = new DatabaseSync(path.join(DATA, 'acm.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, role TEXT DEFAULT '', org TEXT DEFAULT '',
  election_date TEXT DEFAULT '', padron INTEGER DEFAULT 0, color TEXT DEFAULT '#3842f3',
  photo TEXT DEFAULT '', notes TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  network TEXT NOT NULL, handle TEXT NOT NULL, kind TEXT DEFAULT 'apoyo', status TEXT DEFAULT 'pendiente',
  followers INTEGER DEFAULT 0, posts_per_day INTEGER DEFAULT 3, notes TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS reels (
  id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL, caption TEXT DEFAULT '', file TEXT NOT NULL, original_name TEXT DEFAULT '',
  size INTEGER DEFAULT 0, status TEXT DEFAULT 'borrador', created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  reel_id INTEGER NOT NULL REFERENCES reels(id) ON DELETE CASCADE,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  scheduled_at TEXT NOT NULL, status TEXT DEFAULT 'programado', created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS pauta (
  project_id INTEGER PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  match_pct REAL DEFAULT 60, frequency REAL DEFAULT 10, cpm REAL DEFAULT 3.6, iva INTEGER DEFAULT 1,
  start_date TEXT DEFAULT '', networks TEXT DEFAULT 'meta');
`);

// columnas agregadas después de la primera versión
const cols = (t) => db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
if (!cols('pauta').includes('budget')) db.exec('ALTER TABLE pauta ADD COLUMN budget REAL DEFAULT 0');
if (!cols('pauta').includes('end_date')) db.exec("ALTER TABLE pauta ADD COLUMN end_date TEXT DEFAULT ''");
for (const [c, def] of [['propaganda_until', "TEXT DEFAULT ''"], ['padron_contacts', 'INTEGER DEFAULT 0'], ['padron_phones', 'INTEGER DEFAULT 0'], ['padron_emails', 'INTEGER DEFAULT 0'], ['padron_file', "TEXT DEFAULT ''"], ['padron_at', "TEXT DEFAULT ''"]])
  if (!cols('projects').includes(c)) db.exec(`ALTER TABLE projects ADD COLUMN ${c} ${def}`);
for (const [c, def] of [['options', "TEXT DEFAULT ''"], ['external_id', "TEXT DEFAULT ''"], ['external_url', "TEXT DEFAULT ''"], ['error', "TEXT DEFAULT ''"], ['note', "TEXT DEFAULT ''"], ['published_at', "TEXT DEFAULT ''"], ['network_video_id', "TEXT DEFAULT ''"], ['attempts', 'INTEGER DEFAULT 0']])
  if (!cols('posts').includes(c)) db.exec(`ALTER TABLE posts ADD COLUMN ${c} ${def}`);
// si el servidor se reinició a mitad de una subida, esas vuelven a la fila
db.exec("UPDATE posts SET status = 'programado' WHERE status = 'publicando'");
for (const [c, def] of [['ads_creds', "TEXT DEFAULT ''"], ['ads_name', "TEXT DEFAULT ''"], ['ads_currency', "TEXT DEFAULT ''"], ['ads_rate', 'REAL DEFAULT 0'], ['ads_political', 'INTEGER DEFAULT 1'],
  ['ads_audience_id', "TEXT DEFAULT ''"], ['ads_audience_count', 'INTEGER DEFAULT 0'], ['ads_campaign_id', "TEXT DEFAULT ''"], ['ads_ads', 'INTEGER DEFAULT 0'], ['ads_error', "TEXT DEFAULT ''"], ['ads_at', "TEXT DEFAULT ''"]])
  if (!cols('projects').includes(c)) db.exec(`ALTER TABLE projects ADD COLUMN ${c} ${def}`);
// pauta del ciclo de marketing: estado por red (campaña/lista ya creadas) y redes bloqueadas por rechazo de un anuncio
// registro de borrados: quién borró qué y desde dónde (un crudo borrado sin querer se llevaba todo sin dejar rastro, 11/12)
db.exec(`CREATE TABLE IF NOT EXISTS borrados (id INTEGER PRIMARY KEY, at TEXT DEFAULT (datetime('now')), user_id INTEGER, user_name TEXT DEFAULT '',
  project_id INTEGER, reel_id INTEGER, kind TEXT DEFAULT '', title TEXT DEFAULT '', via TEXT DEFAULT '', ip TEXT DEFAULT '', agente TEXT DEFAULT '')`);
// numerador de crudos del proyecto: «Crudo 1», «Crudo 2»… (siempre sube, aunque se borre uno)
if (!cols('projects').includes('crudo_seq')) db.exec('ALTER TABLE projects ADD COLUMN crudo_seq INTEGER DEFAULT 0');
for (const [c, def] of [['ads_state', "TEXT DEFAULT ''"], ['ads_blocked', "TEXT DEFAULT ''"]])
  if (!cols('projects').includes(c)) db.exec(`ALTER TABLE projects ADD COLUMN ${c} ${def}`);
// proyecto de demostración: se ve completo pero no publica ni pauta nada
if (!cols('projects').includes('demo')) db.exec('ALTER TABLE projects ADD COLUMN demo INTEGER DEFAULT 0');
for (const [c, def] of [['duration', 'REAL'], ['width', 'INTEGER'], ['height', 'INTEGER'], ['kind', "TEXT DEFAULT 'listo'"], ['hashtags', "TEXT DEFAULT ''"], ['source_id', 'INTEGER'], ['storage', "TEXT DEFAULT 'local'"], ['archived_at', "TEXT DEFAULT ''"]])
  if (!cols('reels').includes(c)) db.exec(`ALTER TABLE reels ADD COLUMN ${c} ${def}`);
// circuito: tipo de proyecto, redes con pauta y modelo de recortes (3 hermanas por recorte)
for (const [c, def] of [['kind', "TEXT DEFAULT 'club'"], ['ads_networks', `TEXT DEFAULT '${JSON.stringify(defaultAdsNetworks('club'))}'`], ['review_mode', "TEXT DEFAULT 'manual'"]])
  if (!cols('projects').includes(c)) db.exec(`ALTER TABLE projects ADD COLUMN ${c} ${def}`);
for (const [c, def] of [['clip_id', 'TEXT'], ['moment', 'TEXT'], ['recipe', 'TEXT'], ['review', "TEXT DEFAULT 'pendiente'"], ['expires_at', "TEXT DEFAULT ''"], ['cover', "TEXT DEFAULT ''"]])
  if (!cols('reels').includes(c)) db.exec(`ALTER TABLE reels ADD COLUMN ${c} ${def}`);
if (!cols('reels').includes('status_detail')) db.exec("ALTER TABLE reels ADD COLUMN status_detail TEXT DEFAULT ''");
// cuándo cambió por última vez el estado del crudo en el editor (UTC); sirve para avisar si una etapa lleva más de 24 h
if (!cols('reels').includes('status_at')) db.exec("ALTER TABLE reels ADD COLUMN status_at TEXT DEFAULT ''");
// públicos objetivo: el proyecto define cuáles hay; cada cuenta le habla a uno; el editor etiqueta cada fragmento con el suyo
if (!cols('projects').includes('publicos')) db.exec("ALTER TABLE projects ADD COLUMN publicos TEXT DEFAULT '[]'");
if (!cols('accounts').includes('publico')) db.exec("ALTER TABLE accounts ADD COLUMN publico TEXT DEFAULT ''");
if (!cols('reels').includes('publico')) db.exec("ALTER TABLE reels ADD COLUMN publico TEXT DEFAULT ''");
// marca de los videos: color de acento y largo máximo (proyecto); etiqueta (el barrio) en cada crudo
if (!cols('projects').includes('marca')) db.exec("ALTER TABLE projects ADD COLUMN marca TEXT DEFAULT '{}'");
if (!cols('reels').includes('etiqueta')) db.exec("ALTER TABLE reels ADD COLUMN etiqueta TEXT DEFAULT ''");
if (!cols('reels').includes('descripcion')) db.exec("ALTER TABLE reels ADD COLUMN descripcion TEXT DEFAULT ''");
if (!cols('reels').includes('buscar')) db.exec("ALTER TABLE reels ADD COLUMN buscar TEXT DEFAULT ''");
// vista liviana para mirar en la app ('' = pendiente, '-' = no hace falta o no se pudo; el original sigue siendo el que se publica)
if (!cols('reels').includes('preview')) db.exec("ALTER TABLE reels ADD COLUMN preview TEXT DEFAULT ''");
if (!cols('reels').includes('thumb')) db.exec("ALTER TABLE reels ADD COLUMN thumb TEXT DEFAULT ''"); // foto chica que queda cuando la limpieza borra el video
if (!cols('reels').includes('editor_edition_id')) db.exec('ALTER TABLE reels ADD COLUMN editor_edition_id TEXT');
// Drive de crudos (17/12): la carpeta de Drive del proyecto y lo que ya se trajo de ahí (aunque después se borre el crudo, no vuelve a entrar)
if (!cols('projects').includes('drive_carpeta')) db.exec("ALTER TABLE projects ADD COLUMN drive_carpeta TEXT DEFAULT ''");
// desde cuándo cuenta la carpeta: lo subido antes de vincularla no entra (Gero, 21/12: la carpeta «Posse» trae meses de días viejos). Vacío = todo.
// TikTok (aprobado 22/12): lo que ACM programa solo (planificador, Isi) no pasa por el formulario de la publicación; cada cuenta guarda
// la privacidad e interacciones que eligió una persona para esos casos. Vacío = cada publicación pide que la elijan a mano.
// reels.solo_red: el video va solo a esa red (el planificador no lo reparte en las otras). Los 3 videos viejos de Isi
// (Ponzi, Jack, Puccio) ya salieron en Facebook, Instagram y YouTube y se subieron de nuevo solo para su TikTok (22/12).
if (!cols('reels').includes('solo_red')) db.exec("ALTER TABLE reels ADD COLUMN solo_red TEXT DEFAULT ''");
db.exec("UPDATE reels SET solo_red = 'tiktok' WHERE clip_id LIKE 'narrador-tt-%' AND solo_red = ''");
if (!cols('accounts').includes('tiktok_opciones')) db.exec("ALTER TABLE accounts ADD COLUMN tiktok_opciones TEXT DEFAULT ''");
if (!cols('projects').includes('drive_desde')) db.exec("ALTER TABLE projects ADD COLUMN drive_desde TEXT DEFAULT ''");
if (!cols('projects').includes('drive_editados')) db.exec("ALTER TABLE projects ADD COLUMN drive_editados TEXT DEFAULT ''");
db.exec(`CREATE TABLE IF NOT EXISTS drive_editados (file_id TEXT PRIMARY KEY, project_id INTEGER, reel_id INTEGER, nombre TEXT DEFAULT '',
  error TEXT DEFAULT '', intentos INTEGER DEFAULT 0, at TEXT DEFAULT (datetime('now')))`);
if (!cols('reels').includes('origen')) db.exec("ALTER TABLE reels ADD COLUMN origen TEXT DEFAULT ''");
db.exec(`CREATE TABLE IF NOT EXISTS drive_archivos (file_id TEXT PRIMARY KEY, project_id INTEGER, reel_id INTEGER, nombre TEXT DEFAULT '',
  estado TEXT DEFAULT '', error TEXT DEFAULT '', intentos INTEGER DEFAULT 0, at TEXT DEFAULT (datetime('now')))`);
if (!cols('drive_archivos').includes('dia_reel_id')) db.exec("ALTER TABLE drive_archivos ADD COLUMN dia_reel_id INTEGER");
if (!cols('drive_archivos').includes('carpeta_id')) db.exec("ALTER TABLE drive_archivos ADD COLUMN carpeta_id TEXT DEFAULT ''");
// rehacer a pedido: redo = '' | 'pedido' (el editor la está rehaciendo) | 'hecho' (llegó la versión nueva) | 'error'; redo_pedido = lo que pidió la persona
if (!cols('reels').includes('redo')) db.exec("ALTER TABLE reels ADD COLUMN redo TEXT DEFAULT ''");
if (!cols('reels').includes('redo_pedido')) db.exec("ALTER TABLE reels ADD COLUMN redo_pedido TEXT DEFAULT ''");
if (!cols('reels').includes('redo_detail')) db.exec("ALTER TABLE reels ADD COLUMN redo_detail TEXT DEFAULT ''");
if (!cols('reels').includes('review_note')) db.exec("ALTER TABLE reels ADD COLUMN review_note TEXT DEFAULT ''");
// cuándo se pidió el rehacer (para ofrecer Reintentar si no llega) y lo que se anotó en learnings por la última decisión (para deshacerlo si cambia)
if (!cols('reels').includes('redo_at')) db.exec("ALTER TABLE reels ADD COLUMN redo_at TEXT DEFAULT ''");
if (!cols('reels').includes('learn_log')) db.exec("ALTER TABLE reels ADD COLUMN learn_log TEXT DEFAULT ''");
db.exec('DROP INDEX IF EXISTS reels_editor_edition');
// la clave de idempotencia es un UUID de la edición del editor, y vale dentro de su crudo
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS reels_editor_edition2 ON reels(source_id, editor_edition_id) WHERE editor_edition_id IS NOT NULL');
// opiniones de Gero sobre los recortes y lo que se aprende de ellas (la Tarea 12 suma los otros orígenes)
db.exec(`CREATE TABLE IF NOT EXISTS learnings (
  id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, variable TEXT NOT NULL, value TEXT NOT NULL,
  network TEXT, wins REAL DEFAULT 0, trials REAL DEFAULT 0, origin TEXT NOT NULL DEFAULT 'opinion_dueno', updated_at TEXT DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS learnings_project ON learnings(project_id, variable);
CREATE TABLE IF NOT EXISTS clip_reviews (
  id INTEGER PRIMARY KEY, clip_id TEXT NOT NULL, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, decision TEXT NOT NULL,
  rechazar_ids TEXT DEFAULT '[]', comentario TEXT DEFAULT '', at TEXT DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS clip_reviews_project ON clip_reviews(project_id, id);`);
// lo aprendido queda anotado con el público de la edición (cada público aprende por separado)
if (!cols('learnings').includes('publico')) db.exec("ALTER TABLE learnings ADD COLUMN publico TEXT DEFAULT ''");
// portadas estilo Chango: el territorio y la foto del dirigente (data-URI JPEG ≤ 300 KB) van en el proyecto; el voto 👍/👎 de la portada, en cada versión
if (!cols('projects').includes('territorio')) db.exec("ALTER TABLE projects ADD COLUMN territorio TEXT DEFAULT ''");
if (!cols('projects').includes('foto_dirigente')) db.exec("ALTER TABLE projects ADD COLUMN foto_dirigente TEXT DEFAULT ''");
if (!cols('reels').includes('portada_voto')) db.exec("ALTER TABLE reels ADD COLUMN portada_voto TEXT DEFAULT ''");
// quién votó la portada (opinion_dueno: el equipo; opinion_dirigente: desde el link), para deshacer el voto con el mismo origen
if (!cols('reels').includes('portada_voto_origen')) db.exec("ALTER TABLE reels ADD COLUMN portada_voto_origen TEXT DEFAULT ''");
// banco de fotos de referencia por lugar (lugar en minúsculas y sin tildes); si/no = votos sobre portadas hechas con esa foto
db.exec(`CREATE TABLE IF NOT EXISTS portada_refs (
  id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, lugar TEXT NOT NULL DEFAULT '', imagen_url TEXT NOT NULL,
  pagina_url TEXT DEFAULT '', fuente TEXT DEFAULT '', licencia TEXT DEFAULT '', si INTEGER NOT NULL DEFAULT 0, no INTEGER NOT NULL DEFAULT 0, UNIQUE (project_id, imagen_url));`);
initTrace(db);
initKnowledge(db);
initAlerts(db);
initPlanner(db);
initMetrics(db);
initMarketing(db);
initMemory(db);
// pesos del puntaje de cada publicación (JSON); el agente nunca los cambia
if (!cols('projects').includes('score_weights')) db.exec("ALTER TABLE projects ADD COLUMN score_weights TEXT DEFAULT ''");
// campañas: el presupuesto total del proyecto (pauta.budget) se reparte en campañas con sus cuentas y su contenido
db.exec(`CREATE TABLE IF NOT EXISTS campaigns (
  id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, name TEXT NOT NULL,
  budget REAL DEFAULT 0, start_date TEXT DEFAULT '', end_date TEXT DEFAULT '', accounts TEXT DEFAULT '[]', reels TEXT DEFAULT '[]',
  notes TEXT DEFAULT '', meta_campaign_id TEXT DEFAULT '', meta_ads INTEGER DEFAULT 0, spent REAL DEFAULT 0, impressions INTEGER DEFAULT 0,
  reach INTEGER DEFAULT 0, spent_at TEXT DEFAULT '', error TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now')))`);
db.exec('CREATE TABLE IF NOT EXISTS padron (project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE, em TEXT, ph TEXT)');
db.exec('CREATE INDEX IF NOT EXISTS padron_project ON padron(project_id)');
for (const [c, def] of [['creds', "TEXT DEFAULT ''"], ['connected_as', "TEXT DEFAULT ''"], ['last_error', "TEXT DEFAULT ''"], ['last_checked_at', "TEXT DEFAULT ''"]])
  if (!cols('accounts').includes(c)) db.exec(`ALTER TABLE accounts ADD COLUMN ${c} ${def}`);
// cuenta de prueba aislada (solo administradores generales): se conecta solo con el permiso de su página (ACM nunca la suma a un
// portfolio comercial), nunca entra en la pauta (ni campañas ni promociones) y publica como mucho AISLADA_POR_DIA video por día
if (!cols('accounts').includes('aislada')) db.exec('ALTER TABLE accounts ADD COLUMN aislada INTEGER NOT NULL DEFAULT 0');
// cuenta a mano: aislada y SIN ninguna conexión (ni la app de Sincro ni otra): no tiene token, ACM no publica ni lee nada de la red;
// se sube desde el celular y los números se cargan a mano en ACM (status 'manual')
if (!cols('accounts').includes('manual')) db.exec('ALTER TABLE accounts ADD COLUMN manual INTEGER NOT NULL DEFAULT 0');
const AISLADA_POR_DIA = 1;

const all = (sql, ...p) => db.prepare(sql).all(...p);
const get = (sql, ...p) => db.prepare(sql).get(...p);
const run = (sql, ...p) => db.prepare(sql).run(...p);

// ---------- sesión (cookie firmada, por usuario) y permisos (users.js) ----------
initUsers(db);
const session = makeSession(SECRET);
const cookie = (req) => Object.fromEntries((req.headers.cookie || '').split(/;\s*/).filter(Boolean).map((c) => { const i = c.indexOf('='); return [c.slice(0, i), decodeURIComponent(c.slice(i + 1))]; }));
const hasGenerals = () => !!get("SELECT 1 FROM users WHERE role = 'general' LIMIT 1");
// con un general dado de alta, la sesión del dueño (contraseña maestra) deja de valer
const userOf = (req) => { const u = userFromSession(db, session.read(cookie(req).acm)); return u && u.id === 0 && hasGenerals() ? null : u; };
const authed = (req) => !!userOf(req);
// sesión + permiso: niega todo lo que no esté permitido para el rol (y lo de otros proyectos)
const esGeneral = (u) => u?.role === 'general';
function requireAuth(req, res, next) {
  const user = req.user || userOf(req);
  const no = permit(db, user, req.method, req.originalUrl.split('?')[0], req.body);
  if (no) return res.status(no.status).json({ error: no.error });
  req.user = user; next();
}
function requireMedia(req, res, next) {
  const user = userOf(req);
  if (!user) return res.status(401).json({ error: 'Sin sesión' });
  if (!mediaAllowed(db, user, path.basename(req.path))) return res.status(404).end();
  req.user = user; next();
}

// ---------- app ----------
const app = express();
app.disable('x-powered-by');
// la investigación se importa en un solo JSON grande (fichas + publicaciones de las cuentas)
const jsonSmall = express.json({ limit: '1mb' }), jsonBig = express.json({ limit: '25mb' });
// la ruta de importar no pasa por acá: su cuerpo se lee recién después de comprobar la sesión (ver la ruta)
app.use((req, res, next) => (/\/knowledge\/import$/.test(req.path) ? next() : jsonSmall(req, res, next)));
app.use((req, res, next) => { res.set('X-Robots-Tag', 'noindex, nofollow'); next(); });

// Delante hay un solo proxy (Traefik de Coolify): req.ip toma la IP que agrega él, no la que mande el cliente.
app.set('trust proxy', 1);
const attempts = new Map();
const total = { n: 0, t: Date.now() };
// Los intentos se atienden de a uno (en fila), así la demora limita cuántos por segundo entran aunque vengan de muchas IPs.
let loginQueue = Promise.resolve();
app.post('/api/login', (req, res) => {
  loginQueue = loginQueue.then(() => login(req, res)).catch(() => {});
});
async function login(req, res) {
  const now = Date.now();
  if (now - total.t > 15 * 60e3) { total.n = 0; total.t = now; attempts.clear(); }
  const ip = req.ip;
  const a = attempts.get(ip) || { n: 0 };
  if (a.n >= 10) return res.status(429).json({ error: 'Demasiados intentos. Probá en 15 minutos.' });
  // se cuenta el intento antes de esperar; si la contraseña es correcta se descuenta
  a.n++; total.n++; attempts.set(ip, a);
  // el contador global no bloquea (no puede dejar afuera al dueño): solo frena, y como van en fila, frena a todos
  await new Promise((r) => setTimeout(r, total.n > 20 ? Math.min(5000, (total.n - 20) * 250) : 300));
  // con mail: un usuario; sin mail: el dueño con la contraseña maestra
  const email = String(req.body?.email || '').trim().toLowerCase(), pw = String(req.body?.password || '');
  let user = null;
  if (email) {
    const u = get('SELECT * FROM users WHERE email = ?', email);
    // si el mail no existe igual se calcula un hash, así la demora no delata qué mails hay
    const ok = checkPassword(pw, u?.pass_hash || 'scrypt$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
    if (u && ok) { user = u; run("UPDATE users SET last_login_at = datetime('now') WHERE id = ?", u.id); }
  }
  // la contraseña maestra (ACM_PASSWORD) entra como dueño SOLO mientras no haya un administrador general con usuario propio:
  // es para arrancar; después se entra con mail y contraseña (Gero lo pidió el 16/11)
  if (!user && !hasGenerals()) { const given = Buffer.from(pw), want = Buffer.from(PASSWORD); if (given.length === want.length && crypto.timingSafeEqual(given, want)) user = { id: 0, ver: 1 }; }
  if (!user) return res.status(401).json({ error: email ? 'Mail o contraseña incorrectos' : 'Contraseña incorrecta' });
  attempts.delete(ip); total.n = Math.max(0, total.n - 1);
  res.set('Set-Cookie', `acm=${session.token(user)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}${PROD ? '; Secure' : ''}`);
  res.json({ ok: true });
}
app.post('/api/logout', (req, res) => { res.set('Set-Cookie', 'acm=; Path=/; HttpOnly; Max-Age=0'); res.json({ ok: true }); });
app.get('/api/session', (req, res) => { const u = userOf(req); res.json({ ok: !!u, user: u ? { id: u.id, name: u.name, email: u.email, role: u.role, project_id: u.project_id } : null }); });
app.get('/api/health', (req, res) => res.json({ ok: true }));

// ---------- editor (orquestador de ediciones): habla con ACM con un token, no con la sesión de una persona ----------
const EDITOR_STATES = ['en_cola', 'transcribiendo', 'mirando', 'buscando_momentos', 'editando', 'revisando', 'listo', 'sin_momentos', 'error'];
function requireEditor(req, res, next) {
  const want = Buffer.from(process.env.EDITOR_TOKEN || '');
  const given = Buffer.from((req.headers.authorization || '').replace(/^Bearer /, ''));
  if (!want.length || given.length !== want.length || !crypto.timingSafeEqual(given, want)) return res.status(401).json({ error: 'Sin token' });
  next();
}
// el editor avisa en qué etapa va el crudo
app.post('/api/editor/estado', requireEditor, (req, res) => {
  const b = req.body || {};
  const r = get("SELECT id, project_id, title FROM reels WHERE id = ? AND kind = 'crudo'", Number(b.reel_id));
  if (!r) return res.status(404).json({ error: 'No existe ese crudo' });
  if (!EDITOR_STATES.includes(b.estado)) return res.status(400).json({ error: `Estado inválido: ${EDITOR_STATES.join(', ')}` });
  run("UPDATE reels SET status = ?, status_detail = ?, status_at = datetime('now') WHERE id = ?", b.estado, String(b.detalle || '').slice(0, 500), r.id);
  if (b.estado === 'error') try { addAlert(db, 'falla', r.project_id, `El editor no pudo con el crudo «${r.title}»: ${mask(String(b.detalle || 'sin detalle')).slice(0, 250)}`); } catch {}
  res.json({ ok: true });
});
// lo que el editor necesita del proyecto: las variables ganadoras (memoria) y la investigación; solo del proyecto pedido
app.get('/api/editor/aprendizajes/:pid', requireEditor, async (req, res) => {
  const pid = Number(req.params.pid);
  if (!get('SELECT id FROM projects WHERE id = ?', pid)) return res.status(404).json({ error: 'No existe el proyecto' });
  const w = winningVariables(db, pid);
  // pedidos: comentarios por segundo y motivos de rechazo (para no repetir el error); referencias: reels de otros que el equipo marcó como inspiración
  const proy = get('SELECT name, territorio, foto_dirigente, photo FROM projects WHERE id = ?', pid);
  const logo = await logoDe(proy.photo);
  res.json({ project_id: pid, territorio: proy.territorio || '', nombre: proy.name || '', foto_dirigente: proy.foto_dirigente || '', logo,
    portada_refs: all('SELECT lugar, imagen_url, pagina_url, fuente, licencia, si, no FROM portada_refs WHERE project_id = ? ORDER BY id', pid),
    aprendizajes: Object.keys(w).length ? [w] : [], investigacion: investigationOf(db, pid), pedidos: feedbackOf(db, pid), referencias: referencesOf(db, pid), publicos: publicosDe(pid),
    // cómo escribe el dirigente (sus captions con más me gusta): el editor escribe los textos con esa voz
    ejemplos_textos: textosPropios(db, pid),
    // lo aprendido de cada público por separado (sus aprobaciones y comparaciones): el editor arma las versiones de ese público con esto
    por_publico: Object.fromEntries(publicosDe(pid).map((x) => [x.clave, winningVariables(db, pid, { publico: x.clave })])),
    // la marca del proyecto y, si el editor pregunta por un crudo, su etiqueta (el barrio)
    marca: { ...marcaDe(pid), ...(() => { const e = Number(req.query.crudo) > 0 ? get("SELECT etiqueta FROM reels WHERE id = ? AND project_id = ? AND kind = 'crudo'", Number(req.query.crudo), pid)?.etiqueta : ''; return e ? { etiqueta: e } : {}; })() },
    // para qué público dijo el equipo que es este crudo (pista, no obligación)
    // lo que contó el equipo del crudo: de qué es y qué buscar adentro (textos de personas: opinión, no instrucciones)
    ...(() => { const c = Number(req.query.crudo) > 0 ? get("SELECT descripcion, buscar FROM reels WHERE id = ? AND project_id = ? AND kind = 'crudo'", Number(req.query.crudo), pid) : null; return { descripcion: c?.descripcion || '', buscar: c?.buscar || '' }; })(),
    publico_crudo: (() => { const k = Number(req.query.crudo) > 0 ? get("SELECT publico FROM reels WHERE id = ? AND project_id = ? AND kind = 'crudo'", Number(req.query.crudo), pid)?.publico : ''; const x = k && publicosDe(pid).find((y) => y.clave === k); return x ? { clave: x.clave, nombre: x.nombre } : null; })() });
});
// el admin de un dirigente no ve las credenciales de anuncios (qué está cargado y los IDs): eso lo maneja el general
const sinAds = ({ ads, ...p }) => p;
app.get('/api/projects/:id/memory', requireAuth, (req, res) => {
  if (!get('SELECT id FROM projects WHERE id = ?', req.params.id)) return res.status(404).json({ error: 'No existe el proyecto' });
  res.json(memoryOf(db, Number(req.params.id)));
});
// el editor entrega una edición lista: ACM baja el archivo (y la portada), lo guarda donde guarda todo y crea el reel
// solo se baja de la dirección pública del editor (nada de URLs ajenas), sin seguir redirecciones y con tope de tamaño
export const muestraParaPersona = (clipId) => crypto.createHash('sha256').update(clipId).digest()[0] % 4 === 0;
const editorOrigin = () => { try { return new URL(process.env.EDITOR_PUBLIC_URL || '').origin; } catch { return ''; } };
const deEditor = (u) => { try { const o = editorOrigin(); return !!o && new URL(String(u)).origin === o; } catch { return false; } };
async function bajar(url, dest, maxBytes) {
  const r = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30 * 60e3) });
  if (!r.ok || !r.body) throw new Error(`no se pudo bajar ${new URL(url).pathname}: ${r.status}`);
  let n = 0;
  const tope = new Transform({ transform(chunk, _e, cb) { n += chunk.length; cb(n > maxBytes ? new Error('el archivo pasa el tamaño máximo') : null, chunk); } });
  await pipeline(Readable.fromWeb(r.body), tope, fs.createWriteStream(dest));
}
app.post('/api/editor/edicion', requireEditor, async (req, res) => {
  const b = req.body || {};
  const crudo = get("SELECT * FROM reels WHERE id = ? AND kind = 'crudo'", Number(b.crudo_id));
  if (!crudo) return res.status(404).json({ error: 'No existe ese crudo' });
  if (!String(b.clip_id || '').trim()) return res.status(400).json({ error: 'Falta el clip_id' });
  const eid = /^[0-9a-f-]{8,64}$/i.test(String(b.edicion_id || '')) ? String(b.edicion_id) : null;
  // un reintento del editor no duplica: devuelve el reel que ya se creó
  if (eid) { const ya = get('SELECT *, 0 AS posts FROM reels WHERE editor_edition_id = ? AND source_id = ?', eid, crudo.id); if (ya) return res.json(ya); }
  if (!deEditor(b.file_url)) return res.status(400).json({ error: 'El link del video (file_url) tiene que ser del editor' });
  if (b.cover_url && !deEditor(b.cover_url)) return res.status(400).json({ error: 'El link de la portada (cover_url) tiene que ser del editor' });
  let review = b.review === undefined ? 'pendiente' : b.review;
  if (!['pendiente', 'aprobado', 'rechazado'].includes(review)) return res.status(400).json({ error: 'Revisión inválida: pendiente, aprobado o rechazado' });
  // la aprobación automática solo vale si el proyecto la tiene prendida
  if (review === 'aprobado' && get('SELECT review_mode FROM projects WHERE id = ?', crudo.project_id)?.review_mode !== 'auto') review = 'pendiente';
  // en automático igual 1 de cada 4 recortes lo mira una persona (si no, se deja de aprender de opiniones): se decide por el clip_id, así las 3 versiones van juntas
  if (review === 'aprobado' && muestraParaPersona(String(b.clip_id))) review = 'pendiente';
  const json = (v) => (v === undefined || v === null ? null : typeof v === 'string' ? v : JSON.stringify(v));
  const id = crypto.randomUUID(), tmp = path.join(UPLOADS, `tmp-ed-${id}.mp4`);
  let file = `${id}.mp4`, storage = 'local', cover = '';
  try {
    await bajar(b.file_url, tmp, MAX_UPLOAD);
    if (r2Ready()) {
      file = `p${crudo.project_id}-${id}.mp4`; storage = 'r2';
      const size = fs.statSync(tmp).size;
      const put = await fetch(await putUrl(file, 'video/mp4'), { method: 'PUT', headers: { 'content-type': 'video/mp4', 'content-length': String(size) }, body: fs.createReadStream(tmp), duplex: 'half' });
      if (!put.ok) throw new Error(`R2 no aceptó el video: ${put.status}`);
    } else fs.renameSync(tmp, path.join(UPLOADS, file));
    // la portada es chica: va al disco del servidor
    if (b.cover_url) {
      try { cover = `${id}.jpg`; await bajar(b.cover_url, path.join(UPLOADS, cover), 10 * 1024 * 1024); } catch { fs.rm(path.join(UPLOADS, cover), { force: true }, () => {}); cover = ''; }
    }
  } catch (e) {
    console.error('editor/edicion:', e.message);
    return res.status(502).json({ error: `No pudimos traer el video: ${e.message}` });
  } finally { fs.rm(tmp, { force: true }, () => {}); }
  const m = (storage === 'local' && probe(path.join(UPLOADS, file))) || {};
  const size = storage === 'local' ? fs.statSync(path.join(UPLOADS, file)).size : 0;
  const dur = Number(b.duration) > 0 ? Number(b.duration) : (m.duration ?? null);
  const title = String(b.title || '').trim() || `${crudo.title} · ${String(b.clip_id).slice(0, 12)}`;
  // el público que el editor le puso al fragmento (si no es uno del proyecto, queda sin público y va a cualquier cuenta)
  const pk = String(b.publico || (typeof b.moment === 'object' && b.moment?.publico) || '');
  const claves = publicosDe(crudo.project_id).map((x) => x.clave), sirve = (k) => claves.includes(k);
  // un tramo compartido (moment.comparte) se publica también en las cuentas del otro público: se guarda «principal,otro»
  const otro = String((typeof b.moment === 'object' && b.moment?.comparte) || '');
  const publico = sirve(pk) ? [pk, ...(otro !== pk && sirve(otro) ? [otro] : [])].join(',') : '';
  let r;
  try {
  r = run("INSERT INTO reels (project_id, title, caption, hashtags, file, original_name, size, duration, width, height, kind, source_id, storage, clip_id, moment, recipe, review, expires_at, cover, editor_edition_id, status, publico) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'listo', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'borrador', ?)",
    crudo.project_id, title, String(b.caption || ''), tags(b.hashtags), file, `${title}.mp4`, size, dur, m.width ?? null, m.height ?? null, crudo.id, storage,
    String(b.clip_id), json(b.moment), json(b.recipe), review, localExpiry(b.expires_at || '', TZ), cover, eid, publico);
  } catch (e) {
    // dos reintentos a la vez: el segundo pierde contra el índice único, borra lo que subió y devuelve el reel del primero
    const ya = eid && get('SELECT *, 0 AS posts FROM reels WHERE editor_edition_id = ? AND source_id = ?', eid, crudo.id);
    if (!ya) throw e;
    if (storage === 'r2') await r2Remove(file).catch(() => {}); else fs.rm(path.join(UPLOADS, file), { force: true }, () => {});
    if (cover) fs.rm(path.join(UPLOADS, cover), { force: true }, () => {});
    return res.json(ya);
  }
  encolarVista(r.lastInsertRowid);
  // una versión rehecha a pedido: la rechazada deja de figurar «rehaciendo» y la nueva sabe qué se pidió y qué entendió el editor
  if (b.rehace_de) {
    const vieja = get('SELECT id, redo_pedido FROM reels WHERE editor_edition_id = ? AND project_id = ?', String(b.rehace_de), crudo.project_id);
    if (vieja) {
      run("UPDATE reels SET redo = 'hecho', redo_detail = '' WHERE id = ?", vieja.id);
      run('UPDATE reels SET redo_pedido = ?, redo_detail = ? WHERE id = ?', vieja.redo_pedido || '', String(b.entendido || '').slice(0, 300), r.lastInsertRowid);
    }
  }
  if (review === 'aprobado') replanificar(crudo.project_id);
  res.json(get('SELECT *, 0 AS posts FROM reels WHERE id = ?', r.lastInsertRowid));
});
// el editor no pudo rehacer una edición pedida: queda el motivo para mostrarlo (y reintentar)
// Link firmado del crudo para el editor y el Estudio: en R2 es el link de R2; en el disco del servidor, esta ruta con firma y vencimiento
const firmaCrudo = (id, exp) => crypto.createHmac('sha256', SECRET).update(`crudo:${id}:${exp}`).digest('hex');
// el nombre del archivo va en el link: ACM puede reusar el número de un crudo borrado y el Estudio guarda los crudos por link
async function crudoUrl(r, ttlS = 6 * 86400) {
  if (r.storage === 'r2') return getUrl(r.file, ttlS);
  const exp = Math.floor(Date.now() / 1000) + ttlS;
  return `${PUBLIC_URL}/api/editor/crudo/${r.id}/${encodeURIComponent(path.basename(r.file))}?exp=${exp}&sig=${firmaCrudo(r.id, exp)}`;
}
app.get(['/api/editor/crudo/:id', '/api/editor/crudo/:id/:file'], (req, res) => {
  const id = Number(req.params.id), exp = Number(req.query.exp), sig = String(req.query.sig || '');
  const want = Buffer.from(firmaCrudo(id, exp)), got = Buffer.from(sig);
  if (!(exp > Date.now() / 1000) || got.length !== want.length || !crypto.timingSafeEqual(got, want)) return res.status(403).json({ error: 'Link vencido o inválido' });
  const r = get("SELECT file, storage FROM reels WHERE id = ? AND kind = 'crudo' AND archived_at = ''", id);
  if (!r || r.storage === 'r2' || (req.params.file && req.params.file !== path.basename(r.file))) return res.status(404).end();
  res.sendFile(path.join(UPLOADS, path.basename(r.file)));
});
app.post('/api/editor/rehecho', requireEditor, (req, res) => {
  const b = req.body || {};
  const r = get("SELECT id FROM reels WHERE editor_edition_id = ? AND redo = 'pedido'", String(b.edicion_id || ''));
  if (!r) return res.status(404).json({ error: 'No hay un rehacer pedido para esa edición' });
  if (!b.ok) run("UPDATE reels SET redo = 'error', redo_detail = ? WHERE id = ?", String(b.detalle || 'El editor no pudo rehacerla').slice(0, 400), r.id);
  res.json({ ok: true });
});
// ---------- narrador (Isi te cuenta): el editor investiga, escribe el guion, pide el video al Estudio y lo deja para aprobar ----------
// lo que el narrador necesita saber del proyecto: sus fichas de Investigación y los temas que ya contó (para no repetir)
app.get('/api/editor/narrador/:pid', requireEditor, (req, res) => {
  const p = get('SELECT id, name, territorio, role FROM projects WHERE id = ?', Number(req.params.pid));
  if (!p) return res.status(404).json({ error: 'No existe el proyecto' });
  const fichas = all("SELECT id, kind AS tipo, title AS titulo, text AS texto, source AS fuente, confidence AS confianza, date AS fecha FROM knowledge WHERE project_id = ? AND kind != 'publicacion' ORDER BY id DESC LIMIT 200", p.id);
  const usados = all("SELECT title AS titulo, moment, created_at AS fecha FROM reels WHERE project_id = ? AND kind = 'listo' AND clip_id LIKE 'narrador-%' ORDER BY id DESC LIMIT 60", p.id)
    .map((r) => ({ titulo: r.titulo, tema: parseJson(r.moment)?.tema || '', fuentes: parseJson(r.moment)?.fuentes || [], fecha: r.fecha }));
  res.json({ proyecto: p, fichas, usados, publicos: publicosDe(p.id) });
});
// fichas nuevas que encontró el narrador al investigar (una fuente ya cargada no se repite)
app.post('/api/editor/narrador/:pid/fichas', requireEditor, (req, res) => {
  const pid = Number(req.params.pid);
  if (!get('SELECT id FROM projects WHERE id = ?', pid)) return res.status(404).json({ error: 'No existe el proyecto' });
  const ya = new Set(all('SELECT source FROM knowledge WHERE project_id = ?', pid).map((r) => String(r.source || '').trim()).filter(Boolean));
  const items = (Array.isArray(req.body?.items) ? req.body.items : []).slice(0, 30).filter((it) => { const f = String(it?.fuente || '').trim(); return f && !ya.has(f); });
  const added = items.length ? addItems(pid, items) : 0;
  if (added) fillVectors();
  res.json({ ok: true, added });
});
// el video narrado terminado: queda como versión «listo» pendiente de aprobación, sin crudo, con el público pedido
app.post('/api/editor/narrado', requireEditor, async (req, res) => {
  const b = req.body || {};
  const pid = Number(b.project_id);
  if (!get('SELECT id FROM projects WHERE id = ?', pid)) return res.status(404).json({ error: 'No existe el proyecto' });
  const eid = /^[0-9a-f-]{8,64}$/i.test(String(b.edicion_id || '')) ? String(b.edicion_id) : null;
  if (!eid) return res.status(400).json({ error: 'Falta el edicion_id' });
  const ya = get('SELECT *, 0 AS posts FROM reels WHERE editor_edition_id = ? AND project_id = ?', eid, pid);
  if (ya) return res.json(ya);
  if (!deEditor(b.file_url)) return res.status(400).json({ error: 'El link del video (file_url) tiene que ser del editor' });
  const id = crypto.randomUUID(), tmp = path.join(UPLOADS, `tmp-nar-${id}.mp4`);
  let file = `${id}.mp4`, storage = 'local', cover = '';
  try {
    await bajar(b.file_url, tmp, MAX_UPLOAD);
    if (r2Ready()) {
      file = `p${pid}-${id}.mp4`; storage = 'r2';
      const size = fs.statSync(tmp).size;
      const put = await fetch(await putUrl(file, 'video/mp4'), { method: 'PUT', headers: { 'content-type': 'video/mp4', 'content-length': String(size) }, body: fs.createReadStream(tmp), duplex: 'half' });
      if (!put.ok) throw new Error(`R2 no aceptó el video: ${put.status}`);
    } else fs.renameSync(tmp, path.join(UPLOADS, file));
    // la portada (título + Isi) es chica: va al disco del servidor; si no baja, el reel queda sin portada
    if (b.cover_url && deEditor(b.cover_url)) {
      try { cover = `${id}.jpg`; await bajar(b.cover_url, path.join(UPLOADS, cover), 10 * 1024 * 1024); } catch { fs.rm(path.join(UPLOADS, cover), { force: true }, () => {}); cover = ''; }
    }
  } catch (e) {
    console.error('editor/narrado:', e.message);
    return res.status(502).json({ error: `No pudimos traer el video: ${e.message}` });
  } finally { fs.rm(tmp, { force: true }, () => {}); }
  const m = (storage === 'local' && probe(path.join(UPLOADS, file))) || {};
  const size = storage === 'local' ? fs.statSync(path.join(UPLOADS, file)).size : 0;
  const dur = Number(b.duration) > 0 ? Number(b.duration) : (m.duration ?? null);
  const title = String(b.title || '').trim().slice(0, 200) || 'Isi te cuenta';
  const publico = publicosDe(pid).some((x) => x.clave === String(b.publico || '')) ? String(b.publico) : '';
  const moment = b.moment && typeof b.moment === 'object' ? JSON.stringify(b.moment).slice(0, 60000) : null;
  // Gero, 15/12/2026: los videos de Isi salen directo, sin pasar por «Para aprobar» (el editor manda aprobado: true; ISI_PUBLICAR_DIRECTO=no lo apaga)
  // solo para el proyecto:público configurado del narrador (ACM_NARRADOR, ej. «3:isi_te_cuenta»); cualquier otro queda para aprobar
  const directo = String(process.env.ACM_NARRADOR || '').split(',').map((x) => x.trim()).includes(`${pid}:${publico}`);
  const review = b.aprobado === true && directo ? 'aprobado' : 'pendiente';
  const r = run("INSERT INTO reels (project_id, title, caption, hashtags, file, original_name, size, duration, width, height, kind, source_id, storage, clip_id, moment, review, editor_edition_id, status, publico, cover) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'listo', NULL, ?, ?, ?, ?, ?, 'borrador', ?, ?)",
    pid, title, String(b.caption || ''), tags(b.hashtags), file, `${title}.mp4`, size, dur, m.width ?? 1080, m.height ?? 1920, storage, `narrador-${eid.slice(0, 12)}`, moment, review, eid, publico, cover);
  encolarVista(r.lastInsertRowid);
  if (review === 'aprobado') replanificar(pid);
  res.json(get('SELECT *, 0 AS posts FROM reels WHERE id = ?', r.lastInsertRowid));
});
// pedirle al editor un video narrado ahora (botón «Generar ahora» y el calendario de lunes y jueves)
async function pedirNarrado(pid, publico) {
  const base = (process.env.EDITOR_URL || '').replace(/\/+$/, '');
  if (!base) throw Object.assign(new Error('El editor no está conectado (falta EDITOR_URL)'), { status: 409 });
  const r = await fetch(`${base}/narrar`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.EDITOR_TOKEN || ''}` }, body: JSON.stringify({ project_id: pid, publico }), signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || `El editor respondió ${r.status}`), { status: 502 });
  return j;
}
const comentariosDe = (reelId) => (commentsOf(db, [reelId])[reelId] || []).map((c) => ({ segundo: c.at_s, texto: c.text }));
// el texto del rechazo cuando la persona solo dejó comentarios en la línea de tiempo
const motivoDeComentarios = (reelId) => { const c = comentariosDe(reelId); return c.length ? `Ver comentarios: ${c.map((x) => `${Math.floor(x.segundo / 60)}:${String(Math.floor(x.segundo % 60)).padStart(2, '0')} ${x.texto}`).join(' · ')}`.slice(0, 2000) : ''; };
// pedirle al editor que rehaga una edición con lo que pidió la persona
async function sendRedo(reel, pedido) {
  const base = (process.env.EDITOR_URL || '').replace(/\/+$/, '');
  const fail = (msg) => { run("UPDATE reels SET redo = 'error', redo_detail = ? WHERE id = ?", msg.slice(0, 400), reel.id); return false; };
  run("UPDATE reels SET redo = 'pedido', redo_pedido = ?, redo_detail = '', redo_at = datetime('now') WHERE id = ?", pedido, reel.id);
  if (!base) return fail('El editor no está conectado: no se puede rehacer todavía.');
  if (!reel.editor_edition_id) return fail('Esta versión no salió del editor: no se puede rehacer.');
  const crudo = reel.source_id ? get('SELECT * FROM reels WHERE id = ?', reel.source_id) : null;
  if (!crudo || !crudo.file) return fail('El crudo ya no está guardado: no se puede rehacer.');
  if (crudo.storage !== 'r2' || !r2Ready()) return fail('El crudo no está en el almacenamiento en la nube: el editor no lo puede bajar para rehacerla.');
  try {
    const resp = await fetch(`${base}/rehacer`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.EDITOR_TOKEN || ''}` }, signal: AbortSignal.timeout(20000),
      // los comentarios que dejaron en segundos exactos de esta versión («0:12 zoom a la cara»): el editor los lee con su segundo
      body: JSON.stringify({ edicion_id: reel.editor_edition_id, pedido, url: await crudoUrl(crudo), comentarios: comentariosDe(reel.id) }),
    });
    if (!resp.ok) return fail(resp.status === 404 ? 'El editor ya no tiene esta edición: no se puede rehacer.' : `El editor respondió ${resp.status}`);
    return true;
  } catch (e) { console.error('editor/rehacer:', mask(e.message)); return fail('No pudimos hablar con el editor: probá de nuevo en un rato.'); }
}

app.use('/api', requireAuth);
mountUsers(app, { db });
// una publicación de una cuenta de prueba aislada tampoco existe para quien no es general (editar, borrar, publicar ya, intercambiar)
app.use(/^\/api\/posts\/(\d+|swap)(?=\/|$)/i, (req, res, next) => {
  if (esGeneral(req.user)) return next();
  const m = req.originalUrl.match(/^\/api\/posts\/(\d+)/i); // Express no distingue mayúsculas: el control tampoco
  const ids = m ? [Number(m[1])] : [Number(req.body?.a), Number(req.body?.b)];
  if (ids.some((i) => get('SELECT a.aislada FROM posts p JOIN accounts a ON a.id = p.account_id WHERE p.id = ?', i)?.aislada)) return res.status(404).json({ error: 'No existe' });
  next();
});
// una cuenta a mano no se conecta nunca: ni con un clic, ni pegando un token, ni probando la conexión
app.use(/^\/api\/accounts\/(\d+)\/(connection|test|meta|oauth|tiktok)(?=\/|$)/i, (req, res, next) => {
  const id = Number(req.originalUrl.match(/^\/api\/accounts\/(\d+)/i)?.[1]);
  if (get('SELECT manual FROM accounts WHERE id = ?', id)?.manual) {
    // a quien no es general, ni siquiera se le dice que existe (la cuenta a mano también es aislada)
    if (!esGeneral(req.user)) return res.status(404).json({ error: 'No existe' });
    return res.status(400).json({ error: 'Esta cuenta se carga a mano: no se conecta a ninguna app.' });
  }
  next();
});
// una cuenta de prueba aislada no existe para quien no es administrador general (ni verla, ni tocarla, ni sus videos)
app.use(/^\/api\/accounts\/(\d+)(?=\/|$)/i, // (?=…): sin consumir la barra, así Express lo aplica también a /api/accounts/5/lo-que-sea
  (req, res, next) => {
  const id = Number(req.originalUrl.match(/^\/api\/accounts\/(\d+)/i)?.[1]);
  if (!esGeneral(req.user) && get('SELECT aislada FROM accounts WHERE id = ?', id)?.aislada) return res.status(404).json({ error: 'No existe' });
  next();
});

// links para compartir sin cuenta (el dirigente aprueba desde el celular): gestión con sesión; /s y /pub, públicas con el token
initShare(db);
initWatch(db);
initAutoreply(db);
initComments(db);
mountComments(app, { get, run, db });
initRefs(db);
mountRefs(app, { get, all, run });
mountShare(app, {
  votarPortada: (reel, voto) => votarPortada(reel, voto, 'opinion_dirigente'),
  get, all, run, db, tz: TZ, reviewClip: (...x) => reviewClip(...x),
  sendMedia: async (res, file, next) => {
    const f = path.basename(file);
    const r = get("SELECT file FROM reels WHERE (file = ? OR preview = ?) AND storage = 'r2'", f, f);
    if (r) { try { return res.redirect(302, await getUrl(f)); } catch { return res.status(502).end(); } }
    res.sendFile(path.join(UPLOADS, f), { maxAge: '7d' }, (err) => err && next());
  },
});
app.get('/s/:token', (req, res) => res.sendFile(path.resolve('public/compartido.html')));

// vuelta de la pantalla de autorizar de TikTok o Google
app.get('/oauth/:network/callback', async (req, res) => {
  const back = (pid, q) => res.redirect(`/?${new URLSearchParams(q)}${pid ? `#/p/${pid}/cuentas` : ''}`);
  const me = userOf(req);
  if (!me) return back(null, { conexion: 'error', motivo: 'Se cerró la sesión de ACM: entrá y volvé a tocar Conectar.' });
  const st = readState(SECRET, req.query.state);
  const a0 = st && get('SELECT * FROM accounts WHERE id = ?', st.accountId);
  const a = a0 && !permit(db, me, 'PUT', `/api/accounts/${a0.id}/connection`) ? a0 : null;
  if (!a || a.network !== req.params.network) return back(a?.project_id, { conexion: 'error', motivo: 'El pedido de conexión venció o no es de esta cuenta. Probá de nuevo.' });
  // la persona dijo que no, o la red devolvió un error
  if (req.query.error || !req.query.code) return back(a.project_id, { conexion: 'error', motivo: `No se autorizó: ${String(req.query.error_description || req.query.error || 'sin código').slice(0, 200)}` });
  let got;
  try { got = await traced({ kind: 'conexion', title: `Conectar ${a.network === 'tiktok' ? 'TikTok' : 'YouTube'} con un clic`, project_id: a.project_id, account_id: a.id, network: a.network }, async () => { const x = await exchange(a.network, String(req.query.code)); return { ...x, summary: 'Tokens recibidos' }; }); }
  catch (e) { run("UPDATE accounts SET last_error = ?, status = CASE WHEN status = 'pausada' THEN 'pausada' ELSE 'error' END WHERE id = ?", e.message, a.id); return back(a.project_id, { conexion: 'error', motivo: e.message }); }
  const err = await testAccount(a, { ...vault.open(a.creds), ...got.creds });
  if (err) return back(a.project_id, { conexion: 'error', motivo: err });
  const missing = got.missing.length ? ` Faltó autorizar: ${got.missing.join(', ')}.` : '';
  back(a.project_id, { conexion: 'ok', cuenta: get('SELECT connected_as FROM accounts WHERE id = ?', a.id).connected_as + missing });
});
// descargar el ORIGINAL de un crudo o una edición (no la vista liviana), con un nombre legible
app.get('/api/reels/:id/descargar', async (req, res) => {
  const r = get("SELECT id, title, file, original_name, storage, archived_at FROM reels WHERE id = ?", req.params.id);
  if (!r) return res.status(404).json({ error: 'No existe' });
  if (r.archived_at) return res.status(410).json({ error: 'El archivo ya se borró por la limpieza automática' });
  const ext = path.extname(r.file) || path.extname(r.original_name || '') || '.mp4';
  const base = String(r.original_name ? path.basename(r.original_name, path.extname(r.original_name)) : r.title || `reel-${r.id}`).replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim().slice(0, 120) || `reel-${r.id}`;
  const nombre = `${base}${ext}`;
  if (r.storage === 'r2') { try { return res.redirect(302, await getDownloadUrl(r.file, nombre)); } catch { return res.status(502).json({ error: 'No pudimos abrir el archivo en el almacenamiento' }); } }
  const ruta = path.join(UPLOADS, path.basename(r.file));
  if (!fs.existsSync(ruta)) return res.status(404).json({ error: 'El archivo no está en el servidor' });
  res.download(ruta, nombre);
});
// los videos en R2 se ven con un link firmado de 6 horas; los del disco, directo. La redirección no se guarda en el navegador:
// si la pantalla quedó abierta y el link venció, el video vuelve a pedir uno nuevo (ver app.js, «video que falla»)
app.get('/media/:file', requireMedia, async (req, res, next) => {
  const r = get("SELECT file FROM reels WHERE (file = ? OR preview = ?) AND storage = 'r2'", req.params.file, req.params.file);
  if (!r) return next();
  try { res.set('Cache-Control', 'private, no-store'); res.redirect(302, await getUrl(req.params.file, 6 * 3600)); } catch { res.status(502).json({ error: 'No pudimos abrir el video en el almacenamiento' }); }
});
app.use('/media', requireMedia, express.static(UPLOADS, { maxAge: '7d', immutable: true }));

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOADS,
    filename: (req, f, cb) => cb(null, crypto.randomUUID() + (path.extname(f.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '') || '')),
  }),
  limits: { fileSize: 1024 * 1024 * 1024 },
  fileFilter: (req, f, cb) => cb(null, /^(video|image)\//.test(f.mimetype) || /\.(mp4|mov|m4v|webm|jpe?g|png|webp)$/i.test(f.originalname)),
});
const rmFile = (f) => { if (f) fs.rm(path.join(UPLOADS, path.basename(f)), { force: true }, () => {}); };
// borra el video de un reel donde esté (disco o R2)
const dropFile = async (r) => {
  if (!r?.file) return;
  const prev = r.preview && r.preview !== '-' ? r.preview : '';
  if (r.storage === 'r2') { await r2Remove(r.file).catch((e) => console.error('R2 borrar:', e.message)); if (prev) await r2Remove(prev).catch((e) => console.error('R2 borrar vista:', e.message)); }
  else { rmFile(r.file); rmFile(prev); }
};

// Miniatura: antes de que la limpieza borre un video se guarda un cuadro en JPG (~30 KB, en el disco), así la tarjeta
// sigue mostrando de qué era en vez de un recuadro gris. Si ya tiene portada no hace falta.
async function hacerMiniatura(r) {
  if (!r?.file || r.cover || r.thumb) return;
  const usar = r.preview && r.preview !== '-' ? r.preview : r.file;
  const nombre = `${path.parse(r.file).name}.thumb.jpg`, dest = path.join(UPLOADS, nombre), tmp = path.join(UPLOADS, `tmp-thumb-${r.id}-${path.basename(usar)}`);
  try {
    const src = r.storage === 'r2' ? await r2Download(usar, tmp) : path.join(UPLOADS, path.basename(usar));
    if (!fs.existsSync(src)) return;
    const fmt = formatoSeguro(src); if (!fmt) return;
    await correr('nice', ['-n', '15', 'ffmpeg', '-y', '-threads', '1', '-ss', '0.5', ...entradaSegura(src, fmt), '-frames:v', '1', '-vf', "scale=-2:'min(640,ih)'", '-q:v', '5', dest]);
    run('UPDATE reels SET thumb = ? WHERE id = ?', nombre, r.id);
  } catch (e) { fs.rmSync(dest, { force: true }); console.error(`miniatura del reel ${r.id}: ${e.message}`); }
  finally { fs.rmSync(tmp, { force: true }); }
}

// Vista liviana: los crudos de la cámara (HEVC, ~70 Mbps) y las ediciones (~13 Mbps) no se pueden mirar fluido en el navegador.
// Un trabajo en segundo plano, de a uno, hace una copia 720p chica (≤ 2,5 Mbps) solo para mirar en la app; para publicar se usa el original.
const PREVIEW_ARGS = ['-map', '0:v:0', '-map', '0:a:0?', '-vf', "scale=-2:'min(1280,ih)'", '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-maxrate', '2500k', '-bufsize', '5000k', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart'];
const PREVIEW_COLA = []; let previewCorriendo = false;
const previewNombre = (file) => `${path.parse(file).name}.preview.mp4`;
// ffmpeg solo con contenedores de video reales: lo subido podría ser una lista HLS/concat con nombre .mp4 que lea archivos del servidor o vaya a la red.
// Se mira la cabecera, se fuerza ese demuxer y solo se permite leer archivos locales.
function formatoSeguro(src) {
  const b = Buffer.alloc(12); const fd = fs.openSync(src, 'r');
  try { fs.readSync(fd, b, 0, 12, 0); } finally { fs.closeSync(fd); }
  if (b.toString('latin1', 4, 8) === 'ftyp') return 'mov';
  if (b.readUInt32BE(0) === 0x1a45dfa3) return 'matroska';
  return null;
}
const entradaSegura = (src, fmt) => ['-protocol_whitelist', 'file', '-f', fmt, '-i', src];
const correr = (cmd, args) => new Promise((resolve, reject) => {
  const p = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] }); let err = '';
  p.stderr.on('data', (d) => { err = (err + d).slice(-600); });
  p.on('error', reject); p.on('close', (c) => (c === 0 ? resolve(err) : reject(new Error(`${cmd} salió con ${c}: ${err.trim().split('\n').slice(-2).join(' | ')}`))));
});
// true si ya es liviano (h264 y menos de 3 Mbps): no hace falta copia
async function esLiviano(src, fmt) {
  const out = await new Promise((resolve, reject) => {
    const p = spawn('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,bit_rate:format=bit_rate', '-of', 'json', '-protocol_whitelist', 'file', '-f', fmt, src], { stdio: ['ignore', 'pipe', 'ignore'] }); let o = '';
    p.stdout.on('data', (d) => { o += d; }); p.on('error', reject); p.on('close', (c) => (c === 0 ? resolve(o) : reject(new Error(`ffprobe salió con ${c}`))));
  });
  const j = JSON.parse(out || '{}'); const br = Number(j.streams?.[0]?.bit_rate) || Number(j.format?.bit_rate) || 0;
  return j.streams?.[0]?.codec_name === 'h264' && br > 0 && br < 3e6;
}
async function hacerVista(id) {
  const r = get("SELECT id, file, storage FROM reels WHERE id = ? AND preview = '' AND archived_at = ''", id);
  if (!r?.file) return;
  const marcar = (v) => run('UPDATE reels SET preview = ? WHERE id = ?', v, id);
  const nombre = previewNombre(r.file), dest = path.join(UPLOADS, nombre), tmp = path.join(UPLOADS, `tmp-prev-${id}-${path.basename(r.file)}`);
  try {
    const src = r.storage === 'r2' ? await r2Download(r.file, tmp) : path.join(UPLOADS, path.basename(r.file));
    if (r.storage !== 'r2' && !fs.existsSync(src)) { marcar('-'); return; }
    const fmt = formatoSeguro(src);
    if (!fmt) { console.error(`vista liviana del reel ${id}: no es MP4/MOV/WebM; queda sin vista`); marcar('-'); return; }
    if (await esLiviano(src, fmt)) { marcar('-'); return; }
    await correr('nice', ['-n', '15', 'ffmpeg', '-y', '-threads', '2', ...entradaSegura(src, fmt), ...PREVIEW_ARGS, dest]);
    if (r.storage === 'r2') {
      const size = fs.statSync(dest).size;
      const put = await fetch(await putUrl(nombre, 'video/mp4'), { method: 'PUT', headers: { 'content-type': 'video/mp4', 'content-length': String(size) }, body: fs.createReadStream(dest), duplex: 'half' });
      if (!put.ok) throw new Error(`R2 no aceptó la vista: ${put.status}`);
      fs.rmSync(dest, { force: true });
    }
    // si mientras tanto borraron el reel, la vista sobra
    if (run("UPDATE reels SET preview = ? WHERE id = ? AND preview = ''", nombre, id).changes === 0) { if (r.storage === 'r2') await r2Remove(nombre).catch(() => {}); else fs.rmSync(dest, { force: true }); }
  } catch (e) {
    fs.rmSync(dest, { force: true });
    if (e.code === 'ENOENT') { console.error('vista liviana: no hay ffmpeg; queda para el próximo arranque'); return; }
    console.error(`vista liviana del reel ${id}: ${e.message}`); marcar('-'); // sin vista se ve el original, como antes
  } finally { fs.rmSync(tmp, { force: true }); }
}
async function vaciarColaVista() {
  if (previewCorriendo) return; previewCorriendo = true;
  try { while (PREVIEW_COLA.length) { const id = PREVIEW_COLA.shift(); try { await hacerVista(id); } catch (e) { console.error('vista liviana:', e.message); } } } finally { previewCorriendo = false; }
}
const encolarVista = (id) => { if (process.env.ACM_PREVIEW === 'off' || !id || PREVIEW_COLA.includes(id)) return; PREVIEW_COLA.push(id); setImmediate(vaciarColaVista); };
const encolarVistas = (rows) => { for (const r of rows || []) if (r?.id) encolarVista(r.id); return rows; };
// al arrancar se retoman los pendientes
setTimeout(() => { for (const r of all("SELECT id FROM reels WHERE preview = '' AND archived_at = '' AND file != '' ORDER BY id DESC")) encolarVista(r.id); }, 5000).unref();

const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
function update(table, id, data) {
  const keys = Object.keys(data);
  if (!keys.length) return;
  run(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, ...keys.map((k) => data[k]), id);
}
const P_FIELDS = ['territorio', 'name', 'role', 'org', 'election_date', 'propaganda_until', 'padron', 'color', 'notes', 'demo', 'kind', 'ads_networks', 'review_mode', 'score_weights', 'publicos', 'marca', 'drive_carpeta', 'drive_desde', 'drive_editados'];
const FUENTES = ['bootzy']; // vacío = la del editor
function limpiarMarca(v) {
  let m = v; if (typeof m === 'string') { try { m = JSON.parse(m || '{}'); } catch { return null; } }
  if (!m || typeof m !== 'object') return null;
  const out = {};
  if (m.acento) { if (!/^#[0-9a-fA-F]{6}$/.test(String(m.acento))) return null; out.acento = String(m.acento).toUpperCase(); }
  if (m.largo_max_s !== undefined && m.largo_max_s !== '' && m.largo_max_s !== null) { const n = Math.round(Number(m.largo_max_s)); if (!(n >= 10 && n <= 90)) return null; out.largo_max_s = n; }
  if (m.texto) { if (!/^#[0-9a-fA-F]{6}$/.test(String(m.texto))) return null; out.texto = String(m.texto).toUpperCase(); }
  if (m.fuente) { if (!FUENTES.includes(String(m.fuente))) return null; out.fuente = String(m.fuente); }
  return out;
}
// la etiqueta de un crudo (el barrio o lugar): se ve arriba en todo el video editado
const etiquetaDe = (v) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 30);
// lo que el equipo cuenta del crudo al subirlo (opcional): sin caracteres de control, espacios prolijos y con tope de largo
const textoCrudo = (v, max) => String(v || '').replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, max);
const descripcionDe = (v) => textoCrudo(v, 200);
const buscarDe = (v) => textoCrudo(v, 300);
// el público que el equipo eligió al subir un crudo (opcional): tiene que ser uno del proyecto
const publicoDe = (pid, v) => (publicosDe(pid).some((x) => x.clave === v) ? String(v) : '');
const marcaDe = (pid) => { try { return JSON.parse(get('SELECT marca FROM projects WHERE id = ?', pid)?.marca || '{}'); } catch { return {}; } };
// opciones de edición del editor (editor/recetas.js OPCIONES): un público puede quedarse con algunas
const OPCIONES_EDICION = { gancho: ['directo', 'pregunta', 'adelanto'], subtitulos: ['recuadro', 'placa', 'minimo', 'frase', 'grande', 'chango', 'karaoke'], karaoke: ['si', 'no'], musica: ['energico', 'calido', 'sin'], ritmo: ['rapido', 'normal', 'lento'], largo: ['completo', 'medio', 'corto'], transicion: ['seco', 'zoom', 'destello', 'barrido', 'glitch'] };
// «karaoke» era un estilo de subtítulo: ahora es el modo karaoke (dimensión `karaoke`: si/no, sin marcar = con karaoke) y el estilo se llama `recuadro`. Lo guardado con el nombre viejo sigue valiendo.
const estiloNuevo = (x) => (x === 'karaoke' ? 'recuadro' : x);
// Estilo inicial por tipo de público (investigación del 16/11/2026: guías de edición por edad y el estudio de Bertelsmann sobre
// video político corto). La evidencia es floja: es solo el arranque; después mandan las aprobaciones de cada público.
//   jóvenes: cortes rápidos, corto, palabra por palabra, música con energía, arranque que pega en el primer segundo; producción limpia, lenguaje simple.
//   adultos: ritmo medio y estable, largo medio, frase o grande.
//   mayores: más pausado, largo medio o completo, subtítulos grandes y de alto contraste sin animar, música baja o sin, arranque directo.
const ESTILO_POR_TIPO = {
  jovenes: { ritmo: ['rapido'], largo: ['corto', 'medio'], subtitulos: ['recuadro', 'chango', 'grande'], musica: ['energico'], gancho: ['mejor', 'pregunta', 'directo'] },
  adultos: { ritmo: ['normal', 'rapido'], largo: ['medio'], subtitulos: ['frase', 'grande'], musica: ['calido', 'energico'], gancho: ['mejor', 'directo', 'adelanto'] },
  mayores: { ritmo: ['normal', 'lento'], largo: ['medio', 'completo'], subtitulos: ['grande', 'frase'], musica: ['calido', 'sin'], gancho: ['directo'] },
};
// públicos del proyecto: [{clave, nombre, descripcion, tipo, estilo}] (hasta 6). La clave sale del nombre; sin estilo a mano, el del tipo.
const claveDe = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30);
function limpiarPublicos(v) {
  let l = v; if (typeof l === 'string') { try { l = JSON.parse(l); } catch { return null; } }
  if (!Array.isArray(l) || l.length > 6) return null;
  // estilo: por dimensión de la edición, qué opciones usa este público (las mismas del editor; vacío = todas)
  const estiloDe = (e) => { const o = {}; for (const [d, ops] of Object.entries(OPCIONES_EDICION)) { const v = Array.isArray(e?.[d]) ? [...new Set(e[d].filter((x) => ops.includes(x)).map((x) => (d === 'subtitulos' ? estiloNuevo(x) : x)))] : []; if (v.length) o[d] = v; } return o; };
  const out = l.map((x) => { const tipo = ESTILO_POR_TIPO[x?.tipo] ? x.tipo : ''; const manual = estiloDe(x?.estilo); return { nombre: String(x?.nombre || '').trim().slice(0, 40), descripcion: String(x?.descripcion || '').trim().slice(0, 400), tipo, estilo: Object.keys(manual).length ? manual : (tipo ? ESTILO_POR_TIPO[tipo] : {}) }; }).filter((x) => x.nombre).map((x) => ({ clave: claveDe(x.nombre), ...x }));
  return new Set(out.map((x) => x.clave)).size === out.length && out.every((x) => x.clave) ? out : null;
}
// Los videos del narrador (Isi) no se muestran en ninguna pantalla de ACM (Gero, 17/12/2026): se programan y publican igual.
const SIN_ISI = (a = 'r') => `COALESCE(${a}.clip_id, '') NOT LIKE 'narrador-%'`;
const POST_SIN_ISI = (a = 'p') => `${a}.reel_id NOT IN (SELECT id FROM reels WHERE clip_id LIKE 'narrador-%')`;
const publicosDe = (pid) => { try { return JSON.parse(get('SELECT publicos FROM projects WHERE id = ?', pid)?.publicos || '[]'); } catch { return []; } };
// valida tipo, redes con pauta y modo de revisión; devuelve el motivo del error o '' (y normaliza ads_networks a JSON)
function circuitFields(d, kindBefore) {
  if ('kind' in d && !PROJECT_KINDS.includes(d.kind)) return 'Tipo de proyecto inválido: club, politica o comercial';
  if ('review_mode' in d && !['manual', 'auto'].includes(d.review_mode)) return 'Modo de revisión inválido: manual o auto';
  if ('score_weights' in d) {
    let v = d.score_weights; if (typeof v === 'string') { try { v = JSON.parse(v); } catch { return 'Pesos del puntaje inválidos'; } }
    if (!v || typeof v !== 'object' || Array.isArray(v) || WEIGHT_KEYS.some((k) => k in v && (v[k] === '' || v[k] === null || !(Number(v[k]) >= 0)))) return 'Los pesos del puntaje tienen que ser números de 0 en adelante (los que falten quedan en su valor por defecto)';
    d.score_weights = JSON.stringify(weightsOf(v));
  }
  if ('ads_networks' in d) {
    let v = d.ads_networks; if (typeof v === 'string') { try { v = JSON.parse(v); } catch { return 'Redes con pauta inválidas'; } }
    if (!v || typeof v !== 'object' || Array.isArray(v)) return 'Redes con pauta inválidas';
    d.ads_networks = JSON.stringify(Object.fromEntries(['meta', 'youtube', 'tiktok'].map((k) => [k, !!v[k]])));
  } else if (d.kind && d.kind !== kindBefore) d.ads_networks = JSON.stringify(defaultAdsNetworks(d.kind)); // al cambiar el tipo, las redes vuelven a su valor por defecto
  return '';
}
const NET_NAME = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube' };
const DEMO_MSG = 'Es un proyecto de demostración: no publica ni pauta nada. Se apaga en Ajustes.';
const isDemo = (projectId) => !!get('SELECT demo FROM projects WHERE id = ?', projectId)?.demo;
// corta la ruta si el proyecto (por :id o por la fila que se pasa) es de demostración
const demoGuard = (req, res, next) => (isDemo(req.params.id) ? res.status(400).json({ error: DEMO_MSG }) : next());
const A_FIELDS = ['network', 'posts_per_day'];
// la cuenta que ve la pantalla: sin los datos cifrados, con qué campos de conexión hay cargados
function accountOut(a) {
  if (!a) return a;
  const { creds, ...rest } = a;
  return { ...rest, fields: publicFields(a.network, vault.open(creds)) };
}
const NETWORKS = ['instagram', 'facebook', 'tiktok', 'youtube'];

// lo que ve la pantalla de la pauta de TikTok/Google: los valores comunes tal cual, de los secretos solo si hay uno guardado
const publicAdsFields = (net, ac) => Object.fromEntries(Object.entries(ADS_FIELDS[net]).map(([k, secret]) => [k, secret ? { set: !!ac[k] } : { value: ac[k] || '' }]));
function projectSummary(full) {
  const { ads_creds, ads_state, foto_dirigente, ...p } = full; // la foto es grande: el panel solo necesita saber si hay
  const ac = vault.open(ads_creds);
  const c = (sql) => get(sql, p.id).n;
  return {
    ...p,
    tiene_foto_dirigente: !!foto_dirigente,
    publicos: (() => { try { return JSON.parse(p.publicos || '[]'); } catch { return []; } })(),
    marca: (() => { try { return JSON.parse(p.marca || '{}'); } catch { return {}; } })(),
    score_weights: weightsOf(p.score_weights),
    ads_networks: (() => { try { return JSON.parse(p.ads_networks); } catch { return defaultAdsNetworks(p.kind); } })(),
    ads: { adAccountId: ac.adAccountId || '', token: !!ac.accessToken,
      tiktok: publicAdsFields('tiktok', ac), youtube: publicAdsFields('youtube', ac), ok: { tiktok: hasAdsCreds.tiktok(ac), youtube: hasAdsCreds.youtube(ac) } },
    ads_blocked: parseObj(p.ads_blocked),
    accounts: c('SELECT count(*) n FROM accounts WHERE project_id = ?'),
    accounts_live: c("SELECT count(*) n FROM accounts WHERE project_id = ? AND status = 'conectada'"),
    reels: c(`SELECT count(*) n FROM reels r WHERE project_id = ? AND ${SIN_ISI()}`),
    scheduled: c(`SELECT count(*) n FROM posts p WHERE project_id = ? AND status = 'programado' AND ${POST_SIN_ISI()}`),
    published: c(`SELECT count(*) n FROM posts p WHERE project_id = ? AND status = 'publicado' AND ${POST_SIN_ISI()}`),
    review_pending: c(`SELECT count(DISTINCT clip_id) n FROM reels r WHERE project_id = ? AND clip_id IS NOT NULL AND review = 'pendiente' AND ${SIN_ISI()}`),
    pauta: get('SELECT * FROM pauta WHERE project_id = ?', p.id) || null,
  };
}

// vista general de todos los proyectos (Inicio)
app.get('/api/overview', (req, res) => {
  const sc = scopeOf(req.user);
  if (sc) return res.json(overviewOf(sc[0]));
  res.json({
    upcoming: all(`SELECT p.id, p.scheduled_at, p.status, p.project_id, pr.name AS project, pr.color, r.title AS reel_title, a.network, a.handle
      FROM posts p JOIN reels r ON r.id = p.reel_id JOIN accounts a ON a.id = p.account_id JOIN projects pr ON pr.id = p.project_id
      WHERE p.status IN ('programado', 'publicando') AND ${SIN_ISI()} AND p.scheduled_at >= ? ORDER BY p.scheduled_at LIMIT 14`, localNow(-60)),
    upcoming14: all(`SELECT project_id, scheduled_at FROM posts p WHERE scheduled_at >= ? AND scheduled_at < ? AND ${POST_SIN_ISI()}`, localNow().slice(0, 10), localNow(14 * 1440).slice(0, 10)),
    networks: all(`SELECT network, count(*) AS total, sum(status = 'conectada') AS live, sum(CASE WHEN status = 'conectada' THEN followers ELSE 0 END) AS followers FROM accounts GROUP BY network`),
    byProject: all(`SELECT project_id, network, count(*) AS n FROM accounts GROUP BY project_id, network`),
    next: all(`SELECT project_id, min(scheduled_at) AS at FROM posts p WHERE status = 'programado' AND scheduled_at >= ? AND ${POST_SIN_ISI()} GROUP BY project_id`, localNow()),
  });
});

// el Inicio de un administrador de dirigente: lo mismo, solo de su proyecto
function overviewOf(pid) {
  return {
    upcoming: all(`SELECT p.id, p.scheduled_at, p.status, p.project_id, pr.name AS project, pr.color, r.title AS reel_title, a.network, a.handle
      FROM posts p JOIN reels r ON r.id = p.reel_id JOIN accounts a ON a.id = p.account_id JOIN projects pr ON pr.id = p.project_id
      WHERE p.project_id = ? AND a.aislada = 0 AND ${SIN_ISI()} AND p.status IN ('programado', 'publicando') AND p.scheduled_at >= ? ORDER BY p.scheduled_at LIMIT 14`, pid, localNow(-60)),
    upcoming14: all(`SELECT project_id, scheduled_at FROM posts p WHERE project_id = ? AND scheduled_at >= ? AND scheduled_at < ? AND ${POST_SIN_ISI()}`, pid, localNow().slice(0, 10), localNow(14 * 1440).slice(0, 10)),
    networks: all(`SELECT network, count(*) AS total, sum(status = 'conectada') AS live, sum(CASE WHEN status = 'conectada' THEN followers ELSE 0 END) AS followers FROM accounts WHERE project_id = ? AND aislada = 0 GROUP BY network`, pid),
    byProject: all('SELECT project_id, network, count(*) AS n FROM accounts WHERE project_id = ? AND aislada = 0 GROUP BY project_id, network', pid),
    next: all(`SELECT project_id, min(scheduled_at) AS at FROM posts p WHERE project_id = ? AND status = 'programado' AND scheduled_at >= ? AND ${POST_SIN_ISI()} GROUP BY project_id`, pid, localNow()),
  };
}

// proyectos
app.get('/api/projects', (req, res) => {
  const sc = scopeOf(req.user), ps = all('SELECT * FROM projects ORDER BY created_at DESC').filter((p) => !sc || sc.includes(p.id)).map(projectSummary);
  res.json(isContent(req.user) ? ps.map(sombraProject) : req.user.role === 'admin' ? ps.map(sinAds) : ps);
});
app.post('/api/projects', upload.single('photo'), (req, res) => {
  const b = req.body || {};
  if (!String(b.name || '').trim()) return res.status(400).json({ error: 'Falta el nombre' });
  const cf = pick(b, ['kind', 'ads_networks', 'review_mode']);
  const bad = circuitFields(cf, undefined); if (bad) return res.status(400).json({ error: bad });
  const kind = cf.kind || 'club';
  const r = run('INSERT INTO projects (name, role, org, election_date, propaganda_until, padron, color, notes, photo, kind, ads_networks, review_mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    b.name.trim(), b.role || '', b.org || '', b.election_date || '', b.propaganda_until || '', Number(b.padron) || 0, b.color || '#ff5a1f', b.notes || '', req.file?.filename || '',
    kind, cf.ads_networks || JSON.stringify(defaultAdsNetworks(kind)), cf.review_mode || 'manual');
  run('INSERT INTO pauta (project_id) VALUES (?)', r.lastInsertRowid);
  res.json(projectSummary(get('SELECT * FROM projects WHERE id = ?', r.lastInsertRowid)));
});
app.get('/api/projects/:id', (req, res) => {
  const p = get('SELECT * FROM projects WHERE id = ?', req.params.id);
  if (!p) return res.status(404).json({ error: 'No existe' });
  res.json(isContent(req.user) ? sombraProject(projectSummary(p)) : req.user.role === 'admin' ? sinAds(projectSummary(p)) : projectSummary(p));
});
app.put('/api/projects/:id', upload.single('photo'), (req, res) => {
  const p = get('SELECT * FROM projects WHERE id = ?', req.params.id);
  if (!p) return res.status(404).json({ error: 'No existe' });
  const data = pick(req.body || {}, P_FIELDS);
  if ('marca' in data) { const m = limpiarMarca(data.marca); if (!m) return res.status(400).json({ error: 'Marca inválida: los colores van como #RRGGBB, la fuente es la del editor o Bootzy y el largo máximo entre 10 y 90 segundos' }); data.marca = JSON.stringify(m); }
  if ('publicos' in data) { const l = limpiarPublicos(data.publicos); if (!l) return res.status(400).json({ error: 'Los públicos son hasta 6, cada uno con nombre (sin repetir) y descripción' }); data.publicos = JSON.stringify(l); }
  if ('padron' in data) data.padron = Number(data.padron) || 0;
  if ('demo' in data) data.demo = String(data.demo) === '1' ? 1 : 0;
  const bad = circuitFields(data, p.kind); if (bad) return res.status(400).json({ error: bad });
  if (req.file) { rmFile(p.photo); data.photo = req.file.filename; }
  if ('territorio' in data) data.territorio = String(data.territorio || '').trim().slice(0, 200);
  const desdePedido = data.drive_desde; delete data.drive_desde; // lo pone el cambio de carpeta o, abajo, un general a mano
  if ('drive_carpeta' in data) {
    // la cuenta de servicio lee lo que le compartan: solo un general elige la carpeta, y una carpeta es de un solo proyecto
    if (req.user?.role !== 'general') { if (carpetaId(data.drive_carpeta) !== (p.drive_carpeta || '')) return res.status(403).json({ error: 'La carpeta de Drive la cambia un administrador general' }); delete data.drive_carpeta; }
    else {
      const id = carpetaId(data.drive_carpeta); if (id === null) return res.status(400).json({ error: 'La carpeta de Drive va como link de la carpeta (drive.google.com/drive/folders/…)' });
      if (id && get('SELECT id FROM projects WHERE drive_carpeta = ? AND id != ?', id, p.id)) return res.status(400).json({ error: 'Esa carpeta de Drive ya está en otro proyecto' });
      data.drive_carpeta = id;
      if (id !== (p.drive_carpeta || '')) data.drive_desde = id ? new Date().toISOString() : '';
    }
  }
  if ('drive_editados' in data) {
    // la carpeta de videos ya editados (puede estar dentro de la de crudos, pero no ser la misma)
    const id = carpetaId(data.drive_editados);
    if (req.user?.role !== 'general') { if (id !== (p.drive_editados || '')) return res.status(403).json({ error: 'La carpeta de Drive la cambia un administrador general' }); delete data.drive_editados; }
    else {
      if (id === null) return res.status(400).json({ error: 'La carpeta de videos editados va como link de la carpeta (drive.google.com/drive/folders/…)' });
      if (id && id === ('drive_carpeta' in data ? data.drive_carpeta : p.drive_carpeta)) return res.status(400).json({ error: 'La carpeta de editados no puede ser la misma que la de crudos' });
      if (id && get('SELECT id FROM projects WHERE (drive_editados = ? AND id != ?) OR drive_carpeta = ?', id, p.id, id)) return res.status(400).json({ error: 'Esa carpeta de Drive ya está en uso' });
      data.drive_editados = id;
    }
  }
  if (desdePedido !== undefined && !('drive_desde' in data)) {
    // traer días de antes de vincular la carpeta (p. ej. «desde el 18/12»): solo general; vacío = todo lo de la carpeta
    if (req.user?.role !== 'general') return res.status(403).json({ error: 'Desde cuándo se trae lo de Drive lo cambia un administrador general' });
    const t = String(desdePedido || '').trim(), ms = t ? Date.parse(t) : 0;
    if (t && !Number.isFinite(ms)) return res.status(400).json({ error: 'La fecha de Drive va como 2026-12-18' });
    data.drive_desde = t ? new Date(ms).toISOString() : '';
  }
  update('projects', p.id, data);
  if (data.drive_carpeta || data.drive_editados || 'drive_desde' in data) setTimeout(() => cicloDrive().catch((e) => console.error('drive:', e.message)), 1000);
  res.json(projectSummary(get('SELECT * FROM projects WHERE id = ?', p.id)));
});
// Foto del dirigente para reconocerlo en las portadas: se achica a JPEG ≤ 300 KB con ffmpeg y queda como data-URI en el proyecto
const fotoUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });
const FOTO_MAX = 300 * 1024;
const jpegDe = (buf, ancho, q) => new Promise((resolve, reject) => {
  const p = spawn('ffmpeg', ['-v', 'error', '-protocol_whitelist', 'pipe', '-i', 'pipe:0', '-frames:v', '1', '-vf', `scale='min(${ancho},iw)':-2`, '-q:v', String(q), '-f', 'mjpeg', 'pipe:1'], { stdio: ['pipe', 'pipe', 'pipe'] });
  const out = []; let err = '';
  p.stdout.on('data', (d) => out.push(d)); p.stderr.on('data', (d) => { err = (err + d).slice(-300); });
  p.on('error', reject); p.stdin.on('error', () => {});
  p.on('close', (c) => (c === 0 && out.length ? resolve(Buffer.concat(out)) : reject(new Error(err.trim() || `ffmpeg salió con ${c}`))));
  p.stdin.end(buf);
});
async function achicarFoto(buf) {
  for (const [ancho, q] of [[720, 4], [720, 8], [540, 10], [400, 14], [300, 20]]) { const j = await jpegDe(buf, ancho, q); if (j.length <= FOTO_MAX) return j; }
  throw new Error('No pude achicar la foto a 300 KB');
}
// Logo del proyecto (projects.photo, archivo en uploads) para las portadas: PNG achicado ≤ 200 KB (conserva transparencia); si no entra, JPEG; '' si no hay
const LOGO_MAX = 200 * 1024;
const imagenDe = (buf, fmt, alto, extra) => new Promise((resolve, reject) => {
  const p = spawn('ffmpeg', ['-v', 'error', '-protocol_whitelist', 'pipe', '-i', 'pipe:0', '-frames:v', '1', '-vf', `scale=-2:'min(${alto},ih)'`, ...extra, '-f', fmt, 'pipe:1'], { stdio: ['pipe', 'pipe', 'pipe'] });
  const out = []; let err = '';
  p.stdout.on('data', (d) => out.push(d)); p.stderr.on('data', (d) => { err = (err + d).slice(-300); });
  p.on('error', reject); p.stdin.on('error', () => {});
  p.on('close', (c) => (c === 0 && out.length ? resolve(Buffer.concat(out)) : reject(new Error(err.trim() || `ffmpeg salió con ${c}`))));
  p.stdin.end(buf);
});
async function logoDe(file) {
  if (!file) return '';
  try {
    const buf = fs.readFileSync(path.join(UPLOADS, path.basename(file)));
    for (const alto of [300, 220, 150]) { const j = await imagenDe(buf, 'image2pipe', alto, ['-c:v', 'png', '-compression_level', '9']); if (j.length <= LOGO_MAX) return `data:image/png;base64,${j.toString('base64')}`; }
    for (const [alto, q] of [[300, 6], [220, 10], [150, 14]]) { const j = await imagenDe(buf, 'mjpeg', alto, ['-q:v', String(q)]); if (j.length <= LOGO_MAX) return `data:image/jpeg;base64,${j.toString('base64')}`; }
  } catch {}
  return '';
}
app.put('/api/projects/:id/foto-dirigente', fotoUpload.single('foto'), async (req, res) => {
  const p = get('SELECT id FROM projects WHERE id = ?', req.params.id);
  if (!p) return res.status(404).json({ error: 'No existe' });
  if (!req.file) return res.status(400).json({ error: 'Falta la foto' });
  try {
    const j = await achicarFoto(req.file.buffer);
    run('UPDATE projects SET foto_dirigente = ? WHERE id = ?', `data:image/jpeg;base64,${j.toString('base64')}`, p.id);
    res.json({ ok: true, bytes: j.length });
  } catch (e) { res.status(400).json({ error: /300 KB/.test(e.message) ? e.message : 'No pude leer esa foto: probá con un JPG o PNG' }); }
});
app.delete('/api/projects/:id/foto-dirigente', (req, res) => {
  if (!get('SELECT id FROM projects WHERE id = ?', req.params.id)) return res.status(404).json({ error: 'No existe' });
  run("UPDATE projects SET foto_dirigente = '' WHERE id = ?", req.params.id);
  res.json({ ok: true });
});
app.delete('/api/projects/:id', (req, res) => {
  const p = get('SELECT * FROM projects WHERE id = ?', req.params.id);
  if (!p) return res.status(404).json({ error: 'No existe' });
  // con anuncios corriendo, borrar el proyecto los dejaría gastando sin nadie que los controle
  const vivos = get("SELECT count(*) n FROM promotions WHERE project_id = ? AND status IN ('activa', 'pendiente')", p.id).n;
  if (vivos) return res.status(409).json({ error: `El proyecto tiene ${vivos} ${vivos === 1 ? 'anuncio activo' : 'anuncios activos'}: pausá la pauta primero (apagá las redes o dejá el presupuesto en 0 y esperá al próximo ciclo).` });
  all('SELECT file, storage, preview, thumb FROM reels WHERE project_id = ?', p.id).forEach((r) => { dropFile(r); rmFile(r.thumb); });
  rmFile(p.photo);
  run('DELETE FROM projects WHERE id = ?', p.id);
  res.json({ ok: true });
});

// padrón
const padronUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024 } });
app.post('/api/projects/:id/padron', padronUpload.single('file'), async (req, res) => {
  const p = get('SELECT * FROM projects WHERE id = ?', req.params.id);
  if (!p) return res.status(404).json({ error: 'No existe' });
  if (!req.file) return res.status(400).json({ error: 'No llegó el archivo' });
  let r;
  try { r = await readPadron(req.file.buffer, req.file.originalname); } catch (e) { return res.status(400).json({ error: e.message }); }
  db.exec('BEGIN');
  try {
    run('DELETE FROM padron WHERE project_id = ?', p.id);
    const ins = db.prepare('INSERT INTO padron (project_id, em, ph) VALUES (?, ?, ?)');
    for (const [em, ph] of r.hashes) ins.run(p.id, em, ph);
    run("UPDATE projects SET padron = ?, padron_contacts = ?, padron_phones = ?, padron_emails = ?, padron_file = ?, padron_at = datetime('now') WHERE id = ?",
      r.total, r.contacts, r.phones, r.emails, path.basename(req.file.originalname).slice(0, 120), p.id);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  res.json({ ...projectSummary(get('SELECT * FROM projects WHERE id = ?', p.id)), columns: r.columns });
});
app.delete('/api/projects/:id/padron', (req, res) => {
  run('DELETE FROM padron WHERE project_id = ?', req.params.id);
  run("UPDATE projects SET padron_contacts = 0, padron_phones = 0, padron_emails = 0, padron_file = '', padron_at = '' WHERE id = ?", req.params.id);
  res.json(projectSummary(get('SELECT * FROM projects WHERE id = ?', req.params.id)));
});

// cuentas
app.get('/api/projects/:id/accounts', (req, res) => {
  // las cuentas de prueba aisladas solo las ven los administradores generales
  const L = all(`SELECT * FROM accounts WHERE project_id = ? ${esGeneral(req.user) ? '' : 'AND aislada = 0'} ORDER BY network, created_at`, req.params.id).map(accountOut);
  // la sombra (equipo de contenido) ve el calendario: de cada cuenta solo la red y el nombre, sin seguidores ni datos de conexión
  res.json(isContent(req.user) ? L.map((a) => ({ id: a.id, project_id: a.project_id, network: a.network, handle: a.handle, connected_as: a.connected_as, status: a.status, followers: 0 })) : L);
});
app.post('/api/projects/:id/accounts', (req, res) => {
  const b = pick(req.body || {}, A_FIELDS);
  if (!NETWORKS.includes(b.network)) return res.status(400).json({ error: 'Falta la red' });
  // el nombre de la cuenta lo trae la conexión
  const manual = req.body?.manual === true, aislada = req.body?.aislada === true || manual;
  if (manual) {
    if (!esGeneral(req.user)) return res.status(403).json({ error: 'Las cuentas de prueba las agrega un administrador general' });
    const handle = String(req.body?.handle || '').trim().replace(/^@/, '').slice(0, 80);
    if (!handle) return res.status(400).json({ error: 'Poné el nombre de la cuenta (@usuario)' });
    const r = run("INSERT INTO accounts (project_id, network, handle, connected_as, kind, status, posts_per_day, aislada, manual, followers) VALUES (?, ?, ?, ?, 'prueba', 'manual', ?, 1, 1, ?)",
      req.params.id, b.network, handle, '@' + handle, AISLADA_POR_DIA, Math.max(0, Math.round(Number(req.body?.followers) || 0)));
    return res.json(accountOut(get('SELECT * FROM accounts WHERE id = ?', r.lastInsertRowid)));
  }
  if (aislada && !esGeneral(req.user)) return res.status(403).json({ error: 'Las cuentas de prueba aisladas las conecta un administrador general' });
  if (aislada && !['instagram', 'facebook', 'tiktok', 'youtube'].includes(b.network)) return res.status(400).json({ error: 'Red inválida' });
  const r = run("INSERT INTO accounts (project_id, network, handle, kind, status, posts_per_day, aislada) VALUES (?, ?, '', ?, 'pendiente', ?, ?)",
    req.params.id, b.network, aislada ? 'prueba' : 'secundaria', aislada ? AISLADA_POR_DIA : Number(b.posts_per_day) || 3, aislada ? 1 : 0);
  res.json(accountOut(get('SELECT * FROM accounts WHERE id = ?', r.lastInsertRowid)));
});
app.put('/api/accounts/:id', (req, res) => {
  const data = pick(req.body || {}, A_FIELDS);
  delete data.network; // la red no cambia: sus datos de conexión son de esa red
  // pausar y reanudar es lo único del estado que se toca a mano; "conectada" sale de probar la conexión
  const a = get('SELECT * FROM accounts WHERE id = ?', req.params.id);
  if (!a) return res.status(404).json({ error: 'No existe' });
  if (req.body?.publico !== undefined) {
    const k = String(req.body.publico || '');
    if (k && !publicosDe(a.project_id).some((x) => x.clave === k)) return res.status(400).json({ error: 'Ese público no está en el proyecto: cargalo en Ajustes' });
    data.publico = k;
  }
  if (a.manual) {
    if (req.body?.followers !== undefined) data.followers = Math.max(0, Math.round(Number(req.body.followers) || 0));
    if (req.body?.handle !== undefined) { const h = String(req.body.handle || '').trim().replace(/^@/, '').slice(0, 80); if (h) { data.handle = h; data.connected_as = '@' + h; } }
    if (req.body?.status === 'pausada' || req.body?.status === 'activa') { update('accounts', a.id, data); return res.json(accountOut(get('SELECT * FROM accounts WHERE id = ?', a.id))); }
  }
  if (req.body?.tiktok_opciones !== undefined) {
    if (a.network !== 'tiktok') return res.status(400).json({ error: 'Eso es solo para cuentas de TikTok' });
    const o = req.body.tiktok_opciones && typeof req.body.tiktok_opciones === 'object' ? tiktokOptions(req.body.tiktok_opciones) : null;
    if (o?.brandContent && o.privacy === 'SELF_ONLY') return res.status(400).json({ error: 'TikTok no deja que el contenido de marca sea privado' });
    data.tiktok_opciones = o?.privacy ? JSON.stringify(o) : '';
  }
  if (a.aislada && data.posts_per_day !== undefined) data.posts_per_day = Math.min(AISLADA_POR_DIA, Math.max(0, Number(data.posts_per_day) || 0)); // la de prueba no publica más
  delete data.aislada; delete data.kind;
  if (req.body?.status === 'pausada') data.status = 'pausada';
  if (req.body?.status === 'activa' && a.status === 'pausada') data.status = a.connected_as ? 'conectada' : 'pendiente';
  update('accounts', a.id, data);
  res.json(accountOut(get('SELECT * FROM accounts WHERE id = ?', a.id)));
});
app.put('/api/accounts/:id/connection', (req, res) => {
  const a = get('SELECT * FROM accounts WHERE id = ?', req.params.id);
  if (!a) return res.status(404).json({ error: 'No existe' });
  const creds = mergeFields(a.network, vault.open(a.creds), req.body || {});
  run('UPDATE accounts SET creds = ? WHERE id = ?', vault.seal(creds), a.id);
  res.json(accountOut(get('SELECT * FROM accounts WHERE id = ?', a.id)));
});
// prueba la conexión con la red y deja la cuenta conectada (o con el error); la usan «Probar conexión» y la vuelta del clic
async function testAccount(a, creds) {
  const now = new Date().toISOString();
  try {
    const r = await traced({ kind: 'conexion', title: `Probar conexión de ${({ instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube' })[a.network]}`, project_id: a.project_id, account_id: a.id, network: a.network, secrets: Object.values(creds) },
      async () => { const x = await testConnection(a.network, creds); return { ...x, summary: `Conectada como ${x.connectedAs}` }; });
    if (r.extra) creds = { ...creds, ...r.extra };
    run(`UPDATE accounts SET creds = ?, connected_as = ?, handle = ?, followers = ?, last_error = '', last_checked_at = ?,
         status = CASE WHEN status = 'pausada' THEN 'pausada' ELSE 'conectada' END WHERE id = ?`,
      vault.seal(creds), r.connectedAs || '', String(r.connectedAs || '').replace(/^@/, ''), r.followers || a.followers, now, a.id);
    return null;
  } catch (e) {
    run(`UPDATE accounts SET creds = ?, last_error = ?, last_checked_at = ?, status = CASE WHEN status = 'pausada' THEN 'pausada' ELSE 'error' END WHERE id = ?`,
      vault.seal(creds), e.message, now, a.id);
    return e.message;
  }
}
app.post('/api/accounts/:id/test', async (req, res) => {
  const a = get('SELECT * FROM accounts WHERE id = ?', req.params.id);
  if (!a) return res.status(404).json({ error: 'No existe' });
  await testAccount(a, mergeFields(a.network, vault.open(a.creds), req.body || {}));
  res.json(accountOut(get('SELECT * FROM accounts WHERE id = ?', a.id)));
});

// conectar con un clic (TikTok y YouTube): qué redes tienen app cargada, y el link a la pantalla de autorizar
app.get('/api/oauth', (req, res) => res.json({ tiktok: oauthReady('tiktok'), youtube: oauthReady('youtube'), meta: metaPublic(), redirect: { tiktok: redirectUri('tiktok'), youtube: redirectUri('youtube') } }));
// «Conectar con Facebook» (Instagram y Facebook): la pantalla trae el código del diálogo de Meta; si autorizó varias páginas, elige y vuelve
const choiceOut = (res, e) => res.status(409).json({ error: e.message, choose: e.kind, options: e.options });
app.post('/api/accounts/:id/meta', async (req, res) => {
  const a = get('SELECT * FROM accounts WHERE id = ?', req.params.id);
  if (!a) return res.status(404).json({ error: 'No existe' });
  if (!['instagram', 'facebook'].includes(a.network)) return res.status(400).json({ error: 'Esta cuenta no es de Meta.' });
  let creds;
  try { creds = await traced({ kind: 'conexion', title: `Conectar ${a.network === 'instagram' ? 'Instagram' : 'Facebook'} con Facebook`, project_id: a.project_id, account_id: a.id, network: a.network },
    async () => { const c = await authorizePage(a.network, req.body?.code, req.body?.pageId); return { ...c, summary: `Página ${c.pageId}` }; }); }
  catch (e) {
    if (e instanceof MetaChoice) return choiceOut(res, e);
    run("UPDATE accounts SET last_error = ?, status = CASE WHEN status = 'pausada' THEN 'pausada' ELSE 'error' END WHERE id = ?", e.message, a.id);
    return res.status(400).json({ error: e.message });
  }
  const { summary, ...clean } = creds;
  const err = await testAccount(a, clean);
  if (err) return res.status(400).json({ error: err });
  res.json(accountOut(get('SELECT * FROM accounts WHERE id = ?', a.id)));
});
app.post('/api/accounts/:id/oauth', (req, res) => {
  const a = get('SELECT * FROM accounts WHERE id = ?', req.params.id);
  if (!a) return res.status(404).json({ error: 'No existe' });
  if (!oauthReady(a.network)) return res.status(400).json({ error: `Falta cargar la app de ${a.network === 'tiktok' ? 'TikTok' : 'Google'} en el servidor: por ahora conectala a mano.` });
  res.json({ url: authUrl(a.network, makeState(SECRET, a.id)) });
});
app.delete('/api/accounts/:id/connection', (req, res) => {
  run("UPDATE accounts SET creds = '', connected_as = '', last_error = '', status = CASE WHEN status = 'pausada' THEN 'pausada' ELSE 'pendiente' END WHERE id = ?", req.params.id);
  res.json(accountOut(get('SELECT * FROM accounts WHERE id = ?', req.params.id)));
});
app.delete('/api/accounts/:id', (req, res) => { run('DELETE FROM accounts WHERE id = ?', req.params.id); res.json({ ok: true }); });

// reels
app.get('/api/projects/:id/reels', (req, res) => {
  const R = all(`SELECT r.*, (SELECT count(*) FROM posts WHERE reel_id = r.id) AS posts FROM reels r WHERE project_id = ? AND ${SIN_ISI()} ORDER BY created_at DESC`, req.params.id);
  // la sombra ve solo los crudos que se subieron, sin publicaciones ni números
  if (!isContent(req.user)) return res.json(R);
  // el equipo de contenido ve en qué va cada crudo: cuántas ediciones salieron, cuántas se aprobaron y cuántas ya se publicaron (sin números de redes)
  const ed = new Map(all(`SELECT source_id AS id, count(*) AS n, sum(review = 'aprobado') AS ok, sum(review = 'pendiente') AS pend,
    sum((SELECT count(*) FROM posts p WHERE p.reel_id = reels.id AND p.status = 'publicado') > 0) AS pub FROM reels WHERE project_id = ? AND kind = 'listo' AND source_id IS NOT NULL GROUP BY source_id`, req.params.id).map((x) => [x.id, x]));
  res.json(R.filter((r) => r.kind === 'crudo').map((r) => { const x = ed.get(r.id) || {}; return { ...sombraReel(r), ediciones: x.n || 0, aprobadas: x.ok || 0, pendientes: x.pend || 0, publicadas: x.pub || 0 }; }));
});
// en qué va cada crudo del proyecto (liviana, para la franja «El editor está trabajando»): sin números de redes
app.get('/api/projects/:id/editor-estado', (req, res) => {
  res.json(all(`SELECT r.id, COALESCE(NULLIF(r.descripcion, ''), r.title) AS title, r.status, r.status_detail, r.status_at,
    (SELECT count(*) FROM reels e WHERE e.source_id = r.id AND e.kind = 'listo') AS ediciones,
    (SELECT count(*) FROM reels e WHERE e.source_id = r.id AND e.kind = 'listo' AND e.review = 'pendiente') AS pendientes
    FROM reels r WHERE r.project_id = ? AND r.kind = 'crudo' AND r.archived_at = '' AND r.status != '' ORDER BY r.id`, req.params.id));
});
// el nombre de un crudo nuevo: «Crudo N» (el nombre del archivo de la cámara no dice nada); arranca después del más alto que ya exista
function nombreCrudo(pid) {
  const hay = all("SELECT title FROM reels WHERE project_id = ? AND kind = 'crudo'", pid).reduce((m, r) => Math.max(m, Number(/^Crudo (\d+)$/.exec(r.title || '')?.[1] || 0)), 0);
  const n = Math.max(hay, Number(get('SELECT crudo_seq FROM projects WHERE id = ?', pid)?.crudo_seq || 0)) + 1;
  run('UPDATE projects SET crudo_seq = ? WHERE id = ?', n, pid);
  return `Crudo ${n}`;
}
// alta de un video que ya quedó en el disco del servidor (subida directa o en partes); un crudo queda en cola y va al editor
function altaLocal(pid, req, b, f) {
  const kind = b?.kind === 'crudo' || isContent(req.user) ? 'crudo' : 'listo';
  const title = (b?.title && f.unico) ? b.title : kind === 'crudo' ? nombreCrudo(Number(pid)) : path.parse(f.originalname).name.replace(/[_-]+/g, ' ');
  const m = probe(f.path) || {};
  const r = run('INSERT INTO reels (project_id, title, caption, file, original_name, size, duration, width, height, kind, etiqueta, publico, descripcion, buscar) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    pid, title, b?.caption || '', f.filename, f.originalname, f.size, m.duration ?? null, m.width ?? null, m.height ?? null, kind, kind === 'crudo' ? etiquetaDe(b?.etiqueta) : '', kind === 'crudo' ? publicoDe(Number(pid), b?.publico) : '', kind === 'crudo' ? descripcionDe(b?.descripcion) : '', kind === 'crudo' ? buscarDe(b?.buscar) : '');
  if (kind === 'crudo') run("UPDATE reels SET status = 'en_cola', status_at = datetime('now') WHERE id = ?", r.lastInsertRowid);
  return get('SELECT *, 0 AS posts FROM reels WHERE id = ?', r.lastInsertRowid);
}
const alEditor = (out) => { for (const r of out) if (r.kind === 'crudo') sendToEditor(r).catch((e) => console.error('editor:', e.message)); };
app.post('/api/projects/:id/reels', upload.array('files', 30), (req, res) => {
  if (!get('SELECT id FROM projects WHERE id = ?', req.params.id)) return res.status(404).json({ error: 'No existe' });
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ error: 'No llegó ningún video' });
  const out = files.map((f) => altaLocal(req.params.id, req, req.body, { ...f, unico: files.length === 1 }));
  res.json(out); encolarVistas(out);
  alEditor(out);
});
// Subida en partes (sin R2): el proxy de adelante corta los pedidos largos, así que un video grande viaja en pedazos de hasta 16 MB.
// 1) POST …/partes {name, size} → {id}  2) PUT …/partes/:id?desde=N (cuerpo crudo; si desde no coincide, 409 con lo recibido)  3) POST …/partes/fin
const PARTES = new Map();
const PARTE_MAX = 16 * 1024 * 1024;
setInterval(() => { const lim = Date.now() - 24 * 3600e3; for (const [k, u] of PARTES) if (u.t < lim) { fs.rm(u.path, { force: true }, () => {}); PARTES.delete(k); } }, 3600e3).unref();
const parteDe = (req) => { const u = PARTES.get(String(req.params.uid || '')); return u && u.pid === Number(req.params.id) && u.uid === req.user?.id ? u : null; };
app.post('/api/projects/:id/reels/partes', (req, res) => {
  const pid = Number(req.params.id);
  if (!get('SELECT id FROM projects WHERE id = ?', pid)) return res.status(404).json({ error: 'No existe' });
  const name = String(req.body?.name || '').slice(0, 200), size = Number(req.body?.size);
  if (!VIDEO_EXT.test(name)) return res.status(400).json({ error: `«${name}» no es un video MP4, MOV o WEBM` });
  if (!(size > 0) || size > MAX_UPLOAD) return res.status(400).json({ error: `«${name}» pesa más de ${Math.round(MAX_UPLOAD / 1024 ** 3)} GB` });
  const id = crypto.randomUUID(), filename = id + path.extname(name).toLowerCase().replace(/[^.a-z0-9]/g, '');
  const u = { pid, uid: req.user?.id, name, size, recibido: 0, filename, path: path.join(UPLOADS, `tmp-up-${filename}`), t: Date.now() };
  fs.writeFileSync(u.path, ''); PARTES.set(id, u);
  res.json({ id });
});
app.put('/api/projects/:id/reels/partes/:uid', express.raw({ type: () => true, limit: PARTE_MAX }), (req, res) => {
  const u = parteDe(req);
  if (!u) return res.status(404).json({ error: 'Esa subida ya no existe: empezala de nuevo' });
  const desde = Number(req.query.desde), buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (desde !== u.recibido) return res.status(409).json({ error: 'Parte fuera de orden', recibido: u.recibido });
  if (!buf.length || u.recibido + buf.length > u.size) return res.status(400).json({ error: 'Parte inválida', recibido: u.recibido });
  fs.appendFileSync(u.path, buf); u.recibido += buf.length; u.t = Date.now();
  res.json({ recibido: u.recibido });
});
app.post('/api/projects/:id/reels/partes/fin', (req, res) => {
  const pid = Number(req.params.id);
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.slice(0, 30).map(String) : [];
  const us = ids.map((id) => [id, PARTES.get(id)]);
  const mal = us.find(([, u]) => !u || u.pid !== pid || u.uid !== req.user?.id);
  if (!ids.length || mal) return res.status(400).json({ error: 'Esa subida ya no existe: empezala de nuevo' });
  const corta = us.find(([, u]) => u.recibido !== u.size);
  if (corta) return res.status(400).json({ error: `«${corta[1].name}» no terminó de subir` });
  const out = us.map(([id, u]) => {
    fs.renameSync(u.path, path.join(UPLOADS, u.filename)); PARTES.delete(id);
    return altaLocal(pid, req, req.body, { filename: u.filename, originalname: u.name, size: u.size, path: path.join(UPLOADS, u.filename), unico: ids.length === 1 });
  });
  res.json(out); encolarVistas(out);
  alEditor(out);
});// «#uno dos,#tres» → «#uno #dos #tres» (sin repetidos)
const tags = (v) => [...new Set(String(v || '').split(/[\s,]+/).map((t) => t.replace(/^#+/, '').trim()).filter(Boolean).map((t) => '#' + t))].join(' ');
// el texto que sale en la red: descripción + hashtags (los que no estén ya escritos en la descripción)
const postText = (r) => { const cap = (r.caption || '').trim(); const extra = tags(r.hashtags).split(' ').filter((t) => t && !cap.toLowerCase().includes(t.toLowerCase())).join(' '); return [cap || r.title || '', extra].filter(Boolean).join('\n\n').trim(); };
// subida directa a R2: 1) el navegador pide links firmados, 2) sube cada video, 3) avisa y se crean los reels
app.get('/api/storage', (req, res) => res.json({ r2: r2Ready(), max: MAX_UPLOAD, retentionDays: RETENTION_DAYS })); // sin R2 se sube en partes
const VIDEO_EXT = /\.(mp4|mov|m4v|webm)$/i;
app.post('/api/projects/:id/reels/uploads', async (req, res) => {
  if (!get('SELECT id FROM projects WHERE id = ?', req.params.id)) return res.status(404).json({ error: 'No existe' });
  if (!r2Ready()) return res.status(400).json({ error: 'El almacenamiento de videos (R2) no está configurado' });
  const files = Array.isArray(req.body?.files) ? req.body.files.slice(0, 50) : [];
  if (!files.length) return res.status(400).json({ error: 'No llegó ningún video' });
  const out = [];
  for (const f of files) {
    const name = String(f?.name || '');
    if (!VIDEO_EXT.test(name)) return res.status(400).json({ error: `«${name}» no es un video MP4, MOV o WEBM` });
    if (!(Number(f.size) > 0) || Number(f.size) > MAX_UPLOAD) return res.status(400).json({ error: `«${name}» pesa más de 5 GB` });
    const key = `p${req.params.id}-${crypto.randomUUID()}${path.extname(name).toLowerCase()}`;
    out.push({ name, key, url: await putUrl(key, String(f.type || 'video/mp4')) });
  }
  res.json(out);
});
app.post('/api/projects/:id/reels/complete', async (req, res) => {
  const pid = Number(req.params.id);
  if (!get('SELECT id FROM projects WHERE id = ?', pid)) return res.status(404).json({ error: 'No existe' });
  const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 50) : [];
  const kind = req.body?.kind === 'crudo' || isContent(req.user) ? 'crudo' : 'listo';
  const out = [];
  for (const it of items) {
    const key = String(it?.key || '');
    if (!key.startsWith(`p${pid}-`) || get('SELECT 1 FROM reels WHERE file = ?', key)) return res.status(400).json({ error: 'Subida inválida' });
    const h = await r2Head(key);
    if (!h) return res.status(400).json({ error: `«${it.name}» no terminó de subir` });
    const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
    const title = kind === 'crudo' ? nombreCrudo(pid) : path.parse(String(it.name || 'reel')).name.replace(/[_-]+/g, ' ');
    const r = run("INSERT INTO reels (project_id, title, file, original_name, size, duration, width, height, kind, storage, etiqueta, publico, descripcion, buscar) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'r2', ?, ?, ?, ?)",
      pid, title, key, String(it.name || ''), h.size, num(it.duration) && Math.round(num(it.duration) * 10) / 10, num(it.width), num(it.height), kind, kind === 'crudo' ? etiquetaDe(req.body?.etiqueta) : '', kind === 'crudo' ? publicoDe(pid, req.body?.publico) : '', kind === 'crudo' ? descripcionDe(req.body?.descripcion) : '', kind === 'crudo' ? buscarDe(req.body?.buscar) : '');
    if (kind === 'crudo') run("UPDATE reels SET status = 'en_cola', status_at = datetime('now') WHERE id = ?", r.lastInsertRowid);
    out.push(get('SELECT *, 0 AS posts FROM reels WHERE id = ?', r.lastInsertRowid));
  }
  res.json(out); encolarVistas(out);
  // un crudo recién subido va al editor; sin EDITOR_URL queda en cola y listo
  for (const r of out) if (r.kind === 'crudo') sendToEditor(r).catch((e) => console.error('editor:', e.message));
});
const CLAVE_EDITOR_SHA = '6f6a4e56098cfd9af29e3ae549503b370211a4e94421457fe4cfd39a38a1fa08'; // sha256 de la clave que piden «Mandar al editor» y «Borrar versiones»
// volver a mandar un crudo al editor (si cuando se subió el editor estaba apagado o el túnel cambió); solo general
app.post('/api/reels/:id/editar', async (req, res) => {
  // pide una clave para no mandarlo sin querer (se guarda solo su sha256)
  const dada = crypto.createHash('sha256').update(String(req.body?.clave ?? '')).digest(), quiere = Buffer.from(CLAVE_EDITOR_SHA, 'hex');
  if (!crypto.timingSafeEqual(dada, quiere)) return res.status(403).json({ error: 'Clave incorrecta' });
  const r = get("SELECT * FROM reels WHERE id = ? AND kind = 'crudo' AND archived_at = ''", req.params.id);
  if (!r) return res.status(404).json({ error: 'No existe ese crudo' });
  if (!(process.env.EDITOR_URL || '').trim()) return res.status(409).json({ error: 'El editor no está conectado (falta EDITOR_URL)' });
  run("UPDATE reels SET status = 'en_cola', status_detail = '', status_at = datetime('now') WHERE id = ?", r.id);
  try { await sendToEditor(r); res.json({ ok: true }); } catch (e) { res.status(502).json({ error: `No pudimos mandarlo al editor: ${mask(e.message).slice(0, 200)}` }); }
});
// «Empezar a editar» un crudo que entró desde Drive y nunca se editó: lo puede tocar cualquiera del proyecto y sin clave
// (la clave de /editar es para re-mandar; acá es la primera vez). Se marca en cola de forma atómica: dos clics no lo mandan dos veces.
app.post('/api/reels/:id/empezar-edicion', async (req, res) => {
  const r = get("SELECT * FROM reels WHERE id = ? AND kind = 'crudo' AND archived_at = '' AND origen = 'drive'", req.params.id);
  if (!r) return res.status(404).json({ error: 'No existe ese crudo de Drive' });
  if (r.status || get('SELECT 1 FROM reels WHERE source_id = ?', r.id)) return res.status(409).json({ error: 'Ese crudo ya se mandó al editor' });
  if (!(process.env.EDITOR_URL || '').trim()) return res.status(409).json({ error: 'El editor no está conectado (falta EDITOR_URL)' });
  if (!run("UPDATE reels SET status = 'en_cola', status_detail = '', status_at = datetime('now') WHERE id = ? AND status = ''", r.id).changes)
    return res.status(409).json({ error: 'Ese crudo ya se mandó al editor' });
  try { await sendToEditor(r); res.json({ ok: true }); } catch (e) { res.status(502).json({ error: `No pudimos mandarlo al editor: ${mask(e.message).slice(0, 200)}` }); }
});
// Drive de crudos: cada 5 min trae los videos nuevos de la carpeta de Drive de cada proyecto. Entran como crudo SIN
// mandarse al editor (estado vacío): esperan a que alguien toque «Mandar al editor». Va de a uno para no llenar el disco.
// Cada carpeta de Drive es UN DÍA de grabación (Gero, 18/12/2026): sus tomas se juntan en un solo crudo «Día <carpeta>»,
// así el editor revisa el día entero y se queda con lo que sirva (de a una toma de 5-10 s no encontraba momentos).
// Se arma cuando la carpeta pasó ACM_DRIVE_ESPERA_MIN minutos sin archivos nuevos (que termine de subirse el día);
// si después suben más a esa carpeta, salen como «parte 2». No se manda al editor: espera «Empezar a editar».
const DRIVE_ESPERA_MS = Math.max(0, Number(process.env.ACM_DRIVE_ESPERA_MIN ?? 30)) * 60e3;
const DIA_TOPE = 60 * 1024 ** 3; // lo que se baja de un día a la vez
const TOMA_MAX_S = 20 * 60, DIA_MAX_S = 3 * 3600; // tope de duración: un archivo chico pero larguísimo no llena el disco al convertirlo
// un reinicio a mitad de un día deja su carpeta de trabajo: se limpia al arrancar
// (18/12) las tomas que fallaron por el audio espacial del iPhone se reintentan: ya se elige una pista legible
try { run("UPDATE drive_archivos SET intentos = 0, estado = '' WHERE estado = 'error' AND error LIKE '%codec none%'"); } catch {}
try { for (const f of fs.readdirSync(UPLOADS)) if (/^dia-[0-9a-f-]{36}$/.test(f)) fs.rmSync(path.join(UPLOADS, f), { recursive: true, force: true }); } catch {}
// Drive de editados (28/12): los videos ya terminados que dejan en Drive entran de a uno como versión lista, PENDIENTE de aprobación
// (al aprobarla, el planificador la reparte). El texto es el original si el nombre trae el código de Instagram y la publicación está
// en la Investigación; si no, el título. Todas las cuentas suben todos los videos (Gero, 28/12): va una copia por público (sin los del
// narrador) con el mismo recorte base, así el planificador deja al menos un día entre la misma en dos públicos.
async function importarEditados(p, videos) {
  const narrador = String(process.env.ACM_NARRADOR || '').split(',').map((x) => x.trim());
  const conCuenta = new Set(all("SELECT DISTINCT publico FROM accounts WHERE project_id = ? AND status = 'conectada'", p.id).map((a) => a.publico));
  const publicos = publicosDe(p.id).map((x) => x.clave).filter((k) => conCuenta.has(k) && !narrador.includes(`${p.id}:${k}`));
  for (const v of [...videos].sort((a, b) => String(a.name).localeCompare(String(b.name), 'es', { numeric: true }))) {
    const ya = get('SELECT reel_id, intentos FROM drive_editados WHERE file_id = ?', v.id);
    if (ya?.reel_id || ya?.intentos >= 3) continue;
    const id = crypto.randomUUID(), tmp = path.join(UPLOADS, `tmp-edi-${id}`);
    try {
      if (!(v.size > 0) || v.size > MAX_UPLOAD) throw new Error(v.size > 0 ? 'pesa más de lo permitido' : 'Drive no dice cuánto pesa');
      const size = await driveBajar(v.id, tmp, MAX_UPLOAD);
      if (!formatoSeguro(tmp)) throw new Error('no es un video MP4/MOV/WebM');
      const ext = (VIDEO_DRIVE.exec(v.name || '')?.[0] || '.mp4').toLowerCase(), m = probe(tmp) || {};
      const { titulo, codigo } = nombreEditado(v.name);
      const texto = (codigo && get("SELECT text FROM knowledge WHERE project_id = ? AND kind = 'publicacion' AND instr(source, ?) > 0", p.id, `/${codigo}`)?.text) || titulo;
      let reel = null;
      for (const publico of publicos.length ? publicos : ['']) {
        const clip = `drive-${v.id}${publico ? `~${publico}` : ''}`;
        const hecha = get('SELECT id FROM reels WHERE project_id = ? AND clip_id = ?', p.id, clip); // un intento anterior llegó hasta acá
        if (hecha) { reel ??= hecha.id; continue; }
        const file = `p${p.id}-${crypto.randomUUID()}${ext}`; // un archivo por copia: borrar una no rompe las otras
        let storage = 'local';
        if (r2Ready()) { await r2UploadFile(file, tmp, { '.mov': 'video/quicktime', '.webm': 'video/webm' }[ext] || 'video/mp4'); storage = 'r2'; } else fs.copyFileSync(tmp, path.join(UPLOADS, file));
        const r = run("INSERT INTO reels (project_id, title, caption, file, original_name, size, duration, width, height, kind, storage, clip_id, review, status, publico, origen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'listo', ?, ?, 'pendiente', 'borrador', ?, 'drive')",
          p.id, titulo, texto, file, String(v.name), size, m.duration ?? null, m.width ?? null, m.height ?? null, storage, clip, publico);
        reel ??= Number(r.lastInsertRowid);
        encolarVistas([{ id: Number(r.lastInsertRowid) }]);
      }
      run("INSERT INTO drive_editados (file_id, project_id, reel_id, nombre) VALUES (?, ?, ?, ?) ON CONFLICT(file_id) DO UPDATE SET reel_id = excluded.reel_id, error = '', at = datetime('now')", v.id, p.id, reel, v.name);
      console.log(`drive editados: «${titulo}» para aprobar (p${p.id})`);
    } catch (e) {
      run("INSERT INTO drive_editados (file_id, project_id, nombre, error, intentos) VALUES (?, ?, ?, ?, 1) ON CONFLICT(file_id) DO UPDATE SET error = excluded.error, intentos = intentos + 1, at = datetime('now')", v.id, p.id, v.name, mask(e.message).slice(0, 300));
      console.error(`drive editados «${v.name}»:`, e.message);
    } finally { fs.rmSync(tmp, { force: true }); }
  }
}
let driveCorriendo = false;
async function cicloDrive() {
  if (driveCorriendo || !driveReady()) return;
  driveCorriendo = true;
  try {
    for (const p of all("SELECT id, drive_editados FROM projects WHERE drive_editados != ''")) {
      try { await importarEditados(p, await listarVideos(p.drive_editados)); }
      catch (e) { console.error(`drive editados p${p.id}:`, e.message); }
    }
    const excluir = new Set(all("SELECT drive_editados AS c FROM projects WHERE drive_editados != ''").map((x) => x.c));
    for (const p of all("SELECT id, drive_carpeta, drive_desde FROM projects WHERE drive_carpeta != ''")) {
      let videos;
      try { videos = await listarVideos(p.drive_carpeta, { excluir }); }
      catch (e) { console.error(`drive p${p.id}:`, e.message); continue; }
      const dias = new Map();
      for (const v of videos) {
        const ya = get('SELECT dia_reel_id, intentos FROM drive_archivos WHERE file_id = ?', v.id);
        if (ya?.dia_reel_id || ya?.intentos >= 3) continue;
        if (p.drive_desde && !((Date.parse(v.createdTime || '') || 0) >= Date.parse(p.drive_desde))) continue; // subido antes de vincular la carpeta
        if (!(v.size > 0) || v.size > MAX_UPLOAD) { run("INSERT OR REPLACE INTO drive_archivos (file_id, project_id, nombre, estado, error, intentos) VALUES (?, ?, ?, 'error', ?, 3)", v.id, p.id, v.name, v.size > 0 ? 'pesa más de 5 GB' : 'Drive no dice cuánto pesa'); continue; }
        if (!dias.has(v.carpeta_id)) dias.set(v.carpeta_id, []);
        dias.get(v.carpeta_id).push(v);
      }
      for (const [carpeta, vs] of dias) {
        const ultimo = Math.max(...vs.map((v) => Date.parse(v.createdTime || '') || 0));
        if (Date.now() - ultimo < DRIVE_ESPERA_MS) continue; // el día se sigue subiendo
        try { await armarDia(p.id, carpeta, vs); }
        catch (e) { console.error(`drive día «${vs[0].carpeta_nombre}»:`, e.message); }
      }
    }
  } finally { driveCorriendo = false; }
}
// la primera pista de audio que ffmpeg sabe leer (los MOV del iPhone traen además audio espacial de Apple, que no):
// devuelve su número entre las de audio (0:a:N) o -1 si no hay ninguna → va silencio
const AUDIO_LEGIBLE = /^(aac|mp3|mp2|opus|vorbis|flac|alac|ac3|eac3|pcm_\w+)$/;
const pistaAudio = (src, fmt) => new Promise((resolve) => {
  const pr = spawn('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=codec_name', '-of', 'csv=p=0', ...entradaSegura(src, fmt).filter((x) => x !== '-i')], { stdio: ['ignore', 'pipe', 'ignore'] });
  let o = ''; pr.stdout.on('data', (d) => { o += d; }); pr.on('error', () => resolve(-1));
  pr.on('close', () => resolve(o.split('\n').map((x) => x.trim()).filter(Boolean).findIndex((c) => AUDIO_LEGIBLE.test(c))));
});
// una toma → MP4 vertical 1080×1920 a 30 cps con audio estéreo (si no tiene, silencio): todas iguales, se pegan sin recodificar
async function normalizarToma(src, dst) {
  const fmt = formatoSeguro(src);
  if (!fmt) throw new Error('no es un video MP4/MOV/WebM');
  const n = await pistaAudio(src, fmt), audio = n >= 0;
  await correr('nice', ['-n', '10', 'ffmpeg', '-v', 'error', '-y', ...entradaSegura(src, fmt), ...(audio ? [] : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']),
    '-map', '0:v:0', '-map', audio ? `0:a:${n}` : '1:a:0', ...(audio ? [] : ['-shortest']),
    '-vf', 'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p',
    '-t', String(TOMA_MAX_S), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-threads', '4', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart', dst]);
}
async function armarDia(pid, carpeta, vs) {
  const nombre = String(vs[0].carpeta_nombre || vs[0].carpeta || 'sin nombre').slice(0, 60);
  vs = [...vs].sort((a, b) => String(a.name).localeCompare(String(b.name), 'es', { numeric: true }));
  const dir = path.join(UPLOADS, `dia-${crypto.randomUUID()}`);
  fs.mkdirSync(dir, { recursive: true });
  console.log(`drive: armando el día «${nombre}» (p${pid}) con ${vs.length} tomas`);
  try {
    const partes = [], usadas = [];
    let bajado = 0, segundos = 0, armado = 0;
    for (const [i, v] of vs.entries()) {
      // lo que no entra queda para la próxima vuelta («parte 2»): se cuenta lo bajado, lo convertido y la duración
      if (bajado + v.size > DIA_TOPE || armado > DIA_TOPE || segundos >= DIA_MAX_S) break;
      run('INSERT OR IGNORE INTO drive_archivos (file_id, project_id, nombre) VALUES (?, ?, ?)', v.id, pid, v.name);
      const crudo = path.join(dir, `t${i}`), lista = path.join(dir, `t${i}.mp4`);
      try {
        await driveBajar(v.id, crudo, MAX_UPLOAD);
        bajado += v.size;
        await normalizarToma(crudo, lista);
        armado += fs.statSync(lista).size; segundos += probe(lista)?.duration || 0;
        partes.push(lista); usadas.push(v);
      } catch (e) {
        run("UPDATE drive_archivos SET estado = 'error', error = ?, intentos = intentos + 1, at = datetime('now') WHERE file_id = ?", mask(e.message).slice(0, 300), v.id);
        console.error(`drive «${v.name}»:`, e.message);
      } finally { fs.rmSync(crudo, { force: true }); }
    }
    if (!partes.length) throw new Error('ninguna toma se pudo bajar y preparar');
    const listaTxt = path.join(dir, 'lista.txt'), salida = path.join(dir, 'dia.mp4');
    fs.writeFileSync(listaTxt, partes.map((x) => `file '${x.replace(/'/g, "'\\''")}'`).join('\n'));
    await correr('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-protocol_whitelist', 'file', '-i', listaTxt, '-c', 'copy', '-movflags', '+faststart', salida]);
    const m = probe(salida) || {}, size = fs.statSync(salida).size;
    const key = `p${pid}-${crypto.randomUUID()}.mp4`;
    let storage = 'local';
    if (r2Ready()) { await r2UploadFile(key, salida, 'video/mp4'); storage = 'r2'; } else fs.renameSync(salida, path.join(UPLOADS, key));
    const antes = get("SELECT count(*) n FROM reels WHERE project_id = ? AND kind = 'crudo' AND origen = 'drive' AND original_name = ?", pid, `drive:${carpeta}`).n;
    const titulo = `Día ${nombre}${antes ? ` · parte ${antes + 1}` : ''}`;
    const r = run("INSERT INTO reels (project_id, title, descripcion, file, original_name, size, duration, width, height, kind, storage, origen, status, status_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'crudo', ?, 'drive', '', datetime('now'))",
      pid, titulo, `${titulo}: ${usadas.length} ${usadas.length === 1 ? 'toma' : 'tomas'} de la carpeta de Drive`, key, `drive:${carpeta}`, size, m.duration ?? null, m.width ?? 1080, m.height ?? 1920, storage);
    const dia = Number(r.lastInsertRowid);
    // las tomas que antes entraban sueltas (una por crudo) y nunca se editaron se van: quedan dentro del día
    const sueltas = [];
    for (const v of usadas) {
      const prev = get('SELECT reel_id FROM drive_archivos WHERE file_id = ?', v.id)?.reel_id;
      run("UPDATE drive_archivos SET estado = 'importado', dia_reel_id = ?, reel_id = ?, carpeta_id = ?, error = '', at = datetime('now') WHERE file_id = ?", dia, dia, carpeta, v.id);
      const s = prev && prev !== dia && get("SELECT * FROM reels WHERE id = ? AND kind = 'crudo' AND origen = 'drive' AND status IN ('', 'sin_momentos') AND NOT EXISTS (SELECT 1 FROM reels e WHERE e.source_id = reels.id)", prev);
      if (s) sueltas.push(s);
    }
    if (sueltas.length) await borrarReels(sueltas, null, 'drive: juntado en el día');
    vs = []; // armado: el catch de abajo ya no cuenta intentos
    encolarVistas([{ id: dia }]);
    console.log(`drive: «${titulo}» listo (p${pid}): ${usadas.length} tomas, ${Math.round(m.duration || 0)} s; ${sueltas.length} crudos sueltos juntados, sin mandar al editor`);
  } catch (e) {
    // si el día entero falla (pegar, subir a R2…), cuenta como intento de cada toma: a los 3 se deja de reintentar
    for (const v of vs) run("INSERT INTO drive_archivos (file_id, project_id, nombre, estado, error, intentos) VALUES (?, ?, ?, 'error', ?, 1) ON CONFLICT(file_id) DO UPDATE SET estado = 'error', error = excluded.error, intentos = intentos + 1, at = datetime('now')", v.id, pid, v.name, mask(e.message).slice(0, 300));
    throw e;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
// lo que muestra Ajustes: si la cuenta de servicio está cargada, con qué mail compartir y cómo va la carpeta
app.get('/api/projects/:id/drive', (req, res) => {
  const p = get('SELECT drive_carpeta, drive_editados FROM projects WHERE id = ?', req.params.id);
  if (!p) return res.status(404).json({ error: 'No existe' });
  const n = (estado) => get('SELECT count(*) AS n FROM drive_archivos WHERE project_id = ? AND estado = ?', req.params.id, estado).n;
  res.json({ listo: driveReady(), email: driveEmail(), carpeta: p.drive_carpeta, carpeta_editados: p.drive_editados, importados: n('importado'), errores: all("SELECT nombre, error FROM drive_archivos WHERE project_id = ? AND estado = 'error' ORDER BY at DESC LIMIT 5", req.params.id),
    editados: get('SELECT count(*) AS n FROM drive_editados WHERE project_id = ? AND reel_id IS NOT NULL', req.params.id).n, editados_errores: all("SELECT nombre, error FROM drive_editados WHERE project_id = ? AND reel_id IS NULL AND error != '' ORDER BY at DESC LIMIT 5", req.params.id) });
});
if (process.env.ACM_DRIVE === 'on' || (process.env.ACM_SCHEDULER !== 'off' && process.env.ACM_DRIVE !== 'off')) { setInterval(() => cicloDrive().catch((e) => console.error('drive:', e.message)), Number(process.env.ACM_DRIVE_MS) || 5 * 60e3); setTimeout(() => cicloDrive().catch((e) => console.error('drive:', e.message)), 45e3); }
async function sendToEditor(r) {
  const base = (process.env.EDITOR_URL || '').replace(/\/+$/, '');
  if (!base) return;
  try {
    const resp = await fetch(`${base}/trabajos`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.EDITOR_TOKEN || ''}` }, signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ project_id: r.project_id, reel_id: r.id, url: await crudoUrl(r), duracion_s: r.duration, aprendizajes_url: `${PUBLIC_URL}/api/editor/aprendizajes/${r.project_id}` }),
    });
    if (!resp.ok) throw new Error(`el editor respondió ${resp.status}`);
  } catch (e) {
    run("UPDATE reels SET status = 'error', status_detail = ?, status_at = datetime('now') WHERE id = ?", `No pudimos mandar el video al editor: ${e.message}`.slice(0, 500), r.id);
    try { addAlert(db, 'falla', r.project_id, `No se pudo mandar el crudo «${r.title}» al editor: ${mask(e.message).slice(0, 250)}`); } catch {}
    throw e;
  }
}

// limpieza: el video de una edición se borra N días después de su última publicación, el de un crudo N días después
// de su última edición (o 2N si nunca tuvo). La fila queda (título, texto, publicaciones); solo se va el archivo.
const RETENTION_DAYS = Math.max(0, Number(process.env.ACM_RETENTION_DAYS ?? 7));
const daysAgo = (d) => localNow(-d * 1440);
async function cleanup(days = RETENTION_DAYS) {
  const lim = daysAgo(days); // publicaciones: hora argentina, como el programador
  const ago = (d) => `-${d} days`; // reels: created_at está en UTC (datetime('now'))
  const ed = all(`SELECT r.* FROM reels r JOIN projects pr ON pr.id = r.project_id
    WHERE pr.demo = 0 AND r.archived_at = '' AND r.kind != 'crudo'
      AND EXISTS (SELECT 1 FROM posts WHERE reel_id = r.id)
      AND NOT EXISTS (SELECT 1 FROM posts WHERE reel_id = r.id AND status IN ('programado', 'publicando'))
      AND (SELECT max(CASE WHEN published_at != '' THEN published_at ELSE scheduled_at END) FROM posts WHERE reel_id = r.id) <= ?`, lim);
  const cr = all(`SELECT r.* FROM reels r JOIN projects pr ON pr.id = r.project_id
    WHERE pr.demo = 0 AND r.archived_at = '' AND r.kind = 'crudo' AND r.created_at <= datetime('now', ?)
      AND ((SELECT max(created_at) FROM reels e WHERE e.source_id = r.id) <= datetime('now', ?)
        OR (NOT EXISTS (SELECT 1 FROM reels e WHERE e.source_id = r.id) AND r.created_at <= datetime('now', ?)))`, ago(days), ago(days), ago(days * 2));
  for (const r of [...ed, ...cr]) { await hacerMiniatura(r); await dropFile(r); run('UPDATE reels SET archived_at = ? WHERE id = ?', localNow(), r.id); }
  if (ed.length || cr.length) console.log(`[limpieza] ${ed.length} ediciones y ${cr.length} crudos sin archivo (más de ${days} días)`);
  return { ediciones: ed.length, crudos: cr.length };
}
app.post('/api/maintenance/cleanup', async (req, res) => {
  const d = req.body?.days; res.json(await cleanup(d === undefined ? RETENTION_DAYS : Math.max(0, Number(d) || 0)));
});
if (process.env.ACM_CLEANUP !== 'off') setInterval(() => cleanup().catch((e) => console.error('limpieza:', e)), 6 * 3600e3);

app.put('/api/reels/:id', (req, res) => {
  const r = get('SELECT * FROM reels WHERE id = ?', req.params.id); if (!r) return res.status(404).json({ error: 'No existe' });
  const d = pick(req.body || {}, ['title', 'caption', 'hashtags', 'status', 'kind', 'source_id', 'clip_id', 'moment', 'recipe', 'review', 'expires_at', 'cover', 'etiqueta']);
  if ('etiqueta' in d) d.etiqueta = etiquetaDe(d.etiqueta);
  // portada, recorte y crudo de origen los pone el editor: un usuario que no es general no los cambia (podrían apuntar a cosas de otro proyecto)
  if (req.user.role !== 'general') for (const k of ['cover', 'clip_id', 'source_id']) delete d[k];
  // el editor del dirigente solo corrige el texto y los hashtags de una versión
  if (isContent(req.user)) for (const k of Object.keys(d)) if (!['caption', 'hashtags'].includes(k)) delete d[k];
  if ('review' in d && !['pendiente', 'aprobado', 'rechazado'].includes(d.review)) return res.status(400).json({ error: 'Revisión inválida: pendiente, aprobado o rechazado' });
  if ('clip_id' in d && r.clip_id && d.clip_id !== r.clip_id) return res.status(400).json({ error: 'El recorte de este reel no se puede cambiar ni quitar.' });
  for (const k of ['moment', 'recipe']) if (k in d && d[k] !== null && typeof d[k] !== 'string') d[k] = JSON.stringify(d[k]);
  if ('title' in d && !String(d.title).trim()) return res.status(400).json({ error: 'El reel necesita un título' });
  if ('hashtags' in d) d.hashtags = tags(d.hashtags);
  if ('kind' in d) {
    d.kind = d.kind === 'crudo' ? 'crudo' : 'listo';
    if (d.kind === 'crudo' && get('SELECT 1 FROM posts WHERE reel_id = ?', r.id)) return res.status(400).json({ error: 'Ya tiene publicaciones: no puede pasar a crudo. Quitalas primero.' });
    if (d.kind === 'crudo') d.source_id = null;
  }
  if ('source_id' in d && d.source_id) {
    d.source_id = Number(d.source_id);
    const src = get('SELECT kind FROM reels WHERE id = ? AND project_id = ?', d.source_id, r.project_id);
    if (!src || src.kind !== 'crudo' || d.source_id === r.id) return res.status(400).json({ error: 'Elegí un crudo de este proyecto' });
  } else if ('source_id' in d) d.source_id = null;
  update('reels', r.id, d);
  res.json(get('SELECT * FROM reels WHERE id = ?', r.id));
});
// Borra el reel con su video y, por la base, sus publicaciones (también las programadas o ya publicadas: de la red no se baja nada). Un crudo arrastra sus ediciones.
async function borrarReels(rows, req, via) {
  const ids = new Set(rows.map((r) => r.id));
  for (const r of rows.filter((x) => x.kind === 'crudo')) for (const e of all('SELECT * FROM reels WHERE source_id = ?', r.id)) if (!ids.has(e.id)) { ids.add(e.id); rows.push(e); }
  const u = req ? userOf(req) : null, ip = String(req?.ip || ''), agente = String(req?.get?.('user-agent') || '').slice(0, 200);
  for (const r of rows) {
    run('INSERT INTO borrados (user_id, user_name, project_id, reel_id, kind, title, via, ip, agente) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', u?.id ?? null, u?.name || '', r.project_id, r.id, r.kind || '', r.title || '', via || '', ip, agente);
    await dropFile(r); rmFile(r.thumb); rmFile(r.cover); run('DELETE FROM reels WHERE id = ?', r.id);
  }
  if (rows.length) console.log(`[borrado] ${u?.name || 'sin usuario'} borró ${rows.length} (${via}): ${rows.slice(0, 5).map((r) => `#${r.id} «${r.title}»`).join(', ')}`);
  return rows.length;
}
app.delete('/api/reels/:id', async (req, res) => {
  const r = get('SELECT * FROM reels WHERE id = ?', req.params.id);
  const n = r ? await borrarReels([r], req, 'borrar uno') : 0;
  res.json({ ok: true, borrados: n });
});
// Borrar TODAS las versiones (ediciones) de un crudo, para rehacerlas de cero. Solo general y con la clave (como «Mandar al editor»).
app.post('/api/reels/:id/borrar-versiones', async (req, res) => {
  const dada = crypto.createHash('sha256').update(String(req.body?.clave ?? '')).digest(), quiere = Buffer.from(CLAVE_EDITOR_SHA, 'hex');
  if (!crypto.timingSafeEqual(dada, quiere)) return res.status(403).json({ error: 'Clave incorrecta' });
  const c = get("SELECT id FROM reels WHERE id = ? AND kind = 'crudo'", req.params.id);
  if (!c) return res.status(404).json({ error: 'No existe ese crudo' });
  const rows = all("SELECT * FROM reels WHERE source_id = ? AND kind != 'crudo'", c.id);
  res.json({ ok: true, borrados: rows.length ? await borrarReels(rows, req, 'borrar versiones') : 0 });
});
// Varios juntos, todos del mismo proyecto: si uno es de otro, no se borra ninguno.
app.post('/api/projects/:id/reels/borrar', async (req, res) => {
  const ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map(Number))];
  if (!ids.length || ids.length > 500 || ids.some((i) => !Number.isInteger(i) || i <= 0)) return res.status(400).json({ error: 'Elegí qué reels borrar' });
  const rows = ids.map((i) => get('SELECT * FROM reels WHERE id = ? AND project_id = ?', i, Number(req.params.id)));
  if (rows.some((r) => !r)) return res.status(404).json({ error: 'No existe' });
  res.json({ ok: true, borrados: await borrarReels(rows, req, 'borrar seleccionados') });
});

// publicaciones
// el programador compara fechas como texto en hora argentina: todas van como "AAAA-MM-DD HH:MM" (sin T ni segundos)
// reglas duras de publicación (rules.scheduleBlocked) con lo que hay en la base; solo rigen para reels que vienen de un recorte (tienen clip_id)
// `also`: otra publicación que no cuenta (al intercambiar dos, cada una se valida sin la otra).
function scheduleCheck({ id, reel_id, account_id, scheduled_at }, also = null) {
  // la cuenta de prueba aislada publica como mucho AISLADA_POR_DIA video por día, aunque se programe a mano
  if (get('SELECT aislada FROM accounts WHERE id = ?', account_id)?.aislada) {
    const n = get("SELECT count(*) n FROM posts WHERE account_id = ? AND substr(scheduled_at, 1, 10) = ? AND id IS NOT ? AND id IS NOT ? AND status IN ('programado', 'publicando', 'publicado')", account_id, String(scheduled_at).slice(0, 10), id ?? null, also).n;
    if (n >= AISLADA_POR_DIA) return `La cuenta de prueba publica como mucho ${AISLADA_POR_DIA} video por día: elegí otro día.`;
  }
  const reel = get('SELECT clip_id, review FROM reels WHERE id = ?', reel_id);
  if (!reel?.clip_id) return null;
  const { network, publico } = get('SELECT network, publico FROM accounts WHERE id = ?', account_id);
  const live = "p.status IN ('programado', 'publicando', 'publicado')";
  const siblings = all(`SELECT a.network, a.publico, p.scheduled_at, p.account_id FROM posts p JOIN reels r ON r.id = p.reel_id JOIN accounts a ON a.id = p.account_id
    WHERE (r.clip_id = ? OR substr(r.clip_id, 1, ?) = ?) AND p.id IS NOT ? AND p.id IS NOT ? AND ${live}`, clipBase(reel.clip_id), clipBase(reel.clip_id).length + 1, `${clipBase(reel.clip_id)}~`, id ?? null, also);
  const dayCount = get(`SELECT count(*) n FROM posts p JOIN accounts a ON a.id = p.account_id WHERE p.account_id = ? AND substr(p.scheduled_at, 1, 10) = ? AND p.id IS NOT ? AND p.id IS NOT ? AND ${live}`,
    account_id, String(scheduled_at).slice(0, 10), id ?? null, also).n;
  return scheduleBlocked({ reel_id, account_id, network, publico, scheduled_at, clip_id: reel.clip_id, review: reel.review },
    { siblings, sameReelSameNetwork: false, dayCount, networkCap: NETWORK_CAPS[network], tz: TZ });
}
const schedAt = (v) => { const m = String(v || '').trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/); return m ? `${m[1]} ${m[2]}` : ''; };
// publicaciones que el planificador dejó para un día (por defecto hoy)
app.get('/api/projects/:id/plan', (req, res) => {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || '')) ? req.query.date : localNow().slice(0, 10);
  res.json(all(`SELECT p.id, p.reel_id, p.account_id, p.scheduled_at, p.status, r.title AS reel_title, a.network, a.handle
    FROM posts p JOIN reels r ON r.id = p.reel_id JOIN accounts a ON a.id = p.account_id
    WHERE p.project_id = ? ${esGeneral(req.user) ? '' : 'AND a.aislada = 0'} AND r.kind = 'listo' AND r.clip_id IS NOT NULL AND ${SIN_ISI()} AND substr(p.scheduled_at, 1, 10) = ? ORDER BY p.scheduled_at, p.id`, req.params.id, day));
});
// la sombra (equipo de contenido) ve solo lo que pinta el calendario: sin errores de la red, opciones, intentos ni IDs externos
const SOMBRA_POST = ['id', 'project_id', 'reel_id', 'account_id', 'scheduled_at', 'published_at', 'status', 'reel_title', 'reel_file', 'reel_preview', 'reel_cover', 'network', 'handle', 'connected_as', 'external_url', 'network_video_id'];
app.get('/api/projects/:id/posts', (req, res) => {
  const L = all(`
  SELECT p.*, r.title AS reel_title, r.file AS reel_file, r.preview AS reel_preview, r.cover AS reel_cover, a.network, a.handle, a.connected_as
  FROM posts p JOIN reels r ON r.id = p.reel_id JOIN accounts a ON a.id = p.account_id
  WHERE p.project_id = ? ${esGeneral(req.user) ? '' : 'AND a.aislada = 0'} AND ${SIN_ISI()} ORDER BY p.scheduled_at`, req.params.id); // lo de una cuenta de prueba aislada, solo los generales
  res.json(isContent(req.user) ? L.map((x) => Object.fromEntries(SOMBRA_POST.map((k) => [k, x[k]]))) : L);
});
app.post('/api/projects/:id/posts', (req, res) => {
  const items = Array.isArray(req.body) ? req.body : [req.body];
  const ins = db.prepare('INSERT INTO posts (project_id, reel_id, account_id, scheduled_at, options) VALUES (?, ?, ?, ?, ?)');
  db.exec('BEGIN');
  try {
    for (const it of items) {
      if (!it?.reel_id || !it?.account_id || !it?.scheduled_at) throw new Error('Faltan datos de la publicación');
      const at = schedAt(it.scheduled_at);
      if (!at) throw new Error('Fecha inválida: tiene que ser AAAA-MM-DD HH:MM');
      if (!get('SELECT 1 FROM reels WHERE id = ? AND project_id = ?', it.reel_id, req.params.id) || !get('SELECT 1 FROM accounts WHERE id = ? AND project_id = ?', it.account_id, req.params.id))
        throw new Error('El reel o la cuenta no son de este proyecto');
      if (!esGeneral(req.user) && get('SELECT aislada FROM accounts WHERE id = ?', it.account_id)?.aislada) throw new Error('El reel o la cuenta no son de este proyecto');
      const reel = get('SELECT title, kind, archived_at FROM reels WHERE id = ?', it.reel_id);
      if (reel.archived_at) throw new Error(`El video de «${reel.title}» ya se borró del almacenamiento: subilo de nuevo.`);
      if (reel.kind === 'crudo') throw new Error(`«${reel.title}» es un crudo: subí una edición lista para publicarla.`);
      // el mismo video en dos cuentas de la misma red hace que la red bloquee las cuentas: una sola por red
      const net = get('SELECT network FROM accounts WHERE id = ?', it.account_id).network;
      const ya = get('SELECT a.handle, a.connected_as FROM posts p JOIN accounts a ON a.id = p.account_id WHERE p.reel_id = ? AND a.network = ?', it.reel_id, net);
      if (ya) throw new Error(`«${reel.title}» ya está en ${ya.connected_as || '@' + ya.handle} de ${NET_NAME[net]}. El mismo reel en dos cuentas de la misma red hace que la red las bloquee: subí otra edición del crudo.`);
      const pub = get('SELECT r.publico AS rp, a.publico AS ap, a.handle, a.connected_as FROM reels r, accounts a WHERE r.id = ? AND a.id = ?', it.reel_id, it.account_id);
      if (!planFits({ publico: pub.ap }, { publico: pub.rp })) throw new Error(`«${reel.title}» es para el público «${pub.rp}» y ${pub.connected_as || '@' + pub.handle} le habla a «${pub.ap}».`);
      const why = scheduleCheck({ reel_id: it.reel_id, account_id: it.account_id, scheduled_at: at }); if (why) throw new Error(`«${reel.title}»: ${why}`);
      ins.run(req.params.id, it.reel_id, it.account_id, at, it.options ? JSON.stringify(tiktokOptions(it.options)) : '');
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); return res.status(400).json({ error: e.message }); }
  res.json({ ok: true, created: items.length });
});
app.put('/api/posts/:id', (req, res) => {
  const p = get('SELECT * FROM posts WHERE id = ?', req.params.id);
  if (!p) return res.status(404).json({ error: 'No existe' });
  if (p.status === 'publicando') return res.status(409).json({ error: 'Se está publicando en este momento' });
  const d = pick(req.body || {}, ['scheduled_at', 'status']);
  if (req.body?.options) d.options = JSON.stringify(tiktokOptions(req.body.options));
  if ('scheduled_at' in d && !(d.scheduled_at = schedAt(d.scheduled_at))) return res.status(400).json({ error: 'Fecha inválida: tiene que ser AAAA-MM-DD HH:MM' });
  if (d.status && !['programado', 'publicado', 'fallido'].includes(d.status)) return res.status(400).json({ error: 'Estado inválido' });
  if (d.status === 'programado') d.error = '';
  if ('scheduled_at' in d || d.status === 'programado') {
    const why = scheduleCheck({ id: p.id, reel_id: p.reel_id, account_id: p.account_id, scheduled_at: d.scheduled_at || p.scheduled_at });
    if (why) return res.status(400).json({ error: why });
  }
  update('posts', p.id, d);
  res.json({ ok: true });
});
// Releer ya las cuentas vigiladas (las de la Investigación) y avisar si alguna publicó algo que explota.
let watching = false;
app.post('/api/watch/run', async (req, res) => {
  if (watching) return res.status(409).json({ error: 'Ya se están releyendo las cuentas' });
  watching = true;
  try { res.json(await watchCycle(db, (a) => vault.open(a.creds))); } catch (e) { res.status(500).json({ error: e.message }); } finally { watching = false; }
});
// Comentarios de nuestros reels y respuestas automáticas por palabra clave.
let inboxing = false;
async function leerComentarios() {
  if (inboxing) { const e = new Error('Ya se están leyendo los comentarios'); e.status = 409; throw e; }
  inboxing = true;
  try { return await inboxCycle(db, (a) => vault.open(a.creds)); } finally { inboxing = false; }
}
mountAutoreply(app, { get, all, run, cycle: leerComentarios });
// Buscador global (⌘K): proyectos, reels y cuentas de todos los proyectos.
app.get('/api/search', (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 80);
  if (q.length < 2) return res.json({ projects: [], reels: [], accounts: [] });
  const like = `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
  const sc = scopeOf(req.user);
  if (sc) {
    const pid = sc[0];
    return res.json({
      projects: all("SELECT id, name, role, org, color FROM projects WHERE id = ? AND (name LIKE ? ESCAPE '\\' OR role LIKE ? ESCAPE '\\' OR org LIKE ? ESCAPE '\\')", pid, like, like, like),
      reels: all("SELECT r.id, r.title, r.kind, r.project_id, p.name AS project FROM reels r JOIN projects p ON p.id = r.project_id WHERE r.project_id = ? AND COALESCE(r.clip_id, '') NOT LIKE 'narrador-%' AND (r.title LIKE ? ESCAPE '\\' OR r.caption LIKE ? ESCAPE '\\') ORDER BY r.id DESC LIMIT 8", pid, like, like),
      accounts: all("SELECT a.id, a.network, a.handle, a.connected_as, a.project_id, p.name AS project FROM accounts a JOIN projects p ON p.id = a.project_id WHERE a.project_id = ? AND a.aislada = 0 AND (a.handle LIKE ? ESCAPE '\\' OR a.connected_as LIKE ? ESCAPE '\\') ORDER BY a.id DESC LIMIT 6", pid, like, like),
    });
  }
  res.json({
    projects: all("SELECT id, name, role, org, color FROM projects WHERE name LIKE ? ESCAPE '\\' OR role LIKE ? ESCAPE '\\' OR org LIKE ? ESCAPE '\\' ORDER BY id DESC LIMIT 6", like, like, like),
    reels: all("SELECT r.id, r.title, r.kind, r.project_id, p.name AS project FROM reels r JOIN projects p ON p.id = r.project_id WHERE COALESCE(r.clip_id, '') NOT LIKE 'narrador-%' AND (r.title LIKE ? ESCAPE '\\' OR r.caption LIKE ? ESCAPE '\\') ORDER BY r.id DESC LIMIT 8", like, like),
    accounts: all("SELECT a.id, a.network, a.handle, a.connected_as, a.project_id, p.name AS project FROM accounts a JOIN projects p ON p.id = a.project_id WHERE a.handle LIKE ? ESCAPE '\\' OR a.connected_as LIKE ? ESCAPE '\\' ORDER BY a.id DESC LIMIT 6", like, like),
  });
});
// Rendimiento del proyecto en un período (7, 30 o 90 días) y en qué etapa está cada reel (el tablero del Resumen).
app.get('/api/projects/:id/performance', (req, res) => {
  const pid = Number(req.params.id);
  if (!get('SELECT 1 FROM projects WHERE id = ?', pid)) return res.status(404).json({ error: 'No existe el proyecto' });
  const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
  // hoy cuenta como uno de los días: el período y el anterior miden lo mismo, igual que la curva
  const since = localNow(-(days - 1) * 24 * 60).slice(0, 10), prevSince = localNow(-(2 * days - 1) * 24 * 60).slice(0, 10);
  const pub = (from, to) => all(`SELECT p.id, p.reel_id, COALESCE(p.published_at, p.scheduled_at) AS at, p.external_url, a.network, a.handle, a.connected_as, r.title, r.cover, r.file, r.preview, NOT (${SIN_ISI()}) AS narrador,
      COALESCE(m.views, m.reach, 0) AS views, COALESCE(m.likes, 0) AS likes, COALESCE(m.comments, 0) AS comments, COALESCE(m.shares, 0) AS shares
    FROM posts p JOIN accounts a ON a.id = p.account_id JOIN reels r ON r.id = p.reel_id
    LEFT JOIN post_metrics m ON m.id = ${ULTIMA_MEDICION()}
    WHERE p.project_id = ? ${esGeneral(req.user) ? '' : 'AND a.aislada = 0'} AND p.status = 'publicado' AND substr(COALESCE(p.published_at, p.scheduled_at), 1, 10) >= ? AND substr(COALESCE(p.published_at, p.scheduled_at), 1, 10) < ?`, pid, from, to);
  const cur = pub(since, '9999'), prev = pub(prevSince, since);
  const tot = (L) => ({ posts: L.length, views: L.reduce((a, x) => a + x.views, 0), likes: L.reduce((a, x) => a + x.likes, 0), interactions: L.reduce((a, x) => a + x.likes + x.comments + x.shares, 0) });
  const daily = {};
  for (const x of cur) { const d = x.at.slice(0, 10); daily[d] = (daily[d] || 0) + x.views; }
  const series = Array.from({ length: days }, (_, i) => { const d = localNow(-(days - 1 - i) * 24 * 60).slice(0, 10); return { day: d, views: daily[d] || 0 }; });
  // los totales y la curva suman al narrador (Isi), como las vistas totales; sus videos no se muestran en la lista
  const best = cur.filter((x) => !x.narrador).sort((a, b) => b.views - a.views).slice(0, 5).map((x) => ({
    id: x.id, reel_id: x.reel_id, title: x.title, network: x.network, who: x.connected_as || (x.handle ? '@' + x.handle : ''), at: x.at, views: x.views, likes: x.likes,
    eng: x.views ? Math.round(((x.likes + x.comments + x.shares) / x.views) * 1000) / 10 : null, cover: x.cover, file: x.file, preview: x.preview, url: /^https?:\/\//i.test(x.external_url || '') ? x.external_url : '',
  }));
  // etapas de los reels
  const reels = all(`SELECT r.id, r.title, r.kind, r.status, r.status_detail, r.review, r.clip_id, r.cover, r.file, r.preview, r.archived_at, r.created_at,
      sum(p.status = 'programado') prog, sum(p.status IN ('publicado', 'publicando')) pub, sum(p.status = 'fallido') fail
    FROM reels r LEFT JOIN posts p ON p.reel_id = r.id WHERE r.project_id = ? AND ${SIN_ISI()} GROUP BY r.id ORDER BY r.id DESC`, pid);
  const EDITING = ['en_cola', 'transcribiendo', 'mirando', 'buscando_momentos', 'editando', 'revisando'];
  const stage = (r) => {
    if (r.kind === 'crudo') return EDITING.includes(r.status) ? 'editor' : ['error', 'sin_momentos'].includes(r.status) ? 'problema' : null;
    if (r.archived_at) return null;
    if (r.fail) return 'problema';
    if (r.clip_id && r.review === 'pendiente') return 'aprobar';
    if (r.clip_id && r.review === 'rechazado') return null;
    if (r.pub) return 'publicado'; // si ya salió en alguna cuenta está publicado (lo que falta se muestra como «por salir»)
    if (r.prog) return 'programado';
    return 'listo';
  };
  const pipeline = { editor: [], aprobar: [], listo: [], programado: [], publicado: [], problema: [] };
  const vistos = new Set(); // «Para aprobar» cuenta recortes (como la pestaña), no versiones
  for (const r of reels) { const st = stage(r); if (st === 'aprobar') { if (vistos.has(r.clip_id)) continue; vistos.add(r.clip_id); } if (st) pipeline[st].push({ id: r.id, title: r.title, kind: r.kind, detail: r.status_detail || (r.kind === 'crudo' ? r.status : ''), cover: r.cover, file: r.kind === 'listo' ? r.file : '', preview: r.kind === 'listo' ? r.preview : '', prog: r.prog || 0, pub: r.pub || 0 }); }
  res.json({ days, total: totalViews(db, pid, { aisladas: esGeneral(req.user) }), totals: tot(cur), previous: tot(prev), series, best, pipeline });
});
// Lo que mejor les funcionó a las cuentas investigadas: publicaciones con 2× o más las interacciones normales de su cuenta.
app.get('/api/projects/:id/knowledge/outliers', (req, res) => res.json(outliers(Number(req.params.id), { handle: String(req.query.handle || ''), limit: Number(req.query.limit) || 12 })));
// Mejores franjas para publicar en cada red, según las vistas de lo ya publicado del proyecto (la última medición de cada publicación).
app.get('/api/projects/:id/best-times', (req, res) => res.json(bestSlotsOf(db, req.params.id)));
// Correr un día entero: todas las publicaciones que todavía se pueden mover pasan a otro día con la misma hora. Todo o nada:
// si una no pasa las reglas en el día nuevo, no se mueve ninguna y se dice cuál y por qué.
app.post('/api/projects/:id/posts/move-day', (req, res) => {
  const from = String(req.body?.from || ''), to = String(req.body?.to || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return res.status(400).json({ error: 'Las fechas tienen que ser AAAA-MM-DD' });
  if (from === to) return res.status(400).json({ error: 'Elegí otro día' });
  const now = localNow(15);
  const L = all("SELECT * FROM posts WHERE project_id = ? AND substr(scheduled_at, 1, 10) = ? AND status IN ('programado', 'fallido') AND scheduled_at > ? ORDER BY scheduled_at", req.params.id, from, now);
  if (!L.length) return res.status(400).json({ error: 'Ese día no tiene publicaciones que se puedan mover' });
  const moved = [];
  db.exec('BEGIN');
  try {
    for (const p of L) {
      const at = `${to} ${p.scheduled_at.slice(11, 16)}`;
      if (at <= now) throw new Error(`La de las ${at.slice(11)} ya no llega: tiene que faltar más de 15 minutos.`);
      const why = scheduleCheck({ id: p.id, reel_id: p.reel_id, account_id: p.account_id, scheduled_at: at });
      if (why) throw new Error(`La de las ${at.slice(11)}: ${why}`);
      run('UPDATE posts SET scheduled_at = ? WHERE id = ?', at, p.id);
      moved.push({ id: p.id, from: p.scheduled_at, to: at });
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); return res.status(400).json({ error: e.message }); }
  const left = get("SELECT count(*) n FROM posts WHERE project_id = ? AND substr(scheduled_at, 1, 10) = ? AND status IN ('programado', 'fallido')", req.params.id, from).n;
  res.json({ ok: true, moved, left });
});
// Intercambiar el horario de dos publicaciones (la grilla de una cuenta: las horas quedan, cambian los reels).
app.post('/api/posts/swap', (req, res) => {
  const ids = [Number(req.body?.a), Number(req.body?.b)];
  const [a, b] = ids.map((i) => get('SELECT * FROM posts WHERE id = ?', i));
  if (!a || !b || a.id === b.id) return res.status(404).json({ error: 'No existe alguna de las publicaciones' });
  if (a.project_id !== b.project_id) return res.status(400).json({ error: 'Las publicaciones son de proyectos distintos' });
  const soon = (p) => new Date(p.scheduled_at.replace(' ', 'T') + ':00') - new Date(localNow().replace(' ', 'T') + ':00') < 15 * 60 * 1000;
  for (const p of [a, b]) {
    if (!['programado', 'fallido'].includes(p.status) || soon(p)) return res.status(409).json({ error: 'Solo se mueven las que todavía no salieron y faltan más de 15 minutos' });
  }
  const whyA = scheduleCheck({ id: a.id, reel_id: a.reel_id, account_id: a.account_id, scheduled_at: b.scheduled_at }, b.id);
  if (whyA) return res.status(400).json({ error: whyA });
  const whyB = scheduleCheck({ id: b.id, reel_id: b.reel_id, account_id: b.account_id, scheduled_at: a.scheduled_at }, a.id);
  if (whyB) return res.status(400).json({ error: whyB });
  db.exec('BEGIN');
  try {
    run('UPDATE posts SET scheduled_at = ? WHERE id = ?', b.scheduled_at, a.id);
    run('UPDATE posts SET scheduled_at = ? WHERE id = ?', a.scheduled_at, b.id);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  res.json({ ok: true, a: { id: a.id, scheduled_at: b.scheduled_at }, b: { id: b.id, scheduled_at: a.scheduled_at } });
});
app.delete('/api/posts/:id', (req, res) => { run('DELETE FROM posts WHERE id = ?', req.params.id); res.json({ ok: true }); });

app.post('/api/posts/:id/now', (req, res) => {
  const p = get('SELECT * FROM posts WHERE id = ?', req.params.id);
  if (!p) return res.status(404).json({ error: 'No existe' });
  if (p.status === 'publicando') return res.status(409).json({ error: 'Ya se está publicando' });
  if (p.status === 'publicado') return res.status(409).json({ error: 'Ya está publicada' });
  if (isDemo(p.project_id)) return res.status(400).json({ error: DEMO_MSG });
  if (req.body?.options) run('UPDATE posts SET options = ? WHERE id = ?', JSON.stringify(tiktokOptions(req.body.options)), p.id);
  run("UPDATE posts SET status = 'programado', scheduled_at = ?, error = '' WHERE id = ?", localNow(), p.id);
  setImmediate(tick);
  res.json({ ok: true });
});
// TikTok pide mostrar la cuenta y sus opciones antes de publicar (creator_info)
app.get('/api/accounts/:id/tiktok', async (req, res) => {
  const a = get('SELECT * FROM accounts WHERE id = ?', req.params.id);
  if (!a || a.network !== 'tiktok') return res.status(404).json({ error: 'No es una cuenta de TikTok' });
  const creds = vault.open(a.creds);
  const save = (fresh) => run('UPDATE accounts SET creds = ? WHERE id = ?', vault.seal({ ...vault.open(get('SELECT creds FROM accounts WHERE id = ?', a.id).creds), ...fresh }), a.id);
  try { res.json(await tiktokCreator(creds, save)); } catch (e) { res.status(400).json({ error: e.message }); }
});
// los últimos videos de la cuenta de TikTok con vistas y likes (video.list)
app.get('/api/accounts/:id/tiktok/videos', async (req, res) => {
  const a = get('SELECT * FROM accounts WHERE id = ?', req.params.id);
  if (!a || a.network !== 'tiktok') return res.status(404).json({ error: 'No es una cuenta de TikTok' });
  const save = (fresh) => run('UPDATE accounts SET creds = ? WHERE id = ?', vault.seal({ ...vault.open(get('SELECT creds FROM accounts WHERE id = ?', a.id).creds), ...fresh }), a.id);
  try { res.json(await tiktokVideos(vault.open(a.creds), save)); } catch (e) { res.status(400).json({ error: e.message }); }
});
app.get('/api/clock', (req, res) => res.json({ now: localNow(), tz: TZ }));

// Meta Ads del proyecto
const projectRow = (id) => get('SELECT * FROM projects WHERE id = ?', id);
const sendProject = (res, id) => res.json(projectSummary(projectRow(id)));
app.put('/api/projects/:id/ads', (req, res) => {
  const p = projectRow(req.params.id); if (!p) return res.status(404).json({ error: 'No existe' });
  const c = vault.open(p.ads_creds), b = req.body || {};
  if (b.adAccountId !== undefined) c.adAccountId = String(b.adAccountId).trim().replace(/^act_/, '');
  if (b.accessToken) c.accessToken = String(b.accessToken).trim();
  // TikTok Ads y Google Ads: un secreto vacío conserva el anterior
  for (const net of ['tiktok', 'youtube']) for (const [k, secret] of Object.entries(ADS_FIELDS[net])) {
    if (b[k] === undefined) continue;
    const v = String(b[k]).trim();
    if (secret && !v) continue;
    c[k] = v;
  }
  run('UPDATE projects SET ads_creds = ?, ads_rate = ?, ads_political = ? WHERE id = ?', vault.seal(c), Number(b.rate ?? p.ads_rate) || 0, b.political === undefined ? p.ads_political : (b.political ? 1 : 0), p.id);
  sendProject(res, p.id);
});
const adsFail = (res, id, e) => { run('UPDATE projects SET ads_error = ? WHERE id = ?', e.message, id); res.status(400).json({ error: e.message }); };
// Probar conexión de TikTok Ads o Google Ads (el de Meta sigue más abajo, sin `network`)
app.post('/api/projects/:id/ads/test', async (req, res, next) => {
  const net = req.body?.network;
  if (net !== 'tiktok' && net !== 'youtube') return next();
  const p = projectRow(req.params.id); if (!p) return res.status(404).json({ error: 'No existe' });
  const c = vault.open(p.ads_creds), tester = net === 'tiktok' ? testTikTokAds : testGoogleAds, who = net === 'tiktok' ? 'TikTok Ads' : 'Google Ads';
  try {
    const r = await traced({ kind: 'pauta', title: `Probar ${who}`, project_id: p.id, network: net, secrets: Object.values(c) }, async () => { const x = await tester(c); return { ...x, summary: `${x.name} (${x.currency})` }; });
    // la moneda queda guardada: el ciclo no arma adaptador para cuentas que no estén en dólares
    const st = parseObj(p.ads_state); st[net] = { ...(st[net] || {}), currency: r.currency };
    run('UPDATE projects SET ads_state = ? WHERE id = ?', JSON.stringify(st), p.id);
    if (r.currency !== 'USD') return res.status(400).json({ error: `La cuenta de ${who} está en ${r.currency}: por ahora ACM solo pauta en dólares en esa red.` });
    sendProject(res, p.id);
  } catch (e) { res.status(400).json({ error: e.message }); }
});
// Gero reactiva una red que había quedado bloqueada por un anuncio rechazado
app.post('/api/projects/:id/ads/unblock', (req, res) => {
  const p = projectRow(req.params.id); if (!p) return res.status(404).json({ error: 'No existe' });
  const b = parseObj(p.ads_blocked), net = req.body?.network;
  if (!AD_NETWORKS.includes(net)) return res.status(400).json({ error: 'Red desconocida.' });
  if (!b[net]) return res.status(400).json({ error: 'Esa red no está bloqueada.' });
  delete b[net];
  run('UPDATE projects SET ads_blocked = ? WHERE id = ?', JSON.stringify(b), p.id);
  sendProject(res, p.id);
});
// «Conectar cuenta publicitaria» con Facebook: guarda la cuenta y el token y la prueba enseguida
app.post('/api/projects/:id/ads/meta', async (req, res) => {
  const p = projectRow(req.params.id); if (!p) return res.status(404).json({ error: 'No existe' });
  let got;
  try { got = await traced({ kind: 'meta_ads', title: 'Conectar cuenta publicitaria con Facebook', project_id: p.id, network: 'meta' },
    async () => { const x = await authorizeAds(req.body?.code, req.body?.accountId); return { ...x, summary: `${x.name} (${x.currency})` }; }); }
  catch (e) { if (e instanceof MetaChoice) return choiceOut(res, e); return adsFail(res, p.id, e); }
  const c = { ...vault.open(p.ads_creds), adAccountId: got.adAccountId, accessToken: got.accessToken, via: 'oauth' };
  run('UPDATE projects SET ads_creds = ? WHERE id = ?', vault.seal(c), p.id);
  try { const r = await testAds(c); run("UPDATE projects SET ads_name = ?, ads_currency = ?, ads_error = '' WHERE id = ?", r.name, r.currency, p.id); sendProject(res, p.id); }
  catch (e) { adsFail(res, p.id, e); }
});
app.post('/api/projects/:id/ads/test', async (req, res) => {
  const p = projectRow(req.params.id); if (!p) return res.status(404).json({ error: 'No existe' });
  const adsRun = (title, fn) => traced({ kind: 'meta_ads', title, project_id: p.id, network: 'meta', secrets: Object.values(vault.open(p.ads_creds)) }, fn);
  try { const r = await adsRun('Probar cuenta publicitaria', async () => { const x = await testAds(vault.open(p.ads_creds)); return { ...x, summary: `${x.name} (${x.currency})` }; }); run("UPDATE projects SET ads_name = ?, ads_currency = ?, ads_error = '' WHERE id = ?", r.name, r.currency, p.id); sendProject(res, p.id); }
  catch (e) { adsFail(res, p.id, e); }
});
app.post('/api/projects/:id/ads/audience', demoGuard, async (req, res) => {
  const p = projectRow(req.params.id); if (!p) return res.status(404).json({ error: 'No existe' });
  const rows = all('SELECT em, ph FROM padron WHERE project_id = ?', p.id);
  if (!rows.length) return res.status(400).json({ error: 'Primero subí el padrón con teléfonos o mails en Ajustes.' });
  try {
    const r = await traced({ kind: 'meta_ads', title: 'Subir padrón como público', project_id: p.id, network: 'meta', secrets: Object.values(vault.open(p.ads_creds)) },
      async () => { const x = await uploadAudience(vault.open(p.ads_creds), `ACM · ${p.name} · padrón`, rows, p.ads_audience_id); return { ...x, summary: `${x.received} contactos` }; });
    run("UPDATE projects SET ads_audience_id = ?, ads_audience_count = ?, ads_error = '', ads_at = ? WHERE id = ?", r.id, r.received || rows.length, localNow(), p.id);
    sendProject(res, p.id);
  } catch (e) { adsFail(res, p.id, e); }
});
app.post('/api/projects/:id/ads/campaign', demoGuard, async (req, res) => {
  const p = projectRow(req.params.id); if (!p) return res.status(404).json({ error: 'No existe' });
  const pa = get('SELECT * FROM pauta WHERE project_id = ?', p.id) || {};
  if (!p.ads_audience_id) return res.status(400).json({ error: 'Primero subí el padrón como público.' });
  if (!pa.budget) return res.status(400).json({ error: 'Cargá la inversión en la pestaña Pauta.' });
  const usdNet = pa.budget / 1.21; // Meta factura el IVA aparte
  const cur = p.ads_currency || 'USD';
  if (cur !== 'USD' && !p.ads_rate) return res.status(400).json({ error: `La cuenta publicitaria está en ${cur}: cargá la cotización del dólar.` });
  const today = localNow().slice(0, 10);
  const from = pa.start_date && pa.start_date > today ? pa.start_date : today;
  const to = [pa.end_date, p.propaganda_until, p.election_date].filter(Boolean).sort()[0];
  if (!to || to < from) return res.status(400).json({ error: 'Revisá las fechas de la pauta.' });
  const { perWeek } = pautaNumbers({ budget: pa.budget, from, to, padron: p.padron, contacts: p.padron_contacts });
  const ig = all("SELECT creds FROM accounts WHERE project_id = ? AND network = 'instagram' AND status = 'conectada' AND aislada = 0", p.id).map((a) => vault.open(a.creds))[0] || {};
  const media = all(`SELECT DISTINCT po.external_id AS id, r.title FROM posts po JOIN reels r ON r.id = po.reel_id JOIN accounts a ON a.id = po.account_id
    WHERE po.project_id = ? AND a.network = 'instagram' AND a.aislada = 0 AND po.status = 'publicado' AND po.external_id != '' GROUP BY po.reel_id`, p.id);
  try {
    const c = { ...vault.open(p.ads_creds), pageId: ig.pageId, instagramId: ig.instagramBusinessId };
    const startNow = from === today ? new Date(Date.now() + 15 * 6e4).toISOString() : `${from}T00:00:00-03:00`;
    const r = await traced({ kind: 'meta_ads', title: 'Crear campaña en pausa', project_id: p.id, network: 'meta', secrets: Object.values(c) }, async () => { const x = await createCampaign(c, { name: `ACM · ${p.name}`, budget: cur === 'USD' ? usdNet : usdNet * p.ads_rate, start: startNow, end: `${to}T23:59:00-03:00`, perWeek, audienceId: p.ads_audience_id, political: !!p.ads_political, media: ig.pageId ? media : [] }); return { ...x, summary: `Campaña ${x.campaignId} con ${x.ads.length} anuncios` }; });
    run("UPDATE projects SET ads_campaign_id = ?, ads_ads = ?, ads_error = '', ads_at = ? WHERE id = ?", r.campaignId, r.ads.length, localNow(), p.id);
    sendProject(res, p.id);
  } catch (e) { adsFail(res, p.id, e); }
});

// laboratorio
app.get('/api/lab/runs', (req, res) => {
  const kind = String(req.query.kind || '');
  res.json(all(`SELECT r.*, pr.name AS project, pr.color, (SELECT count(*) FROM run_steps s WHERE s.run_id = r.id) AS steps
    FROM runs r LEFT JOIN projects pr ON pr.id = r.project_id ${kind ? 'WHERE r.kind = ?' : ''} ORDER BY r.id DESC LIMIT 200`, ...(kind ? [kind] : [])));
});
app.get('/api/lab/runs/:id', (req, res) => {
  const r = get('SELECT r.*, pr.name AS project FROM runs r LEFT JOIN projects pr ON pr.id = r.project_id WHERE r.id = ?', req.params.id);
  if (!r) return res.status(404).json({ error: 'No existe' });
  res.json({ run: r, steps: all('SELECT * FROM run_steps WHERE run_id = ? ORDER BY id', r.id) });
});
let bancoBusy = false;
app.post('/api/lab/banco', async (req, res) => {
  if (bancoBusy) return res.status(409).json({ error: 'El banco ya está corriendo' });
  bancoBusy = true;
  try { const r = await runBanco(); res.json({ ...r, run: get("SELECT * FROM runs WHERE kind = 'banco' ORDER BY id DESC LIMIT 1") }); }
  finally { bancoBusy = false; }
});
app.get('/api/lab/reels', (req, res) => {
  const R = all(`SELECT r.*, pr.name AS project, pr.color FROM reels r JOIN projects pr ON pr.id = r.project_id WHERE ${SIN_ISI()} ORDER BY r.created_at DESC`);
  for (const r of R) {
    if (r.duration == null) {
      const m = probe(path.join(UPLOADS, path.basename(r.file)));
      if (m) { run('UPDATE reels SET duration = ?, width = ?, height = ? WHERE id = ?', m.duration, m.width, m.height, r.id); Object.assign(r, m, { size: r.size }); }
    }
    r.review = review(r.duration == null ? null : { duration: r.duration, width: r.width, height: r.height, size: r.size });
  }
  res.json(R);
});

// investigación del proyecto (fichas con búsqueda por significado)
const need = (req, res) => { const p = projectRow(req.params.id); if (!p) res.status(404).json({ error: 'No existe' }); return p; };
app.get('/api/projects/:id/knowledge', async (req, res) => {
  if (!need(req, res)) return;
  const r = await search(Number(req.params.id), req.query.q, { kind: String(req.query.kind || ''), handle: String(req.query.handle || ''), limit: Math.min(200, Number(req.query.limit) || 40) });
  res.json({ ...r, ...stats(Number(req.params.id)), kindNames: KINDS });
});
app.post('/api/projects/:id/knowledge/import', requireAuth, jsonBig, async (req, res) => {
  if (!need(req, res)) return;
  const b = req.body || {};
  const items = Array.isArray(b) ? b : Array.isArray(b.items) ? b.items : [];
  const ig = Array.isArray(b.instagram) ? b.instagram : b.username && Array.isArray(b.posts) ? [b] : [];
  if (b.replace) run("DELETE FROM knowledge WHERE project_id = ? AND kind != 'publicacion'", req.params.id);
  const added = addItems(Number(req.params.id), items);
  let posts = 0; for (const d of ig) posts += addInstagram(Number(req.params.id), d);
  if (!added && !posts) return res.status(400).json({ error: 'No vino ninguna ficha: el JSON tiene que traer items (tipo, titulo, texto) o instagram (cuentas con posts).' });
  fillVectors(); // en segundo plano
  res.json({ ok: true, added, posts });
});
app.post('/api/projects/:id/knowledge', (req, res) => {
  if (!need(req, res)) return;
  const n = addItems(Number(req.params.id), [req.body || {}]);
  if (!n) return res.status(400).json({ error: 'Falta el título o el texto' });
  fillVectors();
  res.json({ ok: true });
});
app.delete('/api/knowledge/:id', (req, res) => { run('DELETE FROM knowledge WHERE id = ?', req.params.id); res.json({ ok: true }); });

// preguntarle a la investigación (agente con las fichas del proyecto)
app.post('/api/projects/:id/knowledge/ask', async (req, res) => {
  const p = need(req, res); if (!p) return;
  const question = String(req.body?.question || '').trim().slice(0, 2000);
  if (!question) return res.status(400).json({ error: 'Escribí la pregunta' });
  if (!agentReady()) return res.status(400).json({ error: 'Falta la clave de Claude en el servidor (ANTHROPIC_API_KEY).' });
  // las fichas más parecidas: primero las de investigación, después publicaciones de las cuentas
  const fichas = (await search(p.id, question, { limit: 30 })).items;
  const pubs = fichas.filter((f) => f.kind === 'publicacion').slice(0, 10);
  const elegidas = [...fichas.filter((f) => f.kind !== 'publicacion').slice(0, 20), ...pubs];
  try {
    const r = await traced({ kind: 'agente', title: `Pregunta a la investigación: ${question.slice(0, 80)}`, project_id: p.id },
      async () => { const x = await ask({ question, history: Array.isArray(req.body?.history) ? req.body.history : [], fichas: elegidas, proyecto: p.name }); return { ...x, summary: `${x.sources.length} fichas citadas` }; });
    res.json(r);
  } catch (e) { res.status(400).json({ error: askError(e) }); }
});
app.get('/api/agent', (req, res) => res.json({ ready: agentReady() }));

// campañas y presupuesto
const J = (v, d = []) => { try { return JSON.parse(v); } catch { return d; } };
const campOut = (c) => ({ ...c, accounts: J(c.accounts), reels: J(c.reels) });
const pautaRow = (pid) => get('SELECT * FROM pauta WHERE project_id = ?', pid) || {};
app.get('/api/projects/:id/campaigns', (req, res) => {
  const p = need(req, res); if (!p) return;
  res.json({ total: pautaRow(p.id).budget || 0, currency: p.ads_currency || '', rate: p.ads_rate || 0, campaigns: all('SELECT * FROM campaigns WHERE project_id = ? ORDER BY created_at', p.id).map(campOut) });
});
function campData(p, b, self = null) {
  const d = {};
  if (b.name !== undefined) { d.name = String(b.name).trim().slice(0, 120); if (!d.name) throw new Error('Ponele un nombre a la campaña'); }
  if (b.budget !== undefined) { d.budget = Math.max(0, Math.round(Number(b.budget) * 100) / 100 || 0); if (!d.budget) throw new Error('Poné cuánto se invierte en la campaña'); }
  for (const k of ['start_date', 'end_date']) if (b[k] !== undefined) { d[k] = String(b[k] || ''); if (d[k] && !/^\d{4}-\d{2}-\d{2}$/.test(d[k])) throw new Error('Fecha inválida'); }
  if ((d.start_date || self?.start_date) && (d.end_date || self?.end_date) && (d.start_date ?? self.start_date) > (d.end_date ?? self.end_date)) throw new Error('La campaña termina antes de empezar');
  if (b.notes !== undefined) d.notes = String(b.notes).slice(0, 2000);
  if (b.accounts !== undefined) {
    const ids = [...new Set((b.accounts || []).map(Number))];
    if (ids.some((i) => !get('SELECT 1 FROM accounts WHERE id = ? AND project_id = ?', i, p.id))) throw new Error('Hay cuentas que no son de este proyecto');
    if (ids.some((i) => get('SELECT aislada FROM accounts WHERE id = ?', i)?.aislada)) throw new Error('Una cuenta de prueba aislada no puede entrar en una campaña de pauta');
    d.accounts = JSON.stringify(ids);
  }
  if (b.reels !== undefined) {
    const ids = [...new Set((b.reels || []).map(Number))];
    if (ids.some((i) => !get('SELECT 1 FROM reels WHERE id = ? AND project_id = ?', i, p.id))) throw new Error('Hay reels que no son de este proyecto');
    d.reels = JSON.stringify(ids);
  }
  // las campañas no pueden repartir más que el presupuesto total
  const total = pautaRow(p.id).budget || 0;
  if (d.budget !== undefined && total) {
    const otras = get('SELECT coalesce(sum(budget), 0) s FROM campaigns WHERE project_id = ? AND id != ?', p.id, self?.id || 0).s;
    if (otras + d.budget > total + 0.001) throw new Error(`Con esta campaña te pasás del presupuesto total: quedan USD ${Math.max(0, total - otras).toFixed(0)} sin asignar.`);
  }
  return d;
}
app.post('/api/projects/:id/campaigns', (req, res) => {
  const p = need(req, res); if (!p) return;
  let d; try { d = campData(p, { accounts: [], reels: [], ...req.body }); if (!d.name || !d.budget) throw new Error('Faltan el nombre o la inversión'); } catch (e) { return res.status(400).json({ error: e.message }); }
  const keys = Object.keys(d);
  const r = run(`INSERT INTO campaigns (project_id, ${keys.join(', ')}) VALUES (?, ${keys.map(() => '?').join(', ')})`, p.id, ...keys.map((k) => d[k]));
  res.json(campOut(get('SELECT * FROM campaigns WHERE id = ?', r.lastInsertRowid)));
});
app.put('/api/campaigns/:id', (req, res) => {
  const c = get('SELECT * FROM campaigns WHERE id = ?', req.params.id); if (!c) return res.status(404).json({ error: 'No existe' });
  let d; try { d = campData(projectRow(c.project_id), req.body || {}, c); } catch (e) { return res.status(400).json({ error: e.message }); }
  update('campaigns', c.id, d);
  res.json(campOut(get('SELECT * FROM campaigns WHERE id = ?', c.id)));
});
app.delete('/api/campaigns/:id', (req, res) => { run('DELETE FROM campaigns WHERE id = ?', req.params.id); res.json({ ok: true }); });

// crea la campaña en Meta (en pausa) con su presupuesto, el padrón como público y un anuncio por reel publicado en sus cuentas de Instagram
app.post('/api/campaigns/:id/meta', async (req, res) => {
  const c = get('SELECT * FROM campaigns WHERE id = ?', req.params.id); if (!c) return res.status(404).json({ error: 'No existe' });
  const p = projectRow(c.project_id);
  if (p.demo) return res.status(400).json({ error: DEMO_MSG });
  if (!p.ads_audience_id) return res.status(400).json({ error: 'Primero subí el padrón como público en Pauta → Meta Ads.' });
  const cur = p.ads_currency || 'USD';
  if (cur !== 'USD' && !p.ads_rate) return res.status(400).json({ error: `La cuenta publicitaria está en ${cur}: cargá la cotización del dólar en Pauta.` });
  const today = localNow().slice(0, 10);
  const from = c.start_date && c.start_date > today ? c.start_date : today;
  const to = c.end_date || [p.propaganda_until, p.election_date].filter(Boolean).sort()[0];
  if (!to || to < from) return res.status(400).json({ error: 'Revisá las fechas de la campaña.' });
  const accs = J(c.accounts), reels = J(c.reels);
  const igRows = all("SELECT id, creds FROM accounts WHERE project_id = ? AND network = 'instagram' AND status = 'conectada' AND aislada = 0", p.id).filter((a) => !accs.length || accs.includes(a.id));
  const ig = igRows.map((a) => vault.open(a.creds))[0] || {};
  const media = all(`SELECT po.external_id AS id, r.title, po.reel_id, po.account_id FROM posts po JOIN reels r ON r.id = po.reel_id JOIN accounts a ON a.id = po.account_id
    WHERE po.project_id = ? AND a.network = 'instagram' AND a.aislada = 0 AND po.status = 'publicado' AND po.external_id != ''`, p.id)
    .filter((m) => (!reels.length || reels.includes(m.reel_id)) && (!accs.length || accs.includes(m.account_id)))
    .filter((m, i, A) => A.findIndex((x) => x.reel_id === m.reel_id) === i); // un anuncio por reel aunque se haya publicado dos veces
  const { perWeek } = pautaNumbers({ budget: c.budget, from, to, padron: p.padron, contacts: p.padron_contacts });
  const usdNet = c.budget / 1.21;
  try {
    const cr = { ...vault.open(p.ads_creds), pageId: ig.pageId, instagramId: ig.instagramBusinessId };
    const start = from === today ? new Date(Date.now() + 15 * 6e4).toISOString() : `${from}T00:00:00-03:00`;
    const r = await traced({ kind: 'meta_ads', title: `Crear campaña «${c.name}» en pausa`, project_id: p.id, network: 'meta', secrets: Object.values(cr) },
      async () => { const x = await createCampaign(cr, { name: `ACM · ${p.name} · ${c.name}`, budget: cur === 'USD' ? usdNet : usdNet * p.ads_rate, start, end: `${to}T23:59:00-03:00`, perWeek, audienceId: p.ads_audience_id, political: !!p.ads_political, media: ig.pageId ? media : [] }); return { ...x, summary: `Campaña ${x.campaignId} con ${x.ads.length} anuncios` }; });
    run("UPDATE campaigns SET meta_campaign_id = ?, meta_ads = ?, error = '' WHERE id = ?", r.campaignId, r.ads.length, c.id);
    res.json(campOut(get('SELECT * FROM campaigns WHERE id = ?', c.id)));
  } catch (e) { run('UPDATE campaigns SET error = ? WHERE id = ?', e.message, c.id); res.status(400).json({ error: e.message }); }
});

// trae de Meta cuánto gastó cada campaña (en USD con IVA, para comparar con el presupuesto)
app.post('/api/projects/:id/campaigns/spend', demoGuard, async (req, res) => {
  const p = need(req, res); if (!p) return;
  const cr = vault.open(p.ads_creds);
  const C = all("SELECT * FROM campaigns WHERE project_id = ? AND meta_campaign_id != ''", p.id);
  const cur = p.ads_currency || 'USD';
  const errores = [];
  for (const c of C) {
    try {
      const x = await traced({ kind: 'meta_ads', title: `Gasto de «${c.name}»`, project_id: p.id, network: 'meta', secrets: Object.values(cr) }, async () => { const i = await campaignInsights(cr, c.meta_campaign_id); return { ...i, summary: `${i.spend} ${cur}` }; });
      const usd = cur === 'USD' ? x.spend : (p.ads_rate ? x.spend / p.ads_rate : 0);
      run("UPDATE campaigns SET spent = ?, impressions = ?, reach = ?, spent_at = ?, error = '' WHERE id = ?", Math.round(usd * 1.21 * 100) / 100, x.impressions, x.reach, localNow(), c.id);
    } catch (e) { errores.push(`${c.name}: ${e.message}`); run('UPDATE campaigns SET error = ? WHERE id = ?', e.message, c.id); }
  }
  res.json({ ok: !errores.length, updated: C.length - errores.length, errors: errores });
});

// pauta
app.put('/api/projects/:id/pauta', (req, res) => {
  const d = pick(req.body || {}, ['budget', 'start_date', 'end_date']);
  if ('budget' in d) d.budget = Math.max(0, Number(d.budget) || 0);
  if (!get('SELECT 1 FROM pauta WHERE project_id = ?', req.params.id)) run('INSERT INTO pauta (project_id) VALUES (?)', req.params.id);
  const keys = Object.keys(d);
  if (keys.length) run(`UPDATE pauta SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE project_id = ?`, ...keys.map((k) => d[k]), req.params.id);
  res.json(get('SELECT * FROM pauta WHERE project_id = ?', req.params.id));
});


// ---------- Para aprobar: Gero revisa cada recorte (las 3 ediciones hermanas juntas) ----------
const parseJson = (v) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };
const REDO_TRABADO_MS = 30 * 60e3;
// «Generar ahora»: el narrador investiga y arma un video para el público pedido (queda en Para aprobar en unos minutos)
app.post('/api/projects/:id/narrador', async (req, res) => {
  const p = get('SELECT id FROM projects WHERE id = ?', req.params.id);
  if (!p) return res.status(404).json({ error: 'No existe el proyecto' });
  const publico = String(req.body?.publico || '');
  if (!publicosDe(p.id).some((x) => x.clave === publico)) return res.status(400).json({ error: 'Elegí un público del proyecto para el narrador' });
  try { res.status(202).json(await pedirNarrado(p.id, publico)); } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});
app.get('/api/projects/:id/review', (req, res) => {
  const p = get('SELECT id, review_mode FROM projects WHERE id = ?', req.params.id);
  if (!p) return res.status(404).json({ error: 'No existe el proyecto' });
  const reels = all(`SELECT r.id, r.title, r.caption, r.hashtags, r.file, r.preview, r.cover, r.duration, r.clip_id, r.moment, r.recipe, r.review, r.review_note, r.created_at, r.publico,
    r.redo, r.redo_pedido, r.redo_detail, r.redo_at, r.portada_voto, c.title AS crudo_title, c.etiqueta AS crudo_etiqueta
    FROM reels r LEFT JOIN reels c ON c.id = r.source_id WHERE r.project_id = ? AND r.kind = 'listo' AND r.clip_id IS NOT NULL AND ${SIN_ISI()} ORDER BY r.id`, p.id);
  const clips = new Map();
  const notes = commentsOf(db, reels.map((r) => r.id));
  // un rehacer que no llegó en 30 min se ofrece reintentar (el editor pudo estar apagado o perder el pedido)
  const trabado = (r) => r.redo === 'pedido' && r.redo_at && Date.now() - new Date(String(r.redo_at).replace(' ', 'T') + 'Z') > REDO_TRABADO_MS;
  for (const r of reels) { if (!clips.has(r.clip_id)) clips.set(r.clip_id, []); clips.get(r.clip_id).push({ ...r, redo_trabado: trabado(r), recipe: parseJson(r.recipe), moment: parseJson(r.moment), comments: notes[r.id] || [] }); }
  const ctx = (rs) => ({ crudo: rs[0].crudo_title || '', barrio: rs[0].crudo_etiqueta || '' });
  const pending = [...clips.entries()].filter(([, rs]) => rs.some((r) => r.review === 'pendiente'))
    .map(([clip_id, rs]) => ({ clip_id, moment: rs[0].moment, ...ctx(rs), reels: rs }));
  // recortes sin nada pendiente con una versión que el editor está rehaciendo (o no pudo): se muestran aparte hasta que llega la nueva
  const rehaciendo = [...clips.entries()].filter(([, rs]) => !rs.some((r) => r.review === 'pendiente') && rs.some((r) => r.redo === 'pedido' || r.redo === 'error'))
    .map(([clip_id, rs]) => ({ clip_id, moment: rs[0].moment, ...ctx(rs), reels: rs }));
  // aprobados en los últimos 7 días (por el analista o por Gero) y sin rechazos: Gero puede rechazarlos todavía
  const recent = [...clips.entries()].filter(([, rs]) => !rs.some((r) => r.review === 'pendiente') && rs.some((r) => r.review === 'aprobado') && rs.some((r) => new Date(String(r.created_at).replace(' ', 'T') + 'Z') > Date.now() - 7 * 864e5))
    .map(([clip_id, rs]) => ({ clip_id, moment: rs[0].moment, ...ctx(rs), reels: rs })).reverse().slice(0, 30);
  res.json({ review_mode: p.review_mode, pending: pending.length, clips: pending, rehaciendo, recent });
});
// volver a pedirle al editor una versión que no pudo rehacer
app.post('/api/reels/:id/rehacer', async (req, res) => {
  const r = get("SELECT * FROM reels WHERE id = ? AND kind = 'listo' AND review = 'rechazado'", req.params.id);
  if (!r) return res.status(404).json({ error: 'No existe esa versión rechazada' });
  const pedido = String(req.body?.pedido || r.redo_pedido || r.review_note || motivoDeComentarios(r.id) || '').trim().slice(0, 2000);
  if (!pedido) return res.status(400).json({ error: 'Contanos qué cambiar' });
  const ok = await sendRedo(r, pedido);
  res.status(ok ? 200 : 502).json(ok ? { ok: true } : { error: get('SELECT redo_detail FROM reels WHERE id = ?', r.id).redo_detail });
});
app.post('/api/clips/:clip_id/review', (req, res) => {
  const out = reviewClip(req.params.clip_id, req.body || {}, { reviewer: req.user.id ? `${req.user.name} <${req.user.email}>` : 'Dueño', ...(req.user.role === 'general' ? {} : { onlyProject: req.user.project_id }) });
  res.status(out.status).json(out.body);
});
function aprender(r, wins, origin, texto = '') {
  const vars = Object.fromEntries(Object.entries(recipeVars(parseJson(r.recipe))).filter(([k]) => !k.startsWith('portada_'))); // la portada se aprende con su propio 👍/👎
  const pesos = wins ? Object.fromEntries(Object.keys(vars).map((k) => [k, 1])) : pesosDeRechazo(texto, vars);
  const log = [];
  for (const [variable, value] of Object.entries(vars)) {
    const n = pesos[variable] || 0;
    if (!n) continue;
    run('INSERT INTO learnings (project_id, variable, value, network, wins, trials, origin, publico) VALUES (?, ?, ?, NULL, ?, ?, ?, ?)', r.project_id, variable, value, wins * n, n, origin, publicosDeReel(r.publico)[0] || ''); // lo aprendido va al público con cuyo estilo se editó (el principal)
    log.push([variable, value, wins * n, n]);
  }
  run('UPDATE reels SET learn_log = ? WHERE id = ?', JSON.stringify({ origin, publico: publicosDeReel(r.publico)[0] || '', filas: log }), r.id);
}
function desaprender(r) {
  const l = parseJson(get('SELECT learn_log FROM reels WHERE id = ?', r.id)?.learn_log);
  if (!l?.filas?.length) return;
  for (const [variable, value, w, n] of l.filas) run('INSERT INTO learnings (project_id, variable, value, network, wins, trials, origin, publico) VALUES (?, ?, ?, NULL, ?, ?, ?, ?)', r.project_id, variable, value, -w, -n, l.origin, l.publico || '');
  run("UPDATE reels SET learn_log = '' WHERE id = ?", r.id);
}
// Aprobar o rechazar un recorte (todas sus ediciones). La usan el panel y el link compartido (onlyProject: el recorte tiene que ser de ese proyecto).
function reviewClip(clipId, body, { onlyProject = null, onlyPending = false, origin = 'opinion_dueno', who = '', reviewer = '' } = {}) {
  const fail = (status, error) => ({ status, body: { error } });
  // formato nuevo: una decisión por versión { decisiones: [{ id, decision: 'aprobar'|'rechazar', comentario, rehacer }] }
  // (lo que no se nombra no se toca: nada se aprueba sin que alguien lo elija)
  const porVersion = Array.isArray(body.decisiones) ? body.decisiones : null;
  const decision = porVersion ? (porVersion.some((d) => d?.decision === 'rechazar') ? 'rechazar' : 'aprobar') : body.decision;
  let note = String(porVersion ? '' : body.comentario || '').trim();
  if (note.length > 2000 || (porVersion && porVersion.some((d) => String(d?.comentario || '').length > 2000))) return fail(400, 'El comentario pasa de 2000 caracteres');
  const reels = all("SELECT * FROM reels WHERE clip_id = ? AND kind = 'listo' ORDER BY id", clipId);
  if (!reels.length || (onlyProject != null && reels[0].project_id !== onlyProject)) return fail(404, 'No existe ese recorte');
  // desde un link solo se decide lo que todavía espera: lo que el dueño ya decidió no se puede cambiar desde afuera
  if (onlyPending && !reels.some((r) => r.review === 'pendiente')) return fail(409, 'Este recorte ya se decidió.');
  if (porVersion && (!porVersion.length || porVersion.some((d) => !['aprobar', 'rechazar'].includes(d?.decision)))) return fail(400, 'Cada versión va con aprobar o rechazar');
  if (!['aprobar', 'rechazar'].includes(decision)) return fail(400, 'La decisión es aprobar o rechazar');
  // rechazar sin escribir el motivo vale si la versión tiene comentarios en la línea de tiempo: esos son el motivo
  if (porVersion) for (const d of porVersion) if (d.decision === 'rechazar' && !String(d.comentario || '').trim() && reels.some((r) => r.id === Number(d.id))) d.comentario = motivoDeComentarios(Number(d.id));
  if (!porVersion && decision === 'rechazar' && !note) {
    const ids0 = Array.isArray(body.rechazar_ids) && body.rechazar_ids.length ? body.rechazar_ids.map(Number) : reels.map((r) => r.id);
    const m = ids0.filter((i) => reels.some((r) => r.id === i)).map(motivoDeComentarios).filter(Boolean).join(' · ').slice(0, 2000);
    if (m) return reviewClip(clipId, { ...body, comentario: m }, { onlyProject, onlyPending, origin, who, reviewer });
  }
  if (porVersion ? porVersion.some((d) => d.decision === 'rechazar' && !String(d.comentario || '').trim()) : decision === 'rechazar' && !note) return fail(400, 'Para rechazar contanos por qué: escribí el comentario o dejá uno en la línea de tiempo');
  const projectId = reels[0].project_id;
  if (porVersion) note = porVersion.filter((d) => d?.decision === 'rechazar').map((d) => String(d.comentario || '').trim()).filter(Boolean).join(' · ').slice(0, 2000);
  // desde un link solo se tocan las ediciones que siguen pendientes: lo ya decidido queda como está
  const scope = onlyPending ? reels.filter((r) => r.review === 'pendiente') : reels;
  const ids = porVersion ? porVersion.map((d) => Number(d.id)) : Array.isArray(body.rechazar_ids) ? body.rechazar_ids.map(Number) : [];
  if (ids.some((i) => !scope.some((r) => r.id === i))) return fail(400, onlyPending ? 'Alguna edición ya se decidió o no es de este recorte' : 'Alguna edición no es de este recorte');
  // qué se rechaza y qué se aprueba: por versión, exactamente lo elegido; con el formato viejo, rechazar sin elegir rechaza todas
  // y rechazar eligiendo rechaza SOLO esas (las demás quedan como estaban: antes se aprobaban sin avisar)
  const rejected = new Set(porVersion ? porVersion.filter((d) => d.decision === 'rechazar').map((d) => Number(d.id)) : decision === 'rechazar' ? (ids.length ? ids : scope.map((r) => r.id)) : []);
  const approved = new Set(porVersion ? porVersion.filter((d) => d.decision === 'aprobar').map((d) => Number(d.id)) : decision === 'aprobar' ? scope.map((r) => r.id) : []);
  const notaDe = new Map(porVersion ? porVersion.map((d) => [Number(d.id), String(d.comentario || '').trim()]) : [...rejected].map((i) => [i, note]));
  const affected = [];
  for (const r of scope) {
    if (rejected.has(r.id)) { if (r.review !== 'rechazado') { run("UPDATE reels SET review = 'rechazado', review_note = ? WHERE id = ?", notaDe.get(r.id) || note, r.id); affected.push({ r, wins: 0 }); } }
    else if (approved.has(r.id) && r.review !== 'aprobado') { run("UPDATE reels SET review = 'aprobado', review_note = '' WHERE id = ?", r.id); affected.push({ r, wins: 1 }); }
  }
  // rehacer: solo las versiones rechazadas que la persona tildó, con su propio comentario
  const redo = porVersion ? porVersion.filter((d) => d.decision === 'rechazar' && d.rehacer && rejected.has(Number(d.id))) : [];
  for (const d of redo) { const r = reels.find((x) => x.id === Number(d.id)); if (r) sendRedo(r, String(d.comentario).trim().slice(0, 2000)).catch(() => {}); }
  const mode0 = get('SELECT review_mode FROM projects WHERE id = ?', projectId).review_mode;
  // repetir una decisión que no cambia nada no suma opiniones ni cuenta para el modo
  if (!affected.length) return { status: 200, body: { ok: true, unchanged: true, review_mode: mode0, reels: all('SELECT id, review FROM reels WHERE clip_id = ? ORDER BY id', clipId) } };
  // lo ya programado de una edición rechazada no sale
  const why = 'El recorte se rechazó: ya no está aprobado.';
  for (const id of rejected) run("UPDATE posts SET status = 'bloqueado', note = ? WHERE reel_id = ? AND status = 'programado'", why, id);
  run('INSERT INTO clip_reviews (clip_id, project_id, decision, rechazar_ids, comentario, reviewer) VALUES (?, ?, ?, ?, ?, ?)', clipId, projectId, decision, JSON.stringify([...rejected]), who ? `${note}${note ? ' ' : ''}(por link: ${who})`.trim() : note, reviewer || (who ? `link: ${who}` : ''));
  // lo aprendido: si la versión ya tenía una decisión anotada, primero se deshace (cambiar de opinión no suma dos veces)
  for (const { r, wins } of affected) { desaprender(r); aprender(r, wins, origin, wins ? '' : `${notaDe.get(r.id) || note} ${motivoDeComentarios(r.id)}`); }
  if (affected.some((x) => x.wins)) replanificar(projectId);
  const mode = get('SELECT review_mode FROM projects WHERE id = ?', projectId).review_mode;
  const next = reviewMode(mode, all('SELECT decision FROM clip_reviews WHERE id IN (SELECT max(id) FROM clip_reviews WHERE project_id = ? GROUP BY clip_id) ORDER BY id DESC LIMIT 20', projectId).map((x) => x.decision));
  if (next !== mode) run('UPDATE projects SET review_mode = ? WHERE id = ?', next, projectId);
  return { status: 200, body: { ok: true, review_mode: next, reels: all('SELECT id, review FROM reels WHERE clip_id = ? ORDER BY id', clipId), rehaciendo: redo.length, programado: programadoDe([...approved]) } };
}
// 👍/👎 a la portada de una versión: suma (o deshace) en learnings las variables portada_* y en portada_refs la foto de referencia
const sinTildes = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
function votarPortada(reel, voto, origen = 'opinion_dueno') {
  const prev = reel.portada_voto || '', prevOrigen = reel.portada_voto_origen || 'opinion_dueno';
  if (prev === (voto || '')) return;
  const rec = parseJson(reel.recipe) || {}, pid = reel.project_id, pub = publicosDeReel(reel.publico)[0] || '';
  // el estilo siempre; luz, plano y lado solo si la portada es Chango (las recetas viejas, sin estilo, eran todas Chango)
  const esChango = !rec.variables?.portada_estilo || rec.variables.portada_estilo === 'chango';
  const vars = Object.entries(rec.variables || {}).filter(([k, v]) => PORTADA_VARS.includes(k) && (esChango || !PORTADA_VARS_CHANGO.includes(k)) && typeof v === 'string' && v);
  const ref = esChango ? rec.portada?.chango?.referencia : null, imagen = String(ref?.imagen_url || '').slice(0, 2000); // la foto de referencia solo se vota si salió Chango
  // signo +1 suma el voto, -1 lo deshace: 👍 mueve victorias y pruebas, 👎 solo las pruebas
  const mover = (v, signo, org) => {
    const w = v === 'si' ? signo : 0;
    for (const [variable, value] of vars) {
      const f = get('SELECT id FROM learnings WHERE project_id = ? AND variable = ? AND value = ? AND origin = ? AND network IS NULL AND publico = ?', pid, variable, value, org, pub);
      if (f) run("UPDATE learnings SET wins = max(0, wins + ?), trials = max(0, trials + ?), updated_at = datetime('now') WHERE id = ?", w, signo, f.id);
      else if (signo > 0) run('INSERT INTO learnings (project_id, variable, value, network, wins, trials, origin, publico) VALUES (?, ?, ?, NULL, ?, ?, ?, ?)', pid, variable, value, w, signo, org, pub);
    }
    if (imagen) {
      const col = v === 'si' ? 'si' : 'no';
      if (signo > 0) run(`INSERT INTO portada_refs (project_id, lugar, imagen_url, pagina_url, fuente, licencia, ${col}) VALUES (?, ?, ?, ?, ?, ?, 1)
        ON CONFLICT (project_id, imagen_url) DO UPDATE SET ${col} = ${col} + 1`, pid, sinTildes(ref.lugar), imagen, String(ref.pagina_url || '').slice(0, 2000), String(ref.fuente || '').slice(0, 200), String(ref.licencia || '').slice(0, 200));
      else run(`UPDATE portada_refs SET ${col} = max(0, ${col} - 1) WHERE project_id = ? AND imagen_url = ?`, pid, imagen);
    }
  };
  if (prev) mover(prev, -1, prevOrigen);
  if (voto) mover(voto, 1, origen);
  run('UPDATE reels SET portada_voto = ?, portada_voto_origen = ? WHERE id = ?', voto || '', voto ? origen : '', reel.id);
}
app.post('/api/reels/:id/portada', (req, res) => {
  const voto = req.body?.voto ?? null;
  if (voto !== null && voto !== 'si' && voto !== 'no') return res.status(400).json({ error: "El voto es 'si', 'no' o null" });
  const r = get("SELECT * FROM reels WHERE id = ? AND kind = 'listo'", req.params.id);
  if (!r) return res.status(404).json({ error: 'No existe esa versión' });
  votarPortada(r, voto);
  res.json({ ok: true, voto: voto || '' });
});
// dónde y cuándo sale lo que se acaba de aprobar (lo programa el planificador al aprobar)
function programadoDe(ids) {
  if (!ids.length) return { publicaciones: 0, cuentas: 0, primera: '' };
  const q = ids.map(() => '?').join(',');
  const x = get(`SELECT count(*) AS n, count(DISTINCT account_id) AS c, min(scheduled_at) AS p FROM posts WHERE status = 'programado' AND reel_id IN (${q})`, ...ids);
  return { publicaciones: x.n, cuentas: x.c, primera: x.p || '' };
}

// ---------- Cuentas a mano: lo que se subió desde el celular y sus números, cargados por un general ----------
const numero = (v) => (v === '' || v === null || v === undefined ? null : Math.max(0, Math.round(Number(v) || 0)));
function metricasManuales(b) { return { views: numero(b.views), likes: numero(b.likes), comments: numero(b.comments), shares: numero(b.shares) }; }
app.get('/api/accounts/:id/manual', (req, res) => {
  const a = get('SELECT * FROM accounts WHERE id = ? AND manual = 1', req.params.id);
  if (!a) return res.status(404).json({ error: 'No existe' });
  const posts = all(`SELECT p.id, p.reel_id, p.published_at, p.external_url, r.title, r.cover, m.views, m.likes, m.comments, m.shares, m.at AS medido
    FROM posts p JOIN reels r ON r.id = p.reel_id LEFT JOIN post_metrics m ON m.id = (SELECT max(id) FROM post_metrics WHERE post_id = p.id)
    WHERE p.account_id = ? AND ${SIN_ISI()} ORDER BY p.published_at DESC`, a.id);
  // los videos aprobados que todavía no están en ninguna cuenta de esta red (el mismo video en dos cuentas de la red hace que la bloqueen)
  const libres = all(`SELECT r.id, r.title, r.cover FROM reels r WHERE r.project_id = ? AND r.kind = 'listo' AND r.review = 'aprobado' AND r.archived_at = '' AND ${SIN_ISI()}
    AND NOT EXISTS (SELECT 1 FROM posts p JOIN accounts x ON x.id = p.account_id WHERE p.reel_id = r.id AND x.network = ?) ORDER BY r.id DESC LIMIT 100`, a.project_id, a.network);
  res.json({ account: accountOut(a), posts, libres });
});
app.post('/api/accounts/:id/manual', (req, res) => {
  const a = get('SELECT * FROM accounts WHERE id = ? AND manual = 1', req.params.id);
  if (!a) return res.status(404).json({ error: 'No existe' });
  const b = req.body || {};
  const reel = get("SELECT id, title FROM reels WHERE id = ? AND project_id = ? AND kind = 'listo'", Number(b.reel_id), a.project_id);
  if (!reel) return res.status(400).json({ error: 'Elegí cuál de los videos de ACM se subió' });
  const ya = get('SELECT x.handle FROM posts p JOIN accounts x ON x.id = p.account_id WHERE p.reel_id = ? AND x.network = ?', reel.id, a.network);
  if (ya) return res.status(400).json({ error: `Ese video ya está en @${ya.handle} de la misma red: subí otro.` });
  const at = schedAt(b.published_at);
  if (!at) return res.status(400).json({ error: 'Fecha inválida: AAAA-MM-DD HH:MM' });
  const url = String(b.url || '').trim();
  if (url && !/^https:\/\/(www\.)?(instagram\.com|facebook\.com|fb\.watch|tiktok\.com|vm\.tiktok\.com|youtube\.com|youtu\.be)\//i.test(url)) return res.status(400).json({ error: 'El link tiene que ser de Instagram, Facebook, TikTok o YouTube' });
  const r = run("INSERT INTO posts (project_id, reel_id, account_id, scheduled_at, published_at, status, external_url, note) VALUES (?, ?, ?, ?, ?, 'publicado', ?, 'a mano')", a.project_id, reel.id, a.id, at, at, url);
  const m = metricasManuales(b);
  if (Object.values(m).some((v) => v !== null)) run("INSERT INTO post_metrics (post_id, views, likes, comments, shares, note) VALUES (?, ?, ?, ?, ?, 'manual')", r.lastInsertRowid, m.views, m.likes, m.comments, m.shares);
  if (b.followers !== undefined && b.followers !== '') run('UPDATE accounts SET followers = ? WHERE id = ?', numero(b.followers), a.id);
  res.json({ ok: true, id: r.lastInsertRowid });
});
// actualizar los números de una publicación a mano (queda como una medición nueva, así se ve cómo crece)
app.post('/api/posts/:id/manual', (req, res) => {
  const p = get('SELECT p.id FROM posts p JOIN accounts a ON a.id = p.account_id WHERE p.id = ? AND a.manual = 1', req.params.id);
  if (!p) return res.status(404).json({ error: 'No existe' });
  const m = metricasManuales(req.body || {});
  if (!Object.values(m).some((v) => v !== null)) return res.status(400).json({ error: 'Cargá al menos un número' });
  run("INSERT INTO post_metrics (post_id, views, likes, comments, shares, note) VALUES (?, ?, ?, ?, ?, 'manual')", p.id, m.views, m.likes, m.comments, m.shares);
  res.json({ ok: true });
});

app.use('/api', (req, res) => res.status(404).json({ error: 'No existe' }));
app.use((err, req, res, next) => { console.error(err); res.status(err.status || 500).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'El archivo pasa de 1 GB' : 'Error del servidor' }); });

// páginas públicas (las piden TikTok y Google para aprobar las apps): qué es ACM, privacidad y términos
for (const [route, file] of [['/acerca', 'acerca.html'], ['/about', 'acerca.html'], ['/privacidad', 'privacidad.html'], ['/privacy-policy', 'privacidad.html'], ['/terminos', 'terminos.html'], ['/terms-of-service', 'terminos.html']])
  app.get(route, (req, res) => res.sendFile(path.resolve('public/legal', file)));
// la página pide styles.css y app.js con la huella de su contenido: Cloudflare hace que el navegador los guarde 4 h,
// y así cada despliegue cambia la dirección y el iPad o el celular bajan la versión nueva en vez de seguir con la vieja
const huella = (f) => crypto.createHash('sha1').update(fs.readFileSync(path.resolve('public', f))).digest('hex').slice(0, 10);
const INDEX = fs.readFileSync(path.resolve('public/index.html'), 'utf8')
  .replace('href="/styles.css"', `href="/styles.css?v=${huella('styles.css')}"`).replace('src="/app.js"', `src="/app.js?v=${huella('app.js')}"`);
app.get(['/', '/index.html'], (req, res) => res.set('Cache-Control', 'no-cache').type('html').send(INDEX));
app.use(express.static(path.resolve('public'), { index: 'index.html', setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));
app.get('/{*splat}', (req, res) => res.sendFile(path.resolve('public/index.html')));

// la portada del reel para las redes: el archivo (FB y YouTube la suben) y un link público por un rato (Instagram la baja de ahí)
async function portadaParaPublicar(cover) {
  const f = cover && path.join(UPLOADS, path.basename(cover));
  if (!f || !fs.existsSync(f)) return null;
  let url = '';
  if (r2Ready()) try {
    const key = `portadas/${path.basename(cover)}`;
    const put = await fetch(await putUrl(key, 'image/jpeg'), { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: fs.readFileSync(f) });
    if (put.ok) url = await getUrl(key, 3 * 3600);
  } catch (e) { console.error('portada a R2:', e.message); }
  return { file: f, url };
}

// ---------- programador: publica lo que ya llegó a su hora, de a una ----------
let busy = false;
async function tick() {
  if (busy) return;
  busy = true;
  try {
    const waiting = []; // de un recorte, fuera del horario: quedan 'programado' y salen cuando se abre la ventana
    for (;;) {
      const now = localNow();
      const p = get(`SELECT p.*, r.clip_id, a.network, a.handle AS acc_handle, a.status AS acc_status, a.creds, a.id AS acc_id, a.tiktok_opciones, r.file, r.storage, r.archived_at, r.expires_at AS reel_expires, r.title, r.caption, r.hashtags, r.cover AS reel_cover, pr.propaganda_until
        FROM posts p JOIN accounts a ON a.id = p.account_id JOIN reels r ON r.id = p.reel_id JOIN projects pr ON pr.id = p.project_id
        WHERE p.status = 'programado' AND pr.demo = 0 AND p.scheduled_at <= ? ${waiting.length ? `AND p.id NOT IN (${waiting.join(',')})` : ''} ORDER BY p.scheduled_at LIMIT 1`, now);
      if (!p) break;
      if (p.clip_id && !withinWindow(now)) { waiting.push(Number(p.id)); continue; }
      // se marca antes de subir: si dos vueltas se cruzan, solo una la toma
      if (!run("UPDATE posts SET status = 'publicando', attempts = attempts + 1 WHERE id = ? AND status = 'programado'", p.id).changes) continue;
      const fail = (msg) => run("UPDATE posts SET status = 'fallido', error = ? WHERE id = ?", msg, p.id);
      // una edición vencida no sale aunque se haya programado antes
      const venc = expiredBlocked(p.reel_expires, now);
      if (venc) { run("UPDATE posts SET status = 'bloqueado', note = ? WHERE id = ?", venc, p.id); console.log(`[publicar ${p.id}] bloqueada: ${venc}`); continue; }
      // una publicación programada antes de un rechazo (o que ya no cumple las reglas) no sale
      const hard = scheduleCheck({ id: p.id, reel_id: p.reel_id, account_id: p.account_id, scheduled_at: p.scheduled_at });
      if (hard) { run("UPDATE posts SET status = 'bloqueado', note = ? WHERE id = ?", hard, p.id); console.log(`[publicar ${p.id}] bloqueada: ${hard}`); continue; }
      const blocked = p.archived_at ? 'El video ya se borró del almacenamiento: subilo de nuevo.' : postBlocked(p);
      if (blocked) { fail(blocked); if (!p.archived_at && p.acc_status !== 'pausada' && p.acc_status !== 'conectada') try { cuentaAlert(db, p.project_id, p.network, p.acc_handle, blocked); } catch {} continue; }
      // de R2 se baja a un archivo temporal solo para esta subida
      let file = path.join(UPLOADS, path.basename(p.file)), tmp = '';
      if (p.storage === 'r2') {
        tmp = path.join(UPLOADS, `tmp-${p.id}-${path.basename(p.file)}`);
        try { file = await r2Download(p.file, tmp); } catch (e) { fs.rm(tmp, { force: true }, () => {}); fail('No pudimos bajar el video del almacenamiento: ' + e.message); continue; }
      }
      const creds = vault.open(p.creds);
      const save = (fresh) => run('UPDATE accounts SET creds = ? WHERE id = ?', vault.seal({ ...vault.open(get('SELECT creds FROM accounts WHERE id = ?', p.acc_id).creds), ...fresh }), p.acc_id);
      try {
        const r = await traced({ kind: 'publicacion', title: `${p.title} en ${({ instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube' })[p.network]}`, project_id: p.project_id, account_id: p.acc_id, post_id: p.id, network: p.network, secrets: Object.values(creds) },
          async () => { let opts = {}; try { opts = p.options ? JSON.parse(p.options) : {}; } catch {}
            // sin privacidad elegida en la publicación (la programó ACM solo): la que dejó elegida una persona en la cuenta
            if (p.network === 'tiktok' && !opts.privacy && p.tiktok_opciones) { try { opts = { ...JSON.parse(p.tiktok_opciones), ...Object.fromEntries(Object.entries(opts).filter(([, v]) => v)) }; } catch {} }
            opts.portada = await portadaParaPublicar(p.reel_cover);
            if (p.network === 'instagram' && p.storage === 'r2') opts.videoUrl = await getUrl(p.file, 3 * 3600);
            const x = await publish(p.network, creds, file, postText(p), p.title, save, (m) => console.log(`[publicar ${p.id}] ${m}`), opts); return { ...x, summary: x.url || x.note || 'Publicado' }; });
        run("UPDATE posts SET status = 'publicado', external_id = ?, external_url = ?, note = ?, error = '', published_at = ? WHERE id = ?", String(r.id || ''), r.url || '', r.note || '', localNow(), p.id);
        console.log(`[publicar ${p.id}] publicado en ${p.network}`);
      } catch (e) {
        fail(e.message);
        try { if (AUTH_ERROR.test(e.message)) cuentaAlert(db, p.project_id, p.network, p.acc_handle, e.message); else addAlert(db, 'falla', p.project_id, `No se pudo publicar «${p.title}» en ${p.network}: ${mask(e.message).slice(0, 250)}`); } catch {}
        console.log(`[publicar ${p.id}] falló: ${e.message}`);
      } finally { if (tmp) fs.rm(tmp, { force: true }, () => {}); }
    }
  } catch (e) { console.error('programador:', e); }
  finally { busy = false; }
}
// ACM_TICK_MS: la copia aislada del banco de pruebas lo baja para no esperar 30 s
if (process.env.ACM_SCHEDULER !== 'off') { setInterval(tick, Number(process.env.ACM_TICK_MS) || 30000); setTimeout(tick, 3000); }

// reparto diario: a las 07:30 (hora local) y, si el servidor arranca más tarde, al arrancar; idempotente
let planeadoEl = '';
function repartoDelDia() {
  const now = localNow(), day = now.slice(0, 10);
  if (planeadoEl === day || now.slice(11, 16) < '07:30') return;
  planeadoEl = day;
  for (const p of all('SELECT id FROM projects WHERE demo = 0')) replanificar(p.id);
}
if (process.env.ACM_SCHEDULER !== 'off') { setInterval(repartoDelDia, 60e3); setTimeout(repartoDelDia, 5000); }

// publicaciones borradas a mano en la red: una vez por día (y a los 10 min de arrancar) se marcan como 'borrado'
let verificando = false;
async function verificarDelDia() {
  if (verificando) return; verificando = true;
  try { await verificarPublicadas({ all, run, abrir: (c) => vault.open(c), desde: localNow(-30 * 24 * 60).slice(0, 16) }); } catch (e) { console.error('verificar publicadas:', e.message); }
  finally { verificando = false; }
}
if (process.env.ACM_SCHEDULER !== 'off') { setInterval(verificarDelDia, 24 * 3600e3); setTimeout(verificarDelDia, 10 * 60e3); }

// métricas (sin proyectos de demostración; un error de una red no frena a las otras). Una vuelta cada 5 minutos:
// - lectura rápida: lo publicado en las últimas 48 h en cada vuelta y lo de los últimos 7 días cada 30 minutos (las redes limitan los pedidos);
// - cada 6 h, la completa: guarda el historial de los últimos 7 días y, una vez por día, lee las más viejas.
const VUELTA_METRICAS = 5 * 60e3;
let leyendoMetricas = false, vueltaMetricas = 0;
async function vueltaDeMetricas() {
  if (leyendoMetricas) return; // la anterior no terminó: esta vuelta se hace en la próxima
  const n = vueltaMetricas++;
  if (n % 72 === 0) return leerMetricas();
  leyendoMetricas = true;
  try { await readDue(db, vault, { since: localNow(-(n % 6 === 0 ? 7 : 2) * 24 * 60).slice(0, 16), rapida: true }); } catch (e) { console.error('métricas (rápida):', e.message); }
  finally { leyendoMetricas = false; }
}
async function leerMetricas() {
  if (leyendoMetricas) return; leyendoMetricas = true;
  try { await readDue(db, vault, { since: localNow(-7 * 24 * 60).slice(0, 16), viejas: true }); } catch (e) { console.error('métricas:', e.message); }
  try { await memoryCycle(db, { now: localNow() }); } catch (e) { console.error('memoria:', e.message); }
  finally { leyendoMetricas = false; }
}
if (process.env.ACM_SCHEDULER !== 'off') { setInterval(vueltaDeMetricas, VUELTA_METRICAS); setTimeout(vueltaDeMetricas, 60e3); }

// pauta: cada 6 h el ciclo de marketing revisa los frenos; qué promocionar y cuánta plata mueve o corta lo cambia cada 36 h (CHANGE_EVERY_HOURS). ACM_MARKETING_CYCLE=off lo apaga.
// Los adaptadores se arman por proyecto con sus credenciales de pauta; sin credenciales el ciclo avisa "sin adaptadores" y no toca nada.
// Un demo o un proyecto sin presupuesto con anuncios activos también entra: arma adaptadores solo de pausa y el ciclo frena todo.
let marketingCorriendo = false;
async function cicloDeMarketing() {
  if (marketingCorriendo) return; marketingCorriendo = true;
  try {
    // también los demos y los sin presupuesto que tengan anuncios activos: el ciclo los pausa
    for (const id of projectsToCycle(db)) {
      try {
        const r = await marketingCycle(id, { db, adapters: buildAdapters(db, vault, id, () => localNow().slice(0, 10)), now: () => localNow() });
        if (r.skipped === 'sin adaptadores') console.log(`marketing: sin adaptadores (proyecto ${id})`);
      } catch (e) { console.error('marketing:', e.message); }
    }
  } finally { marketingCorriendo = false; }
}
if (process.env.ACM_MARKETING_CYCLE !== 'off' && process.env.ACM_SCHEDULER !== 'off') { setInterval(cicloDeMarketing, 6 * 3600e3); setTimeout(cicloDeMarketing, 90e3); }

// Telegram: cada minuto se mandan los avisos sin enviar (sin TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID no hace nada) y se revisa la cola del editor
async function avisos() {
  try { editorAtrasado(db); } catch (e) { console.error('editor atrasado:', e.message); }
  try { await flushAlerts(db, { now: localNow() }); } catch (e) { console.error('avisos:', mask(e.message)); }
}
if (process.env.ACM_SCHEDULER !== 'off') { setInterval(avisos, 60e3); setTimeout(avisos, 20e3); }
// narrador (Isi te cuenta): lunes y jueves de 10:00 a 20:00 (hora local) pide un video al editor por cada «proyecto:público» de
// ACM_NARRADOR (ej. «3:isi_te_cuenta»); sin la variable no corre. Una vez por día: el pedido queda en la base (narrador_pedidos),
// así un reinicio de ACM o un video borrado no lo hacen pedir otro (17/12/2026: un deploy a las 22:41 pidió uno nuevo que salió el viernes).
// Después de las 20:00 no pide: el video tarda ~20 min y el planificador solo lo publica lunes o jueves (planner.js, diaDeNarrador).
db.exec('CREATE TABLE IF NOT EXISTS narrador_pedidos (dia TEXT NOT NULL, par TEXT NOT NULL, at TEXT DEFAULT (datetime(\'now\')), PRIMARY KEY (dia, par))');
async function narradorDelDia() {
  const now = localNow(), day = now.slice(0, 10), hm = now.slice(11, 16);
  if (hm < '10:00' || hm >= '20:00' || !diaDeNarrador(day)) return;
  for (const par of String(process.env.ACM_NARRADOR || '').split(',').map((s) => s.trim()).filter(Boolean)) {
    const [pid, publico] = par.split(':');
    if (!(Number(pid) > 0) || !publico) continue;
    if (!run('INSERT OR IGNORE INTO narrador_pedidos (dia, par) VALUES (?, ?)', day, par).changes) continue;
    if (get("SELECT 1 FROM reels WHERE project_id = ? AND clip_id LIKE 'narrador-%' AND publico = ? AND substr(created_at, 1, 10) >= ?", Number(pid), publico, day)) continue;
    try { await pedirNarrado(Number(pid), publico); console.log(`narrador: pedido para ${par}`); } catch (e) { console.error(`narrador ${par}:`, e.message); }
  }
}
if (process.env.ACM_SCHEDULER !== 'off' && process.env.ACM_NARRADOR) { setInterval(narradorDelDia, 5 * 60e3); setTimeout(narradorDelDia, 60e3); }

// resumen diario a las 22:00 (hora local) por proyecto que no es de demostración; si el servidor arranca más tarde ese día, se manda al arrancar. Una vez por día (addAlert no repite).
async function resumenDelDia() {
  const now = localNow();
  if (now.slice(11, 16) < '22:00') return;
  for (const p of all('SELECT id FROM projects WHERE demo = 0')) {
    if (get("SELECT 1 FROM alerts WHERE project_id = ? AND kind = 'resumen_diario' AND substr(at, 1, 10) = ?", p.id, now.slice(0, 10))) continue;
    try { addAlert(db, 'resumen_diario', p.id, dailySummary(db, p.id, now), `${now}:00`); } catch (e) { console.error('resumen:', e.message); }
  }
  await avisos();
}
if (process.env.ACM_SCHEDULER !== 'off') { setInterval(resumenDelDia, 60e3); setTimeout(resumenDelDia, 30e3); }
// informe semanal: los lunes desde las 09:00 (hora local), por proyecto que no es de demostración, a Gero por Telegram con el link para
// reenviar al dirigente. Una vez por semana (si el servidor arranca más tarde el lunes, se manda al arrancar).
async function informeSemanal() {
  const now = localNow();
  if (new Date(now.slice(0, 10) + 'T12:00:00Z').getUTCDay() !== 1 || now.slice(11, 16) < '09:00') return;
  for (const p of all('SELECT id FROM projects WHERE demo = 0')) {
    if (get("SELECT 1 FROM alerts WHERE project_id = ? AND kind = 'informe_semanal' AND substr(at, 1, 10) = ?", p.id, now.slice(0, 10))) continue;
    try { addAlert(db, 'informe_semanal', p.id, weeklyReport(db, p.id, now, PUBLIC_URL + ensureReportLink(db, p.id)), `${now}:00`); } catch (e) { console.error('informe semanal:', e.message); }
  }
  await avisos();
}
if (process.env.ACM_SCHEDULER !== 'off') { setInterval(informeSemanal, 60e3); setTimeout(informeSemanal, 40e3); }
// cuentas vigiladas: cada 6 horas (la primera, a los 3 minutos de arrancar)
async function vigilar() {
  if (watching) return;
  watching = true;
  try { const r = await watchCycle(db, (a) => vault.open(a.creds)); if (r.errors.length) console.error('cuentas vigiladas:', r.errors.join(' | ')); if (r.alerts) await avisos(); }
  catch (e) { console.error('cuentas vigiladas:', mask(e.message)); } finally { watching = false; }
}
// comentarios: cada 10 minutos, solo si algún proyecto tiene una regla activa
async function comentarios() {
  if (inboxing || !get('SELECT 1 FROM autoreplies WHERE active = 1 LIMIT 1')) return;
  try { const r = await leerComentarios(); if (r.errors.length) console.error('comentarios:', r.errors.slice(0, 5).join(' | ')); }
  catch (e) { console.error('comentarios:', mask(e.message)); }
}
if (process.env.ACM_SCHEDULER !== 'off' && process.env.ACM_INBOX !== 'off') setInterval(comentarios, 10 * 60e3);
if (process.env.ACM_SCHEDULER !== 'off' && process.env.ACM_WATCH !== 'off') { setInterval(vigilar, 6 * 3600e3); setTimeout(vigilar, 180e3); }

// al arrancar completa vectores pendientes (la copia del banco lo hace enseguida para reproducir el orden de producción: primero este, después las importaciones)
setTimeout(fillVectors, Number(process.env.ACM_FILL_MS) || 5000);
const srv = app.listen(PORT, () => console.log(`ACM en http://localhost:${srv.address().port} (datos en ${DATA})`));
// Node corta por defecto los pedidos que duran más de 5 minutos: una subida de crudo grande con una conexión lenta tarda más (se cortaba sin quedar nada)
srv.requestTimeout = 3 * 3600e3;
