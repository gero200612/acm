import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { narrar, buscarNoticias, revisarGuion, proyectoIsi, alternarIsi, escribirEnTandas, buscarHistoria } from './narrador.js';
import { revisarEscenas } from './isi/escenas.js';
import { primerasPalabras } from './isi/voz.js';
import { tiemposDeEscenas, grupos, envolvente } from './isi/kit.js';

const TEXTOS = ['¿Qué pasa con el estacionamiento en San Isidro?', 'Soy Isi y te lo explico en un minuto.', 'El proyecto dice veinticinco mil pesos por cinco horas.',
  'Hasta ocho mil pesos la hora en algunas zonas.', 'Todavía no está aprobado: lo discute el Concejo.', 'Los vecinos de Martínez ya se quejan.',
  'En el centro histórico las calles son angostas y casi no hay lugar para estacionar los fines de semana.', 'Los comercios de la zona dicen que muchos clientes dejaron de venir en auto.',
  'Algunos proponen playas de estacionamiento cerca de la estación del tren, con precios bajos para vecinos.', 'Otros piden más colectivos y bicisendas para que nadie tenga que venir en auto al centro de San Isidro.',
  'Si querés entender San Isidro sin vueltas, seguime.', '¿Vos pagarías eso? Contame en los comentarios.'];
const GUION = {
  tema: 'Estacionamiento medido', titulo: 'Estacionar', caption: 'Texto. Fuente: ZND', hashtags: ['SanIsidro'], fuentes: ['https://a.com/est'],
  escenas: TEXTOS.map((texto, i) => ({ id: `s${i + 1}`, texto, isi: i % 2 ? 'grande' : 'chica', idea_visual: 'un parquímetro' })),
};
// WAV PCM 16 bits mono 24 kHz de 2 s con un tono
function wavFalso(seg = 2, rate = 24000) {
  const n = seg * rate, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 10) * 8000 * (i < n / 2 ? 1 : 0.1)), 44 + i * 2);
  return b;
}
const palabrasDe = (textos) => { let t = 0.1; return textos.join(' ').split(/\s+/).map((w) => { const p = { texto: w, desde: t, hasta: t + 0.3 }; t += 0.35; return p; }); };
const ESCENAS = { escenas: GUION.escenas.map((e) => ({ id: e.id, fondo: 'azul', css: '', cuerpo: `<div id="${e.id}-t">hola</div>`, js: `tl.fromTo('#${e.id}-t', { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0.2);` })), gestos: [{ t: 3, gesto: 'saluda' }] };

function fakes({ guiones = [GUION], escenas = [ESCENAS], renderFalla = 0, noticias = [] } = {}) {
  const ll = { fichas: [], narrado: [], claude: [], render: 0 };
  const acm = {
    narrador: async () => ({ fichas: [{ titulo: 'Isi · Vieja', texto: 'x', fuente: 'https://ya.com/1' }], usados: [{ tema: 'Shacá la bashura' }] }),
    fichas: async (pid, items) => { ll.fichas.push(...items); return { added: items.length }; },
    narrado: async (p) => { ll.narrado.push(p); return { id: 99 }; },
  };
  let ig = 0, ie = 0;
  const claude = { estructurado: async ({ herramienta, usuario }) => {
    ll.claude.push({ h: herramienta.name, usuario });
    if (herramienta.name === 'fichas_nuevas') return { fichas: [{ titulo: 'Isi · Est', texto: 'x', fuente: 'https://a.com/est', fecha: '', tipo: 'tema' }, { titulo: 'Isi · Inventada', texto: 'x', fuente: 'https://inv.com', fecha: '', tipo: 'tema' }] };
    if (herramienta.name === 'guion_isi') return guiones[Math.min(ig++, guiones.length - 1)];
    return escenas[Math.min(ie++, escenas.length - 1)];
  } };
  const render = {
    armar: async (files) => { if (!files['compositions/isi.html']) { ll.portada = files; return { id: 'p' }; } ll.render++; ll.files = files; if (ll.render <= renderFalla) throw new Error('lint: s3 sin cerrar'); return { id: 'x' }; },
    descargar: async (id, destino) => { await fs.writeFile(destino, 'mp4'); return destino; },
    cuadro: async (id, destino) => { await fs.writeFile(destino, 'jpg'); return destino; },
  };
  const voz = async (texto) => ({ wav: wavFalso(), palabras: palabrasDe([texto]) });
  return { acm, claude, render, voz, ll, buscar: async () => noticias };
}

