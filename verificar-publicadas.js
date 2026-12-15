// Publicaciones borradas a mano en la red: ACM no se entera solo, y el calendario las seguía mostrando como publicadas
// (el video de tasas de Isi, 15/12/2026). Una vez por día se pregunta a cada red si lo publicado en los últimos 30 días
// sigue ahí; lo que la red confirma que ya no existe pasa a 'borrado'. Ante cualquier duda (token vencido, red caída,
// video privado) no se toca nada. El planificador sigue contando esas publicaciones, así que no se vuelven a programar.
import { bases } from './connections.js';

// 'ok' | 'borrado' | 'no_se' para una publicación; fetchFn para las pruebas
export async function sigueEnLaRed(p, creds, { fetchFn = fetch } = {}) {
  const t = { signal: AbortSignal.timeout(20000) };
  try {
    if (p.network === 'facebook' || p.network === 'instagram') {
      const tok = encodeURIComponent(creds.pageAccessToken || '');
      if (!tok || !p.external_id) return 'no_se';
      const r = await fetchFn(`${bases().graph}/${encodeURIComponent(p.external_id)}?fields=id&access_token=${tok}`, t);
      if (r.ok) return 'ok';
      const j = await r.json().catch(() => ({}));
      if (j?.error?.code !== 100 || !/does not exist/i.test(j.error.message || '')) return 'no_se';
      // Meta da el mismo error si falta permiso: solo vale si el mismo token ve la página
      const pg = await fetchFn(`${bases().graph}/${encodeURIComponent(creds.pageId || 'me')}?fields=id&access_token=${tok}`, t);
      return pg.ok ? 'borrado' : 'no_se';
    }
    if (p.network === 'youtube') {
      if (!p.external_id) return 'no_se';
      const r = await fetchFn(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/shorts/${p.external_id}`)}`, t);
      return r.ok ? 'ok' : r.status === 404 ? 'borrado' : 'no_se'; // 401/403: privado o bloqueado, no borrado
    }
    if (p.network === 'tiktok') {
      if (!/^https:\/\/(www\.)?tiktok\.com\//.test(p.external_url || '')) return 'no_se';
      const r = await fetchFn(`https://www.tiktok.com/oembed?url=${encodeURIComponent(p.external_url)}`, t);
      return r.ok ? 'ok' : r.status === 404 ? 'borrado' : 'no_se';
    }
  } catch { return 'no_se'; }
  return 'no_se';
}

// recorre lo publicado de los proyectos reales y marca lo borrado; devuelve los ids marcados
export async function verificarPublicadas({ all, run, abrir, desde, log = console.log, fetchFn = fetch }) {
  const rows = all(`SELECT p.id, p.external_id, p.external_url, a.network, a.creds, r.title FROM posts p
    JOIN accounts a ON a.id = p.account_id JOIN reels r ON r.id = p.reel_id JOIN projects pr ON pr.id = p.project_id
    WHERE pr.demo = 0 AND p.status = 'publicado' AND COALESCE(NULLIF(p.published_at, ''), p.scheduled_at) >= ?`, desde);
  const marcadas = [];
  for (const p of rows) {
    if (await sigueEnLaRed(p, abrir(p.creds), { fetchFn }) !== 'borrado') continue;
    run("UPDATE posts SET status = 'borrado', note = ? WHERE id = ? AND status = 'publicado'", `Ya no está en la red (visto ${new Date().toISOString().slice(0, 10)})`, p.id);
    marcadas.push(p.id);
    log(`[verificar] publicación ${p.id} («${p.title}» en ${p.network}) ya no está en la red: queda como borrada`);
  }
  return marcadas;
}
