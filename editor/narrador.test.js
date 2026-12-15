import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { narrar, buscarNoticias, guionParaEstudio, datosDe, catalogoIsi, BLOQUES_ISI } from './narrador.js';

const GUION = {
  tema: 'La 707 paralizada', titulo: 'La 707', caption: 'Texto. Fuente: InfoBAN', hashtags: ['SanIsidro'], fuentes: ['https://a.com/707'],
  bloques: [
    { tipo: 'pregunta_gancho', datos_json: '{"pregunta":"¿Qué pasó con la 707?"}', locucion: '¿Qué pasó con la 707?' },
    { tipo: 'cierre_cta', datos_json: '{"titulo":"Seguí a Isi","boton":"Seguí a Isi"}', locucion: 'Seguime.' },
  ],
};

function fakes({ validos = [true], noticias = [] } = {}) {
  const llamadas = { fichas: [], narrado: [], validar: 0, claude: [] };
  const acm = {
    narrador: async () => ({ proyecto: { id: 3 }, fichas: [{ titulo: 'Isi · Vieja', texto: 'x', fuente: 'https://ya.com/1' }], usados: [{ tema: 'Shacá la bashura' }] }),
    fichas: async (pid, items) => { llamadas.fichas.push(...items); return { added: items.length }; },
    narrado: async (p) => { llamadas.narrado.push(p); return { id: 99 }; },
  };
  const estudio = {
    bloques: async () => ({ bloques: [{ tipo: 'pregunta_gancho', descripcion: 'gancho' }, { tipo: 'recorrido', descripcion: 'fotos' }] }),
    validar: async () => (validos[llamadas.validar++] ?? true ? { valido: true, errores: [] } : { valido: false, errores: [{ ruta: 'bloques[0].locucion', mensaje: 'larga' }] }),
    pieza: async () => ({ archivos: [{ nombre: 'pieza.mp4', url: '/v1/archivos/t/pieza.mp4' }], metadatos: { duracion_s: 41 } }),
    descargar: async (ruta, destino) => { await fs.writeFile(destino, 'mp4'); return destino; },
  };
  const claude = {
    estructurado: async ({ herramienta, usuario }) => {
      llamadas.claude.push({ herramienta: herramienta.name, usuario });
      if (herramienta.name === 'fichas_nuevas') return { fichas: [{ titulo: 'Isi · 707', texto: 'Seis semanas sin servicio', fuente: 'https://a.com/707', fecha: '2026-05-22', tipo: 'tema' }, { titulo: 'Isi · Inventada', texto: 'x', fuente: 'https://inventada.com', fecha: '', tipo: 'tema' }] };
      return GUION;
    },
  };
  return { acm, estudio, claude, llamadas, buscar: async () => noticias };
}

test('investiga, guarda solo fichas de noticias reales y nuevas, y deja el video para aprobar', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nar-'));
  const f = fakes({ noticias: [{ titulo: '707', url: 'https://a.com/707', medio: 'a.com', fecha: '2026-05-22', resumen: '...' }, { titulo: 'vieja', url: 'https://ya.com/1' }] });
  const r = await narrar({ projectId: 3, publico: 'isi_te_cuenta', ...f, dir, publicUrl: 'https://editor.x/' });
  assert.equal(r.reel_id, 99);
  // la fuente inventada por el modelo (no estaba en las noticias) no se guarda; la ya cargada no se vuelve a leer
  assert.deepEqual(f.llamadas.fichas.map((x) => x.fuente), ['https://a.com/707']);
  assert.ok(!f.llamadas.claude[0].usuario.includes('ya.com/1'));
  const n = f.llamadas.narrado[0];
  assert.equal(n.publico, 'isi_te_cuenta');
  assert.match(n.file_url, /^https:\/\/editor\.x\/entregas\/[0-9a-f-]{36}\.mp4$/);
  assert.equal(n.moment.tema, 'La 707 paralizada');
  assert.equal(n.duration, 41);
  // el guion ve los temas ya contados
  assert.match(f.llamadas.claude[1].usuario, /Shacá la bashura/);
});

test('si el Estudio rechaza el guion, se corrige con los errores; si sigue mal, falla con el motivo', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nar-'));
  const ok = fakes({ validos: [false, true] });
  await narrar({ projectId: 3, publico: 'p', ...ok, dir, publicUrl: 'https://e' });
  assert.match(ok.llamadas.claude.at(-1).usuario, /bloques\[0\]\.locucion: larga/);
  const mal = fakes({ validos: [false, false, false, false] });
  await assert.rejects(narrar({ projectId: 3, publico: 'p', ...mal, dir, publicUrl: 'https://e' }), /no pasó las reglas del Estudio/);
  assert.equal(mal.llamadas.narrado.length, 0);
});

test('el guion para el Estudio: Isi, voz sintética y datos parseados', () => {
  const g = guionParaEstudio(GUION);
  assert.equal(g.narrador, 'isi');
  assert.equal(g.audio, 'voz');
  assert.deepEqual(g.bloques[0].datos, { pregunta: '¿Qué pasó con la 707?' });
  assert.deepEqual(datosDe({ datos_json: 'no es json' }), {});
  assert.deepEqual(datosDe({ datos_json: '[1]' }), {});
});

test('el catálogo para Isi deja afuera las escenas con fotos', () => {
  const c = catalogoIsi({ bloques: [{ tipo: 'cifra_animada' }, { tipo: 'recorrido' }] });
  assert.match(c, /cifra_animada/);
  assert.doesNotMatch(c, /recorrido/);
  assert.ok(!BLOQUES_ISI.includes('testimonio'));
});

test('buscarNoticias junta resultados de noticias sin repetir links', async () => {
  const pedidos = [];
  const fetchFn = async (u) => { pedidos.push(String(u)); return { ok: true, json: async () => ({ results: [{ title: '<b>Hola</b>', url: 'https://diario.com/n1', content: 'algo', publishedDate: '2026-12-10T00:00:00' }] }) }; };
  const r = await buscarNoticias({ url: 'http://searxng:8080', fetchFn, consultas: ['a', 'b'] });
  assert.equal(r.length, 1);
  assert.equal(r[0].titulo, 'Hola');
  assert.equal(r[0].fecha, '2026-12-10');
  assert.match(pedidos[0], /categories=news/);
});
