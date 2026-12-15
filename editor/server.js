// Orquestador del editor: recibe de ACM los crudos recién subidos y los lleva hasta ediciones entregadas.
import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirDb } from './db.js';
import { crearEstudio } from './estudio.js';
import { crearAcm } from './acm.js';
import { crearRunner } from './runner.js';
import { crearClaude } from './claude.js';
import { crearBancoFondos, crearCacheBusquedas } from './fondos.js';
import { llenarBancoMusica } from './musica.js';
import net from 'node:net';
import { crearCriterio } from './criterio.js';
import { narrar, buscarNoticias, crearRender } from './narrador.js';

// Arma la app con sus piezas; las funciones de criterio (momentos, recetas, revisión) se inyectan desde acá.
export function crearEditor({ token, db, estudio, acm, publicUrl, dir, dirFondos, hooks = {}, log, narrar } = {}) {
  const runner = crearRunner({ db, estudio, acm, publicUrl, dir, log, ...hooks });
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  const auth = (req, res, next) => {
    const want = Buffer.from(token || ''), given = Buffer.from((req.headers.authorization || '').replace(/^Bearer /, ''));
    if (!want.length || given.length !== want.length || !crypto.timingSafeEqual(want, given)) return res.status(401).json({ error: 'Sin token' });
    next();
  };
  app.get('/health', (req, res) => res.json({ ok: true }));
  app.post('/trabajos', auth, (req, res) => {
    const b = req.body || {};
    if (!Number(b.reel_id) || !Number(b.project_id) || !/^https?:\/\//.test(String(b.url || ''))) return res.status(400).json({ error: 'Faltan project_id, reel_id o url' });
    const id = runner.encolar({ project_id: Number(b.project_id), reel_id: Number(b.reel_id), url: b.url, duracion_s: Number(b.duracion_s) || null, aprendizajes_url: b.aprendizajes_url, rehacer_momentos: b.rehacer_momentos === true });
    res.status(202).json({ id });
  });
  // una persona rechazó una edición en ACM y pidió rehacerla con cambios
  app.post('/rehacer', auth, (req, res) => {
    const b = req.body || {};
    if (!String(b.edicion_id || '').trim() || !String(b.pedido || '').trim()) return res.status(400).json({ error: 'Faltan edicion_id o pedido' });
    if (b.url && !/^https?:\/\//.test(String(b.url))) return res.status(400).json({ error: 'La url del crudo no es válida' });
    // comentarios que la persona dejó en segundos exactos de esa versión (segundos del video que vio)
    const comentarios = (Array.isArray(b.comentarios) ? b.comentarios : []).slice(0, 30)
      .map((c) => ({ segundo: Number(c?.segundo), texto: String(c?.texto || '').trim().slice(0, 600) })).filter((c) => Number.isFinite(c.segundo) && c.segundo >= 0 && c.texto);
    const ok = runner.pedirRehacer({ edicion_id: String(b.edicion_id), pedido: String(b.pedido).slice(0, 2000), url: b.url ? String(b.url) : '', comentarios });
    if (!ok) return res.status(404).json({ error: 'No encuentro esa edición en el editor' });
    res.status(202).json({ ok: true });
  });
  // narrador (Isi te cuenta): investiga, escribe y arma un video; corre de a uno, en segundo plano
  const narrados = new Map(); let narrando = null;
  app.post('/narrar', auth, (req, res) => {
    const b = req.body || {};
    if (!narrar) return res.status(503).json({ error: 'El narrador no está configurado en el editor' });
    if (!(Number(b.project_id) > 0) || !String(b.publico || '').trim()) return res.status(400).json({ error: 'Faltan project_id o publico' });
    if (narrando) return res.status(409).json({ error: 'Ya hay un video del narrador en curso', id: narrando });
    const id = crypto.randomUUID();
    narrando = id; narrados.set(id, { estado: 'en_curso', desde: new Date().toISOString() });
    narrar({ projectId: Number(b.project_id), publico: String(b.publico) })
      .then((r) => narrados.set(id, { estado: 'listo', ...r }))
      .catch((e) => { console.error(`[narrador] falló: ${e.message}`); narrados.set(id, { estado: 'error', error: e.message }); })
      .finally(() => { narrando = null; });
    res.status(202).json({ id });
  });
  app.get('/narrar/:id', auth, (req, res) => { const t = narrados.get(req.params.id); return t ? res.json(t) : res.status(404).json({ error: 'No existe' }); });
  app.get('/trabajos/:id', auth, (req, res) => {
    const t = runner.trabajo(Number(req.params.id));
    if (!t) return res.status(404).json({ error: 'No existe' });
    const { transcripcion, ...resto } = t;
    res.json(resto);
  });
  // los videos terminados se sirven un rato para que ACM los baje (el nombre es un UUID: no se adivina; con root, que la carpeta
  // de datos esté adentro de una oculta como ~/.cache no la hace invisible)
  if (dir) app.get('/entregas/:f', (req, res) => {
    if (!/^[0-9a-f-]{36}\.(mp4|jpg)$/.test(req.params.f)) return res.status(404).end();
    res.sendFile(req.params.f, { root: path.resolve(dir) }, (e) => { if (e && !res.headersSent) res.status(404).end(); });
  });
  // los fondos de portada guardados (banco de fondos): el Estudio los baja de acá; nombre UUID, sin token como /entregas
  if (dirFondos) app.get('/fondos/:f', (req, res) => {
    if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(req.params.f)) return res.status(404).end();
    res.sendFile(req.params.f, { root: path.resolve(dirFondos) }, (e) => { if (e && !res.headersSent) res.status(404).end(); });
  });
  return { app, runner, db };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = path.resolve(process.env.EDITOR_DATA || './data');
  if (!process.env.EDITOR_TOKEN) { console.error('Falta EDITOR_TOKEN'); process.exit(1); }
  const db = abrirDb(path.join(data, 'editor.db')), publicUrl = process.env.EDITOR_PUBLIC_URL || '';
  const banco = crearBancoFondos({ db, dir: path.join(data, 'fondos'), publicUrl });
  const { app, runner } = crearEditor({
    token: process.env.EDITOR_TOKEN, db, dir: path.join(data, 'entregas'), dirFondos: path.join(data, 'fondos'),
    publicUrl,
    estudio: crearEstudio({ url: process.env.ESTUDIO_URL, empresa: process.env.ESTUDIO_EMPRESA, clave: process.env.ESTUDIO_CLAVE }),
    acm: crearAcm({ url: process.env.ACM_URL, token: process.env.EDITOR_TOKEN }),
    // Tarea 6: momentos y recetas con Claude (sin ANTHROPIC_API_KEY el trabajo termina en «error» con el motivo). Tarea 7: revisar
    narrar: ({ projectId, publico }) => narrar({ projectId, publico, acm: crearAcm({ url: process.env.ACM_URL, token: process.env.EDITOR_TOKEN }), estudio: crearEstudio({ url: process.env.ESTUDIO_URL, empresa: process.env.ESTUDIO_EMPRESA, clave: process.env.ESTUDIO_CLAVE }),
      claude: crearClaude(), render: crearRender(), buscar: () => buscarNoticias({ url: process.env.SEARXNG_URL }), dir: path.join(data, 'entregas'), publicUrl, log: console.log }),
    hooks: crearCriterio({ banco, cache: crearCacheBusquedas({ db }), claude: crearClaude(), estudio: crearEstudio({ url: process.env.ESTUDIO_URL, empresa: process.env.ESTUDIO_EMPRESA, clave: process.env.ESTUDIO_CLAVE }) }), // incluye ajustar (rehacer a pedido)
  });
  const srv = app.listen(Number(process.env.PORT || 4000), () => console.log(`Editor en http://localhost:${srv.address().port}`));
  runner.arrancar();
  // banco de música del Estudio (carpeta compartida, MUSICA_DIR): se completa desde Openverse al arrancar y una vez por día
  if (process.env.MUSICA_DIR) {
    net.setDefaultAutoSelectFamilyAttemptTimeout(2000); // Jamendo tarda en aceptar la conexión: 250 ms por IP no alcanza
    let llenando = false;
    const llenar = async () => {
      if (llenando) return; llenando = true;
      try { const r = await llenarBancoMusica({ dir: process.env.MUSICA_DIR, log: console.log }); console.log(`[musica] banco: ${JSON.stringify(r.por_clima)}, ${r.agregadas} nuevas${r.errores.length ? `, ${r.errores.length} fallaron (${r.errores.slice(0, 3).join(' | ')})` : ''}`); }
      catch (e) { console.error(`[musica] no se pudo completar el banco: ${e.message}`); }
      finally { llenando = false; }
    };
    setTimeout(llenar, 30000); setInterval(llenar, 24 * 3600e3);
  }
}
