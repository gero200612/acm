// Armar las 3 recetas de un momento. Las variables (gancho, subtítulos, música/ritmo, largo/portada) las decide el código;
// Claude (Haiku) solo escribe los textos: caption, hashtags, texto del gancho y de la portada.
import { MODELOS } from './claude.js';
import { SYSTEM_TEXTOS, HERRAMIENTA_TEXTOS, usuarioTextos } from './prompts.js';
import { cierraFrase, finDeFrase, inicioDeFrase } from './frases.js';

export const OPCIONES = {
  // directo: arranca como siempre; pregunta/adelanto: cartel arriba (adelanto además salta el comienzo); (el gancho «negro», pantalla negra con la frase, se sacó: lo guardado con ese nombre vale como «mejor»)
  // fuerte de más adelante (se oye y se lee en grande) y después el reel; mejor: ~2 s del video real de esa frase (con su sonido) y después el reel
  gancho: ['directo', 'pregunta', 'adelanto', 'mejor'],
  // Estilos de subtítulo. El karaoke ya no es un estilo sino un modo (`receta.karaoke`): la palabra que se dice se pinta en el momento en que se dice, en cualquier estilo.
  subtitulos: ['recuadro', 'placa', 'minimo', 'frase', 'grande', 'chango'],
  // Sin música desde el 21/12 (Gero): la del banco es CC BY y obliga a poner el crédito en el texto de la publicación; CC0 que sirva casi no hay.
  // Para volver a prenderla: ['energico', 'calido', 'sin'] y decidir dónde va el crédito (musica.js, conCredito).
  musica: ['sin'],
  ritmo: ['rapido', 'normal', 'lento'],
  largo: ['completo', 'medio', 'corto'],
  // Transición en cada corte interno del reel (donde se sacan pausas y entre tramos de un tema partido), con su sonido bajo la voz; el Estudio pone como mucho una cada 2,5 s. seco = corte a secas
  transicion: ['seco', 'zoom', 'destello', 'barrido', 'glitch'],
  // Portada estilo Chango (portadas.js): tinte (luz), plano y de qué lado va la persona. Se aprenden con el 👍/👎 de la portada.
  portada_luz: ['calido', 'neutro', 'frio', 'noche'], // tinte de la foto de fondo; «noche» solo si la foto ya es de noche (portadas.js lo resuelve)
  portada_plano: ['lejos', 'medio', 'cerca'],
  portada_lado: ['izq', 'der', 'centro'],
  // Estilo de la portada (ver estudio/src/editar/portada-estilos.ts): chango (persona recortada sobre una foto del lugar) y los sacados de las
  // portadas reales del dirigente: titular (dos colores), pregunta (chica en el medio), cita (textual, con franja), placa (título enorme arriba), limpia (sin texto).
  portada_estilo: ['chango', 'titular', 'pregunta', 'cita', 'placa', 'limpia'],
};
const DIMS = Object.keys(OPCIONES);
// «karaoke» era un estilo: ahora es el estilo `recuadro` con el karaoke encendido. Lo guardado con el nombre viejo (aprendizajes, estilos de público, recetas pendientes) vale como `recuadro`.
export const aEstilo = (x) => (x === 'karaoke' ? 'recuadro' : x);
// El karaoke va encendido siempre, salvo que el estilo del público lo apague (estilo.karaoke = ['no']; con ['si'] o ['si','no'] queda encendido).
export const karaokeDe = (estilo) => !(Array.isArray(estilo?.karaoke) && estilo.karaoke.length > 0 && !estilo.karaoke.includes('si'));
// Los tipos de gancho que se reparten entre las 3 versiones de cada momento (para medir cuál rinde): «lo mejor primero» y con cartel (pregunta), alternando (2 y 1, o 1 y 2) entre momentos
// Todas las versiones llevan gancho (Gero): nunca «directo» en el reparto.
export const GANCHOS_DE_PRUEBA = ['mejor', 'pregunta'];
export const GANCHOS_CON_ADELANTO = ['mejor'];
const FACTOR_LARGO = { completo: 1, medio: 0.7, corto: 0.45 };
const POS_PORTADA = { completo: 0.4, medio: 0.25, corto: 0.1 };
const VOLUMEN = 0.25;
export const MIN_LARGO_S = 12, MIN_LARGO_VISUAL_S = 6; // un momento sin habla puede ser de 6 s

