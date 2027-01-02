// Ciclo de marketing: corre cada 6 h para los frenos (fecha máxima, plata agotada, redes apagadas o rechazos), pero los cambios de pauta
// (cortar, repartir, lanzar, subir o bajar) se hacen recién cada CHANGE_EVERY_HOURS, para que haya tiempo de ver cómo rinde cada anuncio.
// Los límites de plata los pone el código (budget.js: guardSpend); acá nada gasta sin pasar por ahí.
import { score, weightsOf } from './metrics.js';
import { addAlert } from './alerts.js';
import { AD_NETWORKS, AdRejected, AdSkip, adNetworkOf } from './ads-iface.js';
import { dailyCap, splitNetworks, canJudge, guardSpend } from './budget.js';

export const MIN_ORGANIC_HOURS = 24;   // un reel se promociona recién con 24 h de vida orgánica
export const MIN_DAILY_USD = 1;        // menos que esto no vale la pena lanzarlo
export const MAX_ACTIVE_PER_NETWORK = 2;
export const UNTARGETED_REACH_WEIGHT = 0.5; // sin alcance dentro del público: el alcance total cuenta a la mitad
export const CUT_MARGIN = 0.85;       // se corta solo si rinde menos del 85 % del promedio (evita idas y vueltas)
export const CHANGE_EVERY_HOURS = 36;  // Gero 14/12: un cambio de pauta cada día y medio, para tener tiempo de analizar
export const ORPHAN_MINUTES = 10;     // una fila 'pendiente' más vieja que esto quedó de un lanzamiento cortado a la mitad

