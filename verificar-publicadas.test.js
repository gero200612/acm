import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sigueEnLaRed, verificarPublicadas } from './verificar-publicadas.js';

const resp = (status, body = {}) => ({ ok: status < 300, status, json: async () => body });
const noExiste = resp(400, { error: { code: 100, message: "Unsupported get request. Object with ID '1' does not exist, cannot be loaded due to missing permissions" } });

test('Meta: borrado solo si el mismo token ve la página', async () => {
  const c = { pageAccessToken: 'tok', pageId: '9' };
  assert.equal(await sigueEnLaRed({ network: 'instagram', external_id: '1' }, c, { fetchFn: async (u) => (String(u).includes('/9?') ? resp(200) : noExiste) }), 'borrado');
  assert.equal(await sigueEnLaRed({ network: 'facebook', external_id: '1' }, c, { fetchFn: async () => noExiste }), 'no_se');
  assert.equal(await sigueEnLaRed({ network: 'facebook', external_id: '1' }, c, { fetchFn: async () => resp(400, { error: { code: 190, message: 'Invalid OAuth' } }) }), 'no_se');
  assert.equal(await sigueEnLaRed({ network: 'facebook', external_id: '1' }, c, { fetchFn: async () => resp(200) }), 'ok');
});

test('YouTube: 404 es borrado; privado (401/403) no', async () => {
  assert.equal(await sigueEnLaRed({ network: 'youtube', external_id: 'x' }, {}, { fetchFn: async () => resp(404) }), 'borrado');
  assert.equal(await sigueEnLaRed({ network: 'youtube', external_id: 'x' }, {}, { fetchFn: async () => resp(401) }), 'no_se');
});

test('verificarPublicadas marca solo lo borrado', async () => {
  const hechos = [];
  const rows = [{ id: 1, network: 'youtube', external_id: 'a', title: 'A', creds: '' }, { id: 2, network: 'youtube', external_id: 'b', title: 'B', creds: '' }];
  const ids = await verificarPublicadas({ all: () => rows, run: (sql, nota, id) => hechos.push(id), abrir: () => ({}), desde: '2026-11-15', log: () => {},
    fetchFn: async (u) => resp(String(u).includes('%2Fa') ? 404 : 200) });
  assert.deepEqual(ids, [1]); assert.deepEqual(hechos, [1]);
});
