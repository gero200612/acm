// Junta lo que decide con Claude (momentos y recetas) en los ganchos que espera el corredor.
import { crearElegirMomentos } from './momentos.js';
import { crearArmarRecetas, lineasChango } from './recetas.js';
import { crearAnalista } from './analista.js';
import { crearAjustar, portadaDelVideo } from './ajuste.js';
import { crearMirar } from './mirar.js';
import { crearPortadas } from './portadas.js';

// Rehacer con otra foto de portada: se busca otra foto REAL del lugar (nunca la rechazada ni una de IA). Si no hay, la portada sale de un
// cuadro del video. Devuelve { receta, aviso }.
export function crearCambiarPortada({ portadas, banco = null, log = console.log }) {
  return async function cambiarPortada({ receta, momento, texto = '', ctx = {} }) {
    const p = receta.portada || {}, ch = p.chango, v = receta.variables || {};
    const lineas = lineasChango({ linea1: ch?.linea1 ?? p.linea1, linea2: ch?.linea2 ?? p.linea2 ?? p.frase ?? p.texto });
    const evitar = [ch?.fondo_url, ch?.referencia?.imagen_url].filter(Boolean);
    let motivo = 'el título no da para dos líneas';
    if (lineas) {
      const [x] = await portadas.porMomento({ momento, texto, versiones: [{ luz: v.portada_luz || 'neutro', plano: v.portada_plano || 'medio', lado: ch?.lado || v.portada_lado, ...lineas }], ctx: { ...ctx, evitar, sin_ia: true } });
      if (ch && ctx.project_id) banco?.descartar?.(ctx.project_id, { ref_url: ch.referencia?.imagen_url || '', url: ch.fondo_url });
      if (x?.chango) {
        return { receta: { ...receta, portada: { ...p, chango: x.chango }, variables: { ...v, portada_estilo: 'chango', portada_luz: x.luz, portada_plano: x.plano } }, aviso: 'La portada va con otra foto real.' };
      }
      motivo = x?.motivo || 'sin respuesta';
    }
    log(`[portadas] rehacer sin otra foto (${motivo}): va un cuadro del video`);
    return { receta: portadaDelVideo(receta), aviso: 'No encontré otra foto real que sirviera: la portada va con un cuadro del video.' };
  };
}

// con estudio, el editor también mira el video (etapa «mirando»); sin él, sigue solo con la transcripción
export function crearCriterio({ claude, estudio, banco = null, cache = null }) {
  const portadas = crearPortadas({ claude, banco, cache });
  return { ...(estudio ? { mirarVideo: crearMirar({ claude, estudio }) } : {}), elegirMomentos: crearElegirMomentos({ claude }), armarRecetas: crearArmarRecetas({ claude, portadas }), revisar: crearAnalista({ claude }), ajustar: crearAjustar({ claude }), cambiarPortada: crearCambiarPortada({ portadas, banco }) };
}
