// La IA escribe las escenas de cada video de Isi como las del boceto: dibujos SVG propios del tema, títulos en Bootzy,
// chips, cifras y animación GSAP al compás de las palabras. El kit (kit.js) pone a Isi, los subtítulos y los cortes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AZUL, VERDE, CREMA, TINTA, ROJO, GESTOS, escenaHtml } from './kit.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const EJEMPLOS = ['ejemplo-s1.html', 'ejemplo-s3.html', 'ejemplo-s5.html', 'ejemplo-s7.html'].map((f) => fs.readFileSync(path.join(AQUI, 'kit', f), 'utf8'));
export const MODELO_ESCENAS = process.env.ISI_MODELO_ESCENAS || 'claude-sonnet-5-5';
// si el modelo de escenas no logra pasar la revisión en dos vueltas, la última la escribe este (solo las tandas con errores)
export const MODELO_RESPALDO = process.env.ISI_MODELO_RESPALDO || 'claude-opus-5-5'; // Sonnet desde el 15/12 (Opus costaba el doble); volver con ISI_MODELO_ESCENAS=claude-opus-5-5

export const HERRAMIENTA_ESCENAS = {
  name: 'escenas_isi',
  description: 'El HTML y la animación de cada escena del video, y los gestos de Isi',
  input_schema: {
    type: 'object', additionalProperties: false, required: ['escenas', 'gestos'],
    properties: {
      escenas: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false, required: ['id', 'fondo', 'css', 'cuerpo', 'js'],
          properties: {
            id: { type: 'string', description: 'El id de la escena (s1, s2, …) tal como vino' },
            fondo: { type: 'string', enum: ['azul', 'crema'] },
            css: { type: 'string', description: 'CSS extra de la escena (sin <style>); todo selector empieza con #<id>- para no chocar' },
            cuerpo: { type: 'string', description: 'El HTML de la escena (va adentro de #root, después del fondo); ids con el prefijo <id>-' },
            js: { type: 'string', description: 'Solo llamadas a tl (la línea de tiempo GSAP de la escena, ya creada): tl.fromTo/tl.to/tl.set con tiempos en segundos LOCALES de la escena' },
          },
        },
      },
      gestos: {
        type: 'array', description: 'Gestos de Isi en momentos clave (segundo ABSOLUTO del video), 4 a 10 en total',
        items: { type: 'object', additionalProperties: false, required: ['t', 'gesto'], properties: { t: { type: 'number' }, gesto: { type: 'string', enum: GESTOS } } },
      },
    },
  },
};

