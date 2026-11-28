// Lo que el equipo escribió al subir el crudo («qué buscar») puede traer minutos y un gancho. Todo se lee con código, sin llamar a Claude.
//   rangosDelPedido(texto, duracion_s, palabras) → { rangos: [{ inicio_s, fin_s }], avisos: [] }
//     «del 1:04 al 1:27», «1:45 a 2:06», «min 1:04–1:27», «64 a 87 s»: esos rangos SON los momentos (ajustados a la pausa natural más cercana, ±3 s; sin pausa, al borde de palabra)
//   ganchoDelPedido(texto) → 'mejor' | 'pregunta' | null
//   momentosDelPedido(...) → los momentos listos para guardar, con tema y motivo sacados del texto del tramo
const COLON = '\\d{1,2}:\\d{2}(?::\\d{2})?', NUM = '\\d+(?:[.,]\\d+)?', SEP = '(?:\\bal?\\b|\\bhasta\\b|\\by\\b|[-–—])';
const RE_COLON = new RegExp(`(${COLON})\\s*(?:s\\b|seg\\w*)?\\s*${SEP}\\s*(${COLON})`, 'gi');
const RE_SEG = new RegExp(`(?<![\\d:.,])(${NUM})\\s*(?:s\\b|seg\\w*)?\\s*${SEP}\\s*(${NUM})\\s*(?:s\\b|seg\\w*)`, 'gi');
const aSegundos = (x) => {
  if (x.includes(':')) return x.split(':').map(Number).reduce((a, n) => a * 60 + n, 0);
  return Number(x.replace(',', '.'));
};
const mmss = (s) => { const t = Math.round(s); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const r1 = (x) => Math.round(x * 10) / 10;

// un borde que cae adentro de una palabra va al borde más cercano de ESA palabra; en una pausa queda como está (no se estira a otra frase)
function clavar(palabras, t) {
  const p = palabras.find((x) => x.inicio_s < t && t < x.fin_s);
  if (!p) return r1(t);
  return t - p.inicio_s <= p.fin_s - t ? p.inicio_s : p.fin_s;
}

// Pausa natural: hueco entre palabras de al menos 0,3 s, o fin de frase con puntuación. El reel corta ahí y no a mitad de una idea.
export const PAUSA_MIN_S = 0.3, BUSQUEDA_PAUSA_S = 3;
const finDeFrase = (w) => /[.?!…]["')»]*$/u.test(String(w.texto || '').trim());
// inicio: el comienzo de la palabra que sigue a la pausa; fin: el final de la palabra que la precede. Gana la más cercana a t dentro de ±3 s;
// si empatan, no se recorta lo pedido (el fin va hacia adelante, el inicio hacia atrás). Sin pausa en ±3 s, borde de palabra.
function aPausa(palabras, t, tipo) {
  const ps = [...palabras].sort((x, y) => x.inicio_s - y.inicio_s);
  let mejor = null;
  for (let i = 0; i < ps.length; i++) {
    const sig = ps[i + 1];
    if (!(finDeFrase(ps[i]) || (sig && sig.inicio_s - ps[i].fin_s >= PAUSA_MIN_S))) continue;
    const c = tipo === 'fin' ? ps[i].fin_s : sig?.inicio_s;
    if (c === undefined || Math.abs(c - t) > BUSQUEDA_PAUSA_S) continue;
    const d = Math.abs(c - t), hacia = tipo === 'fin' ? c >= t : c <= t; // true = no recorta lo pedido
    if (!mejor || d < mejor.d - 1e-6 || (Math.abs(d - mejor.d) <= 1e-6 && hacia && !mejor.hacia)) mejor = { c, d, hacia };
  }
  return mejor ? mejor.c : clavar(palabras, t);
}

export function rangosDelPedido(texto, duracion_s = 0, palabras = []) {
  const s = String(texto || ''), crudos = [], avisos = [], vistos = [];
  const tomar = (re, orden) => {
    for (const m of s.matchAll(re)) {
      if (vistos.some(([a, b]) => m.index < b && a < m.index + m[0].length)) continue;
      vistos.push([m.index, m.index + m[0].length]);
      crudos.push({ orden: m.index, texto: m[0].trim(), a: aSegundos(m[1]), b: aSegundos(m[2]), orden2: orden });
    }
  };
  tomar(RE_COLON, 0); tomar(RE_SEG, 1);
  const dur = Number(duracion_s) || 0, out = [];
  for (const c of crudos.sort((x, y) => x.orden - y.orden)) {
    if (!(c.b > c.a)) { avisos.push(`Ignoramos «${c.texto}»: el rango está al revés o vacío.`); continue; }
    if (dur && (c.a >= dur || c.b > dur + 1)) { avisos.push(`Ignoramos «${c.texto}»: está fuera del video (dura ${mmss(dur)}).`); continue; }
    const inicio_s = aPausa(palabras, c.a, 'inicio'), fin_s = aPausa(palabras, dur ? Math.min(c.b, dur) : c.b, 'fin');
    if (fin_s - inicio_s < 2) { avisos.push(`Ignoramos «${c.texto}»: el tramo es demasiado corto.`); continue; }
    if (out.some((o) => inicio_s < o.fin_s && o.inicio_s < fin_s)) { avisos.push(`Ignoramos «${c.texto}»: se pisa con otro tramo pedido.`); continue; }
    out.push({ inicio_s, fin_s, pedido_txt: c.texto });
  }
  return { rangos: out.sort((x, y) => x.inicio_s - y.inicio_s), avisos };
}

// «en blanco y negro», «B/N», «lo mejor primero» → 'mejor' (el gancho B/N); «con cartel» o una pregunta de gancho → 'pregunta'
export function ganchoDelPedido(texto) {
  const s = String(texto || '');
  if (/blanco\s*(?:y|e|&)\s*negro|\bb\s*\/\s*n\b|\bbyn\b|\bb&n\b|lo\s+mejor\s+primero/i.test(s)) return 'mejor';
  if (/con\s+cartel|(?:hook|gancho)[^.\n]{0,25}pregunta|pregunta[^.\n]{0,15}(?:de\s+)?(?:hook|gancho)/i.test(s)) return 'pregunta';
  return null;
}

// Momentos para guardar: tema = el comienzo de lo que se dice en el tramo; motivo = que lo pidió el equipo. Con públicos en el proyecto se reparten por turno.
export function momentosDelPedido({ buscar, palabras = [], duracion_s = 0, publicos = [] } = {}) {
  const { rangos, avisos } = rangosDelPedido(buscar, duracion_s, palabras);
  const momentos = rangos.map(({ inicio_s, fin_s, pedido_txt }, i) => {
    const dicho = palabras.filter((p) => p.fin_s > inicio_s && p.inicio_s < fin_s).map((p) => p.texto);
    const tema = dicho.slice(0, 9).join(' ').replace(/[\s,;:.¿?¡!-]+$/u, '') || `Tramo ${mmss(inicio_s)}–${mmss(fin_s)}`;
    const pub = publicos.length ? publicos[i % publicos.length] : null;
    return { inicio_s, fin_s, tema, motivo: `Tramo que pidió el equipo (${mmss(inicio_s)}–${mmss(fin_s)})`, actualidad: false, interes: 10, visual: false, pedido: true, por_pedido: true,
      ...(pub ? { publico: pub.clave, publico_nombre: pub.nombre, publico_desc: pub.descripcion, ...(pub.estilo ? { publico_estilo: pub.estilo } : {}) } : {}), estado: 'elegido' };
  });
  return { momentos, avisos };
}
