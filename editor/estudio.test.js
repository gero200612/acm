// node --test editor/estudio.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEstudio } from './estudio.js';

const json = (status, cuerpo) => new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } });
const caida = () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); };

test('si el Estudio se reinicia en medio de una edición, espera, la vuelve a pedir y termina', async () => {
  let posts = 0;
  let consultas = 0;
  const fetchFn = async (url, o) => {
    if (o.method === 'POST') { posts++; return json(202, { id: `t${posts}` }); }
    consultas++;
    if (url.endsWith('/t1')) {
      if (consultas === 1) return json(200, { estado: 'en_curso' });
      if (consultas <= 3) caida(); // se cae
      if (consultas === 4) return json(503, { error: 'arrancando' });
      return json(404, { error: 'no existe' }); // volvió sin el trabajo
    }
    return json(200, { estado: 'listo', resultado: { ok: true } });
  };
  const e = crearEstudio({ url: 'http://estudio', intervaloMs: 1, reintentoMs: 1, fetchFn });
  assert.deepEqual(await e.editarRecorte({ receta: {} }), { ok: true });
  assert.equal(posts, 2);
});

test('un 4xx del Estudio (receta rechazada) no se reintenta', async () => {
  let n = 0;
  const fetchFn = async () => { n++; return json(422, { errores: [{ ruta: 'receta', mensaje: 'mal' }] }); };
  const e = crearEstudio({ url: 'http://estudio', reintentoMs: 1, fetchFn });
  await assert.rejects(e.editarRecorte({}), /422.*receta: mal/);
  assert.equal(n, 1);
});

test('si el Estudio no vuelve en el tope, la edición falla con el error de red', async () => {
  const e = crearEstudio({ url: 'http://estudio', reintentoMs: 1, caidaMaxMs: 20, fetchFn: async () => caida() });
  await assert.rejects(e.editarRecorte({}), /fetch failed/);
});

test('una edición que el Estudio da por fallida no se repite', async () => {
  let posts = 0;
  const fetchFn = async (url, o) => (o.method === 'POST' ? (posts++, json(202, { id: 'x' })) : json(200, { estado: 'fallo', error: 'sin audio' }));
  const e = crearEstudio({ url: 'http://estudio', intervaloMs: 1, fetchFn });
  await assert.rejects(e.editarRecorte({}), /sin audio/);
  assert.equal(posts, 1);
});