export const SYSTEM_ESCENAS = `Sos el animador de «Isi te cuenta»: videos verticales 1080×1920 de ~40 s donde Isi, un narrador dibujado (varón), explica un tema de San Isidro. Escribís las escenas en HTML + GSAP para HyperFrames, con el mismo nivel y estilo que los ejemplos (son de un video aprobado).

Paleta: azul ${AZUL}, verde ${VERDE}, crema ${CREMA}, tinta ${TINTA} (contornos de 5-8 px, sombras duras 6px 6px 0), rojo ${ROJO} solo para lo malo (cruces, alertas). Fondos: clase bg-azul o bg-crema (los pone el kit según "fondo"), alternalos.
Tipografía: títulos con la clase .titulo (Bootzy, mayúsculas, 110-190 px), chips con .chip (Bootzy 44-60 px, fondo verde o blanco), textos chicos en Montserrat 800. Clases disponibles: .titulo, .chip, .centro.
Dibujos: SVG plano propio del tema (colectivos, casas, edificios, billetes, calendarios, mapas, personas simples, carteles, autos, árboles, tachos, lupas, flechas), con contorno ${TINTA}; nada de fotos ni imágenes externas.

Zonas (Isi y subtítulos los pone el kit, no los dibujes):
- Subtítulos: franja y 1120-1240. Nada importante ahí.
- Isi «grande»: ocupa x 310-770, y 480-1125. El contenido va arriba (y 150-470) o a los costados angostos.
- Isi «chica»: ocupa x 370-710, y 960-1440. El contenido va en y 150-930 (o los costados abajo).
- Isi «fuera» (solo s1, el gancho): toda la pantalla es tuya, menos los subtítulos.
- Arriba de y 150 nada (lo tapa la app). Abajo de 1450 nada importante.

Animación (es lo que hace bueno al video):
- Cada elemento entra cuando se dice su palabra (tenés el segundo local de cada palabra). Nada aparece todo junto.
- Movimiento con intención: rebotes back.out, cosas que se arman y se rompen, rutas que se dibujan (strokeDashoffset), números que cuentan (con un objeto y onUpdate), cruces que tachan, sellos que caen, flechas que suben o bajan.
- Cada escena tiene al menos 3 momentos animados y algo que se mueve suave todo el tiempo (flotar, girar ruedas, latir).
- La escena dura lo que dice "duracion": ningún tween termina después.
- Los datos se ven grandes y con su fuente chica abajo («Fuente: …», Montserrat 26-30 px), sin inventar nada que no esté en el texto de la escena. NINGÚN número, año, precio ni porcentaje que no esté en «Números que pueden verse escritos» (ni de adorno en carteles, calendarios o gráficos): solo se permite numerar del 1 al 12.

Reglas técnicas (si no, el video no se arma):
- Todo id y toda clase nueva de la escena empieza con «<id>-» (ej. s3-bus). No uses #isi, #root ni los ids de otras escenas.
- En "js" solo tl.fromTo / tl.to / tl.set / tl.add / tl.call y bucles for simples; tiempos numéricos en segundos locales; nada de setTimeout, fetch, Math.random ni Date.
- Para SVG que gira usá svgOrigin; para transformOrigin en HTML, porcentajes.
- Gestos de Isi: elegí 4 a 10 momentos (segundo ABSOLUTO = inicio de la escena + segundo local) con el gesto que acompaña lo que dice (saluda al presentarse, señala un dato, niega ante algo malo, preocupada, festeja algo bueno, abre_manos en la pregunta final).`;

const r2 = (n) => Math.round(n * 100) / 100;

// lo que se le pasa al modelo por escena: texto, modo de Isi, idea, duración y el segundo local de cada palabra
export function pedidoDeEscenas({ guion, tramos, palabras, primeras }) {
  return guion.escenas.map((e, i) => {
    const t = tramos[i], desde = primeras[i], hasta = i + 1 < primeras.length ? primeras[i + 1] : palabras.length;
    const pal = palabras.slice(desde, hasta).map((p) => `${p.texto}@${r2(p.desde - t.inicio)}`).join(' ');
    return `### ${e.id} — duracion ${t.duracion} s (empieza en el segundo ${t.inicio} del video) — Isi: ${e.id === 's1' ? 'fuera' : e.isi}\nDice: «${e.texto}»\nIdea visual: ${e.idea_visual}\nNúmeros que pueden verse escritos (ningún otro, salvo numerar del 1 al 12): ${(e.datos_en_pantalla || []).join(', ') || 'ninguno'}\nPalabras (segundo local): ${pal}`;
  }).join('\n\n');
}

export async function escribirEscenas({ claude, guion, tramos, palabras, primeras, errores = [], anterior = null, modelo = MODELO_ESCENAS }) {
  const usuario = `Tema: ${guion.tema}\nFuentes: ${(guion.fuentes || []).join(' · ')}\n\nEjemplos de escenas aprobadas (estilo y nivel a igualar; no copies su contenido):\n\n${EJEMPLOS.join('\n\n')}\n\n---\nEscenas a escribir:\n\n${pedidoDeEscenas({ guion, tramos, palabras, primeras })}`
    + (errores.length ? `\n\n---\nTu versión anterior no pasó la revisión. Arreglá esto sin perder lo que estaba bien:\n${errores.map((e) => `- ${e}`).join('\n')}\n\nVersión anterior:\n${JSON.stringify(anterior).slice(0, 60000)}` : '');
  const r = await claude.estructurado({ modelo, system: SYSTEM_ESCENAS, usuario, herramienta: HERRAMIENTA_ESCENAS, maxTokens: 64000, esfuerzo: 'medium' });
  return r;
}

