// Rehacer con lo que pidió una persona: cuando alguien rechaza una edición en ACM y escribe qué cambiaría
// («los subtítulos tapan la cara», «más corto», «sin música»), el pedido se traduce a cambios de la receta y se vuelve a editar.
// Claude (Haiku) entiende el pedido; el código aplica los cambios y valida los límites. Sin Claude, se entiende lo básico por palabras.
import { MODELOS } from './claude.js';
import { OPCIONES, MIN_LARGO_S, aEstilo } from './recetas.js';

const r1 = (n) => Math.round(n * 10) / 10;
const FACTOR_LARGO = { completo: 1, medio: 0.7, corto: 0.45 };

export const SYSTEM_AJUSTE = `Sos editor de video de redes sociales en Argentina. Una persona del equipo rechazó una edición de un reel y escribió qué cambiaría; además puede haber dejado comentarios en segundos exactos del video. Traducí su pedido a cambios concretos de la receta de edición. Cambiá SOLO lo que pide (o lo que se deduce sin dudas); lo demás queda igual.
Opciones de la receta (todo el video):
- gancho (cómo arranca): directo | pregunta | adelanto | mejor
- subtitulos (el estilo): recuadro (mayúsculas con la palabra que suena sobre un recuadro) | placa (con fondo) | minimo (chicos, abajo) | frase (frase entera) | grande (letras grandes) | chango (mayúsculas medianas al medio, con contorno, sin fondo)
- karaoke (true/false): que la palabra que se dice se pinte en el momento en que se dice; va en cualquier estilo. Solo cambialo si pide sacarlo o ponerlo
- transicion (efecto en cada corte interno del reel, con su sonido): seco (sin efecto) | zoom (cambio de plano en los cortes, al centro del cuadro) | destello (flash blanco) | barrido (el cuadro entra de costado) | glitch (corrimiento de colores). «Sin transiciones» o «cortes secos» es seco
- zoom_auto (true/false): acercamientos automáticos que se alternan a lo largo de TODO el video. Solo si pide que «se acerque solo» o que no haya ningún acercamiento
- musica: energico | calido | sin
- ritmo: rapido (saca más pausas) | normal | lento. El ritmo NO hace zoom
- largo: completo | medio | corto (o un largo exacto en segundos con largo_s)
- recortar_inicio_s / recortar_fin_s: segundos a sacar del principio o del final si pide cortar ahí
- caption / hashtags / gancho_texto / portada_texto: solo si pide cambiar el texto
- portada_fondo (la IMAGEN de la portada): otra_foto (pide cambiar la portada, la foto o el fondo: lugar equivocado, se ve artificial, no le gusta; se busca otra foto real del lugar) | cuadro_video (pide que la portada sea una captura o un cuadro de ESTE video, o sacar la foto de fondo). Si pide una imagen de OTRO video (por ejemplo las tomas de drone), poné otra_foto y aclaralo en «no_se_puede»: todavía no se pueden usar cuadros de otros videos
Pedidos en un momento exacto («puntuales»), con segundos DEL VIDEO QUE VIO LA PERSONA (el reel editado, desde 0):
- zoom: acercar la imagen en ese tramo. a = cara (a la cara de quien aparece, lo normal si dice «a la cara», «primer plano», «acercá») | centro. escala de 1.1 a 1.6 (1.3 normal; «bien cerca» 1.5)
- texto: un cartel corto (hasta 40 letras) en ese tramo, con el texto que pidió
- cortar: sacar ese tramo del video
Convertí los tiempos a segundos: «minuto 1» = 60, «1:05» = 65, «el segundo 12» = 12, «del 10 al 15» = desde 10 hasta 15. Si da solo un instante, hasta_s = desde_s + 2,5 (cartel: + 3). Un comentario en un segundo exacto vale para ese segundo aunque el texto no lo diga.
Si algo no se puede hacer editando (por ejemplo, otra toma que no existe, mover la cámara, cambiar lo que dice la persona), no lo inventes: dejá esos cambios afuera y decilo en «no_se_puede».
En «entendido» escribí en una línea, en español rioplatense, qué vas a cambiar (con los segundos de los puntuales). No prometas nada que no esté en los cambios.
Todos los campos van siempre: lo que NO cambia va como «igual» en las opciones, "" en los textos, 0 en los números y [] en puntuales. portada_texto: si pide una frase exacta, copiala tal cual (hasta 40 letras). En un puntual, hasta_s 0 = solo un instante, escala 0 = la normal y texto "" si no es un cartel.`;

