// El narrador «Isi te cuenta»: cada vez que se le pide un video, investiga noticias nuevas, guarda las fichas en ACM,
// elige el tema más fuerte que todavía no contó, escribe el guion con las escenas del Estudio, lo valida, pide el video
// (voz de Azure + Isi animada) y lo deja en «Para aprobar» de ACM.
// Todo se inyecta (acm, estudio, claude, buscar): las pruebas corren sin red.
import crypto from 'node:crypto';
import path from 'node:path';
import { MODELOS, usoDelTrabajo, resumirUso } from './claude.js';

export const ISI = {
  nombre: 'Isi te cuenta',
  colores: { fondo: '#184571', primario: '#B6CD5C', acento: '#F4F1E6', texto: '#FFFFFF' },
  tipografias: { titulos: 'Plus Jakarta Sans', cuerpo: 'Plus Jakarta Sans' },
  voz: 'es-AR-ElenaNeural',
};
// las escenas que le sirven a Isi (datos, preguntas, comparaciones); nada de fotos, celulares ni testimonios inventados
export const BLOQUES_ISI = ['pregunta_gancho', 'entrada_con_dato', 'cifra_animada', 'comparacion', 'grafico_barras', 'beneficios', 'cierre_cta'];
export const CONSULTAS = ['San Isidro municipio Lanús', 'San Isidro Concejo Deliberante', 'San Isidro vecinos reclamo', 'Gustavo Posse San Isidro', 'San Isidro Boulogne Beccar Martínez noticias'];

export const LINEA_EDITORIAL = `Isi es la narradora animada de «Isi te cuenta», una cuenta con opinión a favor de Gustavo Posse (intendente de San Isidro de 1999 a 2023) y crítica de la gestión actual de Ramón Lanús (desde diciembre de 2023). Cada video contrasta lo que hizo Posse con lo que pasa ahora («Posse hizo esto; con esta gestión pasa esto»).
Reglas que no se rompen:
- Solo hechos verdaderos que estén en las fichas, cada uno con su fuente. Nada inventado ni exagerado: ni cifras, ni fechas, ni citas.
- Lo que dice un opositor o un vecino se dice como dicho («según el bloque…», «denuncian vecinos…»), nunca como hecho comprobado.
- No usar datos que jueguen a favor de la gestión actual (por ejemplo: los robos bajaron con Lanús, según el SNIC).
- Nada de insultos, burlas a personas ni ataques a la vida privada: se critica la gestión, no a la persona.
- Tono: cercano, rioplatense, simple, como una vecina que te explica en un minuto. Voseo.`;

const sinHtml = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const dominioDe = (u) => { try { return new URL(String(u)).hostname.replace(/^www\./, ''); } catch { return ''; } };

// noticias de la zona (SearXNG, categoría noticias, último mes) sin repetir link
export async function buscarNoticias({ url, fetchFn = fetch, consultas = CONSULTAS, limite = 40 } = {}) {
  if (!url) return [];
  const vistas = new Set(), out = [];
  for (const q of consultas) {
    try {
      const u = new URL('/search', url);
      u.searchParams.set('q', q); u.searchParams.set('categories', 'news'); u.searchParams.set('format', 'json'); u.searchParams.set('language', 'es-AR'); u.searchParams.set('time_range', 'month');
      const r = await fetchFn(u, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(25000) });
      if (!r.ok) continue;
      for (const x of (await r.json())?.results || []) {
        if (!/^https?:\/\//.test(x.url || '') || vistas.has(x.url)) continue;
        vistas.add(x.url);
        out.push({ titulo: sinHtml(x.title).slice(0, 200), url: x.url, medio: dominioDe(x.url), fecha: String(x.publishedDate || '').slice(0, 10), resumen: sinHtml(x.content).slice(0, 500) });
      }
    } catch { /* una consulta caída no frena las otras */ }
  }
  return out.slice(0, limite);
}

export const HERRAMIENTA_FICHAS = {
  name: 'fichas_nuevas',
  description: 'Las noticias útiles para Isi, como fichas de investigación',
  input_schema: {
    type: 'object', additionalProperties: false, required: ['fichas'],
    properties: {
      fichas: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false, required: ['titulo', 'texto', 'fuente', 'fecha', 'tipo'],
          properties: {
            titulo: { type: 'string', description: 'Empieza con «Isi · » y nombra el tema en pocas palabras' },
            texto: { type: 'string', description: 'Los hechos concretos de la noticia (cifras, fechas, quién dijo qué), separando hechos de dichos. Máximo 600 caracteres' },
            fuente: { type: 'string', description: 'El link exacto de la noticia' },
            fecha: { type: 'string', description: 'AAAA-MM-DD de la noticia (vacío si no se sabe)' },
            tipo: { type: 'string', enum: ['tema', 'politica', 'historia', 'economia'] },
          },
        },
      },
    },
  },
};

