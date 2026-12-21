// node --test editor/ajuste.test.js — lo que rompió el Teste general del 2026-12-12 (rehacer: cortar y portada no hacían nada)
import test from 'node:test';
import assert from 'node:assert/strict';
import { HERRAMIENTA_AJUSTE, deSalida, portadaConTexto, ajustePorPalabras, tiemposDelTexto, crearAjustar } from './ajuste.js';

test('la herramienta no tiene campos opcionales (con ~20 opcionales la API responde «Schema is too complex»)', () => {
  const s = HERRAMIENTA_AJUSTE.input_schema;
  assert.deepEqual([...s.required].sort(), Object.keys(s.properties).sort());
  const it = s.properties.puntuales.items;
  assert.deepEqual([...it.required].sort(), Object.keys(it.properties).sort());
});

test('deSalida saca lo que no cambia y pasa con/sin a booleanos', () => {
  const c = deSalida({ entendido: 'x', gancho: 'igual', karaoke: 'sin', zoom_auto: 'con', largo_s: 0, caption: '', puntuales: [{ tipo: 'cortar', desde_s: 8, hasta_s: 11, a: 'cara', escala: 0, texto: '' }], no_se_puede: '' });
  assert.deepEqual(c, { entendido: 'x', karaoke: false, zoom_auto: true, puntuales: [{ tipo: 'cortar', desde_s: 8, hasta_s: 11, a: 'cara' }] });
});

test('la portada pedida llega a lo que se dibuja (líneas, frase o Chango)', () => {
  assert.deepEqual(portadaConTexto({ estilo: 'titular', linea1: 'DEBEN', linea2: 'CUATRO MESES', texto: 'X', segundo_s: 3 }, 'LOS ALQUILERES NOS MATAN'),
    { estilo: 'titular', linea1: 'LOS ALQUILERES', linea2: 'NOS MATAN', texto: 'LOS ALQUILERES NOS MATAN', segundo_s: 3 });
  assert.equal(portadaConTexto({ estilo: 'cita', frase: 'vieja' }, 'NADIE NOS AYUDA').frase, 'NADIE NOS AYUDA');
  assert.equal(portadaConTexto({ estilo: 'limpia' }, 'HOLA VECINOS').estilo, 'titular');
  const ch = portadaConTexto({ estilo: 'titular', chango: { linea1: 'A', linea2: 'B', fondo_url: 'u' } }, 'LOS ALQUILERES NOS MATAN');
  assert.deepEqual([ch.chango.linea1, ch.chango.linea2], ['LOS ALQUILERES', 'NOS MATAN']);
  assert.equal(portadaConTexto({ chango: { linea1: 'A', linea2: 'B' } }, 'SOLA').chango, undefined);
});

test('sin Claude: «cortá del segundo 8 al 11» y «portada que diga: X»', () => {
  assert.deepEqual(tiemposDelTexto('Cortá del segundo 8 al 11'), [{ desde_s: 8, hasta_s: 11 }]);
  assert.deepEqual(tiemposDelTexto('del minuto 1 al 2'), [{ desde_s: 60, hasta_s: 120 }]);
  assert.deepEqual(ajustePorPalabras('Cortá del segundo 8 al 11').puntuales, [{ tipo: 'cortar', desde_s: 8, hasta_s: 11 }]);
  assert.equal(ajustePorPalabras('Cambiá la portada, que diga exactamente: LOS ALQUILERES NOS MATAN').portada_texto, 'LOS ALQUILERES NOS MATAN');
});

test('si solo se recalcula el largo no cuenta como cambio (antes entregaba la misma versión)', async () => {
  const ajustar = crearAjustar({});
  const r = await ajustar({ receta: { largo_s: 15.3, gancho: { desde_s: 578.68 } }, pedido: 'algo que no se entiende', momento: { inicio_s: 578, fin_s: 593.68 } });
  assert.ok(r.no_se_puede);
});

test('con 3 palabras, 2 arriba y el remate abajo', () => {
  const p = portadaConTexto({ estilo: 'titular' }, 'NOS ESTAMOS FUNDIENDO');
  assert.deepEqual([p.linea1, p.linea2], ['NOS ESTAMOS', 'FUNDIENDO']);
});

test('sin música (21/12): las recetas nuevas no llevan, ni aunque el aprendizaje diga energico; rehacer una vieja con música la saca', async () => {
  const { elegirVariables } = await import('./recetas.js');
  for (let s = 0; s < 6; s++) for (const v of elegirVariables({ semilla: s, aprendizajes: { musica: 'energico' } })) assert.equal(v.musica, 'sin');
  const ajustar = crearAjustar({});
  const vieja = { subtitulos: 'minimo', musica: { clima: 'energico', volumen: 0.25 }, ritmo: 'normal', largo_s: 12, gancho: { desde_s: 0 }, variables: { musica: 'energico' } };
  const otra = await ajustar({ receta: vieja, pedido: 'subtítulos en placa', momento: { inicio_s: 0, fin_s: 12 }, palabras: [] });
  assert.equal(otra.receta.musica, null);
  assert.equal(otra.receta.variables.musica, 'sin');
  const sin = await ajustar({ receta: vieja, pedido: 'sin música', momento: { inicio_s: 0, fin_s: 12 }, palabras: [] });
  assert.ok(!sin.no_se_puede, '«sin música» sigue siendo un cambio');
  assert.equal(sin.receta.musica, null);
});