// revisión barata antes de renderizar: ids, prefijos y cosas prohibidas en el JS
export function revisarEscenas(r, ids) {
  const err = [];
  const porId = new Map((r?.escenas || []).map((e) => [e.id, e]));
  for (const id of ids) {
    const e = porId.get(id);
    if (!e) { err.push(`Falta la escena ${id}.`); continue; }
    if (/setTimeout|setInterval|fetch\(|Math\.random|Date\.|<script|window\.__timelines/.test(e.js + e.cuerpo)) err.push(`${id}: el JS usa algo prohibido (setTimeout, fetch, Math.random, Date, <script> o __timelines).`);
    if (/#isi\b|#root\b/.test(e.css + e.js)) err.push(`${id}: toca #isi o #root.`);
    const malos = [...String(e.cuerpo).matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]).filter((x) => !x.startsWith(`${id}-`));
    if (malos.length) err.push(`${id}: ids sin el prefijo «${id}-»: ${malos.slice(0, 5).join(', ')}.`);
  }
  return err;
}

export const htmlDeEscena = (e) => escenaHtml(e.id, e);

// números escritos en las escenas que no están en la lista del guion (ni en lo que dice esa escena): un dato inventado en un dibujo
const norm = (n) => String(n).replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
// lo que el JS escribe en pantalla: los literales de texto de textContent/innerHTML/innerText (no las cuentas,
// como el «/ 1000» de «Math.round(o.v / 1000) + ' mil'») y los valores finales de los contadores (v: 420000)
export function textoDelJs(js) {
  const s = String(js || '');
  const asignado = (s.match(/(textContent|innerHTML|innerText)\s*=\s*[^;\n]+/g) || [])
    .map((x) => (x.replace(/\$\{[^}]*\}/g, ' ').match(/'[^']*'|"[^"]*"|`[^`]*`/g) || []).join(' '));
  const contadores = s.match(/\bv(al(ue)?)?\s*:\s*\d[\d.,]*/g) || [];
  return [...asignado, ...contadores].join(' ');
}
export function numerosInventados(r, guion) {
  const err = [];
  const delGuion = [guion.tema, guion.titulo, ...(guion.escenas || []).flatMap((x) => [x.texto, ...(x.datos_en_pantalla || [])])];
  for (const e of guion.escenas || []) {
    const esc = (r?.escenas || []).find((x) => x.id === e.id);
    if (!esc) continue;
    // cada número de cada dato por separado: «16 de septiembre de 1944» son 16 y 1944, no «161944» (21/12/2026 tiró el video del lunes)
    // y vale cualquier número del guion (el «1790» del tema en otra escena no es inventado); los que no están en ninguna parte, sí
    const permitidos = new Set([...(e.datos_en_pantalla || []), String(e.texto), ...delGuion].flatMap((d) => String(d).match(/\d[\d.,]*/g) || []).map(norm).filter(Boolean));
    // texto visible: el cuerpo sin etiquetas ni atributos, y los textos que el JS escribe (innerHTML/textContent y valores de contadores)
    const visible = String(esc.cuerpo).replace(/<[^>]*>/g, ' ') + ' ' + textoDelJs(esc.js);
    const nums = [...new Set((visible.match(/\d[\d.,]*/g) || []).map(norm).filter(Boolean))];
    const raros = nums.filter((n) => Number(n) > 12 && !permitidos.has(n));
    if (raros.length) err.push(`${e.id}: muestra números que no están en el guion (${raros.slice(0, 6).join(', ')}): sacalos o usá solo los del guion.`);
  }
  return err;
}