export const HERRAMIENTA_GUION = {
  name: 'guion_isi',
  description: 'El guion del video de Isi: tema, texto para la publicación y las escenas con lo que dice la voz',
  input_schema: {
    type: 'object', additionalProperties: false, required: ['tema', 'titulo', 'caption', 'hashtags', 'fuentes', 'bloques'],
    properties: {
      tema: { type: 'string', description: 'El tema en una frase (para no repetirlo en otro video)' },
      titulo: { type: 'string', description: 'Título interno corto del video' },
      caption: { type: 'string', description: 'Texto de la publicación: 2 a 4 oraciones con la voz de Isi, una pregunta a los vecinos y al final «Fuente: …» con el medio de cada dato' },
      hashtags: { type: 'array', items: { type: 'string' }, description: '3 a 5 hashtags sin #, ej. SanIsidro' },
      fuentes: { type: 'array', items: { type: 'string' }, description: 'Los links de las fichas usadas' },
      bloques: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false, required: ['tipo', 'datos_json', 'locucion'],
          properties: {
            tipo: { type: 'string', enum: BLOQUES_ISI },
            datos_json: { type: 'string', description: 'Los datos del bloque como JSON (un objeto), según el esquema de ese bloque en el catálogo' },
            locucion: { type: 'string', description: 'Lo que dice Isi en esta escena; entra en el tiempo del bloque (unos 15 caracteres por segundo)' },
          },
        },
      },
    },
  },
};

const resumenFicha = (f) => `- ${f.titulo} (${f.fecha || 's/f'}; ${f.fuente || 'sin fuente'}): ${String(f.texto || '').replace(/\s+/g, ' ').slice(0, 600)}`;

// el catálogo del Estudio recortado a las escenas de Isi (descripción, duración y ejemplo de datos)
export function catalogoIsi(catalogo) {
  const lista = Array.isArray(catalogo) ? catalogo : Array.isArray(catalogo?.bloques) ? catalogo.bloques : Object.values(catalogo || {});
  return lista.filter((b) => BLOQUES_ISI.includes(b?.tipo || b?.nombre)).map((b) => JSON.stringify({ ...b, locucion_max_caracteres: maxLocucion(b) }).slice(0, 4000)).join('\n');
}
// cuántos caracteres de locución entran en una escena: el Estudio estima 15 por segundo más 0,7 s de márgenes; se deja un 15 % de aire
export const maxLocucion = (b) => Math.max(20, Math.floor(((Number(b?.duracion?.max_s) || 5) - 0.7) * 15 * 0.85));

// los datos de una escena vienen como texto JSON (las salidas estructuradas no aceptan objetos libres)
export function datosDe(b) {
  if (b?.datos && typeof b.datos === 'object') return b.datos;
  try { const d = JSON.parse(String(b?.datos_json || '{}')); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; } catch { return {}; }
}

export function guionParaEstudio(g) {
  return {
    formato: 'reel', marca: ISI, estilo: 'bloques', audio: 'voz', voz: { tipo: 'sintetica' }, narrador: 'isi',
    bloques: g.bloques.map((b) => ({ tipo: b.tipo, datos: datosDe(b), locucion: String(b.locucion || '').trim() })),
  };
}

// costo de Claude (usoDelTrabajo) y segundos por etapa, en el registro y en lo que se devuelve
export async function narrar(o) {
  const llamadas = [], t0 = Date.now(), etapas = {};
  const r = await usoDelTrabajo.run(llamadas, () => narrarSinMedir({ ...o, etapa: (k) => { etapas[k] = Math.round((Date.now() - t0) / 1000); } }));
  const costo = resumirUso(llamadas);
  (o.log || (() => {}))(`[narrador] tiempos (s desde el inicio): ${JSON.stringify(etapas)}; total ${Math.round((Date.now() - t0) / 1000)} s; Claude USD ${costo.total_usd} en ${costo.llamadas} llamadas`);
  return { ...r, segundos: Math.round((Date.now() - t0) / 1000), etapas, costo_usd: costo.total_usd };
}

