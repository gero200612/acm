// node --test editor/portada-rehacer.test.js — los pedidos de Nehui del 22/12: cambiar la imagen de portada al rehacer
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearAjustar } from './ajuste.js';
import { crearCambiarPortada } from './criterio.js';
import { esHomonimo, terminosTerritorio } from './portadas.js';

const receta = { largo_s: 45, gancho: { desde_s: 0 }, variables: { portada_estilo: 'chango', portada_luz: 'calido', portada_plano: 'medio' },
  portada: { segundo_s: 5, texto: 'LA AUTOCRÍTICA', estilo: 'titular', linea1: '¿Y QUÉ CAMBIÓ?', linea2: 'LA AUTOCRÍTICA', chango: { fondo_url: 'https://e/fondos/a.jpg', linea1: '¿Y QUÉ CAMBIÓ?', linea2: 'LA AUTOCRÍTICA', lado: 'der', referencia: { imagen_url: 'https://x/peru.jpg' } } } };
const momento = { inicio_s: 0, fin_s: 45 };

test('los dos pedidos reales piden otra foto en vez de fallar', async () => {
  for (const pedido of ['La portada es de un lugar incorrecto. Es una imagen de San Isidro un distrito de Perú. Podríamos poner como foto de portada alguna captura de imagen de los videos uqe tenemos filmados con Drone en el drive.', 'Podríamos cambiar la portada. El fondo es muy artificial.']) {
    const r = await crearAjustar({})({ receta, pedido, momento });
    assert.equal(r.no_se_puede, undefined); assert.equal(r.portada_fondo, 'otra_foto');
  }
});
test('con Claude, otra_foto tampoco cuenta como «sin cambios» y el aviso del drone llega a la persona', async () => {
  const claude = { estructurado: async () => ({ entendido: 'Cambio la foto.', portada_fondo: 'otra_foto', no_se_puede: 'No puedo usar cuadros del drone.' }) };
  const r = await crearAjustar({ claude })({ receta, pedido: 'x', momento });
  assert.equal(r.portada_fondo, 'otra_foto'); assert.match(r.entendido, /drone/);
});
test('cuadro del video: saca la foto de fondo', async () => {
  const r = await crearAjustar({})({ receta, pedido: 'En la portada poné una captura del video', momento });
  assert.equal(r.receta.portada.chango, undefined); assert.equal(r.receta.variables.portada_estilo, 'titular');
});
test('cambiarPortada evita la foto rechazada y la IA; sin otra foto va un cuadro del video', async () => {
  let ctx, desc;
  const banco = { descartar: (pid, x) => { desc = [pid, x.ref_url]; } };
  const con = (res) => crearCambiarPortada({ banco, log() {}, portadas: { porMomento: async (x) => { ctx = x.ctx; return [res]; } } })({ receta, momento, ctx: { project_id: 3 } });
  const a = await con({ luz: 'frio', plano: 'abierto', chango: { fondo_url: 'nueva' } });
  assert.equal(a.receta.portada.chango.fondo_url, 'nueva');
  assert.deepEqual(ctx.evitar, ['https://e/fondos/a.jpg', 'https://x/peru.jpg']); assert.equal(ctx.sin_ia, true);
  assert.deepEqual(desc, [3, 'https://x/peru.jpg']);
  const b = await con({ motivo: 'nada' });
  assert.equal(b.receta.portada.chango, undefined); assert.match(b.aviso, /cuadro del video/);
  assert.ok(receta.portada.chango);
});
test('San Isidro de Lima no pasa; el de Buenos Aires sí', () => {
  const t = terminosTerritorio({ territorio: 'San Isidro' });
  assert.ok(esHomonimo({ titulo: 'Iglesia en San Isidro, Lima', pagina_url: 'https://commons.wikimedia.org/x' }, t));
  assert.ok(esHomonimo({ titulo: 'Plaza de San Isidro', pagina_url: 'https://www.msi.gob.pe/plaza' }, t));
  assert.ok(!esHomonimo({ titulo: 'Catedral de San Isidro', pagina_url: 'https://www.lanacion.com.ar/x' }, t));
  assert.ok(!esHomonimo({ titulo: 'Calle Lima, San Isidro, Buenos Aires', pagina_url: 'https://a.com' }, t));
});