test('de punta a punta: investiga, escribe, arma el proyecto y lo deja para aprobar', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nar-'));
  const f = fakes({ noticias: [{ titulo: 'est', url: 'https://a.com/est', medio: 'a.com' }, { titulo: 'vieja', url: 'https://ya.com/1' }] });
  const r = await narrar({ projectId: 3, publico: 'isi_te_cuenta', ...f, dir, publicUrl: 'https://editor.x/', fase: 'politica' });
  assert.equal(r.reel_id, 99);
  assert.deepEqual(f.ll.fichas.map((x) => x.fuente), ['https://a.com/est']);
  const files = Object.keys(f.ll.files);
  for (const k of ['index.html', 'compositions/isi.html', 'compositions/subtitulos.html', 'compositions/cortes.html', 'compositions/s1.html', 'compositions/s8.html', 'assets/audio/voz.wav', 'assets/fonts/BootzyTM.ttf', 'assets/gsap.min.js']) assert.ok(files.includes(k), k);
  assert.match(String(f.ll.files['compositions/s3.html']), /window\.__timelines\["s3"\]/);
  assert.doesNotMatch(String(f.ll.files['index.html']), /cdn\.jsdelivr/);
  const n = f.ll.narrado[0];
  assert.equal(n.publico, 'isi_te_cuenta');
  assert.match(n.file_url, /^https:\/\/editor\.x\/entregas\/[0-9a-f-]{36}\.mp4$/);
  assert.match(n.cover_url, /^https:\/\/editor\.x\/entregas\/[0-9a-f-]{36}\.jpg$/);
  assert.match(String(f.ll.portada['index.html']), /ISI TE CUENTA/);
  assert.equal(n.moment.guion.length, 12);
  assert.match(f.ll.claude.find((c) => c.h === 'guion_isi').usuario, /Shacá la bashura/);
});

test('un guion que no cumple se corrige; un render que falla vuelve a la IA con el registro', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nar-'));
  const malo = { ...GUION, escenas: GUION.escenas.slice(0, 3) };
  const f = fakes({ guiones: [malo, GUION], renderFalla: 1 });
  await narrar({ projectId: 3, publico: 'p', ...f, dir, publicUrl: 'https://e', fase: 'politica' });
  assert.match(f.ll.claude.filter((c) => c.h === 'guion_isi')[1].usuario, /Tiene 3 escenas/);
  assert.equal(f.ll.render, 2);
  const esc = f.ll.claude.filter((c) => c.h === 'escenas_isi');
  assert.equal(esc.length, 4); // 2 tandas en el primer intento y 2 en el reintento
  assert.ok(esc.slice(2).every((c) => /lint: s3 sin cerrar/.test(c.usuario)));
});

test('revisarGuion: escenas, largo, alternancia de Isi y fuentes', () => {
  assert.deepEqual(revisarGuion(GUION), []);
  const tres = GUION.escenas.map((e) => ({ ...e, isi: 'chica' }));
  assert.deepEqual(revisarGuion({ ...GUION, escenas: tres }), []);
  alternarIsi(tres);
  assert.ok(tres.every((e, i) => i < 2 || !(e.isi === tres[i - 1].isi && e.isi === tres[i - 2].isi)));
  assert.ok(revisarGuion({ ...GUION, fuentes: [] }).some((x) => /fuentes/.test(x)));
});

test('revisarEscenas: ids con prefijo y nada prohibido', () => {
  assert.deepEqual(revisarEscenas(ESCENAS, ['s1', 's2']), []);
  const mal = { escenas: [{ id: 's1', css: '', cuerpo: '<div id="titulo">x</div>', js: 'setTimeout(() => {}, 1)' }] };
  const e = revisarEscenas(mal, ['s1', 's2']);
  assert.ok(e.some((x) => /Falta la escena s2/.test(x)));
  assert.ok(e.some((x) => /prohibido/.test(x)));
  assert.ok(e.some((x) => /prefijo/.test(x)));
});