async function narrarSinMedir({ projectId, publico, acm, estudio, claude, buscar = async () => [], dir, publicUrl, log = () => {}, intentos = 4, etapa = () => {} }) {
  const ctx = await acm.narrador(projectId);
  const conocidas = new Set(ctx.fichas.map((f) => String(f.fuente || '').trim()));
  // 1) investigar: noticias nuevas (las que ya están cargadas no se vuelven a leer)
  const noticias = (await buscar()).filter((n) => !conocidas.has(n.url));
  log(`[narrador] ${noticias.length} noticias nuevas`); etapa('buscar');
  let nuevas = [];
  if (noticias.length) {
    const r = await claude.estructurado({
      modelo: MODELOS.textos, maxTokens: 6000, herramienta: HERRAMIENTA_FICHAS,
      system: `${LINEA_EDITORIAL}\n\nTu tarea ahora: leer noticias y quedarte SOLO con las que sirven para un video de Isi sobre San Isidro (gestión municipal, obras, servicios, transporte, urbanismo, Concejo, reclamos de vecinos, lo hecho por Posse). Descartá lo que no es de San Isidro, lo repetido y lo que no tenga hechos concretos. Cada ficha resume hechos de la noticia sin agregar nada.`,
      usuario: noticias.map((n) => `- ${n.titulo} | ${n.medio} | ${n.fecha} | ${n.url}\n  ${n.resumen}`).join('\n'),
    });
    nuevas = (r?.fichas || []).filter((f) => noticias.some((n) => n.url === f.fuente));
    if (nuevas.length) await acm.fichas(projectId, nuevas.map((f) => ({ ...f, confianza: 'media' })));
    log(`[narrador] ${nuevas.length} fichas nuevas guardadas`);
  }
  etapa('fichas');
  const fichas = [...nuevas, ...ctx.fichas];
  // 2) guion: el mejor tema todavía no contado, validado contra las reglas del Estudio
  const catalogo = catalogoIsi(await estudio.bloques());
  const usados = ctx.usados.map((u) => `- ${u.tema || u.titulo} (${String(u.fecha || '').slice(0, 10)})`).join('\n') || '(ninguno todavía)';
  const base = `Fichas de investigación (las más nuevas primero):\n${fichas.slice(0, 80).map(resumenFicha).join('\n')}\n\nTemas que Isi ya contó (no repetir):\n${usados}\n\nEscenas disponibles (usá solo estas, con datos que cumplan su esquema):\n${catalogo}`;
  const system = `${LINEA_EDITORIAL}\n\nTu tarea: elegir el tema más fuerte y más nuevo de las fichas que Isi todavía no contó y escribir un reel de 35 a 55 segundos.
Estructura: abre con un gancho (pregunta_gancho o entrada_con_dato) que nombra San Isidro; después Isi se presenta corto («Soy Isi y te lo cuento») dentro de la locución de la segunda escena; 3 a 5 escenas con los datos (cifra_animada para un número, comparacion para «Con Posse» vs «Ahora», grafico_barras si hay varias cifras comparables, beneficios para enumerar); cierra con cierre_cta (titulo corto, boton «Seguí a Isi», contacto «@isitecuenta»).
Cada escena lleva en datos.fuente o datos.contexto (si su esquema lo tiene) el medio del dato. Cada locución NO pasa el «locucion_max_caracteres» de su escena (contá los caracteres: si no entra, partila en dos escenas distintas). Las locuciones son frases cortas y naturales, para decir en voz alta; los números escritos como se dicen. Sin emojis.`;
  let g, errores = [];
  for (let i = 0; i < intentos; i++) {
    g = await claude.estructurado({ modelo: MODELOS.analista, maxTokens: 8000, herramienta: HERRAMIENTA_GUION, system,
      usuario: errores.length ? `${base}\n\nTu guion anterior:\n${JSON.stringify(g)}\n\nEl Estudio lo rechazó por esto; corregilo sin cambiar el tema:\n${errores.map((e) => `- ${e.ruta}: ${e.mensaje}`).join('\n')}` : base });
    const v = await estudio.validar(guionParaEstudio(g));
    if (v.valido) { errores = []; break; }
    errores = v.errores || [{ ruta: '(guion)', mensaje: 'inválido' }];
    log(`[narrador] guion rechazado (${i + 1}): ${errores.map((e) => e.mensaje).join(' | ').slice(0, 400)}`);
  }
  if (errores.length) throw new Error(`El guion no pasó las reglas del Estudio: ${errores.map((e) => `${e.ruta}: ${e.mensaje}`).join('; ').slice(0, 600)}`);
  log(`[narrador] tema: ${g.tema}`); etapa('guion');
  // 3) el video
  const res = await estudio.pieza(guionParaEstudio(g));
  const video = res.archivos.find((a) => /\.mp4$/i.test(a.nombre || a.url || ''));
  if (!video) throw new Error('El Estudio terminó sin video');
  const id = crypto.randomUUID();
  const archivo = await estudio.descargar(video.url, path.join(dir, `${id}.mp4`)); etapa('video');
  // 4) a ACM, para aprobar
  const reel = await acm.narrado({
    project_id: projectId, edicion_id: id, publico, title: `Isi · ${g.titulo}`.slice(0, 200), caption: g.caption, hashtags: g.hashtags,
    file_url: `${String(publicUrl || '').replace(/\/+$/, '')}/entregas/${path.basename(archivo)}`, duration: res.metadatos?.duracion_s,
    moment: { tema: g.tema, fuentes: g.fuentes, guion: g.bloques.map((b) => ({ tipo: b.tipo, locucion: b.locucion })), fichas_nuevas: nuevas.length },
  });
  log(`[narrador] listo: reel ${reel?.id}`);
  return { reel_id: reel?.id, tema: g.tema, fichas_nuevas: nuevas.length };
}
