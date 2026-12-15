// Isi es varón desde el 15/12/2026 (pedido de Gero: la voz elegida es masculina).
// Kit fijo de «Isi te cuenta» para HyperFrames (port del generador del boceto, ~/Documents/acm/boceto-narrador):
// la raíz (index.html), Isi (tamaño/lugar por escena, boca al volumen de la voz, parpadeo, respiración y gestos),
// los subtítulos karaoke en pastilla, las franjas de corte y el CSS base de las escenas. Las escenas de cada tema
// (s1…sN) las escribe la IA (escenas.js); acá solo se arma lo que es igual en todos los videos.
export const AZUL = '#184571', VERDE = '#B6CD5C', CREMA = '#F4F1E6', TINTA = '#10273F', ROJO = '#E0483E', PIEL = '#F1C6A0', PELO = '#2A1D17';

export const FONT = "@font-face { font-family: 'Bootzy'; src: url('assets/fonts/BootzyTM.ttf'); }";
export const CSS_BASE = `${FONT}
#root { position: absolute; inset: 0; overflow: hidden; font-family: 'Montserrat', sans-serif; }
.bg-azul { position: absolute; inset: 0; background: ${AZUL}; }
.bg-azul::after { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(115deg, rgba(255,255,255,0.035) 0 26px, transparent 26px 120px); }
.bg-crema { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 45%, #FFFFFF 0%, ${CREMA} 55%, #E6E1D0 100%); }
.bg-crema::after { content: ''; position: absolute; inset: 0; background-image: radial-gradient(rgba(24,69,113,0.10) 2px, transparent 2.5px); background-size: 54px 54px; }
.titulo { position: absolute; left: 0; right: 0; text-align: center; font-family: 'Bootzy', sans-serif; letter-spacing: 0.05em; line-height: 1.0; }
.chip { display: inline-block; font-family: 'Bootzy', sans-serif; letter-spacing: 0.05em; padding: 10px 24px 6px; border-radius: 12px; border: 5px solid ${TINTA}; box-shadow: 6px 6px 0 ${TINTA}; }
.centro { position: absolute; left: 0; right: 0; text-align: center; }`;

const ISI_SVG = `<svg viewBox="0 0 400 560" width="460" xmlns="http://www.w3.org/2000/svg" style="overflow:visible">
  <g stroke="${TINTA}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round">
    <g id="isi-cuerpo"><path d="M48 560 Q52 430 120 405 L280 405 Q348 430 352 560 Z" fill="${VERDE}"/><path d="M160 405 L200 455 L240 405" fill="${AZUL}"/></g>
    <rect x="172" y="330" width="56" height="85" rx="20" fill="${PIEL}"/>
    <g id="isi-bi"><rect x="84" y="430" width="48" height="112" rx="24" fill="#A6C24E"/><circle cx="108" cy="548" r="27" fill="${PIEL}"/></g>
    <g id="isi-bd"><rect x="268" y="430" width="48" height="112" rx="24" fill="#A6C24E"/><circle cx="292" cy="548" r="27" fill="${PIEL}"/></g>
    <g id="isi-cabeza">
      <ellipse cx="88" cy="245" rx="20" ry="28" fill="${PIEL}"/><ellipse cx="312" cy="245" rx="20" ry="28" fill="${PIEL}"/>
      <ellipse cx="200" cy="235" rx="112" ry="122" fill="${PIEL}"/>
      <path d="M86 215 Q74 118 150 98 Q200 72 262 96 Q330 120 314 215 Q300 172 286 160 Q262 178 224 150 Q196 172 160 158 Q120 176 100 166 Q90 186 86 215 Z" fill="${PELO}"/>
      <g id="isi-ojos"><ellipse cx="158" cy="238" rx="13" ry="17" fill="#1B2430" stroke="none"/><ellipse cx="242" cy="238" rx="13" ry="17" fill="#1B2430" stroke="none"/>
        <circle cx="162" cy="232" r="4" fill="#fff" stroke="none"/><circle cx="246" cy="232" r="4" fill="#fff" stroke="none"/></g>
      <path id="isi-ci" d="M134 204 Q157 192 180 202" fill="none" stroke-width="10"/><path id="isi-cd" d="M220 202 Q243 192 266 204" fill="none" stroke-width="10"/>
      <circle cx="132" cy="278" r="14" fill="#F29A8E" stroke="none" opacity="0.3"/><circle cx="268" cy="278" r="14" fill="#F29A8E" stroke="none" opacity="0.3"/>
      <path id="isi-boca-c" d="M172 292 Q200 312 228 292" fill="none" stroke-width="6"/>
      <g id="isi-boca-a" style="opacity:0"><ellipse cx="200" cy="298" rx="26" ry="20" fill="#5A1F24"/><ellipse cx="200" cy="309" rx="14" ry="7" fill="#E07A7A" stroke="none"/></g>
    </g>
  </g>
</svg>`;