// Los aprendizajes llegan vacíos hoy; pueden venir como objeto o como lista de objetos (se juntan, gana el último). Vacío = sin aprendizajes.
export function normalizarAprendizajes(a) {
  const lista = Array.isArray(a) ? a : a && typeof a === 'object' ? [a] : [];
  const out = {};
  for (const o of lista) for (const k of [...DIMS, 'horario', 'karaoke']) if (o && typeof o[k] === 'string' && o[k].trim()) out[k] = o[k].trim();
  if (out.karaoke && !['con', 'sin'].includes(out.karaoke)) delete out.karaoke; // el karaoke aprendido es con o sin; no es una dimensión de OPCIONES
  // el horario viene por red ({instagram: '20:00'}); no sirve para armar recetas, pero el elector de momentos lo lee
  for (const o of lista) if (o && o.horario && typeof o.horario === 'object' && Object.keys(o.horario).length) out.horario = { ...o.horario };
  if (out.subtitulos) out.subtitulos = aEstilo(out.subtitulos);
  if (out.gancho === 'negro') out.gancho = 'mejor'; // el gancho negro se sacó
  return out;
}

// Estilo de un público: por cada dimensión, qué opciones se permiten (vacío o desconocido = todas).
export function opcionesPermitidas(estilo) {
  const o = {};
  for (const d of DIMS) { const l = Array.isArray(estilo?.[d]) ? [...new Set(estilo[d].map((x) => (d === 'subtitulos' ? aEstilo(x) : x)).filter((x) => OPCIONES[d].includes(x)))] : []; o[d] = l.length ? l : OPCIONES[d]; }
  return o;
}

// qué variables ganadoras sirven para armar recetas (solo valores permitidos)
function ganadoras(a, O = OPCIONES) {
  const n = normalizarAprendizajes(a), g = {};
  for (const d of DIMS) if (n[d] && (O[d].includes(n[d]))) g[d] = n[d];
  return g;
}

