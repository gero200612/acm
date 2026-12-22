// El corredor de trabajos. La tubería es siempre la misma y cada etapa avisa a ACM:
//   transcribiendo → mirando → buscando_momentos → editando → revisando → listo   (o sin_momentos / error)
// Las partes con criterio se inyectan (las llenan las tareas siguientes):
//   mirarVideo({ trabajo, transcripcion, descripcion, buscar, previo, progreso }) → registro visual (ver mirar.js); sin este gancho no hay etapa «mirando»
//   elegirMomentos({ trabajo, transcripcion, aprendizajes, visual, descripcion, buscar })           → [{ inicio_s, fin_s, estado?, ...datos }]  (o { momentos, motivo }; estado 'candidato' = no se edita)
//   armarRecetas({ trabajo, momento, transcripcion, aprendizajes })    → [receta, ...]  (hasta 3 por momento)
//   revisar({ trabajo, momento, edicion, resultado, tecnica, cuadros, palabras }) → { veredicto: 'aprobado'|'rechazado'|'dudoso', motivo, correccion? }   (el analista)
//        o, el formato viejo, { review: 'pendiente'|'aprobado'|'rechazado', caption?, hashtags?, notas? }
//   Un rechazo se rehace UNA vez con corregirReceta(receta, revisión); si vuelve a rechazarse, se descarta (no se entrega).
// Los de acá abajo son los de relleno: sin momentos, el trabajo termina en 'sin_momentos'.
import { conCredito } from './musica.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { repo, TERMINALES } from './db.js';
import { corregirReceta as corregirPorDefecto } from './analista.js';
import { crearAjustar } from './ajuste.js';
import { notasDe } from './mirar.js';
import { rangosDelPedido, ganchoDelPedido } from './pedido.js';
import { usoDelTrabajo, resumirUso } from './claude.js';

// lo que el Estudio no conoce (su esquema es estricto) se saca antes de mandarle la receta
const META_RECETA = ['explora', 'caption', 'hashtags', 'variables', 'portada_motivo', 'cortes_pedidos'];
// la referencia de la foto de portada: el Estudio acepta solo estas claves; la descripción de la escena con IA queda para ACM
const REFERENCIA_ESTUDIO = ['lugar', 'imagen_url', 'pagina_url', 'fuente', 'licencia'];
const portadaParaEstudio = (p) => {
  if (!p?.chango?.referencia) return p;
  const referencia = Object.fromEntries(REFERENCIA_ESTUDIO.map((k) => [k, String(p.chango.referencia[k] ?? '')]));
  return { ...p, chango: { ...p.chango, referencia } };
};
export const paraEstudio = (receta) => {
  const r = Object.fromEntries(Object.entries(receta || {}).filter(([k]) => !META_RECETA.includes(k)));
  if (r.portada) r.portada = portadaParaEstudio(r.portada);
  return r;
};
// a ACM va la receta con el estilo de portada que SALIÓ (si Chango no pudo, se aprende del titular que salió en su lugar)
const paraAcm = (receta, resultado) => {
  const r = Object.fromEntries(Object.entries(receta || {}).filter(([k]) => !['caption', 'hashtags'].includes(k)));
  const salio = resultado?.portada_estilo;
  if (salio && salio !== 'cuadro' && r.variables?.portada_estilo && r.variables.portada_estilo !== salio) r.variables = { ...r.variables, portada_estilo: salio };
  return r;
};
export const DIAS_ACTUALIDAD = 3;
// un tema partido viaja al Estudio con sus tramos (se pegan en un solo recorte)
const tramosDe = (m) => ({ ...(Array.isArray(m.datos?.tramos) && m.datos.tramos.length > 1 ? { tramos: m.datos.tramos } : {}), ...(m.datos?.sin_habla ? { visual: true } : {}) });
// un momento sin habla viaja con `visual: true` y las palabras del tramo solo si las hay
// Aire al final: un segundo después de la última palabra (Gero: «termina la charla y corta de una»), sin meterse en la palabra
// siguiente del crudo ni pasarse del video
export const AIRE_FINAL_S = 1;
function aireFinal(fin, todas = [], duracion = 0) {
  const sig = todas.filter((p) => p.inicio_s >= fin - 0.01).reduce((a, p) => Math.min(a, p.inicio_s), Infinity);
  const tope = Math.min(sig - 0.05, Number(duracion) > 0 ? Number(duracion) : Infinity, fin + AIRE_FINAL_S);
  return Math.round(Math.max(fin, tope) * 1000) / 1000;
}
// los tramos que una persona pidió cortar («del 0:10 al 0:15 sacá esa parte», en segundos del crudo): sus palabras no van, y el hueco
// que queda lo saca el Estudio como cualquier pausa
const sinCortados = (palabras, receta) => {
  const c = Array.isArray(receta?.cortes_pedidos) ? receta.cortes_pedidos : [];
  return c.length ? palabras.filter((p) => !c.some((x) => (p.inicio_s + p.fin_s) / 2 >= x.desde_s && (p.inicio_s + p.fin_s) / 2 <= x.hasta_s)) : palabras;
};
const pedidoEdicion = (url, palabras0, m, receta, todas = [], duracion = 0) => {
  const palabras = sinCortados(palabras0, receta);
  const habla = !m.datos?.sin_habla, fin = habla ? aireFinal(m.fin_s, todas, duracion) : m.fin_s, tr = tramosDe(m);
  if (habla && tr.tramos) tr.tramos = tr.tramos.map((x, i, a) => (i === a.length - 1 ? { ...x, fin_s: aireFinal(x.fin_s, todas, duracion) } : x));
  return { url, ...(palabras.length || !m.datos?.sin_habla ? { palabras } : {}), inicio_s: m.inicio_s, fin_s: fin, receta: paraEstudio(receta), ...tr };
};
const sqliteAIso = (s) => new Date(String(s).replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? '' : 'Z'));