// dónde está Isi en cada modo: grande al centro (gancho, presentación, cierre), chica abajo a la izquierda (datos), fuera
export const MODOS = { grande: { x: 0, y: 0, scale: 1 }, chica: { x: 60, y: 480, scale: 0.74 }, derecha: { x: 560, y: 480, scale: 0.74 } };
export const GESTOS = ['saluda', 'senala', 'senala_arriba', 'niega', 'asiente', 'festeja', 'abre_manos', 'preocupada', 'piensa'];

const r2 = (n) => Math.round(n * 100) / 100;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

// tweens de un gesto en el segundo t (absoluto); dur aprox. 1 s
function gesto(g, t) {
  const a = r2(t);
  switch (g) {
    case 'saluda': return `tl.to('#isi-bd', { rotation: -150, duration: 0.35, ease: 'back.out(1.8)' }, ${a});
    for (let k = 0; k < 4; k++) tl.to('#isi-bd', { rotation: k % 2 ? -150 : -126, duration: 0.18, ease: 'sine.inOut' }, ${r2(t + 0.35)} + k * 0.18);
    tl.to('#isi-bd', { rotation: 0, duration: 0.35, ease: 'power2.inOut' }, ${r2(t + 1.2)});`;
    case 'senala': return `tl.to('#isi-bi', { rotation: 95, duration: 0.35, ease: 'back.out(1.8)' }, ${a}); tl.to('#isi-bi', { rotation: 0, duration: 0.3 }, ${r2(t + 1.3)});`;
    case 'senala_arriba': return `tl.to('#isi-bi', { rotation: 150, duration: 0.35, ease: 'back.out(1.8)' }, ${a}); tl.to('#isi-bi', { rotation: 0, duration: 0.3 }, ${r2(t + 1.3)});`;
    case 'niega': return `for (let k = 0; k < 4; k++) tl.to('#isi-cabeza', { rotation: k % 2 ? 7 : -7, transformOrigin: '50% 90%', duration: 0.14, ease: 'sine.inOut' }, ${a} + k * 0.14);
    tl.to('#isi-cabeza', { rotation: 0, duration: 0.2 }, ${r2(t + 0.56)});`;
    case 'asiente': return `for (let k = 0; k < 2; k++) { tl.to('#isi-cabeza', { rotation: 0, y: 10, duration: 0.14 }, ${a} + k * 0.3); tl.to('#isi-cabeza', { y: 0, duration: 0.14 }, ${r2(t + 0.15)} + k * 0.3); }`;
    case 'festeja': return `tl.to('#isi-bd', { rotation: -160, duration: 0.3, ease: 'back.out(2)' }, ${a}); tl.to('#isi-bi', { rotation: 160, duration: 0.3, ease: 'back.out(2)' }, ${r2(t + 0.08)});
    tl.to(['#isi-bd', '#isi-bi'], { rotation: 0, duration: 0.35 }, ${r2(t + 1.1)});`;
    case 'abre_manos': return `tl.to('#isi-bi', { rotation: 62, duration: 0.4, ease: 'back.out(1.6)' }, ${a}); tl.to('#isi-bd', { rotation: -55, duration: 0.45, ease: 'back.out(1.6)' }, ${r2(t + 0.1)});
    tl.to(['#isi-bi', '#isi-bd'], { rotation: 0, duration: 0.4 }, ${r2(t + 1.6)});`;
    case 'preocupada': return `tl.to('#isi-ci', { rotation: 14, svgOrigin: '157 202', duration: 0.2 }, ${a}); tl.to('#isi-cd', { rotation: -14, svgOrigin: '243 202', duration: 0.2 }, ${a});
    tl.to(['#isi-ci', '#isi-cd'], { rotation: 0, duration: 0.3 }, ${r2(t + 1.6)});`;
    case 'piensa': return `tl.to('#isi-cabeza', { rotation: 6, transformOrigin: '50% 90%', duration: 0.4, ease: 'sine.inOut' }, ${a}); tl.to('#isi-bd', { rotation: -100, duration: 0.4 }, ${a});
    tl.to('#isi-cabeza', { rotation: 0, duration: 0.4 }, ${r2(t + 1.4)}); tl.to('#isi-bd', { rotation: 0, duration: 0.4 }, ${r2(t + 1.4)});`;
    default: return '';
  }
}