// Todos los campos son obligatorios: con veintipico de campos opcionales la API rechaza el formato de salida («Schema is too complex», 400)
// y el rehacer caía siempre en ajustePorPalabras sin que nadie se enterara. Lo que no cambia viaja como «igual», "", 0 o []; deSalida lo saca.
const IGUAL = 'igual';
const conIgual = (o) => ({ type: 'string', enum: [IGUAL, ...o] });
const SI_NO = conIgual(['con', 'sin']);
const PROPS_AJUSTE = {
  entendido: { type: 'string' },
  gancho: conIgual(OPCIONES.gancho),
  subtitulos: conIgual(OPCIONES.subtitulos),
  karaoke: SI_NO,
  transicion: conIgual(OPCIONES.transicion),
  musica: conIgual(OPCIONES.musica),
  ritmo: conIgual(OPCIONES.ritmo),
  largo: conIgual(OPCIONES.largo),
  largo_s: { type: 'number' },
  recortar_inicio_s: { type: 'number' },
  recortar_fin_s: { type: 'number' },
  caption: { type: 'string' },
  hashtags: { type: 'string' },
  gancho_texto: { type: 'string' },
  portada_texto: { type: 'string' },
  portada_fondo: conIgual(['otra_foto', 'cuadro_video']),
  zoom_auto: SI_NO,
  puntuales: {
    type: 'array',
    items: {
      type: 'object',
      properties: { tipo: { type: 'string', enum: ['zoom', 'texto', 'cortar'] }, desde_s: { type: 'number' }, hasta_s: { type: 'number' }, a: { type: 'string', enum: ['cara', 'centro'] }, escala: { type: 'number' }, texto: { type: 'string' } },
      required: ['tipo', 'desde_s', 'hasta_s', 'a', 'escala', 'texto'],
    },
  },
  no_se_puede: { type: 'string' },
};
export const HERRAMIENTA_AJUSTE = {
  name: 'ajuste',
  description: 'Los cambios a la receta que pidió la persona',
  input_schema: { type: 'object', properties: PROPS_AJUSTE, required: Object.keys(PROPS_AJUSTE) },
};
// La respuesta de Claude → los cambios que entiende aplicarAjuste: sin los «igual», "", 0 y [] de lo que no cambia; con/sin → true/false.
export function deSalida(c = {}) {
  const out = {};
  for (const [k, v] of Object.entries(c || {})) {
    if (v === IGUAL || v === null || v === undefined || (typeof v === 'string' && !v.trim()) || (typeof v === 'number' && !(v > 0)) || (Array.isArray(v) && !v.length)) continue;
    out[k] = k === 'karaoke' || k === 'zoom_auto' ? v === 'con' : v;
  }
  if (Array.isArray(out.puntuales)) out.puntuales = out.puntuales.map((p) => Object.fromEntries(Object.entries(p).filter(([k, v]) => k === 'tipo' || k === 'desde_s' || k === 'a' || (typeof v === 'number' ? v > 0 : String(v ?? '').trim()))));
  if (!out.entendido) out.entendido = '';
  return out;
}