export function initMarketing(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS promotions (
  id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL, post_id INTEGER NOT NULL, network TEXT NOT NULL, ad_id TEXT NOT NULL,
  daily_usd REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'activa', started_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  spend REAL DEFAULT 0, impressions INTEGER DEFAULT 0, reach INTEGER DEFAULT 0, target_reach INTEGER DEFAULT 0, spend_day TEXT DEFAULT '', spend_day_start REAL DEFAULT 0);
CREATE INDEX IF NOT EXISTS promotions_project ON promotions(project_id, status);
CREATE TABLE IF NOT EXISTS decisions (
  id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL, at TEXT NOT NULL, kind TEXT NOT NULL, target TEXT DEFAULT '', data TEXT DEFAULT '{}', reason TEXT DEFAULT '');
CREATE INDEX IF NOT EXISTS decisions_project ON decisions(project_id, id);`);
}

const pad = (n) => String(n).padStart(2, '0');
export const localStamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
const minutes = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +s.slice(11, 13) || 0, +s.slice(14, 16) || 0) / 6e4;
const hoursBetween = (from, to) => (minutes(to) - minutes(from)) / 60;
const round2 = (x) => Math.round(x * 100) / 100;

// un aviso que no se pudo anotar (base trabada, disco lleno) nunca corta el ciclo: lo que sigue puede ser una pausa
function safeAlert(db, kind, projectId, text, at, key) {
  try { return addAlert(db, kind, projectId, text, at, key); } catch (e) { console.error(`aviso ${kind}:`, e.message); return null; }
}

// Proyectos que recorre el ciclo de 6 h: los que pautan (no demo, con presupuesto) y TODOS los que tienen anuncios activos o a medio lanzar,
// aunque hayan pasado a demo o se hayan quedado sin presupuesto: esos anuncios siguen gastando y hay que poder frenarlos.
export function projectsToCycle(db) {
  return db.prepare(`SELECT p.id FROM projects p LEFT JOIN pauta pa ON pa.project_id = p.id
    WHERE (p.demo = 0 AND pa.budget > 0) OR EXISTS (SELECT 1 FROM promotions pr WHERE pr.project_id = p.id AND pr.status IN ('activa', 'pendiente')) ORDER BY p.id`).all().map((r) => r.id);
}

const running = new Set(); // un solo ciclo por proyecto a la vez: dos ciclos pisándose podrían pasar el total

// deps: { db, adapters: {meta, youtube, tiktok}, now?: () => 'YYYY-MM-DD HH:MM' (hora local) }
export async function marketingCycle(projectId, deps = {}) {
  const nowStr = (deps.now ? deps.now() : localStamp()).slice(0, 16);
  if (running.has(projectId)) return { skipped: 'ya hay un ciclo corriendo' };
  running.add(projectId);
  try { return await cycle(deps.db, projectId, deps.adapters || {}, nowStr, nowStr.slice(0, 10), deps.changeEveryHours ?? CHANGE_EVERY_HOURS); }
  finally { running.delete(projectId); }
}

async function cycle(db, projectId, adapters, nowStr, today, every = CHANGE_EVERY_HOURS) {
  const p = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId);
  if (!p) return { skipped: 'no existe el proyecto' };
  const pa = db.prepare('SELECT * FROM pauta WHERE project_id = ?').get(projectId) || {};
  const budget = Number(pa.budget) || 0;
  const decide = (kind, target, data, reason) => db.prepare('INSERT INTO decisions (project_id, at, kind, target, data, reason) VALUES (?, ?, ?, ?, ?, ?)')
    .run(projectId, nowStr, kind, String(target ?? ''), JSON.stringify(data || {}), reason);
  const promos = () => db.prepare("SELECT * FROM promotions WHERE project_id = ? AND status = 'activa' ORDER BY id").all(projectId);
  const setPromo = (id, fields) => { const ks = Object.keys(fields); db.prepare(`UPDATE promotions SET ${ks.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...ks.map((k) => fields[k]), nowStr, id); };
  const out = { promoted: 0, raised: 0, lowered: 0, cut: 0, paused: 0 };

  // 0) huérfanas: una fila 'pendiente' vieja es un lanzamiento que se cortó (caída del servidor) entre la llamada a la red y el registro.
  // El anuncio puede estar corriendo sin control: se avisa con la red y el post (el nombre en la red lleva la fila) y la fila queda 'huerfana'.
  for (const r of db.prepare("SELECT * FROM promotions WHERE project_id = ? AND status = 'pendiente' ORDER BY id").all(projectId)) {
    if (minutes(nowStr) - minutes(r.started_at) < ORPHAN_MINUTES) continue;
    db.prepare("UPDATE promotions SET status = 'huerfana', updated_at = ? WHERE id = ?").run(nowStr, r.id);
    decide('error', `post ${r.post_id}`, { network: r.network, row: r.id }, `El lanzamiento del post ${r.post_id} en ${r.network} quedó a medio registrar (fila ${r.id}).`);
    safeAlert(db, 'anuncio_sin_registro', projectId, `Un anuncio de ${r.network} para el post ${r.post_id} quedó a medio lanzar y ACM no lo controla: buscalo en la red como «ACM · post ${r.post_id} · fila ${r.id}» y pausalo a mano si está corriendo.`, `${nowStr}:00`, `anuncio_sin_registro:${r.post_id}`);
  }

  const activos = db.prepare("SELECT count(*) n FROM promotions WHERE project_id = ? AND status = 'activa'").get(projectId).n;
  // palancas de corte: un proyecto que pasó a demostración o se quedó sin presupuesto se trata como pauta terminada
  const stop = p.demo ? 'El proyecto pasó a demostración: se pausa toda la pauta.' : budget <= 0 ? 'La pauta se quedó sin presupuesto: se pausa todo.' : '';
  if (stop && !activos) return { skipped: p.demo ? 'proyecto de demostración' : 'sin presupuesto' };
  if (!AD_NETWORKS.some((n) => adapters[n])) {
    // sin ninguna red conectada no se puede pausar ni controlar nada: si hay anuncios activos, hay que avisar
    if (activos) safeAlert(db, 'pausa_imposible', projectId, `Hay ${activos} ${activos === 1 ? 'anuncio activo' : 'anuncios activos'} pero no se pudo conectar con ninguna red de pauta (credenciales faltantes o inválidas): ACM no puede pausarlos ni controlar el gasto. Revisalos a mano.`, `${nowStr}:00`);
    return { skipped: 'sin adaptadores' };
  }

  const pausePromo = async (pr, kind, reason, status) => {
    // sin adaptador (credenciales borradas, red sin acceso) el anuncio sigue gastando: NO se marca pausado, queda activo y se avisa
    try { if (!adapters[pr.network]) throw new Error('no hay credenciales para hablar con la red'); await adapters[pr.network].pause(pr.ad_id); }
    catch (e) {
      decide('error', pr.ad_id, { network: pr.network }, `No se pudo pausar en ${pr.network}: ${e.message}`.slice(0, 300));
      safeAlert(db, 'pausa_imposible', projectId, `No se pudo pausar un anuncio de ${pr.network} (${pr.ad_id}); pausalo a mano.`, `${nowStr}:00`, `pausa_imposible:${pr.ad_id}`);
      return false;
    }
    setPromo(pr.id, { status, daily_usd: 0 });
    decide(kind, pr.ad_id, { network: pr.network, post_id: pr.post_id, spend: pr.spend }, reason);
    return true;
  };
  if (stop) {
    for (const pr of promos()) if (await pausePromo(pr, 'pausa_total', stop, 'pausada')) out.paused++;
    if (out.paused) safeAlert(db, 'pauta_terminada', projectId, stop, `${nowStr}:00`);
    return out;
  }

  const startDay = (pa.start_date || '').slice(0, 10);
  if (startDay && today < startDay) {
    const ya = db.prepare("SELECT 1 FROM decisions WHERE project_id = ? AND kind = 'espera' AND substr(at, 1, 10) = ?").get(projectId, today);
    if (!ya) decide('espera', 'pauta', { start: startDay }, `La pauta empieza el ${startDay}: todavía no se promociona nada.`);
    return { skipped: 'antes del inicio de la pauta' };
  }

  let rawEnabled; try { rawEnabled = typeof p.ads_networks === 'string' ? JSON.parse(p.ads_networks) : p.ads_networks; } catch { rawEnabled = null; }
  // una red bloqueada (rechazó un anuncio) se trata como apagada hasta que Gero la reactive
  let blocked; try { blocked = typeof p.ads_blocked === 'string' ? JSON.parse(p.ads_blocked || '{}') : p.ads_blocked; } catch { blocked = null; }
  blocked = blocked && typeof blocked === 'object' ? blocked : {};
  // un adaptador "solo pausa" (cuenta que no está en dólares, datos incompletos) nunca promociona: la red cuenta como apagada y lo activo se pausa
  const on = (n) => !!rawEnabled?.[n] && !blocked[n] && !adapters[n]?.pauseOnly;
  const netsOn = () => ({ meta: on('meta'), youtube: on('youtube'), tiktok: on('tiktok') });
  let enabled = netsOn();
  // la red rechazó un anuncio (al crearlo o después, en su revisión): queda bloqueada en el proyecto, con una decisión y un aviso por red
  const blockNet = (net, postId, reason) => {
    if (blocked[net]) return;
    blocked[net] = { at: nowStr, post_id: postId, reason: String(reason).slice(0, 200) };
    db.prepare('UPDATE projects SET ads_blocked = ? WHERE id = ?').run(JSON.stringify(blocked), projectId);
    decide('bloqueo', net, { network: net }, `La red ${net} quedó bloqueada en el proyecto hasta que se reactive.`);
    safeAlert(db, 'red_bloqueada', projectId, `${net} rechazó un anuncio (post ${postId}): ${reason}. La red quedó bloqueada: no se le reparte plata hasta que la reactives en Pauta.`.slice(0, 300), `${nowStr}:00`, `red_bloqueada:${net}`);
  };
  const weights = weightsOf(p.score_weights);
  const to = [pa.end_date, p.propaganda_until].filter(Boolean).map((d) => d.slice(0, 10)).sort()[0] || '';
  const from = (pa.start_date || '').slice(0, 10) || today;

  // 1) leer lo gastado de cada anuncio activo (acumulado) y llevar la cuenta del día; de paso, si la red lo desaprobó después de crearlo
  const rejectedNow = [];
  for (const pr of promos()) {
    const ad = adapters[pr.network];
    if (!ad) continue;
    try {
      const i = await ad.insights(pr.ad_id);
      const spend = Math.max(Number(pr.spend) || 0, Number(i.spend) || 0);
      const reach = Number(i.reach) || 0;
      const f = { spend, impressions: Number(i.impressions) || 0, reach, target_reach: i.target_reach == null ? Math.round(reach * UNTARGETED_REACH_WEIGHT) : Number(i.target_reach) || 0 };
      if (pr.spend_day !== today) { f.spend_day = today; f.spend_day_start = Number(pr.spend) || 0; }
      setPromo(pr.id, f);
      const last = db.prepare("SELECT * FROM post_metrics WHERE post_id = ? AND views IS NOT NULL AND note != 'pauta' ORDER BY id DESC LIMIT 1").get(pr.post_id) || {};
      db.prepare('INSERT INTO post_metrics (post_id, views, reach, avg_watch_s, completion, likes, comments, shares, spend, impressions, target_reach, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(pr.post_id, last.views ?? null, last.reach ?? null, last.avg_watch_s ?? null, last.completion ?? null, last.likes ?? null, last.comments ?? null, last.shares ?? null, spend, f.impressions, f.target_reach, 'pauta');
      if (i.rejected) rejectedNow.push({ pr: { ...pr, ...f }, reason: String(i.rejected) });
      else if (i.status_error) decide('error', pr.ad_id, { network: pr.network }, `No se pudo leer el estado de revisión en ${pr.network}: ${i.status_error}`.slice(0, 300));
    } catch (e) { decide('error', pr.ad_id, { network: pr.network }, `No se pudo leer lo gastado en ${pr.network}: ${e.message}`.slice(0, 300)); }
  }
  // rechazo después de crear: mismo camino que AdRejected al lanzar (decisión 'rechazo', se pausa, la red queda bloqueada, aviso red_bloqueada)
  for (const { pr, reason } of rejectedNow) {
    decide('rechazo', `post ${pr.post_id}`, { network: pr.network, ad_id: pr.ad_id }, `${pr.network} rechazó el anuncio del post ${pr.post_id} en su revisión: ${reason}`.slice(0, 300));
    if (await pausePromo(pr, 'pausa', `${pr.network} rechazó el anuncio: se pausa.`, 'pausada')) out.paused++;
    blockNet(pr.network, pr.post_id, reason);
  }
  if (rejectedNow.length) enabled = netsOn();
  const all = db.prepare('SELECT * FROM promotions WHERE project_id = ?').all(projectId);
  const spent = all.reduce((a, r) => a + (Number(r.spend) || 0), 0);
  const spentToday = all.reduce((a, r) => a + (r.spend_day === today ? Math.max(0, (Number(r.spend) || 0) - (Number(r.spend_day_start) || 0)) : 0), 0);
  const remaining = Math.max(0, budget - spent);

  // 2) tope duro: pasada la fecha máxima o sin plata, se pausa todo en este mismo ciclo
  const expired = !!to && today > to;
  if (expired || remaining <= 0.005) {
    const why = expired ? `Pasó la fecha máxima de propaganda (${to}): se pausa toda la pauta.` : 'Se terminó la pauta total: se pausa todo.';
    let n = 0;
    for (const pr of promos()) if (await pausePromo(pr, 'pausa_total', why, 'pausada')) n++;
    out.paused += n;
    if (n) safeAlert(db, 'pauta_terminada', projectId, why, `${nowStr}:00`);
    return out;
  }

  // 3) redes apagadas (o bloqueadas, o solo de pausa): no se usan y lo activo se pausa. Va antes de mirar la fecha de fin: sin fin igual se pausa
  for (const pr of promos()) if (!enabled[pr.network]) if (await pausePromo(pr, 'pausa', blocked[pr.network] ? `La red ${pr.network} está bloqueada en el proyecto.` : `La red ${pr.network} está apagada en el proyecto.`, 'pausada')) out.paused++;
  if (!to) return { ...out, skipped: 'sin fecha de fin de la pauta' };

  // los cambios esperan un día y medio desde el último reparto (la decisión 'reparto' se anota cada vez que se cambia la pauta)
  const lastChange = db.prepare("SELECT at FROM decisions WHERE project_id = ? AND kind = 'reparto' ORDER BY id DESC LIMIT 1").get(projectId)?.at;
  if (every > 0 && lastChange && hoursBetween(String(lastChange).slice(0, 16), nowStr) < every) return { ...out, skipped: 'esperando para analizar' };

  // 4) corte: con gasto o tiempo suficientes, se corta lo que rinde bajo el promedio o viene cayendo en 3 lecturas
  const metricsOf = (postId, pr) => {
    const organic = db.prepare("SELECT * FROM post_metrics WHERE post_id = ? AND views IS NOT NULL AND note != 'pauta' ORDER BY id DESC LIMIT 1").get(postId) || {};
    return { ...organic, spend: pr ? pr.spend : 0, impressions: pr ? pr.impressions : 0, target_reach: pr ? pr.target_reach : 0 };
  };
  const scoreOf = (pr) => score(metricsOf(pr.post_id, pr), weights);
  const falling = (pr) => {
    const rows = db.prepare("SELECT * FROM post_metrics WHERE post_id = ? AND views IS NOT NULL AND note NOT IN ('pauta', 'rapida') ORDER BY id DESC LIMIT 3").all(pr.post_id).reverse();
    if (rows.length < 3) return false;
    const s = rows.map((r) => score({ ...r, spend: pr.spend, impressions: pr.impressions, target_reach: pr.target_reach }, weights));
    return s[0] > s[1] && s[1] > s[2];
  };
  let active = promos().filter((r) => enabled[r.network]);
  if (active.length) {
    const scores = new Map(active.map((r) => [r.id, scoreOf(r)]));
    const avg = [...scores.values()].reduce((a, x) => a + x, 0) / scores.size;
    for (const pr of active) {
      if (!canJudge({ spend: pr.spend, promotedHours: hoursBetween(pr.started_at, nowStr) })) continue;
      const s = scores.get(pr.id), low = active.length > 1 && s < CUT_MARGIN * avg - 1e-9;
      if (low || falling(pr)) {
        const reason = low ? `Se corta: puntaje ${s} bajo el promedio ${round2(avg)} (corte a ${CUT_MARGIN * 100} %) con USD ${round2(pr.spend)} gastados.` : 'Se corta: el puntaje cayó en las últimas 3 lecturas.';
        if (await pausePromo(pr, 'corte', reason, 'cortada')) out.cut++;
      }
    }
    active = promos().filter((r) => enabled[r.network]);
  }

  // 5) tope de hoy y reparto entre redes
  const cap = dailyCap({ budget, spent, from, to, today, spentToday });
  const state = (excludeId) => ({ remainingTotal: remaining, cap, baseCap: cap, spentToday, committedOthers: round2(promos().filter((r) => r.id !== excludeId).reduce((a, r) => a + r.daily_usd, 0)) });
  const usable = Object.fromEntries(AD_NETWORKS.map((n) => [n, !!(enabled[n] && adapters[n])]));
  const perf = {};
  for (const n of AD_NETWORKS) { const rs = active.filter((r) => r.network === n); if (rs.length) perf[n] = rs.reduce((a, r) => a + scoreOf(r), 0) / rs.length; }
  const dsum = active.reduce((a, r) => a + r.daily_usd, 0), prev = {};
  for (const n of AD_NETWORKS) prev[n] = dsum > 0 ? (active.filter((r) => r.network === n).reduce((a, r) => a + r.daily_usd, 0) / dsum) * 100 : 0;
  const split = splitNetworks({ enabled: usable, perf, prev: dsum > 0 ? prev : null });
  decide('reparto', 'redes', { split, cap, spent: round2(spent), remaining: round2(remaining), spentToday: round2(spentToday) },
    `Reparto de hoy entre redes: ${AD_NETWORKS.filter((n) => usable[n]).map((n) => `${n} ${split[n]} %`).join(', ')} (tope diario USD ${cap}).`);

  // candidatos: publicados hace 24 h o más, con ID en la red, nunca promocionados ni rechazados, de una red habilitada y con adaptador
  // una fila 'huerfana' ya se avisó: no bloquea el post para siempre
  const ever = new Set(all.filter((r) => r.status !== 'huerfana').map((r) => r.post_id));
  const rejected = new Set(db.prepare("SELECT target FROM decisions WHERE project_id = ? AND kind = 'rechazo'").all(projectId).map((r) => r.target));
  // lo publicado en una cuenta de prueba aislada nunca se promociona (las bases viejas y las de prueba pueden no tener la columna)
  const conAislada = db.prepare('PRAGMA table_info(accounts)').all().some((c) => c.name === 'aislada');
  const cands = db.prepare(`SELECT po.id, po.external_id, po.network_video_id, po.published_at, a.network, a.id AS account_id FROM posts po JOIN accounts a ON a.id = po.account_id
    WHERE po.project_id = ? AND po.status = 'publicado' AND po.external_id != '' ${conAislada ? 'AND a.aislada = 0' : ''} ORDER BY po.id`).all(projectId)
    .map((c) => ({ ...c, net: adNetworkOf(c.network) }))
    // TikTok necesita el ID del video (el external_id es el publish_id): sin él no ocupa lugar y se sigue con el próximo
    .filter((c) => c.network !== 'tiktok' || c.network_video_id)
    .filter((c) => c.net && usable[c.net] && !ever.has(c.id) && !rejected.has(`post ${c.id}`) && c.published_at && hoursBetween(c.published_at, nowStr) >= MIN_ORGANIC_HOURS)
    .map((c) => ({ ...c, s: score(metricsOf(c.id, null), weights) })).sort((a, b) => b.s - a.s || a.id - b.id);

  // 6) objetivo diario por anuncio: la parte de cada red repartida entre sus anuncios (los activos y los nuevos que entran)
  const targets = new Map(), launch = [];
  for (const n of AD_NETWORKS) {
    if (!usable[n]) continue;
    const rs = active.filter((r) => r.network === n);
    const fresh = cands.filter((c) => c.net === n).slice(0, Math.max(0, MAX_ACTIVE_PER_NETWORK - rs.length));
    const each = Math.floor((((cap * split[n]) / 100) / ((rs.length + fresh.length) || 1)) * 100) / 100;
    for (const r of rs) targets.set(r.id, each);
    for (const c of fresh) launch.push({ ...c, each });
  }
  // primero se baja lo que sobra, después se sube y se lanza (así el total comprometido nunca pasa el tope)
  for (const pr of active) {
    const want = targets.get(pr.id) ?? 0;
    if (want >= pr.daily_usd - 0.005) continue;
    try { await adapters[pr.network].setBudget(pr.ad_id, want); } catch (e) {
      decide('error', pr.ad_id, {}, `No se pudo bajar el presupuesto: ${e.message}`.slice(0, 300));
      safeAlert(db, 'pauta_no_baja', projectId, `No se pudo bajar el presupuesto del anuncio ${pr.ad_id} de ${pr.network}; revisalo a mano.`, `${nowStr}:00`);
      continue;
    }
    setPromo(pr.id, { daily_usd: want });
    decide('baja', pr.ad_id, { network: pr.network, from: pr.daily_usd, to: want }, `Baja el presupuesto diario de USD ${pr.daily_usd} a USD ${want} por el reparto entre redes.`);
    out.lowered++;
  }
  for (const pr of promos().filter((r) => enabled[r.network]).sort((a, b) => scoreOf(b) - scoreOf(a))) {
    const want = targets.get(pr.id) ?? 0;
    if (want <= pr.daily_usd + 0.005) continue;
    const g = guardSpend({ kind: 'raise', dailyUsd: want, currentUsd: pr.daily_usd }, state(pr.id));
    if (!g.ok || g.usd <= pr.daily_usd + 0.005) { decide('tope', pr.ad_id, { want }, `No se sube el anuncio: ${g.reason || 'sin lugar en el tope'}.`); safeAlert(db, 'tope', projectId, `El tope de pauta frenó una suba de presupuesto (anuncio ${pr.ad_id} de ${pr.network}): ${g.reason || 'sin lugar en el tope'}.`, `${nowStr}:00`); continue; }
    try { await adapters[pr.network].setBudget(pr.ad_id, g.usd); } catch (e) { decide('error', pr.ad_id, {}, `No se pudo subir el presupuesto: ${e.message}`.slice(0, 300)); continue; }
    setPromo(pr.id, { daily_usd: g.usd });
    decide('suba', pr.ad_id, { network: pr.network, from: pr.daily_usd, to: g.usd, want }, `Sube el presupuesto diario de USD ${pr.daily_usd} a USD ${g.usd}${g.clamped ? ` (${g.reason})` : ''}.`);
    out.raised++;
  }
  const ensured = new Set();
  for (const c of launch) {
    if (blocked[c.net]) continue; // la red rechazó un anuncio en este mismo ciclo: no se reintenta
    const g = guardSpend({ kind: 'promote', dailyUsd: c.each, currentUsd: 0 }, state(0));
    if (!g.ok || g.usd < MIN_DAILY_USD) { { const why = `No se promociona el post ${c.id}: ${g.reason || `quedan menos de USD ${MIN_DAILY_USD} para hoy`}.`; decide('tope', `post ${c.id}`, { want: c.each }, why); safeAlert(db, 'tope', projectId, `El tope de pauta frenó una promoción. ${why}`, `${nowStr}:00`); } continue; }
    let rowId = null, adId = null;
    try {
      // se reserva la fila antes de llamar a la red: si algo falla después, el anuncio no queda sin registrar
      rowId = Number(db.prepare("INSERT INTO promotions (project_id, post_id, network, ad_id, daily_usd, status, started_at, updated_at, spend_day, spend_day_start) VALUES (?, ?, ?, '', ?, 'pendiente', ?, ?, ?, 0)")
        .run(projectId, c.id, c.net, g.usd, nowStr, nowStr, today).lastInsertRowid);
      if (!ensured.has(c.net)) { await adapters[c.net].ensureCampaign(p); ensured.add(c.net); }
      adId = String((await adapters[c.net].promote({ id: c.id, external_id: c.external_id, network: c.network, account_id: c.account_id, row: rowId }, g.usd)).adId);
      db.prepare("UPDATE promotions SET ad_id = ?, status = 'activa' WHERE id = ?").run(adId, rowId);
      decide('promover', String(adId), { post_id: c.id, network: c.net, daily_usd: g.usd, score: c.s },
        `Se promociona el post ${c.id} en ${c.net} con USD ${g.usd} por día: tiene el mejor puntaje (${c.s}) entre los de más de ${MIN_ORGANIC_HOURS} h orgánicas${g.clamped ? ` (${g.reason})` : ''}.`);
      out.promoted++;
    } catch (e) {
      if (adId) { // la red lo lanzó pero no pudimos registrarlo: se intenta pausar y se avisa
        try { await adapters[c.net].pause(adId); db.prepare("UPDATE promotions SET status = 'pausada', ad_id = ?, daily_usd = 0 WHERE id = ?").run(adId, rowId); } catch {}
        safeAlert(db, 'anuncio_sin_registro', projectId, `Un anuncio de ${c.net} (${adId}) se lanzó pero no se pudo registrar; revisá que esté pausado.`, `${nowStr}:00`, `anuncio_sin_registro:${c.id}`);
        decide('error', adId, { network: c.net }, `Se lanzó el anuncio ${adId} pero no se pudo registrar: ${e.message}`.slice(0, 300));
        continue;
      }
      if (rowId) db.prepare('DELETE FROM promotions WHERE id = ?').run(rowId);
      if (e instanceof AdSkip) decide('omitido', `post ${c.id}`, { network: c.net }, `Se saltea el post ${c.id} en ${c.net} por este ciclo: ${e.message}.`.slice(0, 300));
      else if (e instanceof AdRejected) {
        decide('rechazo', `post ${c.id}`, { network: c.net }, `${c.net} rechazó el anuncio del post ${c.id}: ${e.message}`.slice(0, 300));
        // la red queda bloqueada en el proyecto: sin reparto y sin reintentos hasta que Gero la reactive
        blockNet(c.net, c.id, e.message);
      } else decide('error', `post ${c.id}`, { network: c.net }, `No se pudo promocionar en ${c.net}: ${e.message}`.slice(0, 300));
    }
  }
  return out;
}