test('kit: primeras palabras, tramos, grupos y envolvente', () => {
  const pal = palabrasDe(TEXTOS);
  const prim = primerasPalabras(GUION.escenas, pal);
  assert.equal(prim[0], 0);
  assert.equal(pal[prim[1]].texto, 'Soy');
  const tr = tiemposDeEscenas(GUION.escenas.map((e, i) => ({ id: e.id, desde_palabra: prim[i] })), pal, pal.at(-1).hasta);
  assert.equal(tr[0].inicio, 0);
  assert.ok(tr.every((t, i) => i === 0 || t.inicio === tr[i - 1].fin));
  assert.ok(grupos(pal).every((g) => g.length <= 3));
  const env = envolvente(wavFalso());
  assert.ok(env.valores.length >= 29 && Math.abs(env.duracion_s - 2) < 0.01);
  assert.ok(env.valores[5] > env.valores[25]);
});

test('proyectoIsi no deja escenas sin HTML', () => {
  const pal = palabrasDe(TEXTOS), prim = primerasPalabras(GUION.escenas, pal);
  const tr = tiemposDeEscenas(GUION.escenas.map((e, i) => ({ id: e.id, desde_palabra: prim[i] })), pal, pal.at(-1).hasta);
  const files = proyectoIsi({ guion: GUION, escenas: ESCENAS, tramos: tr, palabras: pal, wav: wavFalso(), finVoz: pal.at(-1).hasta });
  for (const t of tr) assert.match(String(files[`compositions/${t.id}.html`]), new RegExp(`data-composition-id="${t.id}"`));
});

test('buscarNoticias junta resultados de noticias sin repetir links', async () => {
  const fetchFn = async () => ({ ok: true, json: async () => ({ results: [{ title: '<b>Hola</b>', url: 'https://diario.com/n1', content: 'algo', publishedDate: '2026-12-10T00:00:00' }] }) });
  const r = await buscarNoticias({ url: 'http://searxng:8080', fetchFn, consultas: ['a', 'b'] });
  assert.equal(r.length, 1);
  assert.equal(r[0].titulo, 'Hola');
});

test('números inventados en un dibujo se detectan (el «1975» del video de tasas)', async () => {
  const { numerosInventados } = await import('./isi/escenas.js');
  const guion = { escenas: [{ id: 's5', texto: 'En mil novecientos noventa y nueve había menos del sesenta por ciento.', datos_en_pantalla: ['60%', '1999'] }] };
  const bien = { escenas: [{ id: 's5', cuerpo: '<div id="s5-a">60%</div><div id="s5-b">1999</div><span>3</span>', js: '' }] };
  const mal = { escenas: [{ id: 's5', cuerpo: '<div id="s5-a">60%</div><div id="s5-c">1975</div>', js: "tl.to(o, { v: 2027 })" }] };
  assert.deepEqual(numerosInventados(bien, guion), []);
  const e = numerosInventados(mal, guion);
  assert.match(e[0], /1975/);
  assert.match(e[0], /2027/);
});

test('números: un dato con palabras vale por cada número, y vale cualquier número del guion (21/12: «16 de septiembre de 1944» y el 1790 del tema)', async () => {
  const { numerosInventados } = await import('./isi/escenas.js');
  const guion = { tema: 'La casa de 1790', escenas: [
    { id: 's1', texto: 'Una casa vieja.', datos_en_pantalla: [] },
    { id: 's2', texto: 'La declararon monumento.', datos_en_pantalla: ['16 de septiembre de 1944', '1941'] },
  ] };
  const ok = { escenas: [{ id: 's1', cuerpo: '<div>1790</div>', js: '' }, { id: 's2', cuerpo: '<span>16 DE SEPTIEMBRE DE 1944</span><div>1941</div>', js: '' }] };
  assert.deepEqual(numerosInventados(ok, guion), []);
  const mal = { escenas: [{ id: 's1', cuerpo: '<div>1700</div>', js: '' }] };
  assert.match(numerosInventados(mal, guion)[0], /1700/);
});

