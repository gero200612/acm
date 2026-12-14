import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buscarMusica, llenarBancoMusica, creditoMusica, conCredito, archivoDe } from './musica.js';

const pista = (id, o = {}) => ({ id, title: `Tema ${id}`, creator: `Autor ${id}`, url: `https://cdn.freesound.org/${id}.mp3`, foreign_landing_url: `https://x.test/t/${id}`,
  license: 'by', license_version: '4.0', filetype: 'mp3', duration: 120000, genres: ['corporate'], ...o });
const mp3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(200 * 1024)]);
const fetchFalso = (resultados) => async (u) => {
  if (String(u).startsWith('https://api.openverse.org')) return new Response(JSON.stringify({ results: resultados }), { status: 200 });
  return new Response(mp3, { status: 200 });
};

test('solo música que se puede usar: licencia, duración, https, géneros', async () => {
  const r = await buscarMusica('x', { fetchFn: fetchFalso([pista('a1'), pista('a2', { license: 'by-sa' }), pista('a3', { license: 'by-nc' }), pista('a4', { duration: 20000 }),
    pista('a5', { url: 'http://x.test/a5.mp3' }), pista('a6', { genres: ['hiphop'] }), pista('a7', { license: 'cc0', license_version: '1.0' })]) });
  assert.deepEqual(r.map((x) => x.id), ['a1', 'a7']);
  assert.equal(r[0].licencia, 'CC BY 4.0');
});

test('llena hasta el tope por clima, sin repetir y con su licencia en el índice', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'musica-'));
  const res = Array.from({ length: 10 }, (_, i) => pista(`b${i}`));
  const r = await llenarBancoMusica({ dir, porClima: 3, fetchFn: fetchFalso(res) });
  assert.deepEqual(r.por_clima, { energico: 3, calido: 3 });
  const indice = JSON.parse(await fs.readFile(path.join(dir, 'indice.json'), 'utf8'));
  assert.equal(new Set(indice.map((p) => p.archivo)).size, 6);
  assert.match(indice[0].licencia, /^CC BY 4\.0 · «Tema b\d» de Autor b\d · https:\/\/x\.test\/t\/b\d$/);
  const otra = await llenarBancoMusica({ dir, porClima: 3, fetchFn: fetchFalso(res) });
  assert.equal(otra.agregadas, 0);
});

test('una página de error no entra al banco', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'musica-'));
  const f = async (u) => String(u).startsWith('https://api.openverse.org') ? new Response(JSON.stringify({ results: [pista('c1')] })) : new Response(Buffer.alloc(200 * 1024, 60));
  const r = await llenarBancoMusica({ dir, porClima: 1, fetchFn: f });
  assert.equal(r.agregadas, 0);
  assert.match(r.errores[0], /no es un mp3/);
});

test('el crédito va solo para CC BY y una sola vez', () => {
  const res = { musica: { licencia: 'CC BY 3.0 · «Sky Line» de ANtarcticbreeze · https://www.jamendo.com/track/1' } };
  assert.equal(creditoMusica(res), '🎵 «Sky Line» de ANtarcticbreeze (CC BY 3.0)');
  const c = conCredito('Hola San Isidro', res);
  assert.equal(c, 'Hola San Isidro\n\n🎵 «Sky Line» de ANtarcticbreeze (CC BY 3.0)');
  assert.equal(conCredito(c, res), c);
  assert.equal(conCredito('Hola', { musica: { licencia: 'CC0 1.0 · «X» de Y · u' } }), 'Hola');
  assert.equal(conCredito('Hola', { musica: null }), 'Hola');
  assert.ok(conCredito('x'.repeat(2300), res).length <= 2200);
  assert.match(archivoDe('1bc35d8f-2c58-4e9b-aaaa-bbbbbbbbbbbb'), /^ov-[a-f0-9]{16}\.mp3$/);
});

test('título y autor sin enlaces, menciones ni hashtags', async () => {
  const r = await buscarMusica('x', { fetchFn: fetchFalso([pista('d1', { title: 'Hola @alguien #voto https://malo.test/x', creator: 'Yo\n\nSeguime en www.spam.test' })]) });
  assert.equal(r[0].titulo, 'Hola alguien voto');
  assert.equal(r[0].autor, 'Yo Seguime en');
});

test('no baja de hosts desconocidos ni sigue redirecciones afuera', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'musica-'));
  const f = (dest) => async (u) => String(u).startsWith('https://api.openverse.org') ? new Response(JSON.stringify({ results: [pista('e1', { url: 'https://prod-1.storage.jamendo.com/?trackid=1' }), pista('e2', { url: 'https://169.254.169.254/x' })] }))
    : String(u).includes('jamendo') ? new Response(null, { status: 302, headers: { location: dest } }) : new Response(mp3);
  const r = await llenarBancoMusica({ dir, porClima: 1, fetchFn: f('http://127.0.0.1/x.mp3') });
  assert.equal(r.agregadas, 0);
  assert.ok(r.errores.some((e) => /host no permitido \(127\.0\.0\.1\)/.test(e)));
  assert.ok(r.errores.some((e) => /host no permitido \(169\.254/.test(e)));
});

test('el tope de descargas por vuelta se reparte entre los climas: el primero no deja sin nada al segundo', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'musica-tope-'));
  let n = 0;
  const f = async (u) => {
    if (!String(u).startsWith('https://api.openverse.org')) return new Response(mp3, { status: 200 });
    return new Response(JSON.stringify({ results: Array.from({ length: 20 }, () => pista(`t${n++}`)) }), { status: 200 });
  };
  const r = await llenarBancoMusica({ dir, fetchFn: f });
  assert.equal(r.agregadas, 40);
  assert.deepEqual(r.por_clima, { energico: 20, calido: 20 });
});