// la envolvente de la voz (0..1, 15 lecturas por segundo) a partir de un WAV PCM 16 bits mono
export function envolvente(wav, porSegundo = 15) {
  const b = Buffer.isBuffer(wav) ? wav : Buffer.from(wav);
  let off = 12, data = null, rate = 24000;
  while (off + 8 <= b.length) {
    const id = b.toString('latin1', off, off + 4), size = b.readUInt32LE(off + 4);
    if (id === 'fmt ') rate = b.readUInt32LE(off + 12);
    if (id === 'data') { data = b.subarray(off + 8, Math.min(b.length, off + 8 + size)); break; }
    off += 8 + size + (size % 2);
  }
  if (!data) throw new Error('El audio no es un WAV PCM');
  const n = data.length >> 1, paso = Math.max(1, Math.floor(rate / porSegundo)), out = [];
  for (let i = 0; i < n; i += paso) {
    let s = 0, k = 0;
    for (let j = i; j < Math.min(n, i + paso); j++, k++) { const v = data.readInt16LE(j * 2) / 32768; s += v * v; }
    out.push(Math.sqrt(s / Math.max(1, k)));
  }
  const max = Math.max(1e-6, ...out);
  return { valores: out.map((v) => r2(Math.min(1, (v / max) * 1.6))), duracion_s: n / rate };
}

// cortes de escena: cada escena empieza en su primera palabra (0,12 s antes); la primera en 0
export function tiemposDeEscenas(escenas, palabras, finVoz) {
  const ini = escenas.map((e, i) => (i === 0 ? 0 : r2(Math.max(0, palabras[e.desde_palabra].desde - 0.12))));
  const total = r2(finVoz + 2.2);
  return escenas.map((e, i) => ({ id: e.id, inicio: ini[i], fin: i + 1 < ini.length ? ini[i + 1] : total })).map((x) => ({ ...x, duracion: r2(x.fin - x.inicio) }));
}

// subtítulos: grupos de hasta 3 palabras (corta en puntuación), la que suena se pinta de verde
export function grupos(palabras, max = 3, cortes = []) {
  const out = []; let g = [];
  palabras.forEach((p, i) => {
    // una palabra que empieza en otra escena arranca un grupo nuevo (el subtítulo no mezcla frases de dos escenas)
    if (g.length && cortes.some((c) => palabras[g[0]].desde < c && p.desde >= c - 0.13)) { out.push(g); g = []; }
    g.push(i);
    if (g.length >= max || /[.,;:?!¿¡]$/.test(p.texto)) { out.push(g); g = []; }
  });
  if (g.length) out.push(g);
  return out;
}

