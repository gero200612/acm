// Base del orquestador (node:sqlite). Un trabajo es un crudo; de cada crudo salen momentos, y de cada momento, ediciones (hasta 3 recetas).
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function abrirDb(file = ':memory:') {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS trabajos (
  id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL, reel_id INTEGER NOT NULL, url TEXT NOT NULL,
  duracion_s REAL, aprendizajes_url TEXT DEFAULT '', estado TEXT NOT NULL DEFAULT 'en_cola', detalle TEXT DEFAULT '',
  transcripcion TEXT, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS momentos (
  id INTEGER PRIMARY KEY, trabajo_id INTEGER NOT NULL REFERENCES trabajos(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL, clip_id TEXT NOT NULL, inicio_s REAL NOT NULL, fin_s REAL NOT NULL, datos TEXT DEFAULT '{}', estado TEXT NOT NULL DEFAULT 'elegido',
  UNIQUE (trabajo_id, idx));
CREATE TABLE IF NOT EXISTS ediciones (
  id INTEGER PRIMARY KEY, trabajo_id INTEGER NOT NULL REFERENCES trabajos(id) ON DELETE CASCADE,
  momento_id INTEGER NOT NULL REFERENCES momentos(id) ON DELETE CASCADE, idx INTEGER NOT NULL,
  uuid TEXT NOT NULL DEFAULT '', receta TEXT NOT NULL, estado TEXT NOT NULL DEFAULT 'pendiente', resultado TEXT, revision TEXT, error TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now')), UNIQUE (momento_id, idx));
`);
  if (!db.prepare('PRAGMA table_info(momentos)').all().some((c) => c.name === 'estado')) db.exec("ALTER TABLE momentos ADD COLUMN estado TEXT NOT NULL DEFAULT 'elegido'");
  if (!db.prepare('PRAGMA table_info(ediciones)').all().some((c) => c.name === 'uuid')) db.exec("ALTER TABLE ediciones ADD COLUMN uuid TEXT NOT NULL DEFAULT ''");
  if (!db.prepare('PRAGMA table_info(trabajos)').all().some((c) => c.name === 'visual')) db.exec('ALTER TABLE trabajos ADD COLUMN visual TEXT');
  if (!db.prepare('PRAGMA table_info(trabajos)').all().some((c) => c.name === 'rehacer_momentos')) db.exec('ALTER TABLE trabajos ADD COLUMN rehacer_momentos INTEGER NOT NULL DEFAULT 0');
  if (!db.prepare('PRAGMA table_info(trabajos)').all().some((c) => c.name === 'uso')) db.exec('ALTER TABLE trabajos ADD COLUMN uso TEXT');
  return db;
}

// primero los cortos (sin duración, al final); un trabajo que espera 2 h o más compite como corto, así los largos no se quedan sin turno
export const ESPERA_MAX_H = 2;
const ORDEN = `CASE WHEN created_at <= datetime('now', '-${ESPERA_MAX_H} hours') THEN 0 ELSE COALESCE(duracion_s, 1e12) END, id`;
export const TERMINALES = ['listo', 'sin_momentos', 'error'];
const J = (v) => (v === undefined || v === null ? null : JSON.stringify(v));
const P = (v) => (v ? JSON.parse(v) : null);

export function repo(db) {
  const get = (sql, ...p) => db.prepare(sql).get(...p);
  const all = (sql, ...p) => db.prepare(sql).all(...p);
  const run = (sql, ...p) => db.prepare(sql).run(...p);
  const trabajo = (t) => t && { ...t, transcripcion: P(t.transcripcion), visual: P(t.visual) };
  return {
    crearTrabajo({ project_id, reel_id, url, duracion_s, aprendizajes_url, rehacer_momentos }) {
      // un crudo con un trabajo en marcha no se duplica
      const vivo = get(`SELECT id FROM trabajos WHERE reel_id = ? AND estado NOT IN ('listo','sin_momentos','error')`, reel_id);
      if (vivo) return vivo.id;
      return Number(run('INSERT INTO trabajos (project_id, reel_id, url, duracion_s, aprendizajes_url, rehacer_momentos) VALUES (?, ?, ?, ?, ?, ?)',
        project_id, reel_id, url, duracion_s ?? null, aprendizajes_url || '', rehacer_momentos === true ? 1 : 0).lastInsertRowid);
    },
    trabajo: (id) => trabajo(get('SELECT * FROM trabajos WHERE id = ?', id)),
    siguiente: () => get(`SELECT id FROM trabajos WHERE estado NOT IN ('listo','sin_momentos','error') ORDER BY ${ORDEN} LIMIT 1`)?.id ?? null,
    pendientes: () => all(`SELECT id FROM trabajos WHERE estado NOT IN ('listo','sin_momentos','error') ORDER BY id`).map((r) => r.id),
    estado(id, estado, detalle = '') { run("UPDATE trabajos SET estado = ?, detalle = ?, updated_at = datetime('now') WHERE id = ?", estado, detalle, id); },
    guardarTranscripcion(id, t) { run('UPDATE trabajos SET transcripcion = ? WHERE id = ?', J(t), id); },
    // el registro visual (etapa «mirando») se guarda con el trabajo; un reenvío del mismo crudo reusa el último que salió bien
    // lo que costó la API en este trabajo (se suma si el trabajo se retoma)
    guardarUso(id, u) { run('UPDATE trabajos SET uso = ? WHERE id = ?', J(u), id); },
    usoGuardado: (id) => P(get('SELECT uso FROM trabajos WHERE id = ?', id)?.uso) || null,
    // el último trabajo del MISMO crudo (mismo proyecto, reel, video y duración) que ya tiene transcripción y momentos guardados: de ahí se reusa todo
    previoReusable(id) {
      const yo = get('SELECT project_id, reel_id, url, duracion_s FROM trabajos WHERE id = ?', id), sinFirma = (u) => String(u || '').split('?')[0];
      if (!yo) return null;
      const c = all('SELECT id, url, duracion_s FROM trabajos WHERE project_id = ? AND reel_id = ? AND id <> ? AND transcripcion IS NOT NULL AND EXISTS (SELECT 1 FROM momentos m WHERE m.trabajo_id = trabajos.id) ORDER BY id DESC', yo.project_id, yo.reel_id, id)
        .find((r) => sinFirma(r.url) === sinFirma(yo.url) && Math.abs((Number(r.duracion_s) || 0) - (Number(yo.duracion_s) || 0)) < 1);
      return c ? c.id : null;
    },
    guardarVisual(id, v) { run('UPDATE trabajos SET visual = ? WHERE id = ?', J(v), id); },
    // solo del MISMO video: ACM puede reusar el número de un crudo borrado, así que además del reel_id tienen que coincidir el link (sin la firma) y la duración
    visualPrevio: (reel_id, excluir) => {
      const yo = get('SELECT url, duracion_s FROM trabajos WHERE id = ?', excluir), sinFirma = (u) => String(u || '').split('?')[0];
      return all('SELECT visual, url, duracion_s FROM trabajos WHERE reel_id = ? AND id <> ? AND visual IS NOT NULL ORDER BY id DESC', reel_id, excluir)
        .filter((r) => !yo || (sinFirma(r.url) === sinFirma(yo.url) && Math.abs((Number(r.duracion_s) || 0) - (Number(yo.duracion_s) || 0)) < 1))
        .map((r) => P(r.visual)).find((v) => v && !v.fallo) || null;
    },
    // los momentos se guardan una sola vez: si el trabajo se retoma, se reusan (y con ellos el clip_id)
    momentos: (tid) => all('SELECT * FROM momentos WHERE trabajo_id = ? ORDER BY idx', tid).map((m) => ({ ...m, datos: P(m.datos) || {} })),
    guardarMomento(tid, idx, clip_id, inicio_s, fin_s, datos, estado = 'elegido') {
      return Number(run('INSERT INTO momentos (trabajo_id, idx, clip_id, inicio_s, fin_s, datos, estado) VALUES (?, ?, ?, ?, ?, ?, ?)', tid, idx, clip_id, inicio_s, fin_s, J(datos) || '{}', estado).lastInsertRowid);
    },
    ediciones: (tid) => all('SELECT * FROM ediciones WHERE trabajo_id = ? ORDER BY momento_id, idx', tid)
      .map((e) => ({ ...e, receta: P(e.receta), resultado: P(e.resultado), revision: P(e.revision) })),
    guardarEdicion(tid, momento_id, idx, receta) {
      return Number(run('INSERT INTO ediciones (trabajo_id, momento_id, idx, receta, uuid) VALUES (?, ?, ?, ?, ?)', tid, momento_id, idx, J(receta), crypto.randomUUID()).lastInsertRowid);
    },
    edicion(id, campos) {
      const k = Object.keys(campos);
      run(`UPDATE ediciones SET ${k.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, ...k.map((c) => (typeof campos[c] === 'object' && campos[c] !== null ? J(campos[c]) : campos[c])), id);
    },
  };
}