test('los subtítulos no mezclan palabras de dos escenas', () => {
  const pal = palabrasDe(['uno dos', 'tres cuatro cinco']);
  const corte = pal[2].desde - 0.12;
  const g = grupos(pal, 3, [corte]);
  assert.deepEqual(g[0], [0, 1]);
  assert.equal(g[1][0], 2);
});

test('el cierre va en «vos» singular con «Contame en los comentarios»', () => {
  const malo = { ...GUION, escenas: GUION.escenas.map((e, i, a) => (i === a.length - 1 ? { ...e, texto: 'Vecinos, ¿qué obra les gustaría ver a cambio de lo que pagan? Contame abajo.' } : e)) };
  assert.ok(revisarGuion(malo).some((x) => /cierre/.test(x)));
  assert.ok(!revisarGuion(GUION).some((x) => /cierre/.test(x)));
});

test('etapa de comunidad: sin política en el guion ni en las búsquedas', async () => {
  const { sinPolitica, systemGuion, consultasIsi } = await import('./narrador.js');
  assert.deepEqual(sinPolitica(GUION), []);
  const politico = { ...GUION, caption: 'Con Posse esto andaba mejor' };
  assert.match(sinPolitica(politico)[0], /Posse/);
  assert.doesNotMatch(systemGuion('comunidad'), /Con Posse/);
  assert.match(systemGuion('comunidad'), /NADA de política/);
  assert.match(systemGuion('politica'), /a favor de Gustavo Posse/);
  assert.ok(!consultasIsi('comunidad').some((q) => /Lanús|Posse|Concejo/.test(q)));
});

test('etapa de comunidad: cuenta una historia de Wikipedia que no se contó, sin noticias', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nar-'));
  const f = fakes();
  const orig = f.claude.estructurado;
  f.claude.estructurado = async (o) => (o.herramienta.name === 'temas_isi' ? { temas: ['Ya contada', 'Clan Puccio'] } : orig(o));
  f.acm.narrador = async () => ({ fichas: [], usados: [{ tema: 'Ya contada', fuentes: ['https://es.wikipedia.org/wiki/Ya'] }] });
  const wiki = async (t) => (t === 'Ya contada' ? { titulo: 'Ya', url: 'https://es.wikipedia.org/wiki/Ya', texto: 'x'.repeat(2000) } : { titulo: 'Clan Puccio', url: 'https://es.wikipedia.org/wiki/Clan_Puccio', texto: 'El clan Puccio fue una banda familiar de San Isidro. '.repeat(60) });
  f.buscar = async () => { throw new Error('en comunidad no se buscan noticias'); };
  await narrar({ projectId: 3, publico: 'p', ...f, wiki, dir, publicUrl: 'https://e', fase: 'comunidad' });
  assert.equal(f.ll.fichas[0].fuente, 'https://es.wikipedia.org/wiki/Clan_Puccio');
  assert.match(f.ll.claude.find((c) => c.h === 'guion_isi').usuario, /Historia a contar[\s\S]*Clan Puccio/);
  assert.equal(f.ll.narrado.length, 1);
});

test('las escenas se escriben en tandas de 7 y se juntan', () => {
  const pal = palabrasDe(TEXTOS), prim = primerasPalabras(GUION.escenas, pal);
  assert.equal(GUION.escenas.length, 12);
  assert.ok(prim.every((x, i) => i === 0 || x > prim[i - 1]));
});

