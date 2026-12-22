// node --test editor/portadas-repetidas.test.js — una foto que ya salió no vuelve en el próximo reel del mismo lugar
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { crearPortadas } from './portadas.js';
import { crearBancoFondos } from './fondos.js';

const jpg = (() => { const b = Buffer.alloc(64); Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 1200 >> 8, 1200 & 255, 1600 >> 8, 1600 & 255, 3]).copy(b); return b; })();
test('dos momentos del mismo lugar usan fotos distintas; agotadas, se repite', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fondos-'));
  try {
    const banco = crearBancoFondos({ db: new DatabaseSync(':memory:'), dir, publicUrl: 'https://e' });
    const fotos = ['a', 'b'].map((x) => ({ title: `Catedral San Isidro ${x}`, url: `https://nota.com.ar/${x}`, img_src: `https://upload.wikimedia.org/wikipedia/commons/${x}.jpg`, resolution: '1600x1200' }));
    const fetchFn = async (u) => (String(u).startsWith('http://sx') ? new Response(JSON.stringify({ results: fotos }), { headers: { 'content-type': 'application/json' } })
      : /upload\.wikimedia/.test(String(u)) ? new Response(jpg, { headers: { 'content-type': 'image/jpeg' } }) : new Response('{}', { headers: { 'content-type': 'application/json' } }));
    const claude = { estructurado: async ({ herramienta }) => (herramienta.name === 'decidir_portada' ? { tipo: 'lugar', lugar: 'Catedral de San Isidro', escena: 'x', consultas: ['catedral san isidro'] } : { elegidas: [{ foto: 1, motivo: '', momento_del_dia: 'dia' }] }) };
    const p = crearPortadas({ claude, banco, fetchFn, env: { SEARXNG_URL: 'http://sx' }, log() {} });
    const una = async () => { const [r] = await p.porMomento({ momento: { datos: {} }, versiones: [{ luz: 'calido', plano: 'medio', linea1: 'A', linea2: 'B' }], ctx: { project_id: 3, territorio: 'San Isidro' } }); assert.ok(r.chango, r.motivo); return r.chango.referencia.imagen_url; };
    const r = [await una(), await una(), await una()];
    assert.notEqual(r[0], r[1]);
    assert.ok(r[2]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