export function subtitulosHtml(palabras, finVoz, cortes = []) {
  const G = grupos(palabras, 3, cortes), caps = [], js = [];
  G.forEach((gr, n) => {
    const st = Math.max(0.12, palabras[gr[0]].desde - 0.06);
    const sig = n + 1 < G.length ? palabras[G[n + 1][0]].desde - 0.06 : finVoz + 0.8;
    const finUlt = palabras[gr.at(-1)].hasta + 0.2;
    const en = sig - finUlt > 0.7 ? Math.min(sig, Math.max(finUlt, st + 0.5)) : sig;
    caps.push(`    <div id="c${n}" class="clip cap" data-start="${r2(st)}" data-duration="${r2(en - st)}" data-track-index="0"><span class="pill">${gr.map((i, k) => `<span class="w" id="c${n}w${k}">${esc(palabras[i].texto.toUpperCase())}</span>`).join('')}</span></div>`);
    js.push(`    tl.fromTo('#c${n} .pill', { scale: 0.85, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.12, ease: 'back.out(3)' }, ${r2(st)});`);
    gr.forEach((i, k) => {
      const a = palabras[i].desde, b = k + 1 < gr.length ? palabras[gr[k + 1]].desde : en;
      js.push(`    tl.set('#c${n}w${k}', { backgroundColor: '${VERDE}', color: '${TINTA}' }, ${r2(a)}); tl.set('#c${n}w${k}', { backgroundColor: 'rgba(0,0,0,0)', color: '#FFFFFF' }, ${r2(b)});`);
    });
  });
  return `<template>
  <style>
    ${FONT}
    #root { position: absolute; inset: 0; }
    .cap { position: absolute; left: 0; right: 0; top: 1140px; text-align: center; overflow: visible; }
    .pill { display: inline-block; font-family: 'Bootzy', sans-serif; letter-spacing: 0.06em; font-size: 50px; line-height: 1; padding: 8px 10px; border-radius: 14px;
      background: ${TINTA}; border: 4px solid #fff; white-space: nowrap; }
    .w { display: inline-block; color: #fff; padding: 8px 12px 4px; border-radius: 9px; }
  </style>
  <div id="root" data-composition-id="subtitulos" data-width="1080" data-height="1920" data-layout-allow-overlap>
${caps.join('\n')}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
${js.join('\n')}
    window.__timelines["subtitulos"] = tl;
  </script>
</template>
`;
}