export const rellenos = {
  elegirMomentos: async () => [],
  armarRecetas: async () => [],
  revisar: async () => ({ review: 'pendiente' }),
};
const MAX_RECETAS = 3;

export function crearRunner({ db, estudio, acm, mirarVideo = null, elegirMomentos = rellenos.elegirMomentos, armarRecetas = rellenos.armarRecetas, revisar = rellenos.revisar, corregirReceta = corregirPorDefecto, ajustar = crearAjustar({}), cambiarPortada = null, publicUrl = '', dir = '', log = console.log } = {}) {
  const R = repo(db);
  if (dir) fs.mkdirSync(dir, { recursive: true });
  let andando = false, parar = false, despertar = null, motivoSinMomentos = '', notas = [];

  // cada cambio de etapa queda en la base y se le avisa a ACM; si ACM no contesta, el trabajo sigue
  async function etapa(t, estado, detalle = '') {
    R.estado(t.id, estado, detalle);
    try { await acm.estado(t.reel_id, estado, detalle); } catch (e) { log(`[trabajo ${t.id}] no pude avisar «${estado}» a ACM: ${e.message}`); }
  }

  async function transcribir(t) {
    if (t.transcripcion) return t.transcripcion;
    await etapa(t, 'transcribiendo');
    let tr;
    try {
      tr = await estudio.transcribir(t.url, (s) => { if (s.progreso != null) R.estado(t.id, 'transcribiendo', `${Math.round(s.progreso * (s.progreso <= 1 ? 100 : 1))} %`); });
    } catch (e) {
      // un crudo sin pista de audio no tiene nada que transcribir, pero se puede mirar: sigue con la transcripción vacía
      if (!mirarVideo || !/no tiene audio/i.test(String(e?.message || e))) throw e;
      tr = { duracion_s: Number(t.duracion_s) || 0, palabras: [], audio: null, sin_audio: true };
    }
    R.guardarTranscripcion(t.id, tr);
    return tr;
  }

  // Un crudo que el editor ya procesó (trabajo anterior con transcripción y momentos guardados): se reusan la transcripción, lo que se miró del video y los
  // momentos elegidos, y solo se arman recetas y se edita. Con `rehacer_momentos: true` en el pedido —o si el pedido trae minutos y los momentos guardados
  // no coinciden con esos rangos, o cambió «qué buscar»— se reusan solo la transcripción y el registro visual y se vuelven a elegir los momentos.
  function reusarDelPrevio(t, buscar = '') {
    if (t.transcripcion || R.momentos(t.id).length) return t;
    const pid = R.previoReusable(t.id);
    if (!pid) return t;
    const p = R.trabajo(pid), previos = R.momentos(pid);
    const rangos = rangosDelPedido(buscar, p.transcripcion?.duracion_s || t.duracion_s, p.transcripcion?.palabras || []).rangos;
    const mismoBuscar = rangos.length > 0 || (p.visual?.buscar || '') === buscar; // cambió «qué buscar»: el registro visual se rehace en mirando (con el anterior de base)
    const coinciden = !rangos.length || (previos.length === rangos.length && rangos.every((r, i) => Math.abs(previos[i].inicio_s - r.inicio_s) < 1.5 && Math.abs(previos[i].fin_s - r.fin_s) < 1.5));
    const conservar = !t.rehacer_momentos && mismoBuscar && coinciden;
    R.guardarTranscripcion(t.id, p.transcripcion);
    if (p.visual && mismoBuscar) R.guardarVisual(t.id, { ...p.visual, uso: { entrada: 0, salida: 0, llamadas: 0, reusado: true }, notas_momentos: [] });
    if (conservar) {
      previos.forEach((m) => R.guardarMomento(t.id, m.idx, `c${t.reel_id}-${t.id}-${m.idx + 1}`, m.inicio_s, m.fin_s, m.datos, m.estado));
      log(`[trabajo ${t.id}] reusa transcripción y momentos del trabajo ${pid}`);
    } else log(`[trabajo ${t.id}] reusa transcripción${p.visual && mismoBuscar ? ' y registro visual' : ''} del trabajo ${pid}; vuelve a elegir los momentos`);
    return R.trabajo(t.id);
  }

  // Etapa «mirando»: nunca deja el crudo en error. Retomado: se reusa lo guardado; reenviado: se reusa el registro del envío anterior
  // (si cambió «qué buscar», solo se rehace la búsqueda dirigida).
  async function mirando(t, transcripcion, ctx) {
    const buscar = ctx.buscar || '', descripcion = ctx.descripcion || '';
    try {
      if (t.visual) return t.visual;
      const previo = R.visualPrevio(t.reel_id, t.id);
      if (previo && previo.buscar === buscar) { const v = { ...previo, uso: { entrada: 0, salida: 0, llamadas: 0, reusado: true }, notas_momentos: [] }; R.guardarVisual(t.id, v); return v; }
      await etapa(t, 'mirando');
      const v = await mirarVideo({ trabajo: t, transcripcion, descripcion, buscar, previo, progreso: (x) => R.estado(t.id, 'mirando', x) });
      R.guardarVisual(t.id, v);
      return v;
    } catch (err) {
      log(`[trabajo ${t.id}] no pude mirar el video: ${err.message}`);
      const v = { version: 1, registro: [], fallo: true, motivo_fallo: err.message, buscar, confirmados: [], descartados: [], uso: { entrada: 0, salida: 0, llamadas: 0 }, notas_buscar: buscar ? [`No encontramos: ${buscar} (no se pudo mirar el video).`] : [],
        notas_mirar: [`No pudimos mirar el video (${err.message.slice(0, 120)}): se siguió solo con la transcripción.`] };
      try { R.guardarVisual(t.id, v); } catch {}
      return v;
    }
  }

  let R_pedidos = { comentarios: [], rechazos: [] }; // lo último que pidió el equipo (para el analista)
  async function momentos(t, transcripcion, aprendizajes, investigacion = [], publicos = [], pedidos, publicoCrudo = null, vis = null, ctx = {}) {
    let ms = R.momentos(t.id);
    if (ms.length) return ms; // retomado: se reusan (el clip_id no cambia)
    await etapa(t, 'buscando_momentos');
    const res = (await elegirMomentos({ trabajo: t, transcripcion, aprendizajes, investigacion, publicos, pedidos, publicoCrudo, visual: vis, descripcion: ctx.descripcion || '', buscar: ctx.buscar || '' })) || [];
    if (!Array.isArray(res) && res.notas?.length) { notas.push(...res.notas); if (vis) R.guardarVisual(t.id, { ...vis, notas_momentos: res.notas }); }
    const elegidos = Array.isArray(res) ? res : res.momentos || [];
    if (!Array.isArray(res) && !elegidos.length && res.motivo) motivoSinMomentos = res.motivo;
    elegidos.forEach((m, i) => {
      const { inicio_s, fin_s, estado, ...datos } = m;
      if (vis?.uso?.llamadas || vis?.uso?.reusado) datos.mirar_uso = vis.uso; // tokens de Haiku por crudo, para el detalle técnico del Laboratorio
      if (!(Number(fin_s) > Number(inicio_s) && Number(inicio_s) >= 0)) throw new Error(`El momento ${i + 1} tiene tiempos inválidos`);
      // el clip_id lleva el trabajo: reenviar el mismo crudo arma recortes nuevos que no chocan con los del envío anterior
      // un tramo compartido entre dos públicos: dos recortes «base~público» que ACM separa como versiones del mismo recorte
      // los «par» quedan de trabajos viejos (un momento por público); los nuevos comparten con «comparte» y llevan el nombre de siempre
      const clip = datos.par && datos.publico ? `c${t.reel_id}-${t.id}-p${datos.par}~${datos.publico}` : `c${t.reel_id}-${t.id}-${i + 1}`;
      R.guardarMomento(t.id, i, clip, Number(inicio_s), Number(fin_s), datos, estado || 'elegido');
    });
    ms = R.momentos(t.id);
    return ms;
  }

  async function armar(t, ms, transcripcion, aprendizajes, marca = {}, porPublico = {}, pedidos, ejemplosTextos = [], portada = {}, ganchoPedido = null) {
    // cada fragmento se arma con lo aprendido de SU público; si ese público todavía no aprendió nada, con lo del proyecto
    const delPublico = (m) => { const a = porPublico[m.datos?.publico]; return a && Object.keys(a).length ? [a] : aprendizajes; };
    if (R.ediciones(t.id).length) return;
    for (const m of ms.filter((x) => x.estado !== 'candidato')) {
      const recetas = ((await armarRecetas({ trabajo: t, momento: m, transcripcion, aprendizajes: delPublico(m), marca, pedidos, ejemplosTextos, portada: { ...portada, project_id: t.project_id }, ...(ganchoPedido ? { gancho_pedido: ganchoPedido } : {}) })) || []).slice(0, MAX_RECETAS);
      recetas.forEach((r, i) => R.guardarEdicion(t.id, m.id, i, r));
    }
  }

  // avisa a ACM cuántas van («12 de 27 editadas»), así la tarjeta del crudo muestra el avance mientras se renderiza
  const avanceEdicion = (t) => { const eds = R.ediciones(t.id); return `${eds.filter((x) => x.estado !== 'pendiente').length} de ${eds.length} editadas`; };
  async function editar(t, ms, transcripcion) {
    await etapa(t, 'editando', avanceEdicion(t));
    for (const e of R.ediciones(t.id).filter((x) => x.estado === 'pendiente')) {
      const m = ms.find((x) => x.id === e.momento_id);
      const palabras = (transcripcion.palabras || []).filter((p) => p.fin_s > m.inicio_s && p.inicio_s < m.fin_s);
      try {
        const res = await estudio.editarRecorte(pedidoEdicion(t.url, palabras, m, e.receta, transcripcion.palabras, t.duracion_s));
        const base = crypto.randomUUID();
        const archivo = await estudio.descargar(res.archivo, path.join(dir, `${base}.mp4`));
        const portada = res.portada ? await estudio.descargar(res.portada, path.join(dir, `${base}.jpg`)).catch(() => '') : '';
        R.edicion(e.id, { estado: 'editada', resultado: { ...res, archivo_local: path.basename(archivo), portada_local: portada ? path.basename(portada) : '' } });
      } catch (err) { R.edicion(e.id, { estado: 'fallo', error: err.message }); log(`[trabajo ${t.id}] edición ${e.id} falló: ${err.message}`); }
      await etapa(t, 'editando', avanceEdicion(t));
    }
  }

  const unArchivo = (f) => path.join(dir, f);
  async function cuadrosDe(res) {
    const out = [];
    for (const u of res.cuadros || []) { try { out.push(await estudio.cuadro(u)); } catch (e) { log(`no pude bajar un cuadro: ${e.message}`); } }
    return out;
  }
  // un intento de revisión: devuelve la revisión normalizada {review?, veredicto?, motivo?, ...}
  async function mirar(t, m, e, transcripcion) {
    const r = e.receta || {}, desde = r.gancho?.desde_s ?? m.inicio_s, hasta = Math.min(m.fin_s, desde + (r.largo_s || Infinity));
    // con un tema partido, el analista compara contra lo dicho en los tramos (el desvío del medio no está en la edición)
    const palabras = (transcripcion.palabras || []).filter((p) => p.fin_s > desde && p.inicio_s < hasta && (!m.datos?.tramos || m.datos.tramos.some((x) => p.fin_s > x.inicio_s && p.inicio_s < x.fin_s)));
    return (await revisar({ trabajo: t, momento: m, pedidos: R_pedidos, edicion: e, resultado: e.resultado, tecnica: e.resultado.tecnica, cuadros: await cuadrosDe(e.resultado), palabras })) || { review: 'pendiente' };
  }
  // vuelve a editar con la receta corregida y deja la edición «editada» con el resultado nuevo
  async function rehacer(t, m, e, receta, transcripcion) {
    const palabras = (transcripcion.palabras || []).filter((p) => p.fin_s > m.inicio_s && p.inicio_s < m.fin_s);
    const res = await estudio.editarRecorte(pedidoEdicion(t.url, palabras, m, receta, transcripcion.palabras, t.duracion_s));
    const base = crypto.randomUUID();
    const archivo = await estudio.descargar(res.archivo, path.join(dir, `${base}.mp4`));
    const portada = res.portada ? await estudio.descargar(res.portada, path.join(dir, `${base}.jpg`)).catch(() => '') : '';
    for (const f of [e.resultado.archivo_local, e.resultado.portada_local].filter(Boolean)) fs.rm(unArchivo(f), { force: true }, () => {});
    const resultado = { ...res, archivo_local: path.basename(archivo), portada_local: portada ? path.basename(portada) : '' };
    R.edicion(e.id, { receta, resultado });
    return { ...e, receta, resultado };
  }

  async function revisarYEntregar(t, ms, transcripcion) {
    for (let e of R.ediciones(t.id).filter((x) => x.estado === 'editada')) {
      const m = ms.find((x) => x.id === e.momento_id);
      const actual = m.datos.actualidad === true;
      try {
        let rev = await mirar(t, m, e, transcripcion);
        // rechazada: se rehace una vez (si ya se rehízo antes de un corte, ese intento cuenta)
        if (rev.veredicto === 'rechazado') {
          const previos = e.revision?.rechazos || [];
          R.edicion(e.id, { revision: { rechazos: [...previos, rev.motivo || ''] } });
          if (!previos.length) {
            e = await rehacer(t, m, e, corregirReceta(e.receta, rev, m.datos?.publico_estilo), transcripcion);
            rev = await mirar(t, m, e, transcripcion);
          }
          if (rev.veredicto === 'rechazado') {
            for (const f of [e.resultado.archivo_local, e.resultado.portada_local].filter(Boolean)) fs.rm(unArchivo(f), { force: true }, () => {});
            R.edicion(e.id, { estado: 'descartada', error: `El analista la rechazó dos veces: ${rev.motivo || ''}`.slice(0, 400), revision: { rechazos: [...previos, rev.motivo || ''], descartada: true } });
            continue;
          }
        }
        const review = rev.veredicto ? (rev.veredicto === 'aprobado' ? 'aprobado' : 'pendiente') : rev.review || 'pendiente'; // dudoso siempre espera a una persona
        const archivos = [e.resultado.archivo_local, e.resultado.portada_local].filter(Boolean).map(unArchivo);
        R.edicion(e.id, { revision: { ...(R.ediciones(t.id).find((x) => x.id === e.id)?.revision || {}), ...rev } });
        await acm.edicion({
          crudo_id: t.reel_id, clip_id: m.clip_id, moment: { inicio_s: m.inicio_s, fin_s: m.fin_s, ...m.datos }, recipe: paraAcm(e.receta, e.resultado),
          edicion_id: e.uuid, caption: conCredito(rev.caption ?? e.receta?.caption ?? m.datos.caption ?? '', e.resultado), hashtags: rev.hashtags ?? e.receta?.hashtags ?? m.datos.hashtags ?? '',
          file_url: `${publicUrl.replace(/\/+$/, '')}/entregas/${e.resultado.archivo_local}`,
          cover_url: e.resultado.portada_local ? `${publicUrl.replace(/\/+$/, '')}/entregas/${e.resultado.portada_local}` : '',
          duration: e.resultado.duracion_s, review,
          ...(actual ? { expires_at: new Date(sqliteAIso(e.created_at).getTime() + DIAS_ACTUALIDAD * 864e5).toISOString() } : {}),
        });
        R.edicion(e.id, { estado: 'entregada' });
        for (const f of archivos) fs.rm(f, { force: true }, () => {});
      } catch (err) { R.edicion(e.id, { estado: 'fallo', error: err.message }); log(`[trabajo ${t.id}] entrega ${e.id} falló: ${err.message}`); }
    }
  }

  // Rehacer a pedido de una persona (rechazó en ACM y tildó «Rehacer con estos cambios»): se busca la edición por su uuid,
  // el pedido se traduce a la receta, se edita de nuevo y se entrega como versión NUEVA del mismo recorte (rehace_de = la rechazada).
  // Van de a uno, aparte de los trabajos; si algo falla, se le avisa a ACM con el motivo.
  // Los pedidos se guardan en la base (tabla rehaceres): si el editor se reinicia a mitad de camino, se retoman al arrancar.
  db.exec(`CREATE TABLE IF NOT EXISTS rehaceres (id INTEGER PRIMARY KEY, edicion_id TEXT NOT NULL, pedido TEXT NOT NULL, url TEXT DEFAULT '', comentarios TEXT DEFAULT '[]',
    estado TEXT NOT NULL DEFAULT 'pendiente', detalle TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now')))`);
  const pendientesRehacer = () => db.prepare("SELECT * FROM rehaceres WHERE estado = 'pendiente' ORDER BY id").all().map((r) => ({ ...r, comentarios: (() => { try { return JSON.parse(r.comentarios || '[]'); } catch { return []; } })() }));
  let rehaciendo = false;
  function buscarEdicion(uuid) {
    const e = db.prepare('SELECT * FROM ediciones WHERE uuid = ?').get(String(uuid || ''));
    if (!e) return null;
    const t = R.trabajo(e.trabajo_id), m = R.momentos(e.trabajo_id).find((x) => x.id === e.momento_id);
    return t && m ? { e: R.ediciones(t.id).find((x) => x.id === e.id), t, m } : null;
  }
  async function rehacerPedido({ edicion_id, pedido, url, comentarios = [] }) {
    const f = buscarEdicion(edicion_id);
    if (!f) throw new Error('No encuentro esa edición en el editor');
    const { e, m } = f, t = { ...f.t, url: url || f.t.url };
    const palabras = (t.transcripcion?.palabras || []).filter((p) => p.fin_s > m.inicio_s && p.inicio_s < m.fin_s);
    const aj = await ajustar({ receta: e.receta, pedido, momento: m, palabras, comentarios, resultado: e.resultado });
    // nada que cambiar (no se entendió, o lo pedido no se puede editar): se avisa en vez de entregar la misma versión
    if (aj.no_se_puede) throw new Error(aj.no_se_puede);
    let { receta, entendido } = aj;
    if (aj.portada_fondo === 'otra_foto') {
      if (!cambiarPortada) throw new Error('El editor no puede buscar otra foto de portada ahora.');
      const ctx = (await acm.contexto?.(t.project_id, t.reel_id))?.portada || {};
      const r = await cambiarPortada({ receta, momento: m, texto: palabras.map((p) => p.texto).join(' ').slice(0, 6000), ctx: { ...ctx, project_id: t.project_id } });
      receta = r.receta; entendido = [entendido, r.aviso].filter(Boolean).join(' ').slice(0, 400);
    }
    const res = await estudio.editarRecorte(pedidoEdicion(t.url, palabras, m, receta, t.transcripcion?.palabras, t.duracion_s));
    const idx = (db.prepare('SELECT max(idx) AS n FROM ediciones WHERE momento_id = ?').get(m.id)?.n ?? 0) + 1;
    const nid = R.guardarEdicion(t.id, m.id, idx, receta), nueva = R.ediciones(t.id).find((x) => x.id === nid);
    const base = crypto.randomUUID();
    const archivo = await estudio.descargar(res.archivo, path.join(dir, `${base}.mp4`));
    const portada = res.portada ? await estudio.descargar(res.portada, path.join(dir, `${base}.jpg`)).catch(() => '') : '';
    const resultado = { ...res, archivo_local: path.basename(archivo), portada_local: portada ? path.basename(portada) : '' };
    R.edicion(nid, { resultado, estado: 'editada', revision: { pedido: String(pedido).slice(0, 2000), rehace_de: e.uuid, entendido } });
    const pub = publicUrl.replace(/\/+$/, '');
    await acm.edicion({
      crudo_id: t.reel_id, clip_id: m.clip_id, moment: { inicio_s: m.inicio_s, fin_s: m.fin_s, ...m.datos }, recipe: paraAcm(receta, resultado),
      edicion_id: nueva.uuid, rehace_de: e.uuid, entendido, caption: conCredito(receta.caption ?? '', resultado), hashtags: receta.hashtags ?? '',
      file_url: `${pub}/entregas/${resultado.archivo_local}`, cover_url: resultado.portada_local ? `${pub}/entregas/${resultado.portada_local}` : '',
      duration: res.duracion_s, review: 'pendiente', // lo que pidió una persona lo vuelve a mirar una persona
    });
    R.edicion(nid, { estado: 'entregada' });
    for (const x of [resultado.archivo_local, resultado.portada_local].filter(Boolean)) fs.rm(unArchivo(x), { force: true }, () => {});
    return nueva.uuid;
  }
  async function vueltaRehacer() {
    if (rehaciendo) return; rehaciendo = true;
    try {
      for (let p; (p = pendientesRehacer()[0]);) {
        try { await rehacerPedido(p); db.prepare("UPDATE rehaceres SET estado = 'hecho' WHERE id = ?").run(p.id); }
        catch (err) {
          log(`[rehacer ${p.edicion_id}] falló: ${err.message}`);
          db.prepare("UPDATE rehaceres SET estado = 'fallo', detalle = ? WHERE id = ?").run(err.message.slice(0, 400), p.id);
          try { await acm.rehecho?.({ edicion_id: p.edicion_id, ok: false, detalle: err.message.slice(0, 400) }); } catch {}
        }
      }
    } finally { rehaciendo = false; }
  }

  // procesa un trabajo con registro de costo: cada llamada a Claude queda anotada y al terminar se guarda la suma (y se acumula si se retoma)
  async function procesar(id) {
    const llamadas = [];
    try { return await usoDelTrabajo.run(llamadas, () => procesarTrabajo(id)); }
    finally {
      if (llamadas.length) {
        const previo = R.usoGuardado(id)?.llamadas_detalle || [];
        const todas = [...previo, ...llamadas], u = { ...resumirUso(todas), llamadas_detalle: todas };
        R.guardarUso(id, u);
        console.log(`[trabajo ${id}] costo API: USD ${u.total_usd} en ${u.llamadas} llamadas (${Object.entries(u.por_modelo).map(([m, x]) => `${m}: ${x.llamadas} × USD ${x.usd}`).join(', ')})`);
      }
    }
  }

  // procesa un trabajo de punta a punta (o desde donde quedó)
  async function procesarTrabajo(id) {
    let t = R.trabajo(id);
    if (!t || TERMINALES.includes(t.estado)) return t;
    try {
      motivoSinMomentos = '';
      const ctx = acm.contexto ? await acm.contexto(t.project_id, t.reel_id) : { aprendizajes: (await acm.aprendizajes?.(t.project_id)) ?? [] };
      const aprendizajes = ctx.aprendizajes ?? [], investigacion = ctx.investigacion ?? [], publicos = ctx.publicos ?? [], marca = ctx.marca ?? {}, porPublico = ctx.porPublico ?? {}, pedidos = ctx.pedidos ?? { comentarios: [], rechazos: [] }, ejemplosTextos = ctx.ejemplosTextos ?? [];
      R_pedidos = pedidos;
      notas = [];
      t = reusarDelPrevio(t, ctx.buscar || '');
      const transcripcion = await transcribir(t);
      t = R.trabajo(id);
      // con minutos en el pedido los momentos ya están dichos: no se busca nada en el video (saldría «No encontramos» por un pedido que no es de contenido)
      const pideMinutos = rangosDelPedido(ctx.buscar, transcripcion.duracion_s || t.duracion_s, transcripcion.palabras || []).rangos.length > 0;
      const vis = mirarVideo && !pideMinutos ? await mirando(t, transcripcion, ctx) : null;
      if (vis) { t = R.trabajo(id); notas = notasDe(vis); }
      const ms = await momentos(t, transcripcion, aprendizajes, investigacion, publicos, pedidos, ctx.publicoCrudo ?? null, vis, ctx);
      const conNotas = (s) => (notas.length ? `${s}. ${notas.join(' ')}` : s).slice(0, 700);
      if (!ms.length) { await etapa(t, 'sin_momentos', conNotas(motivoSinMomentos || 'No encontramos momentos para recortar en este video')); return R.trabajo(id); }
      await armar(t, ms, transcripcion, aprendizajes, marca, porPublico, pedidos, ejemplosTextos, ctx.portada ?? {}, ganchoDelPedido(ctx.buscar));
      if (!R.ediciones(t.id).length) { await etapa(t, 'sin_momentos', 'Hay momentos pero ninguna receta para editarlos'); return R.trabajo(id); }
      await editar(t, ms, transcripcion);
      await etapa(t, 'revisando');
      await revisarYEntregar(t, ms, transcripcion);
      const eds = R.ediciones(t.id), bien = eds.filter((e) => e.estado === 'entregada').length;
      if (!bien) await etapa(t, 'error', `Ninguna de las ${eds.length} ediciones salió: ${eds.find((e) => e.error)?.error || ''}`.slice(0, 400));
      else await etapa(t, 'listo', conNotas(bien < eds.length ? `${bien} de ${eds.length} ediciones` : `${bien} ediciones`));
    } catch (err) {
      log(`[trabajo ${id}] falló: ${err.message}`);
      await etapa(t, 'error', err.message.slice(0, 400));
    }
    return R.trabajo(id);
  }

  // los trabajos se hacen de a uno; los que quedaron a medias al reiniciar se retoman
  async function vuelta() {
    for (let id; !parar && (id = R.siguiente());) await procesar(id);
  }
  return {
    procesar,
    rehacerPedido,
    // encola un pedido de rehacer; false si la edición no existe en el editor
    pedirRehacer(p) {
      if (!buscarEdicion(p.edicion_id)) return false;
      // un segundo pedido sobre la misma edición mientras espera reemplaza al primero
      const ya = db.prepare("SELECT id FROM rehaceres WHERE edicion_id = ? AND estado = 'pendiente'").get(p.edicion_id);
      const com = JSON.stringify(Array.isArray(p.comentarios) ? p.comentarios.slice(0, 30) : []);
      if (ya) db.prepare('UPDATE rehaceres SET pedido = ?, url = ?, comentarios = ? WHERE id = ?').run(p.pedido, p.url || '', com, ya.id);
      else db.prepare('INSERT INTO rehaceres (edicion_id, pedido, url, comentarios) VALUES (?, ?, ?, ?)').run(p.edicion_id, p.pedido, p.url || '', com);
      vueltaRehacer();
      return true;
    },
    esperarRehacer: async () => { while (rehaciendo || pendientesRehacer().length) await new Promise((r) => setTimeout(r, 20)); },
    encolar(datos) { const id = R.crearTrabajo(datos); despertar?.(); return id; },
    trabajo: R.trabajo,
    pendientes: () => R.pendientes(),
    arrancar({ cadaMs = 2000 } = {}) {
      if (andando) return; andando = true; parar = false;
      vueltaRehacer(); // los pedidos de rehacer que quedaron de antes de reiniciar
      (async () => {
        while (!parar) {
          await vuelta().catch((e) => log('corredor:', e.message));
          await new Promise((r) => { despertar = r; setTimeout(r, cadaMs); });
        }
        andando = false;
      })();
    },
    detener() { parar = true; despertar?.(); },
  };
}