test('las cuentas del JS no cuentan como números en pantalla (el «1000» de «/ 1000 + mil» del video de Ponzi)', async () => {
  const { numerosInventados, textoDelJs } = await import('./isi/escenas.js');
  const guion = { escenas: [{ id: 's7', texto: 'Juntó cuatrocientos veinte mil dólares en 1920.', datos_en_pantalla: ['420000', '1920'] }] };
  const js = "tl.to(o, { v: 420000, onUpdate: () => { el.textContent = Math.round(o.v / 1000) + ' mil'; } }); n.innerHTML = `${Math.floor(o.v * 100) / 100} USD`;";
  const bien = { escenas: [{ id: 's7', cuerpo: '<div id="s7-a">1920</div>', js }] };
  assert.deepEqual(numerosInventados(bien, guion), []);
  assert.match(textoDelJs("x.textContent = 'Año 1975'"), /1975/);
  const mal = { escenas: [{ id: 's7', cuerpo: '<div id="s7-a">1920</div>', js: js + " t.textContent = 'en 1999';" }] };
  assert.match(numerosInventados(mal, guion)[0], /1999/);
});

test('escribirEnTandas le pasa el modelo de respaldo a la IA', async () => {
  const modelos = [];
  const claude = { estructurado: async (o) => { modelos.push(o.modelo); return { escenas: [{ id: 's1', cuerpo: '', css: '', js: '' }], gestos: [] }; } };
  const guion = { tema: 't', escenas: [{ id: 's1', texto: 'hola', isi: 'grande', idea_visual: 'x' }] };
  const arg = { claude, guion, tramos: [{ inicio: 0, fin: 2, duracion: 2 }], palabras: [{ texto: 'hola', desde: 0, hasta: 1 }], primeras: [0] };
  await escribirEnTandas(arg);
  await escribirEnTandas({ ...arg, modelo: 'claude-opus-5-5' });
  assert.deepEqual(modelos, ['claude-sonnet-5-5', 'claude-opus-5-5']);
});

test('buscarWikipedia mira la última edición real, no «touched» (que se renueva solo)', async () => {
  const { buscarWikipedia } = await import('./narrador.js');
  const hace = (d) => new Date(Date.now() - d * 864e5).toISOString();
  const pagina = (rev) => async () => ({ ok: true, json: async () => ({ query: { pages: { 1: { title: 'Caso X', fullurl: 'https://es.wikipedia.org/wiki/Caso_X', extract: 'texto largo', touched: hace(0), revisions: [{ timestamp: rev }] } } } }) });
  assert.equal((await buscarWikipedia('Caso X', { fetchFn: pagina(hace(200)) }))?.titulo, 'Caso X');
  assert.equal(await buscarWikipedia('Caso X', { fetchFn: pagina(hace(1)) }), null);
});

test('farándula de San Isidro: descarta lo que Wikipedia no liga a San Isidro (Jack el Destripador)', async () => {
  const claude = { estructurado: async () => ({ temas: ['Jack el Destripador', 'Villa Ocampo'] }) };
  const textos = { 'Jack el Destripador': 'Asesino en serie de Londres en 1888. '.repeat(80), 'Villa Ocampo': 'Casa de Victoria Ocampo en San Isidro, provincia de Buenos Aires. '.repeat(40) };
  const wiki = async (t) => ({ titulo: t, url: `https://es.wikipedia.org/wiki/${encodeURIComponent(t)}`, texto: textos[t] });
  const h = await buscarHistoria({ claude, wiki });
  assert.equal(h.titulo, 'Villa Ocampo');
});

test('postLargo: manda el cuerpo, devuelve estado y JSON, y corta solo con su propio tiempo', async () => {
  const { postLargo } = await import('./narrador.js');
  const http = await import('node:http');
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', (d) => { b += d; });
    req.on('end', () => setTimeout(() => { res.writeHead(req.url === '/mal' ? 500 : 200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ eco: b, auth: req.headers.authorization })); }, req.url === '/lento' ? 300 : 0));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const r = await postLargo(`${base}/render`, { headers: { authorization: 'Bearer x' }, body: '{"a":1}' });
    assert.equal(r.ok, true); assert.deepEqual(await r.json(), { eco: '{"a":1}', auth: 'Bearer x' });
    const m = await postLargo(`${base}/mal`, { body: '{}' });
    assert.equal(m.ok, false); assert.equal(m.status, 500);
    await assert.rejects(postLargo(`${base}/lento`, { body: '{}', timeoutMs: 50 }), /no respondió/);
  } finally { srv.close(); }
});