// Isi: entra en la segunda escena (la primera es el gancho a pantalla llena), cambia de modo en cada corte, gestos, boca y parpadeo
export function isiHtml({ tramos, modos, gestos = [], boca, total }) {
  const desde = tramos[1]?.inicio ?? 0;
  const mov = []; let prev = null;
  tramos.forEach((t, i) => {
    if (i === 0 && tramos.length > 1) return;
    const m = MODOS[modos[i]] || MODOS.chica;
    if (prev === null) {
      mov.push(`    tl.set('#isi', { autoAlpha: 1, x: ${m.x}, y: 700, scale: ${m.scale}, transformOrigin: '0% 0%' }, ${t.inicio});`);
      mov.push(`    tl.to('#isi', { y: ${m.y}, duration: 0.45, ease: 'back.out(1.6)' }, ${t.inicio});`);
    } else if (m !== prev) mov.push(`    tl.to('#isi', { x: ${m.x}, y: ${m.y}, scale: ${m.scale}, duration: 0.45, ease: 'power3.inOut' }, ${r2(Math.max(0, t.inicio - 0.15))});`);
    else mov.push(`    tl.to('#isi', { y: ${m.y - 30}, duration: 0.16, ease: 'power2.out', yoyo: true, repeat: 1 }, ${t.inicio});`);
    prev = m;
  });
  const parp = []; for (let t = desde + 0.9; t < total - 0.5; t += 2.7) parp.push(r2(t));
  return `<template>
  <style>
    #root { position: absolute; inset: 0; }
    #isi { position: absolute; left: 310px; top: 480px; width: 460px; height: 644px; visibility: hidden; opacity: 0; }
  </style>
  <div id="root" data-composition-id="isi" data-width="1080" data-height="1920" data-layout-allow-overlap>
    <div id="isi" data-layout-allow-overflow>${ISI_SVG}</div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    const boca = ${JSON.stringify(boca)};
    const desde = ${desde};
    gsap.set('#isi-bi', { svgOrigin: '108 440' }); gsap.set('#isi-bd', { svgOrigin: '292 440' });
${mov.join('\n')}
    tl.fromTo('#isi-cuerpo', { y: 0 }, { y: -4, duration: 0.9, ease: 'sine.inOut', yoyo: true, repeat: ${Math.max(1, Math.floor((total - desde) / 0.9) - 1)} }, desde);
    boca.forEach((v, i) => {
      const t = i / 15;
      if (t < desde) return;
      const abierta = v > 0.14;
      tl.set('#isi-boca-a', { scaleY: abierta ? Math.max(0.25, v) : 0.0, transformOrigin: '50% 30%', opacity: abierta ? 1 : 0 }, t);
      tl.set('#isi-boca-c', { opacity: abierta ? 0 : 1 }, t);
    });
    for (const t of ${JSON.stringify(parp)}) { tl.to('#isi-ojos', { scaleY: 0.1, transformOrigin: '50% 50%', duration: 0.06 }, t); tl.to('#isi-ojos', { scaleY: 1, duration: 0.08 }, t + 0.07); }
    ${gestos.filter((g) => GESTOS.includes(g.gesto) && g.t >= desde).map((g) => gesto(g.gesto, g.t)).join('\n    ')}
    window.__timelines["isi"] = tl;
  </script>
</template>
`;
}

export function cortesHtml(tramos) {
  const cortes = tramos.slice(1).map((t) => t.inicio);
  return `<template>
  <style>
    #root { position: absolute; inset: 0; overflow: hidden; }
    .franja { position: absolute; inset: 0; }
    .fr { position: absolute; top: -400px; left: 0; width: 520px; height: 2720px; background: ${VERDE}; border-left: 14px solid ${TINTA}; border-right: 14px solid ${TINTA}; }
  </style>
  <div id="root" data-composition-id="cortes" data-width="1080" data-height="1920" data-layout-allow-overlap>
    ${cortes.map((t, i) => `<div id="f${i}" class="clip franja" data-start="${r2(t - 0.25)}" data-duration="0.5" data-track-index="0"><div class="fr"></div></div>`).join('')}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
${cortes.map((t, i) => `    tl.fromTo('#f${i} .fr', { x: -1500, rotation: 22 }, { x: 1700, rotation: 22, duration: 0.5, ease: 'power2.inOut' }, ${r2(t - 0.25)});`).join('\n')}
    window.__timelines["cortes"] = tl;
  </script>
</template>
`;
}

export function indexHtml({ tramos, total, finVoz }) {
  const hosts = tramos.map((t) => `      <div id="${t.id}" data-composition-id="${t.id}" data-composition-src="compositions/${t.id}.html" data-start="${t.inicio}" data-duration="${t.duracion}" data-track-index="0" data-track-kind="graphics" data-width="1080" data-height="1920"></div>`);
  const capa = (cid, lane, z, kind = 'graphics') => `      <div id="${cid}" data-composition-id="${cid}" data-composition-src="compositions/${cid}.html" data-start="0" data-duration="${total}" data-track-index="${lane}" data-track-kind="${kind}" data-width="1080" data-height="1920" style="z-index:${z}"></div>`;
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <script src="assets/gsap.min.js"></script>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: 1080px; height: 1920px; overflow: hidden; background: ${AZUL}; }
      #root { position: relative; width: 100%; height: 100%; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="1080" data-height="1920">