// El estilo del público deja apagar el karaoke (estilo.karaoke trae 'no'; con solo ['si'] queda siempre encendido)
const puedeSinKaraoke = (estilo) => !(Array.isArray(estilo?.karaoke) && estilo.karaoke.length > 0 && !estilo.karaoke.includes('no'));
// Las elecciones de las 3 versiones: [{gancho, subtitulos, musica, ritmo, largo, transicion, karaoke, explora}]. `estilo` limita las opciones (el del público del fragmento).
// Karaoke: el del estilo del público; si lo aprendido dice que ganó «sin» y el estilo deja apagarlo, las 2 versiones que siguen a la ganadora van sin karaoke
// y la tercera (la que explora) queda como el estilo manda: no se apaga el karaoke para explorar.
export function elegirVariables({ semilla = 0, aprendizajes, estilo, gancho, largo } = {}) {
  const karaoke = karaokeDe(estilo);
  const sin = karaoke && puedeSinKaraoke(estilo) && normalizarAprendizajes(aprendizajes).karaoke === 'sin';
  // largo: un momento que viene de un pedido con minutos va siempre «completo» (el equipo pidió ese tramo): se diferencian en el resto
  const vs = elegirEstilos({ semilla, aprendizajes, estilo, gancho }).map((v) => ({ ...v, ...(largo ? { largo } : {}), karaoke: sin && !v.explora ? false : karaoke }));
  // cada momento lleva al menos una portada Chango (Gero 12/12: «no hay portadas con IA»; rotando entre 6 estilos salían 2 de 9), si el estilo del público la deja
  if (opcionesPermitidas(estilo).portada_estilo.includes('chango') && !vs.some((v) => v.portada_estilo === 'chango')) vs[Math.floor((Math.abs(Math.trunc(semilla)) || 0) / 3) % vs.length].portada_estilo = 'chango'; // la que se reemplaza rota, así entre momentos siguen apareciendo los 6
  return vs;
}
function elegirEstilos({ semilla = 0, aprendizajes, estilo, gancho: pedido } = {}) {
  const O = opcionesPermitidas(estilo);
  const elegir = (d, i) => O[d][((i % O[d].length) + O[d].length) % O[d].length];
  const otroDistinto = (d, actual) => { const o = O[d]; const i = o.indexOf(actual); return o[(i + 1) % o.length]; };
  const s = Math.abs(Math.trunc(semilla)) || 0, g = ganadoras(aprendizajes, O);
  // el karaoke ganador «sin» también cuenta como algo aprendido (hay una ganadora que seguir y una versión que explora)
  const hay = Object.keys(g).length > 0 || (karaokeDe(estilo) && puedeSinKaraoke(estilo) && normalizarAprendizajes(aprendizajes).karaoke === 'sin');
  // sin aprendizajes: cada dimensión rota con su propio desfase, así las 3 difieren y, entre momentos, se reparten parejo
  const rotada = (i) => ({ gancho: elegir('gancho', s + i), subtitulos: elegir('subtitulos', 3 * s + i), musica: elegir('musica', s + i + 1), ritmo: elegir('ritmo', s + i + 1), largo: elegir('largo', s + i + 2), transicion: elegir('transicion', s + i + 3), portada_luz: elegir('portada_luz', s + i), portada_plano: elegir('portada_plano', s + i + 1), portada_lado: elegir('portada_lado', s + i + 2), portada_estilo: elegir('portada_estilo', 2 * s + i) });
  // el reparto de ganchos es fijo (uno de cada tipo) mientras el estilo del público deje usarlos; los aprendizajes no lo pisan: es lo que se está probando
  // Un gancho que pidió el equipo («en blanco y negro» → mejor) va en las tres. Si no, se reparten los de prueba que el estilo deje usar (sin «directo»: todas llevan gancho);
  // si el estilo no deja ninguno de esos, cualquier otro gancho suyo menos «directo».
  const reparto = OPCIONES.gancho.includes(pedido) ? [pedido]
    : (GANCHOS_DE_PRUEBA.some((x) => O.gancho.includes(x)) ? GANCHOS_DE_PRUEBA.filter((x) => O.gancho.includes(x)) : O.gancho.filter((x) => x !== 'directo'));
  const probar = reparto.length > 0;
  const gancho = (i) => (probar ? reparto[(s + i) % reparto.length] : undefined);
  const conGancho = (v, i) => (probar ? { ...v, gancho: gancho(i) } : v);
  if (!hay) return [0, 1, 2].map((i) => ({ ...conGancho(rotada(i), i), explora: false }));
  const base = [0, 1].map((i) => ({ ...conGancho({ ...rotada(i), ...g }, i), explora: false }));
  const exp = { ...conGancho(base[0], 2), explora: true };
  // explora: cambia al menos 2 variables respecto de la ganadora (primero las que tienen ganadora)
  let cambios = 0;
  for (const d of [...DIMS.filter((x) => g[x]), ...DIMS.filter((x) => !g[x])]) {
    if (cambios >= 2) break;
    if (d === 'gancho' && probar) continue; // el gancho ya lo fijó el reparto
    if (O[d].length < 2) continue; // con una sola opción permitida no hay qué explorar
    exp[d] = otroDistinto(d, base[0][d]); cambios++;
  }
  return [...base, exp];
}

// Los comienzos de frase del momento (tras un punto o una pausa de 0,5 s), para el gancho «adelanto»: el reel nunca arranca a mitad de una frase
function iniciosDeFrase(palabras, momento) {
  const ps = [...palabras].sort((a, b) => a.inicio_s - b.inicio_s);
  return ps.filter((p, i) => p.inicio_s >= momento.inicio_s - 1e-6 && p.fin_s <= momento.fin_s + 0.05 && i > 0 && inicioDeFrase(ps, i)).map((p) => p.inicio_s);
}