// Tiempos escritos por una persona → segundos: «minuto 1», «min 1:05», «1:05», «0:45», «segundo 12», «en el 12», «a los 12 s», «del 10 al 15».
// Devuelve [{ desde_s, hasta_s|null }] en el orden en que aparecen.
const T_COLON = '\\d{1,2}:\\d{2}', T_NUM = '\\d+(?:[.,]\\d+)?(?![\\d:])';
const T_UNO = `(?:(?:minuto|min)s?\\s*(${T_COLON}|${T_NUM})|(${T_COLON})|(?:segundo|seg|el|los|en el)\\s+(${T_NUM})(?:\\s*(?:s|seg\\w*))?|(${T_NUM})\\s*(?:s\\b|seg\\w*))`;
const aSeg = (x, minutos) => { const v = String(x).includes(':') ? String(x).split(':').map(Number).reduce((a, n) => a * 60 + n, 0) : Number(String(x).replace(',', '.')); return minutos && !String(x).includes(':') ? v * 60 : v; };
const valorDe = (m, o = 0) => (m[o + 1] !== undefined ? aSeg(m[o + 1], true) : m[o + 2] !== undefined ? aSeg(m[o + 2]) : m[o + 3] !== undefined ? aSeg(m[o + 3]) : m[o + 4] !== undefined ? aSeg(m[o + 4]) : null);
export function tiemposDelTexto(texto) {
  const t = String(texto || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const out = [], usados = [];
  const rango = new RegExp(`(?:del?|desde)\\s+${T_UNO}\\s*(?:al?|hasta|-|–)\\s*${T_UNO}`, 'g');
  for (const m of t.matchAll(rango)) {
    const a = valorDe(m, 0), b = valorDe(m, 4);
    if (a !== null && b !== null && b > a) { out.push({ desde_s: a, hasta_s: b, i: m.index }); usados.push([m.index, m.index + m[0].length]); }
  }
  // «del 10 al 15», «del 0:10 al 0:15»: números sueltos dentro de un rango también son segundos
  // también «del segundo 8 al 11» y «del minuto 1 al 2» (la unidad va una vez, adelante)
  const UNIDAD = '(?:(?:el\\s+)?(segundo|seg|minuto|min)s?\\s+)?';
  for (const m of t.matchAll(new RegExp(`(?:del?|desde)\\s+${UNIDAD}(${T_COLON}|${T_NUM})\\s*(?:al?|hasta|-|–)\\s*(?:(?:el\\s+)?(?:segundo|seg|minuto|min)s?\\s+)?(${T_COLON}|${T_NUM})`, 'g'))) {
    if (usados.some(([x, y]) => m.index >= x && m.index < y)) continue;
    const enMin = /^min/.test(m[1] || '');
    const comoSeg = (x) => (enMin && !x.includes(':') ? aSeg(x) * 60 : aSeg(x));
    const a = comoSeg(m[2]), b = comoSeg(m[3]);
    if (b > a) { out.push({ desde_s: a, hasta_s: b, i: m.index }); usados.push([m.index, m.index + m[0].length]); }
  }
  for (const m of t.matchAll(new RegExp(T_UNO, 'g'))) {
    if (usados.some(([x, y]) => m.index >= x && m.index < y)) continue;
    const a = valorDe(m, 0);
    if (a !== null && Number.isFinite(a)) out.push({ desde_s: a, hasta_s: null, i: m.index });
  }
  return out.sort((x, y) => x.i - y.i).map(({ desde_s, hasta_s }) => ({ desde_s, hasta_s }));
}

export const DURACION_ZOOM_S = 2.5, DURACION_CARTEL_S = 3;
const sinTildes = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const PIDE_SIN_ZOOM = /sin (el |los )?zoom|sac(a|ar|ale|arle|á)? (el |los )?zoom|quit(a|ar|ale|á)? (el |los )?zoom|no (quiero |pongas |hagas )?(el |los |ningun |un )?zoom|(mucho|demasiado) zoom|zoom (molesta|de mas|no va|no me gusta)|se zumea|se acerca solo/;
const PIDE_ZOOM_PUNTUAL = /zoom|acerc|acerq|primer plano|plano (mas )?cerrado|mas cerca/;
const PIDE_CORTAR = /\b(corta|cortar|cortá|cortale|saca|sacar|sacá|sacale|quita|quitar|quitá|elimina|borra)\b.*\b(parte|tramo|pedazo|esto|eso|ese|esa|del?|desde)\b|\bsobra\b/;
const PIDE_CARTEL = /(cartel|texto|que diga|escrib|poné|pone|ponele)\s*(que diga\s*)?[«"“']([^»"”']{1,40})[»"”']/;

// Pedidos puntuales sin Claude: el pedido y cada comentario en un segundo. Los segundos son del video que vio la persona.
export function puntualesPorPalabras(pedido, comentarios = []) {
  const fuentes = [{ texto: pedido, segundo: null }, ...comentarios.map((c) => ({ texto: c.texto, segundo: Number(c.segundo) }))];
  const out = [];
  for (const f of fuentes) {
    const t = sinTildes(f.texto);
    const tiempos = tiemposDelTexto(f.texto);
    const cuando = tiempos.length ? tiempos : Number.isFinite(f.segundo) ? [{ desde_s: f.segundo, hasta_s: null }] : [];
    if (!cuando.length) continue;
    const cartel = String(f.texto || '').match(/(?:cartel|texto|que diga|escrib\w*|pon[eé]\w*)\s*(?:que diga\s*)?[«"“']([^»"”']{1,40})[»"”']/i);
    for (const w of cuando) {
      if (cartel) out.push({ tipo: 'texto', desde_s: w.desde_s, hasta_s: w.hasta_s ?? w.desde_s + DURACION_CARTEL_S, texto: cartel[1].trim() });
      else if (PIDE_CORTAR.test(t) && !PIDE_ZOOM_PUNTUAL.test(t)) { if (w.hasta_s !== null) out.push({ tipo: 'cortar', desde_s: w.desde_s, hasta_s: w.hasta_s }); }
      else if (PIDE_ZOOM_PUNTUAL.test(t) && !PIDE_SIN_ZOOM.test(t)) out.push({ tipo: 'zoom', desde_s: w.desde_s, hasta_s: w.hasta_s ?? w.desde_s + DURACION_ZOOM_S, a: /centro/.test(t) ? 'centro' : 'cara', escala: /bien cerca|muy cerca|mas cerca|bien cerrado/.test(t) ? 1.5 : 1.3 });
    }
  }
  return out;
}

// Lo básico sin Claude: palabras clave del pedido (y los comentarios en un segundo, para lo puntual)
export function ajustePorPalabras(pedido, receta = {}, comentarios = []) {
  const t = sinTildes(pedido);
  const c = {}, dijo = [];
  const puntuales = puntualesPorPalabras(pedido, comentarios);
  if (/sin musica|saca(r|le)? la musica|musica (molesta|fuerte|no va)|no .*musica/.test(t)) { c.musica = 'sin'; dijo.push('sin música'); }
  else if (/musica/.test(t) && OPCIONES.musica.length > 1) { c.musica = receta.musica?.clima === 'energico' ? 'calido' : 'energico'; dijo.push('otra música'); }
  if (/sin karaoke|saca(r|le)? el karaoke|no .*palabra por palabra/.test(t)) { c.karaoke = false; dijo.push('sin karaoke'); }
  else if (/karaoke|palabra por palabra/.test(t)) { c.karaoke = true; dijo.push('con karaoke'); }
  if (/subtitul|letras?|texto en pantalla/.test(t)) {
    if (/grande|no se lee|chic/.test(t)) c.subtitulos = 'grande';
    else if (/\btap(a|e|an|en|ando)\b|molest|much/.test(t)) c.subtitulos = 'minimo';
    else { const o = OPCIONES.subtitulos; c.subtitulos = o[(o.indexOf(aEstilo(receta.subtitulos)) + 1) % o.length]; }
    dijo.push(`subtítulos «${c.subtitulos}»`);
  }
  if (/mas corto|muy largo|es largo|acorta/.test(t) || (/recorta/.test(t) && !puntuales.some((p) => p.tipo === 'cortar'))) { c.largo = 'corto'; dijo.push('más corto'); }
  else if (/mas largo|muy corto|completo/.test(t)) { c.largo = 'completo'; dijo.push('más largo'); }
  if (/lento|calma|tranqui/.test(t)) { c.ritmo = 'lento'; dijo.push('ritmo más lento'); }
  else if (/rapido|dinamic|aburr/.test(t)) { c.ritmo = 'rapido'; dijo.push('ritmo más rápido'); }
  // transiciones de los cortes: «sin transiciones», «con zoom en los cortes», «ponele destello», «más glitch»…
  const TRANS = [['destello', /destello|flash/], ['barrido', /barrido|swipe|deslizad/], ['glitch', /glitch|interferencia/], ['zoom', /(con|pone(le|les)?|agrega(le|les)?|mete(le|les)?|usa(r)?|cambia(r)? (a|por)|mas) (el |un |los |las )?(\w+ ){0,2}zoom (en|entre) (los |cada )?(corte|cambio)|^con zoom$|zoom (en|entre) (los |cada )?(corte|cambio)|transicion(es)? (de |con |tipo )?(el )?zoom|zoom .*transicion/]];
  const pidioSeco = /sin (las )?transicion|sac(a|ar|ale|arle)? (las |la )?transicion|quit(a|ar|ale)? (las |la )?transicion|cortes? secos?|transicion(es)? (molest|de mas|no va|no me gust)|(muchos?|demasiad[ao]s?) (efectos|transicion)/.test(t);
  const tipo = TRANS.find(([, re]) => re.test(t.trim()))?.[0];
  if (pidioSeco) { c.transicion = 'seco'; dijo.push('sin transiciones'); }
  else if (tipo) { c.transicion = tipo; dijo.push(`transición «${tipo}»`); }
  else if (/transicion/.test(t)) { const rot = OPCIONES.transicion.filter((x) => x !== 'seco'), i = rot.indexOf(receta.transicion); c.transicion = rot[(i + 1) % rot.length]; dijo.push(`transición «${c.transicion}»`); }
  // «sin zoom» SOLO si lo pide en negativo («sin zoom», «sacá el zoom», «se zumea solo»): un «zoom a la cara» es un pedido puntual, no lo contrario
  if (PIDE_SIN_ZOOM.test(t) && !c.transicion) {
    if (receta.transicion === 'zoom') { c.transicion = 'seco'; dijo.push('sin zoom (cortes secos)'); }
    else { c.zoom_auto = false; dijo.push('sin zoom'); }
  }
  // «la portada que diga: X», «portada con la frase "X"»: el texto tal cual (sin el pedido alrededor)
  const portada = /portada/.test(t) && String(pedido).match(/(?:que diga|con la frase|con el texto|diga|poné|pone|ponele)\s*(?:exactamente|textual|esto)?\s*[:«"“']\s*([^»"”']{1,40})/i);
  if (portada) { c.portada_texto = portada[1].trim(); dijo.push(`portada «${c.portada_texto}»`); }
  else if (/portada/.test(t) && /(cuadro|captura|imagen|foto)( \w+)? (de este|del) video/.test(t)) { c.portada_fondo = 'cuadro_video'; dijo.push('portada con un cuadro del video'); }
  else if (/portada/.test(t) && /fondo|foto|imagen|lugar|artificial|cambi|otra/.test(t) && !/texto|titulo|frase|letra/.test(t)) { c.portada_fondo = 'otra_foto'; dijo.push('otra foto de portada'); }
  if (puntuales.length) {
    c.puntuales = puntuales;
    for (const p of puntuales) dijo.push(p.tipo === 'zoom' ? `zoom ${p.a === 'centro' ? 'al centro' : 'a la cara'} en ${mmss(p.desde_s)}` : p.tipo === 'texto' ? `cartel «${p.texto}» en ${mmss(p.desde_s)}` : `cortar de ${mmss(p.desde_s)} a ${mmss(p.hasta_s)}`);
  } else if (PIDE_ZOOM_PUNTUAL.test(t) && !PIDE_SIN_ZOOM.test(t) && !c.transicion) {
    // pide un zoom pero no dice cuándo: no se inventa el momento
    c.no_se_puede = 'Pediste un zoom pero no dijiste en qué segundo: escribilo con el tiempo (por ejemplo «en el 0:12, zoom a la cara») o dejá un comentario en ese segundo.';
  }
  return { ...c, entendido: dijo.length ? `Cambio: ${dijo.join(', ')}.` : '' };
}
const mmss = (s) => { const t = Math.round(Number(s) || 0); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

// Segundo del video que vio la persona (el reel editado, con el adelanto) → segundo del crudo, con el resultado del Estudio de esa versión.
// Sin resultado (versiones viejas), se aproxima desde el arranque. null si cae en el adelanto (es otra parte del crudo, no se puede marcar ahí).
export function editadoACrudo(t, resultado, receta = {}, momento = {}) {
  const ad = Number(resultado?.adelanto?.duracion_s) || 0;
  if (t < ad) return null;
  const x = t - ad;
  const segs = resultado?.recorte?.segmentos;
  if (!Array.isArray(segs) || !segs.length) return r1((receta.gancho?.desde_s ?? momento.inicio_s ?? 0) + x);
  let acum = 0, clip = null;
  for (const s of segs) { const l = s.fin_s - s.inicio_s; if (x <= acum + l) { clip = s.inicio_s + Math.max(0, x - acum); break; } acum += l; }
  if (clip === null) clip = segs[segs.length - 1].fin_s;
  const piezas = resultado.recorte.piezas;
  if (Array.isArray(piezas) && piezas.length) {
    let a = 0;
    for (const p of piezas) { if (clip <= a + p.largo + 1e-6) return Math.round((p.desde + clip - a) * 1000) / 1000; a += p.largo; }
    const u = piezas[piezas.length - 1]; return Math.round((u.desde + u.largo) * 1000) / 1000;
  }
  return Math.round(((resultado.recorte.inicio_s ?? 0) + clip) * 1000) / 1000;
}

export const MAX_PUNTUALES = 12;
// Aplica los cambios a la receta con los límites del Estudio (largo entre 12 s y lo disponible; recortes dentro del momento).
// `aCrudo(t)` pasa un segundo del video visto a uno del crudo (los puntuales se guardan en segundos del crudo: no se corren si cambia el ritmo).
// Texto de portada pedido → lo que el Estudio dibuja de verdad: titular y placa usan linea1/linea2, pregunta y cita usan frase, Chango sus
// propias líneas (antes solo cambiaba `texto`, que esos estilos no muestran, y la portada salía igual). «Limpia» no lleva texto: pasa a titular.
// La frase va tal cual: la mitad de las palabras (redondeando para arriba) arriba y el resto abajo (enorme).
export function portadaConTexto(portada = {}, texto = '') {
  const t = String(texto).replace(/\s+/g, ' ').trim().slice(0, 40);
  const p = { ...(portada || {}), texto: t };
  const pal = t.split(' ').filter(Boolean);
  const corte = pal.length >= 2 ? Math.ceil(pal.length / 2) : 0; // el remate de abajo va enorme: con 3 palabras, 2 arriba y 1 abajo
  let linea1 = pal.slice(0, corte).join(' '), linea2 = pal.slice(corte).join(' ');
  if (linea2.length > 30) { linea1 = t; linea2 = ''; } // no entra abajo: va entera arriba (hasta 40)
  if (p.estilo === 'pregunta' || p.estilo === 'cita') { p.frase = t; delete p.linea1; delete p.linea2; }
  else {
    if (p.estilo === 'limpia') p.estilo = 'titular';
    delete p.frase;
    if (linea1) p.linea1 = linea1; else delete p.linea1;
    if (linea2) p.linea2 = linea2; else delete p.linea2;
  }
  if (p.chango) {
    // Chango exige las dos líneas: con una sola palabra no hay Chango y sale el titular de respaldo con la frase
    if (linea1 && linea2) p.chango = { ...p.chango, linea1, linea2 };
    else delete p.chango;
  }
  return p;
}

// La portada pasa a un cuadro del propio video (sin foto de fondo). Si ya era un cuadro, se elige otro instante.
export function portadaDelVideo(receta) {
  const n = JSON.parse(JSON.stringify(receta || {})), p = n.portada || {};
  if (p.chango) { delete p.chango; p.estilo = 'titular'; n.variables = { ...(n.variables || {}), portada_estilo: 'titular' }; }
  else { const l = n.largo_s || 12, s = p.segundo_s ?? 0; p.segundo_s = r1(s < l / 2 ? l * 0.7 : l * 0.25); }
  n.portada = p;
  return n;
}

export function aplicarAjuste(receta, c = {}, momento = {}, aCrudo = null) {
  const n = JSON.parse(JSON.stringify(receta || {}));
  const v = { ...(n.variables || {}) };
  const desde0 = n.gancho?.desde_s ?? momento.inicio_s ?? 0, fin = momento.fin_s ?? desde0 + (n.largo_s || 30);
  if (c.gancho && OPCIONES.gancho.includes(c.gancho)) {
    const ad = n.gancho?.adelanto;
    if (c.gancho === 'mejor') { if (ad) { ad.modo = c.gancho; v.gancho = c.gancho; delete n.gancho.texto; } } // sin una frase elegida no hay adelanto que armar
    else { v.gancho = c.gancho; if (n.gancho) delete n.gancho.adelanto; if (c.gancho === 'directo' && n.gancho) delete n.gancho.texto; }
  }
  if (c.subtitulos && OPCIONES.subtitulos.includes(aEstilo(c.subtitulos))) { n.subtitulos = aEstilo(c.subtitulos); v.subtitulos = n.subtitulos; }
  if (typeof c.karaoke === 'boolean') { n.karaoke = c.karaoke; v.karaoke = c.karaoke ? 'con' : 'sin'; }
  if (c.transicion && OPCIONES.transicion.includes(c.transicion)) { n.transicion = c.transicion; v.transicion = c.transicion; }
  if (c.musica && OPCIONES.musica.includes(c.musica)) { n.musica = c.musica === 'sin' ? null : { clima: c.musica, volumen: n.musica?.volumen ?? 0.25 }; v.musica = c.musica; }
  if (c.ritmo && OPCIONES.ritmo.includes(c.ritmo)) { n.ritmo = c.ritmo; v.ritmo = c.ritmo; }
  if (c.quitar_zoom || c.zoom_auto === false) n.zoom = false;
  if (c.zoom_auto === true) n.zoom = true;
  // recortes: se corre el arranque y/o se acorta el final, sin salir del momento
  let desde = desde0;
  if (Number(c.recortar_inicio_s) > 0) { desde = Math.min(fin - MIN_LARGO_S, desde0 + Number(c.recortar_inicio_s)); n.gancho = { ...(n.gancho || {}), desde_s: r1(Math.max(desde0, desde)) }; }
  const disp = Math.max(MIN_LARGO_S, fin - (n.gancho?.desde_s ?? desde));
  let largo = n.largo_s || disp;
  if (c.largo && FACTOR_LARGO[c.largo]) { largo = disp * FACTOR_LARGO[c.largo]; v.largo = c.largo; }
  if (Number(c.largo_s) > 0) largo = Number(c.largo_s);
  if (Number(c.recortar_fin_s) > 0) largo = Math.min(largo, (n.largo_s || disp) - Number(c.recortar_fin_s));
  const tope = Number(n.marca?.largo_max_s) >= 6 ? Math.min(90, Number(n.marca.largo_max_s)) : 90;
  n.largo_s = r1(Math.min(tope, disp, Math.max(Math.min(MIN_LARGO_S, disp), largo)));
  if (n.portada) n.portada = { ...n.portada, segundo_s: r1(Math.min(n.portada.segundo_s ?? 0, n.largo_s - 0.5)) };
  for (const k of ['caption', 'hashtags']) if (typeof c[k] === 'string' && c[k].trim()) n[k] = c[k].trim();
  if (typeof c.gancho_texto === 'string' && c.gancho_texto.trim() && v.gancho !== 'directo' && !n.gancho?.adelanto) n.gancho = { ...(n.gancho || {}), texto: c.gancho_texto.trim().slice(0, 60) };
  if (typeof c.portada_texto === 'string' && c.portada_texto.trim()) n.portada = portadaConTexto(n.portada, c.portada_texto);
  if (c.portada_fondo === 'cuadro_video') { const q = portadaDelVideo(n); n.portada = q.portada; if (q.variables?.portada_estilo) v.portada_estilo = q.variables.portada_estilo; }
  // puntuales: del video visto al crudo; los que caen en el adelanto o no tienen tiempo válido quedan en `descartados`
  const descartados = [];
  if (Array.isArray(c.puntuales) && c.puntuales.length) {
    const conv = aCrudo || ((t) => r1(desde0 + t));
    const nuevos = [], cortes = [];
    for (const p of c.puntuales.slice(0, MAX_PUNTUALES)) {
      const d = Number(p?.desde_s);
      if (!Number.isFinite(d) || d < 0 || !['zoom', 'texto', 'cortar'].includes(p?.tipo)) continue;
      const dur = p.tipo === 'texto' ? DURACION_CARTEL_S : DURACION_ZOOM_S;
      const h = Number(p.hasta_s) > d ? Math.min(Number(p.hasta_s), d + 30) : d + dur;
      const a = conv(d), b = conv(h);
      if (a === null || b === null || !(b > a)) { descartados.push(p); continue; }
      if (p.tipo === 'cortar') cortes.push({ desde_s: a, hasta_s: b });
      else if (p.tipo === 'texto') { const tx = String(p.texto || '').trim().slice(0, 40); if (tx) nuevos.push({ tipo: 'texto', desde_s: a, hasta_s: b, texto: tx }); else descartados.push(p); }
      else nuevos.push({ tipo: 'zoom', desde_s: a, hasta_s: b, a: p.a === 'centro' ? 'centro' : 'cara', escala: Math.min(1.6, Math.max(1.1, Number(p.escala) || 1.3)) });
    }
    // un puntual nuevo reemplaza a uno viejo del mismo tipo que se le pisa
    const viejos = (Array.isArray(n.puntuales) ? n.puntuales : []).filter((o) => !nuevos.some((x) => x.tipo === o.tipo && x.desde_s < o.hasta_s && o.desde_s < x.hasta_s));
    const todos = [...viejos, ...nuevos].sort((x, y) => x.desde_s - y.desde_s).slice(0, MAX_PUNTUALES);
    if (todos.length) n.puntuales = todos;
    if (cortes.length) n.cortes_pedidos = [...(Array.isArray(n.cortes_pedidos) ? n.cortes_pedidos : []), ...cortes].slice(0, MAX_PUNTUALES);
  }
  if (Object.keys(v).length) n.variables = v;
  if (descartados.length) Object.defineProperty(n, '_descartados', { value: descartados, enumerable: false });
  return n;
}

// lo que cambió de verdad entre dos recetas (para no entregar lo mismo diciendo que se cambió)
const firma = (r) => JSON.stringify({ ...r, variables: undefined, caption: r?.caption, hashtags: r?.hashtags });
export const huboCambios = (antes, despues) => firma(antes) !== firma(despues);

// ajustar({ receta, pedido, momento, palabras, comentarios, resultado }) → { receta, entendido, no_se_puede? }
// Si no hay ningún cambio que hacer, `receta` queda igual y `no_se_puede` dice por qué: el corredor avisa en vez de entregar lo mismo.
// Una edición vieja con una música que ya no se ofrece (recetas.js: sin música desde el 21/12) sale sin música al rehacerla.
// Va después de comparar con la receta sin pedido: «sin música» sigue contando como cambio.
function sinMusicaApagada(r) {
  if (!r.musica || OPCIONES.musica.includes(r.musica.clima)) return r;
  r.musica = null; // se cambia en el lugar: copiarla perdería _descartados (no enumerable)
  if (r.variables) r.variables = { ...r.variables, musica: 'sin' };
  return r;
}
export function crearAjustar({ claude } = {}) {
  return async function ajustar({ receta, pedido, momento = {}, palabras = [], comentarios = [], resultado = null }) {
    let c;
    const coms = (comentarios || []).filter((x) => String(x?.texto || '').trim()).slice(0, 30);
    if (claude) {
      const dicho = palabras.map((p) => p.palabra ?? p.texto ?? '').join(' ').slice(0, 4000);
      const durVisto = Number(resultado?.duracion_s) || null;
      const usuario = `Pedido de la persona: «${String(pedido).slice(0, 2000)}»${coms.length ? `\nComentarios en segundos del video:\n${coms.map((x) => `- segundo ${x.segundo}: «${String(x.texto).slice(0, 300)}»`).join('\n')}` : ''}\n\nReceta actual: ${JSON.stringify({ gancho: receta?.variables?.gancho, subtitulos: aEstilo(receta?.subtitulos), karaoke: receta?.karaoke !== false, transicion: receta?.transicion || 'seco', zoom_auto: receta?.zoom === true, musica: receta?.musica?.clima || 'sin', ritmo: receta?.ritmo, largo_s: receta?.largo_s, caption: receta?.caption, hashtags: receta?.hashtags, gancho_texto: receta?.gancho?.texto, portada_texto: receta?.portada?.texto, portada_imagen: receta?.portada?.chango ? 'foto de fondo con la persona recortada' : 'cuadro del video' })}\nEl momento dura ${r1((momento.fin_s ?? 0) - (momento.inicio_s ?? 0))} s${durVisto ? ` y el video que vio la persona dura ${r1(durVisto)} s` : ''}${resultado?.adelanto?.duracion_s ? ` (los primeros ${r1(resultado.adelanto.duracion_s)} s son el adelanto)` : ''}.\nLo que se dice: ${dicho}`;
      try { c = deSalida(await claude.estructurado({ modelo: MODELOS.textos, system: SYSTEM_AJUSTE, usuario, herramienta: HERRAMIENTA_AJUSTE, maxTokens: 1500, esfuerzo: 'low' })); }
      catch (err) { console.error(`[ajuste] Claude falló, sigo por palabras: ${String(err?.message || err).slice(0, 300)}`); c = null; }
    }
    if (!c) c = ajustePorPalabras(pedido, receta, coms);
    const aCrudo = (t) => editadoACrudo(t, resultado, receta, momento);
    const nueva = sinMusicaApagada(aplicarAjuste(receta, c, momento, aCrudo));
    const desc = nueva._descartados || [];
    const avisos = [c.no_se_puede, desc.length ? `${desc.length === 1 ? 'Un pedido puntual cae' : `${desc.length} pedidos puntuales caen`} en el adelanto del principio o no tiene un segundo válido: no se puede marcar ahí.` : ''].filter((x) => String(x || '').trim());
    // contra la receta pasada por aplicarAjuste sin pedido: si solo se recalcula el largo (15,3 → 15 s) no es un cambio y no se entrega lo mismo
    // la foto nueva la busca el corredor (cambiarPortada): acá solo se avisa que la pidieron
    const otraFoto = c.portada_fondo === 'otra_foto';
    if (!otraFoto && !huboCambios(aplicarAjuste(receta, {}, momento, aCrudo), nueva)) {
      return { receta, entendido: String(c.entendido || '').slice(0, 300), no_se_puede: (avisos.join(' ') || 'No entendí qué cambiar: escribilo de otra forma (por ejemplo «sin música» o «en el 0:12, zoom a la cara»).').slice(0, 400) };
    }
    return { receta: nueva, ...(otraFoto ? { portada_fondo: 'otra_foto' } : {}), entendido: [String(c.entendido || '').trim(), ...avisos].filter(Boolean).join(' ').slice(0, 400) };
  };
}
