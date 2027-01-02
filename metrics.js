// Métricas por publicación (orgánicas): se leen de cada red, se guardan una fila por lectura y se resumen en un puntaje
// con pesos por proyecto. Cada red tiene su lector aparte para corregirlo sin tocar a las otras si la API cambia.
// Los campos spend, impressions y target_reach los completa el lado de la pauta (Tareas 10 y 11); acá quedan en 0.
import { getTikTokToken, getGoogleToken, bases } from './connections.js';
import { mask } from './trace.js';
import { addAlert } from './alerts.js';

export const DEFAULT_WEIGHTS = { target_reach_per_usd: 0.5, impressions_per_usd: 0.2, completion: 0.2, engagement: 0.1 };
export const WEIGHT_KEYS = Object.keys(DEFAULT_WEIGHTS);

export function initMetrics(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS post_metrics (
  id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  views INTEGER, reach INTEGER, avg_watch_s REAL, completion REAL, likes INTEGER, comments INTEGER, shares INTEGER,
  spend REAL DEFAULT 0, impressions INTEGER DEFAULT 0, target_reach INTEGER DEFAULT 0, note TEXT DEFAULT '');
CREATE INDEX IF NOT EXISTS post_metrics_post ON post_metrics(post_id, id);`);
}

// --- HTTP ---
async function getJson(who, url, opt = {}) {
  let res;
  try { res = await fetch(url, { ...opt, signal: AbortSignal.timeout(30000) }); }
  catch (e) { throw new Error(e.name === 'TimeoutError' ? `${who} no respondió a tiempo.` : `No pudimos conectar con ${who}.`); }
  const text = await res.text();
  let body = {}; try { body = text ? JSON.parse(text) : {}; } catch { body = {}; }
  if (res.ok && !(body.error && body.error.code && body.error.code !== 'ok') && !(body.error && typeof body.error === 'string')) return body;
  const e = body.error;
  throw new Error(`${who} respondió: ${(typeof e === 'object' ? e?.message || e?.code : e) || `error ${res.status}`}`);
}
const num = (v) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const completionOf = (avg, duration) => (num(avg) !== null && Number(duration) > 0 ? Math.min(1, Math.round((avg / duration) * 1000) / 1000) : null);

// --- un lector por red; todos devuelven {views, reach, avg_watch_s, completion, likes, comments, shares} (null = la red no lo da) ---
const READERS = {
  // Graph API: /{media-id}/insights (views, reach, ig_reels_avg_watch_time en milisegundos, likes, comments, shares)
  async instagram(c, id, o) {
    const q = new URLSearchParams({ metric: 'views,reach,ig_reels_avg_watch_time,likes,comments,shares', access_token: c.pageAccessToken });
    const r = await getJson('Meta', `${bases().graph}/${encodeURIComponent(id)}/insights?${q}`);
    const m = Object.fromEntries((r.data || []).map((x) => [x.name, num(x.values?.[0]?.value ?? x.total_value?.value)]));
    const avg = m.ig_reels_avg_watch_time === null || m.ig_reels_avg_watch_time === undefined ? null : m.ig_reels_avg_watch_time / 1000;
    return { views: m.views ?? null, reach: m.reach ?? null, avg_watch_s: avg, completion: completionOf(avg, o.duration), likes: m.likes ?? null, comments: m.comments ?? null, shares: m.shares ?? null };
  },
  // Reels de Página: /{video-id}/video_insights (tiempo medio en ms) y los conteos sociales del propio video
  async facebook(c, id, o) {
    // de a una: si Meta da de baja una métrica, el pedido entero falla (pasó con post_impressions_unique, el alcance, el 15/06/2026)
    const m = {}; let falla = null;
    await Promise.all(['blue_reels_play_count', 'fb_reels_total_plays', 'post_video_avg_time_watched'].map(async (metric) => {
      try {
        const r = await getJson('Meta', `${bases().graph}/${encodeURIComponent(id)}/video_insights?${new URLSearchParams({ metric, access_token: c.pageAccessToken })}`);
        for (const x of r.data || []) if (x.name === metric) m[metric] = num(x.values?.[0]?.value);
      } catch (e) { falla ||= e; }
    }));
    // el total con repeticiones es el número que muestra Facebook; blue_reels_play_count no las cuenta (un reel: 14.221 contra 19.225)
    let views = m.fb_reels_total_plays ?? m.blue_reels_play_count ?? null;
    if (views === null) { // el contador del propio video
      try { views = num((await getJson('Meta', `${bases().graph}/${encodeURIComponent(id)}?${new URLSearchParams({ fields: 'views', access_token: c.pageAccessToken })}`)).views); } catch (e) { falla ||= e; }
    }
    if (views === null) throw falla || new Error('Meta no devolvió las vistas del reel.');
    const avg = m.post_video_avg_time_watched === null || m.post_video_avg_time_watched === undefined ? null : m.post_video_avg_time_watched / 1000;
    // los conteos sociales son un extra: si Meta rechaza uno, no se pierden las vistas ni los otros
    const campo = async (fields) => { try { return await getJson('Meta', `${bases().graph}/${encodeURIComponent(id)}?${new URLSearchParams({ fields, access_token: c.pageAccessToken })}`); } catch (e) { falla ||= e; return {}; } };
    const [l, k, s] = await Promise.all(['likes.summary(true).limit(0)', 'comments.summary(true).limit(0)', 'shares'].map(campo));
    return { views, reach: null, avg_watch_s: avg, completion: completionOf(avg, o.duration),
      likes: num(l.likes?.summary?.total_count), comments: num(k.comments?.summary?.total_count), shares: num(s.shares?.count),
      note: falla ? mask(`lectura parcial: ${falla.message}`, [c.pageAccessToken]).slice(0, 300) : '' };
  },
  // YouTube Data API (videos?part=statistics) y, para el tiempo de visualización, YouTube Analytics (si falla, se devuelve lo de Data con una nota)
  async youtube(c, id, o) {
    const token = await getGoogleToken(c);
    const h = { Authorization: `Bearer ${token}` };
    const d = await getJson('YouTube', `${bases().youtube}/youtube/v3/videos?part=statistics&id=${encodeURIComponent(id)}`, { headers: h });
    const st = d.items?.[0]?.statistics;
    if (!st) throw new Error('YouTube no encontró el video.');
    const out = { views: num(st.viewCount), reach: null, avg_watch_s: null, completion: null, likes: num(st.likeCount), comments: num(st.commentCount), shares: null };
    // Analytics pide un permiso aparte que hoy no se pide (R16): solo con ACM_YT_ANALYTICS=1
    if (process.env.ACM_YT_ANALYTICS === '1') try {
      const day = (t) => new Date(t).toISOString().slice(0, 10);
      const q = new URLSearchParams({ ids: 'channel==MINE', metrics: 'views,averageViewDuration,averageViewPercentage,shares', filters: `video==${id}`, startDate: day(Date.now() - 30 * 864e5), endDate: day(Date.now()) });
      const a = await getJson('YouTube Analytics', `${bases().youtubeAnalytics}/v2/reports?${q}`, { headers: h });
      const row = a.rows?.[0];
      if (row) {
        const col = Object.fromEntries((a.columnHeaders || []).map((x, i) => [x.name, num(row[i])]));
        out.avg_watch_s = col.averageViewDuration ?? null;
        out.completion = col.averageViewPercentage !== null && col.averageViewPercentage !== undefined ? Math.min(1, col.averageViewPercentage / 100) : completionOf(out.avg_watch_s, o.duration);
        out.shares = col.shares ?? null;
      }
    } catch (e) { out.note = mask(`sin Analytics: ${e.message}`, [token]); }
    return out;
  },
  // TikTok: POST /v2/video/query/ (view, like, comment, share; la API no da alcance ni tiempo de visualización)
  async tiktok(c, id, o) {
    const token = await getTikTokToken(c, o.save);
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8' };
    // lo que se guarda al publicar es el publish_id: se cambia por el ID del video una sola vez y se recuerda
    let videoId = o.videoId;
    if (!videoId) {
      const st = await getJson('TikTok', `${bases().tiktok}/v2/post/publish/status/fetch/`, { method: 'POST', headers, body: JSON.stringify({ publish_id: id }) });
      videoId = [].concat(st.data?.publicaly_available_post_id || [])[0];
      if (!videoId) throw new Error('TikTok todavía no dio el ID del video (puede estar procesándose o en privado).');
      videoId = String(videoId);
      o.onVideoId?.(videoId);
    }
    const r = await getJson('TikTok', `${bases().tiktok}/v2/video/query/?fields=id,view_count,like_count,comment_count,share_count`, {
      method: 'POST', headers, body: JSON.stringify({ filters: { video_ids: [videoId] } }),
    });
    const v = r.data?.videos?.[0];
    if (!v) throw new Error('TikTok no devolvió el video (puede que todavía se esté procesando).');
    return { views: num(v.view_count), reach: null, avg_watch_s: null, completion: null, likes: num(v.like_count), comments: num(v.comment_count), shares: num(v.share_count) };
  },
};

// opts: { duration (segundos del video, para la finalización), save (guarda credenciales renovadas) }
export async function readMetrics(network, creds, externalId, opts = {}) {
  const fn = READERS[network];
  if (!fn) throw new Error('Red desconocida.');
  if (!externalId) throw new Error('La publicación no tiene ID en la red.');
  try { return await fn(creds, String(externalId), opts); }
  catch (e) {
    throw new Error(mask(e.message || 'Algo falló.', Object.values(creds).filter((v) => typeof v === 'string')));
  }
}

// --- puntaje ---
export function weightsOf(text) {
  let v = text; if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = null; } }
  const out = { ...DEFAULT_WEIGHTS };
  if (v && typeof v === 'object') for (const k of WEIGHT_KEYS) if (Number.isFinite(Number(v[k])) && Number(v[k]) >= 0 && v[k] !== '' && v[k] !== null) out[k] = Number(v[k]);
  return out;
}
const sat = (x, ref) => (x > 0 ? x / (x + ref) : 0); // 0 a 1, siempre creciente
// metrics: {views, likes, comments, shares, completion, spend, impressions, target_reach}. Resultado entre 0 y 1.
// Con gasto suman las 4 partes; sin gasto, solo la parte orgánica (finalización y interacción) normalizada por sus pesos.
export function score(metrics, weights = DEFAULT_WEIGHTS) {
  const w = weightsOf(weights), m = metrics || {};
  const spend = Number(m.spend) || 0, views = Number(m.views) || 0;
  const engagement = views > 0 ? ((Number(m.likes) || 0) + (Number(m.comments) || 0) + (Number(m.shares) || 0)) / views : 0;
  const parts = [[w.completion, Math.min(1, Number(m.completion) || 0)], [w.engagement, sat(engagement, 0.05)]];
  if (spend > 0) parts.push([w.target_reach_per_usd, sat((Number(m.target_reach) || 0) / spend, 10)], [w.impressions_per_usd, sat((Number(m.impressions) || 0) / spend, 50)]);
  const total = parts.reduce((a, [x]) => a + x, 0);
  if (total <= 0) return 0;
  return Math.round((parts.reduce((a, [x, n]) => a + x * n, 0) / total) * 10000) / 10000;
}

// --- lectura periódica ---
// Publicaciones desde `since` (el servidor pasa 7 días atrás) en proyectos que no son de demostración. Un error en una no frena a las demás:
// queda una fila con la nota (sin secretos). Devuelve {read, failed}.
// `since` es obligatorio y va en el mismo formato en que se guarda posts.published_at: hora local 'YYYY-MM-DD HH:MM'
// viejas: suma las anteriores a `since` que no se leyeron en las últimas 20 h (una vez por día), para que el total de vistas no quede congelado.
// rapida: la lectura de cada pocos minutos, solo para mostrar números frescos. Deja UNA fila por publicación (note 'rapida') que se pisa en cada
// vuelta y que la lectura completa borra: el historial que usa la pauta para ver si un video se frenó sigue teniendo una fila cada 6 h.
// Si una red falla en la rápida no anota ni avisa nada (queda el último número bueno); de eso se ocupa la completa.
export async function readDue(db, vault, { since, viejas = false, rapida = false } = {}) {
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(since || '')) throw new Error("readDue pide 'since' en hora local 'YYYY-MM-DD HH:MM'");
  const cutoff = since;
  const posts = db.prepare(`SELECT po.id, po.project_id, po.external_id, po.account_id, a.network, a.creds, po.network_video_id, r.duration FROM posts po
    JOIN accounts a ON a.id = po.account_id JOIN projects p ON p.id = po.project_id JOIN reels r ON r.id = po.reel_id
    WHERE po.status = 'publicado' AND po.external_id != '' AND p.demo = 0 AND (po.published_at >= ?
      OR (? = 1 AND NOT EXISTS (SELECT 1 FROM post_metrics m WHERE m.post_id = po.id AND m.note NOT IN ('pauta', 'manual', 'rapida') AND m.at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-20 hours')))) ORDER BY po.id`).all(cutoff, viejas ? 1 : 0);
  const ins = db.prepare('INSERT INTO post_metrics (post_id, views, reach, avg_watch_s, completion, likes, comments, shares, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const borrarRapida = db.prepare("DELETE FROM post_metrics WHERE post_id = ? AND note = 'rapida'");
  let read = 0, failed = 0;
  const porRed = new Map(); // red -> { ok, mal, proyectos }
  for (const po of posts) {
    const rr = porRed.get(po.network) || porRed.set(po.network, { ok: 0, mal: 0, proyectos: new Set(), msg: '' }).get(po.network);
    try {
      const creds = vault.open(po.creds);
      const save = (fresh) => db.prepare('UPDATE accounts SET creds = ? WHERE id = ?').run(vault.seal({ ...vault.open(db.prepare('SELECT creds FROM accounts WHERE id = ?').get(po.account_id).creds), ...fresh }), po.account_id);
      const m = await readMetrics(po.network, creds, po.external_id, { duration: po.duration, save, videoId: po.network_video_id || '', onVideoId: (v) => db.prepare('UPDATE posts SET network_video_id = ? WHERE id = ?').run(v, po.id) });
      if (rapida && m.views === null && m.reach === null) continue;
      borrarRapida.run(po.id);
      ins.run(po.id, m.views, m.reach, m.avg_watch_s, m.completion, m.likes, m.comments, m.shares, rapida ? 'rapida' : m.note || '');
      read++; rr.ok++;
    } catch (e) {
      if (rapida) { failed++; continue; }
      rr.mal++; rr.proyectos.add(po.project_id); rr.msg = mask(e.message, []).slice(0, 150);
      ins.run(po.id, null, null, null, null, null, null, null, mask(e.message, []).slice(0, 300));
      failed++;
    }
  }
  // si falló la lectura de todas las publicaciones de una red, algo anda mal con la red o la cuenta: aviso
  for (const [red, rr] of porRed) if (rr.mal && !rr.ok) for (const pid of rr.proyectos) {
    try { addAlert(db, 'falla', pid, `No se pudieron leer las métricas de ${red} (${rr.mal} publicaciones): ${rr.msg}`); } catch {}
  }
  return { read, failed };
}

// La última medición que trajo números: una lectura fallida guarda una fila vacía y no tiene que dejar la publicación en 0.
export const ULTIMA_MEDICION = (post = 'p.id') => `(SELECT max(id) FROM post_metrics WHERE post_id = ${post} AND (views IS NOT NULL OR reach IS NOT NULL))`;

// Vistas de todo lo publicado en el proyecto, desde el principio y de todas sus cuentas, incluidas las del narrador (Isi).
// sin_medir: publicaciones que todavía no tienen ninguna lectura buena.
export function totalViews(db, projectId, { aisladas = false } = {}) {
  const redes = db.prepare(`SELECT a.network, count(*) AS posts, sum(COALESCE(m.views, m.reach, 0)) AS views, sum(m.id IS NULL) AS sin_medir
    FROM posts p JOIN accounts a ON a.id = p.account_id LEFT JOIN post_metrics m ON m.id = ${ULTIMA_MEDICION()}
    WHERE p.project_id = ? AND p.status = 'publicado' ${aisladas ? '' : 'AND a.aislada = 0'} GROUP BY a.network ORDER BY views DESC`).all(projectId);
  // por qué falta medir una red (lo que contestó en la última lectura fallida); solo para quien ve todas las cuentas
  if (aisladas) for (const x of redes) if (x.sin_medir) x.error = db.prepare(`SELECT m.note FROM post_metrics m JOIN posts p ON p.id = m.post_id JOIN accounts a ON a.id = p.account_id
    WHERE p.project_id = ? AND a.network = ? AND m.views IS NULL AND m.reach IS NULL AND m.note NOT IN ('', 'pauta', 'manual') ORDER BY m.id DESC LIMIT 1`).get(projectId, x.network)?.note || '';
  const suma = (k) => redes.reduce((n, x) => n + x[k], 0);
  return { views: suma('views'), posts: suma('posts'), sin_medir: suma('sin_medir'), redes };
}