// Una versión más corta que el momento ARRANCA MÁS TARDE (en un comienzo de frase) y termina donde termina la idea: el final no se saca nunca
// (Gero 12/12: «al final siempre termina en la mitad de una oración»; antes se acortaba sacando frases del final y se perdía el remate).
// `resto`: lo que dura desde `desde` hasta el final del momento. Elige, entre `desde` y los comienzos de frase del primer tramo (hasta `hasta`),
// el que deja un largo más cercano al objetivo, sin pasar el tope del proyecto ni quedar por debajo del mínimo.
export function inicioParaLargo({ palabras, primero, desde, resto, objetivo, tope = Infinity, minimo = 0, hasta = Infinity }) {
  const largoDesde = (t) => resto - (t - desde);
  const ps = [...palabras].sort((x, y) => x.inicio_s - y.inicio_s);
  // mejor después de un punto (la oración anterior cerró) que tras una pausa sola («con fecha y todo» es una pausa a mitad de oración)
  const trasPunto = (t) => { const k = ps.findIndex((p) => Math.abs(p.inicio_s - t) < 1e-6); return k > 0 && cierraFrase(ps[k - 1].texto); };
  const todos = iniciosDeFrase(palabras, primero).filter((t) => t > desde + 0.01 && t <= hasta + 0.01);
  const elegir = (lista) => {
    const sirven = [desde, ...lista].filter((t) => largoDesde(t) >= Math.min(minimo, resto) - 0.01);
    const entran = sirven.filter((t) => largoDesde(t) <= tope + 0.01);
    const pool = entran.length ? entran : [sirven.at(-1)];
    return pool.reduce((m, t) => (Math.abs(largoDesde(t) - objetivo) < Math.abs(largoDesde(m) - objetivo) - 1e-9 ? t : m));
  };
  const conPunto = todos.filter(trasPunto);
  const t1 = elegir(conPunto);
  // con punto, salvo que quede muy lejos del objetivo (más de 1/3) o pase el tope y con pausas no
  if (conPunto.length && Math.abs(largoDesde(t1) - objetivo) <= objetivo / 3 && largoDesde(t1) <= tope + 0.01) return t1;
  const t2 = elegir(todos);
  return Math.abs(largoDesde(t2) - objetivo) < Math.abs(largoDesde(t1) - objetivo) - 1e-9 || largoDesde(t1) > tope + 0.01 ? t2 : t1;
}