${hosts.join('\n')}
${capa('isi', 1, 5)}
${capa('subtitulos', 2, 7, 'captions')}
${capa('cortes', 3, 8)}
      <audio id="voz" class="clip" src="assets/audio/voz.wav" data-start="0" data-duration="${r2(finVoz + 0.2)}" data-track-index="5" data-volume="1"></audio>
    </div>
    <script>
      const tl = gsap.timeline({ paused: true });
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`;
}

// el envoltorio de una escena (la IA escribe el cuerpo y el JS de la línea de tiempo)
export function escenaHtml(id, { fondo = 'azul', css = '', cuerpo = '', js = '' }) {
  return `<template>
  <style>
${CSS_BASE}
${css}
  </style>
  <div id="root" data-composition-id="${id}" data-width="1080" data-height="1920" data-layout-allow-overlap>
    <div class="bg-${fondo === 'crema' ? 'crema' : 'azul'}"></div>
${cuerpo}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
${js}
    window.__timelines["${id}"] = tl;
  </script>
</template>
`;
}

// Portada (la miniatura de IG, FB y YouTube): fondo azul, «ISI TE CUENTA», el título grande e Isi abajo. Un cuadro quieto
// de 1 s que isi-render arma como video y del que saca el JPG. Sin ella las redes toman el primer cuadro: fondo azul vacío.
const escapar = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function tamTitulo(titulo) {
  const n = String(titulo).length, larga = Math.max(...String(titulo).split(/\s+/).map((p) => p.length));
  const base = n <= 18 ? 175 : n <= 30 ? 150 : n <= 46 ? 128 : n <= 64 ? 108 : 92;
  return Math.min(base, Math.floor(1000 / Math.max(1, larga * 0.62))); // la palabra más larga entra en una línea
}
export function portadaHtml(titulo) {
  const t = escapar(String(titulo || '').replace(/^Isi\s*·\s*/i, '').trim().toUpperCase());
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <script src="assets/gsap.min.js"></script>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: 1080px; height: 1920px; overflow: hidden; background: ${AZUL}; }
      ${CSS_BASE}
      #root { position: relative; width: 100%; height: 100%; }
      #p-marca { position: absolute; top: 290px; left: 0; right: 0; text-align: center; }
      #p-marca .chip { background: ${VERDE}; color: ${TINTA}; font-size: 58px; transform: rotate(-3deg); }
      #p-titulo { position: absolute; left: 50px; right: 50px; top: 420px; height: 620px; display: flex; align-items: center; justify-content: center; text-align: center;
        font-family: 'Bootzy', sans-serif; letter-spacing: 0.04em; line-height: 1.02; color: #fff; font-size: ${tamTitulo(t)}px;
        -webkit-text-stroke: 4px ${TINTA}; paint-order: stroke fill; text-shadow: 8px 8px 0 ${TINTA}; }
      #p-isi { position: absolute; left: 270px; top: 1060px; width: 540px; }
      #p-isi svg { width: 540px; height: auto; }
      #p-piso { position: absolute; left: 0; right: 0; top: 1690px; bottom: 0; background: ${VERDE}; border-top: 12px solid ${TINTA}; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="1" data-width="1080" data-height="1920">
      <div class="bg-azul"></div>
      <div id="p-piso"></div>
      <div id="p-isi">${ISI_SVG.replace(/ id="isi-/g, ' id="p-isi-')}</div>
      <div id="p-marca"><span class="chip">ISI TE CUENTA</span></div>
      <div id="p-titulo">${t}</div>
    </div>
    <script>
      const tl = gsap.timeline({ paused: true });
      tl.set('#p-titulo', { opacity: 1 }, 0);
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`;
}