// El texto de un cartel (gancho o portada): de 1 a 3 palabras SEGUIDAS, que se lean como frase. Si Haiku escribió una frase larga, se queda con
// el último tramo corto entre signos (el remate: «Obras un sábado: sin acceso, sin ventas» → «sin ventas»); sacar palabras sueltas daba cosas sin sentido.
export const MAX_PALABRAS_CARTEL = 3;
export function cartelCorto(texto, max = MAX_PALABRAS_CARTEL) {
  const letras = (w) => w.replace(/[^\p{L}\p{N}]/gu, '');
  const pal = (t) => String(t || '').split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}¿¡]+|[^\p{L}\p{N}?!]+$/gu, '')).filter((w) => letras(w).length > 0);
  const palabras = pal(texto);
  if (palabras.length <= max) return palabras.join(' ');
  const tramos = String(texto).split(/[:;,.—–|]+|\s-\s/).map(pal).filter((t) => t.length);
  const corto = [...tramos].reverse().find((t) => t.length <= max);
  return corto ? corto.join(' ') : ''; // sin un tramo corto, mejor sin cartel que palabras sueltas sin sentido
}
// Textos de la portada de una versión: línea 2 de 1 a 3 palabras (va enorme) y línea 1 corta. Sin línea 2 propia, vale el cartel de siempre.
export function lineasDePortada(texto = {}, respaldo = '') {
  const linea2 = cartelCorto(texto.portada_linea2) || respaldo;
  // línea 1 corta, estilo Chango («¿Y LA» + «707?»): 4 palabras como mucho y sin repetir la línea 2; si no, va sin línea 1
  // (una frase larga cortada como «LO QUE PROPONE POSSE PARA LA» + «707» se lee mal)
  const p1 = String(texto.portada_linea1 || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const norma = (x) => x.toLowerCase().replace(/[¿?¡!.,]/g, '').trim();
  const linea1 = p1.length && p1.length <= 4 && !norma(p1.join(' ')).includes(norma(linea2)) ? p1.join(' ') : '';
  return { linea1, linea2 };
}
// La portada Chango se dibuja en DOS líneas (una corta arriba y el remate enorme abajo, «¿Y LA» + «707?»): el Estudio exige las dos.
// Sin línea 1, la 2 se parte (todo menos la última palabra arriba); con una sola palabra no hay Chango y la versión usa otro estilo.
export function lineasChango({ linea1 = '', linea2 = '' } = {}) {
  if (String(linea1).trim() && String(linea2).trim()) return { linea1, linea2 };
  const p = String(linea2).trim().split(/\s+/).filter(Boolean);
  return p.length >= 2 ? { linea1: p.slice(0, -1).join(' '), linea2: p.at(-1) } : null;
}
const r1 = (x) => Math.round(x * 10) / 10;
const r3 = (x) => Math.round(x * 1000) / 1000;

// Frases que sirven de adelanto («lo mejor primero»): de 1 a 3,5 s de voz, 3 palabras o más, de más adelante del momento (a 3 s o más de su
// arranque, para no oírla dos veces seguidas); si no hay, del crudo cerca del momento (hasta 8 s antes o después). Hasta 12, repartidas por el tramo.
// Posse habla en frases largas (mediana 6,5 s): además de las frases completas valen las SUB-FRASES cortadas en una pausa natural (0,25 s o más entre
// palabras) que empiezan en comienzo de frase o justo después de esa pausa y terminan en una pausa o en el fin de la frase.
export const FRASE_MIN_S = 1, FRASE_MAX_S = 3.5, PAUSA_SUBFRASE_S = 0.25, MAX_CANDIDATAS = 12;
export function frasesCandidatas(palabras = [], momento = {}) {
  const ps = [...palabras].sort((a, b) => a.inicio_s - b.inicio_s), todas = [];
  const pausa = (k) => ps[k + 1] && ps[k + 1].inicio_s - ps[k].fin_s >= PAUSA_SUBFRASE_S - 1e-6; // pausa tras la palabra k
  let i0 = 0;
  ps.forEach((_, i) => {
    if (!finDeFrase(ps, i)) return;
    if (inicioDeFrase(ps, i0)) {
      // por cada comienzo posible (el de la frase o tras una pausa), la tirada más larga que entre en FRASE_MAX_S y cierre en una pausa
      for (let a = i0; a <= i; a++) {
        if (a > i0 && !pausa(a - 1)) continue;
        let mejor = -1;
        for (let b = a + 2; b <= i; b++) {
          if (ps[b].fin_s - ps[a].inicio_s > FRASE_MAX_S) break;
          if (b === i || pausa(b)) mejor = b;
        }
        if (mejor < 0) continue;
        const f = ps.slice(a, mejor + 1), dur = ps[mejor].fin_s - ps[a].inicio_s;
        if (dur >= FRASE_MIN_S && f.every((w) => /\S/.test(w.texto))) todas.push({ desde_s: r3(ps[a].inicio_s), hasta_s: r3(ps[mejor].fin_s), texto: f.map((w) => w.texto).join(' ').replace(/[\s.,;:]+$/, '') });
      }
    }
    i0 = i + 1;
  });
  const ini = momento.inicio_s ?? 0, fin = momento.fin_s ?? Infinity;
  const dentro = todas.filter((c) => c.desde_s >= ini + 3 && c.hasta_s <= fin + 0.05);
  const cerca = todas.filter((c) => c.hasta_s > ini - 8 && c.desde_s < fin + 8 && !(c.desde_s >= ini - 0.05 && c.desde_s < ini + 3));
  const lista = dentro.length ? dentro : cerca;
  if (lista.length <= MAX_CANDIDATAS) return lista;
  return Array.from({ length: MAX_CANDIDATAS }, (_, k) => lista[Math.round((k * (lista.length - 1)) / (MAX_CANDIDATAS - 1))]);
}

// La frase de un adelanto: la que eligió Claude (número desde 1 en la lista) si es válida y no la usó otra versión; si no, la más cercana a 2 s de voz
export function elegirFrase(candidatas, eleccion, usadas = []) {
  const libres = candidatas.filter((c) => !usadas.includes(c));
  const pedida = Number.isInteger(Number(eleccion)) && Number(eleccion) >= 1 ? candidatas[Number(eleccion) - 1] : undefined;
  if (pedida && libres.includes(pedida)) return pedida;
  const pool = libres.length ? libres : candidatas;
  return pool.reduce((m, c) => (!m || Math.abs(c.hasta_s - c.desde_s - 2) < Math.abs(m.hasta_s - m.desde_s - 2) ? c : m), undefined);
}

// La marca del proyecto que viaja al Estudio: color de acento y de la letra sobre el recuadro (#RRGGBB) y fuente de los subtítulos. Sin cartel de barrio (Gero, 16/11: «el barrio no tiene que tener un cartel»).
export function marcaParaReceta(marca = {}) {
  const m = {};
  if (/^#[0-9a-fA-F]{6}$/.test(String(marca.acento || ''))) m.acento = marca.acento;
  if (/^#[0-9a-fA-F]{6}$/.test(String(marca.texto || ''))) m.texto = marca.texto; // letra de la palabra sobre el recuadro de acento
  if (marca.fuente === 'bootzy') m.fuente = 'bootzy'; // vacío = la fuente del editor
  return m;
}

// Una cita de portada solo vale si la persona la dice de verdad en el recorte (se compara sin tildes, mayúsculas ni puntuación).
const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
export function citaTextual(cita, palabras = []) {
  const c = norm(cita), n = c.split(' ').filter(Boolean).length;
  if (n < 3 || n > 14) return '';
  return ` ${norm(palabras.map((p) => p.texto).join(' '))} `.includes(` ${c} `) ? String(cita).replace(/\s+/g, ' ').trim().slice(0, 90) : '';
}
// Los textos de la portada según su estilo. Chango lleva titular de respaldo (si no sale la persona recortada, va el titular).
export function portadaDeEstilo(estilo, textos = {}, palabras = [], respaldo = '') {
  const { linea1, linea2 } = lineasDePortada(textos, respaldo);
  const titulo = { ...(linea1 ? { linea1: linea1.slice(0, 40) } : {}), ...(linea2 ? { linea2: linea2.slice(0, 30) } : {}) };
  if (estilo === 'pregunta') { const q = String(textos.portada_pregunta || '').replace(/\s+/g, ' ').trim(); return q ? { estilo, frase: q.slice(0, 90) } : { estilo: 'titular', ...titulo }; }
  if (estilo === 'cita') { const q = citaTextual(textos.portada_cita, palabras); return q ? { estilo, frase: q } : { estilo: 'titular', ...titulo }; }
  if (estilo === 'limpia') return { estilo };
  if (estilo === 'placa') return { estilo, ...titulo };
  return { estilo: 'titular', ...titulo }; // titular, y el respaldo de chango
}

export function construirReceta({ v, momento, palabras = [], textos, marca = {}, frase }) {
  // tema partido: el gancho «adelanto» solo puede arrancar dentro del primer tramo; lo disponible es la suma de los tramos
  const tramos = Array.isArray(momento.datos?.tramos) && momento.datos.tramos.length > 1 ? momento.datos.tramos : null;
  const primero = tramos ? tramos[0] : momento;
  let desde = momento.inicio_s;
  if (v.gancho === 'adelanto') {
    const dur = primero.fin_s - primero.inicio_s;
    const cand = iniciosDeFrase(palabras, primero).find((t) => t >= primero.inicio_s + dur * 0.2 && primero.fin_s - t >= 6);
    if (cand !== undefined) desde = cand;
  }
  const disp0 = tramos ? tramos.reduce((a, t) => a + (t.fin_s - t.inicio_s), 0) - (desde - momento.inicio_s) : momento.fin_s - desde;
  const tope = Number(marca.largo_max_s) >= 6 ? Math.min(90, Number(marca.largo_max_s)) : 90; // el largo máximo del proyecto (ej.: 60 s)
  // nunca menos de 12 s (o el fragmento entero si es más corto): después el Estudio saca los silencios y un reel de 5 s no sirve
  // (un momento visual —sin habla— baja el mínimo a 6 s; el audio real adelante y la música baja la mezcla el Estudio, la receta sigue con el volumen de siempre)
  const minimo = momento.datos?.sin_habla === true ? MIN_LARGO_VISUAL_S : MIN_LARGO_S;
  const objetivo = Math.max(Math.min(minimo, disp0), disp0 * FACTOR_LARGO[v.largo]);
  // más corto = arranca más tarde; con «lo mejor primero» la frase adelantada queda dentro del reel (a 3 s o más del arranque, para no oírla dos veces seguidas)
  const fraseDentro = frase && frase.desde_s >= desde + 3 && frase.hasta_s <= primero.fin_s + 0.05;
  const desde0 = desde;
  // El momento queda ENTERO: lo eligió Claude como una idea completa y acortarlo a ciegas rompía el relato (Gero 21/12: el día 14/12
  // salió con los reels arrancando sin el planteo, p. ej. «Vino la policía…» sin «a mí me atacaron en zoonosis»; y sacar frases del
  // final, 12/12, perdía el remate). Solo se acorta si pasa el largo máximo del proyecto; «más corto» a pedido sigue en ajuste.js.
  if (disp0 > tope + 0.01) desde = inicioParaLargo({ palabras, primero, desde, resto: disp0, objetivo: Math.min(objetivo, tope), tope, minimo, hasta: fraseDentro ? frase.desde_s - 3 : Infinity });
  const disp = disp0 - (desde - desde0);
  // el Estudio solo saca frases del final si lo dicho pasa largo_s: con largo_s = todo lo que queda, no saca nada (salvo que pase el tope del proyecto)
  const largo_s = r1(Math.min(tope, Math.max(Math.min(minimo, disp), disp + 0.3)));
  const mr = marcaParaReceta(marca);
  let tipo = v.gancho;
  const gancho = { desde_s: desde };
  const gtxt = cartelCorto(textos.gancho_texto);
  if (GANCHOS_CON_ADELANTO.includes(tipo)) {
    // el reel arranca donde arranca la versión (el comienzo del momento, o más tarde si es más corta); la frase de más adelante suena antes.
    // Sin cartel de texto: en «lo mejor primero» el cartel taparía. Una versión que debía llevar gancho NUNCA queda sin gancho: sin una frase que sirva, va el gancho de cartel («pregunta»).
    if (frase) { gancho.desde_s = desde; gancho.adelanto = { modo: tipo, desde_s: frase.desde_s, hasta_s: frase.hasta_s }; }
    else { tipo = 'pregunta'; gancho.texto = gtxt || cartelCorto(textos.portada_texto) || cartelCorto(momento.datos?.tema) || 'Mirá esto'; }
  } else if (tipo !== 'directo' && gtxt) gancho.texto = gtxt;
  return {
    gancho, subtitulos: v.subtitulos, karaoke: v.karaoke !== false,
    musica: v.musica === 'sin' ? null : { clima: v.musica, volumen: VOLUMEN },
    // acercamiento automático suave (planos 100 % / 112 % del Estudio) solo en la versión que lo trae: el equipo de Posse pidió sacarlo («se zumea solo»)
    // y Gero (11/12) lo quiere en 1 de las 3 para comparar; las aprobaciones dicen si sirve
    ritmo: v.ritmo, zoom: v.zoom === true,
    largo_s, portada: (() => { const texto = cartelCorto(textos.portada_texto) || cartelCorto(momento.datos?.tema) || 'Mirá esto'; return { segundo_s: r1(largo_s * POS_PORTADA[v.largo]), texto, ...portadaDeEstilo(v.portada_estilo, textos, palabras, texto) }; })(),
    explora: v.explora,
    ...(Object.keys(mr).length ? { marca: mr } : {}),
    ...(v.transicion ? { transicion: v.transicion } : {}),
    variables: { gancho: tipo, subtitulos: v.subtitulos, musica: v.musica, ritmo: v.ritmo, largo: v.largo, ...(v.transicion ? { transicion: v.transicion } : {}), portada_luz: v.portada_luz, portada_plano: v.portada_plano, portada_lado: v.portada_lado, ...(v.portada_estilo ? { portada_estilo: v.portada_estilo } : {}), karaoke: v.karaoke !== false ? 'con' : 'sin', zoom: v.zoom === true ? 'con' : 'sin' },
    caption: String(textos.caption || '').trim(), hashtags: textos.hashtags,
  };
}

function limpiarHashtags(h) {
  const l = (Array.isArray(h) ? h : String(h || '').split(/\s+/)).map((x) => String(x).trim().replace(/^#*/, '#').replace(/\s+/g, '')).filter((x) => x.length > 1);
  return [...new Set(l.map((x) => x.toLowerCase()))].slice(0, 8).join(' ');
}

// Validación de lo que escribió Claude: tres versiones, captions no vacíos y distintos. Devuelve la lista limpia o lanza.
export function validarTextos(resp) {
  const vs = resp?.versiones;
  if (!Array.isArray(vs) || vs.length < 3) throw new Error('Claude no devolvió las tres versiones de texto');
  const out = vs.slice(0, 3).map((x) => ({ ...x, caption: String(x?.caption || '').trim(), hashtags: limpiarHashtags(x?.hashtags) }));
  if (out.some((x) => !x.caption || !x.hashtags)) throw new Error('Claude devolvió una versión sin caption o sin hashtags');
  const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ');
  if (new Set(out.map((x) => norm(x.caption))).size < 3) throw new Error('Claude devolvió captions repetidos');
  if (new Set(out.map((x) => x.hashtags)).size < 3) throw new Error('Claude devolvió hashtags repetidos');
  return out;
}

// `portadas` (portadas.js) arma el fondo estilo Chango de cada versión; sin él, o si falla, las recetas salen con la portada de siempre.
// `portada`: lo que ACM sabe para eso { territorio, nombre, foto_dirigente, portada_refs }.
export function crearArmarRecetas({ claude, modelo = MODELOS.textos, portadas = null, log = console.log } = {}) {
  return async ({ momento, transcripcion, palabras, aprendizajes, marca = {}, pedidos, ejemplosTextos = [], portada = {}, gancho_pedido } = {}) => {
    palabras = palabras || transcripcion?.palabras || [];
    const vars = elegirVariables({ semilla: momento.idx ?? momento.id ?? 0, aprendizajes, estilo: momento.datos?.publico_estilo, gancho: gancho_pedido, ...(momento.datos?.por_pedido === true ? { largo: 'completo' } : {}) });
    const tr = Array.isArray(momento.datos?.tramos) && momento.datos.tramos.length > 1 ? momento.datos.tramos : [momento];
    const enMomento = palabras.filter((p) => tr.some((x) => p.fin_s > x.inicio_s && p.inicio_s < x.fin_s));
    const candidatas = vars.some((v) => GANCHOS_CON_ADELANTO.includes(v.gancho)) ? frasesCandidatas(palabras, momento) : [];
    const pedido = { modelo, system: SYSTEM_TEXTOS, herramienta: HERRAMIENTA_TEXTOS, maxTokens: 2000, usuario: usuarioTextos({ momento, texto: enMomento.map((p) => p.texto).join(' ').slice(0, 6000), versiones: vars, pedidos, ejemplos: ejemplosTextos, candidatas }) };
    let textos;
    try { textos = validarTextos(await claude.estructurado(pedido)); }
    catch (e) { if (/^Falta ANTHROPIC/.test(e.message)) throw e; textos = validarTextos(await claude.estructurado(pedido)); } // un reintento
    const usadas = [];
    const conZoom = Math.abs(Number(momento.idx ?? momento.id ?? 0)) % vars.length; // una de las 3, rotando entre momentos
    const recetas = vars.map((v0, i) => {
      const v = { ...v0, zoom: i === conZoom };
      const frase = GANCHOS_CON_ADELANTO.includes(v.gancho) && candidatas.length ? elegirFrase(candidatas, textos[i].frase_gancho, usadas) : undefined;
      if (frase) usadas.push(frase);
      return construirReceta({ v, momento, palabras, textos: textos[i], marca, frase });
    });
    if (portadas) await conPortadaChango({ portadas, recetas, vars, textos, momento, texto: enMomento.map((p) => p.texto).join(' ').slice(0, 6000), portada, log });
    return recetas;
  };
}

// Suma `portada.chango` a las recetas de un momento. Cualquier falla deja las recetas como estaban y anota el motivo en `portada_motivo`.
async function conPortadaChango({ portadas, recetas, vars, textos, momento, texto, portada, log }) {
  // solo las versiones con estilo Chango buscan foto y recortan a la persona (lo caro); las otras usan un cuadro del video
  const lineas = recetas.map((r, i) => lineasChango(lineasDePortada(textos[i], r.portada.texto)));
  const quiere = recetas.map((_, i) => i).filter((i) => !vars[i].portada_estilo || vars[i].portada_estilo === 'chango');
  for (const i of quiere) if (!lineas[i]) recetas[i].portada_motivo = 'el título no da para dos líneas (Chango necesita las dos)';
  const idx = quiere.filter((i) => lineas[i]);
  if (!idx.length) return;
  let res0;
  try {
    const versiones = idx.map((i) => ({ luz: vars[i].portada_luz, plano: vars[i].portada_plano, lado: vars[i].portada_lado, ...lineas[i] }));
    res0 = await portadas.porMomento({ momento, texto, versiones, ctx: portada });
  } catch (e) { res0 = idx.map(() => ({ motivo: e.message })); }
  const res = recetas.map((_, i) => (idx.includes(i) ? res0?.[idx.indexOf(i)] ?? { motivo: 'sin respuesta' } : null));
  recetas.forEach((r, i) => {
    if (!idx.includes(i)) return;
    const x = res?.[i];
    if (x?.chango) { r.portada.chango = x.chango; r.variables.portada_luz = x.luz || r.variables.portada_luz; r.variables.portada_plano = x.plano || r.variables.portada_plano; }
    else r.portada_motivo = String(x?.motivo || 'sin respuesta').slice(0, 300);
  });
  const motivos = idx.map((i) => (recetas[i].portada.chango ? '' : `v${i + 1}: ${recetas[i].portada_motivo}`)).filter(Boolean);
  if (motivos.length) log(`[portadas] momento ${momento.id ?? momento.idx ?? '?'} sin portada chango en ${motivos.length} de ${idx.length}: ${[...new Set(motivos.map((m) => m.replace(/^v\d+: /, '')))].join(' | ')}`);
}
