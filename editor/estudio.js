// Cliente del Estudio (sincro-agents). Cada pedido lleva X-Empresa y Authorization: Bearer.
// transcribir y editarRecorte mandan el trabajo (202 {id}) y esperan con sondeo hasta `listo` o `fallo`.
import fs from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

// Mientras el Estudio se reinicia (cada vez que se actualiza) no contesta o contesta 502/503/504: eso no es un
// fallo de la edición. Se reintenta hasta `caidaMaxMs`; y si al volver ya no conoce el trabajo (404), se pide de nuevo.
const esCaida = (e) => e?.name === 'TypeError' || e?.name === 'TimeoutError' || e?.name === 'AbortError' || /fetch failed|ECONNREFUSED|ECONNRESET|socket/i.test(`${e?.message} ${e?.cause?.code || ''}`) || [502, 503, 504].includes(e?.status);

export function crearEstudio({ url, empresa, clave, intervaloMs = 2000, esperaMaxMs = 6 * 3600e3, caidaMaxMs = 10 * 60e3, reintentoMs = 5000, fetchFn = fetch } = {}) {
  const base = String(url || '').replace(/\/+$/, '');
  const headers = (extra = {}) => ({ 'X-Empresa': empresa || '', Authorization: `Bearer ${clave || ''}`, ...extra });
  // la clave del Estudio viaja solo al Estudio: rutas relativas o links absolutos del mismo origen que ESTUDIO_URL; cualquier otro, error
  const origen = (() => { try { return new URL(base).origin; } catch { return ''; } })();
  const resolver = (ruta) => {
    const r = String(ruta || '');
    if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(r)) {
      let o = ''; try { o = new URL(r).origin; } catch {}
      if (!origen || o !== origen) throw new Error(`El Estudio devolvió un link de otro servidor (${o || 'inválido'}): no se baja con la clave`);
      return r;
    }
    if (!base) throw new Error('Falta ESTUDIO_URL');
    return base + (r.startsWith('/') ? '' : '/') + r;
  };
  const pedirUnaVez = async (method, ruta, body) => {
    if (!base) throw new Error('Falta ESTUDIO_URL');
    const r = await fetchFn(base + ruta, { method, headers: headers(body ? { 'content-type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60000) });
    if (!r.ok) {
      // el motivo (p. ej. qué campo rechazó el esquema) queda en el error de la edición, así se ve en el registro y en ACM
      let motivo = ''; try { const j = await r.json(); motivo = (j.errores || []).map((e) => `${e.ruta}: ${e.mensaje}`).join('; ') || j.error || ''; } catch {}
      throw Object.assign(new Error(`El Estudio respondió ${r.status} en ${method} ${ruta}${motivo ? ` (${String(motivo).slice(0, 300)})` : ''}`), { status: r.status });
    }
    return r.json();
  };
  const pedir = async (method, ruta, body) => {
    const t0 = Date.now();
    for (;;) {
      try { return await pedirUnaVez(method, ruta, body); }
      catch (e) {
        if (!esCaida(e) || Date.now() - t0 > caidaMaxMs) throw e;
        await dormir(reintentoMs);
      }
    }
  };
  // Manda el trabajo y espera; si el Estudio se reinició y lo perdió (404 al consultarlo), lo manda de nuevo (hasta 3 veces).
  async function trabajo(ruta, pedido, alAvanzar) {
    for (let vez = 1; ; vez++) {
      const { id } = await pedir('POST', ruta, pedido);
      try { return await esperar(`${ruta}/${id}`, alAvanzar); }
      catch (e) { if (e?.status !== 404 || vez >= 3) throw e; }
    }
  }
  async function esperar(ruta, alAvanzar) {
    const t0 = Date.now();
    for (;;) {
      const s = await pedir('GET', ruta);
      if (alAvanzar) alAvanzar(s);
      if (s.estado === 'listo') return s.resultado;
      if (s.estado === 'fallo') throw new Error(s.error || 'El Estudio falló sin decir por qué');
      if (Date.now() - t0 > esperaMaxMs) throw new Error('El Estudio tardó demasiado');
      await dormir(intervaloMs);
    }
  }
  return {
    // el catálogo de bloques (escenas) con sus esquemas, para que el guionista sepa qué puede usar
    async bloques() { return pedir('GET', '/v1/bloques'); },
    // ¿el guion cumple las reglas del Estudio? → { valido, errores: [{ruta, mensaje}] }
    async validar(guion) { return pedir('POST', '/v1/validar', guion); },
    // una pieza armada desde un guion (voz, escenas, narradora): espera hasta que esté y devuelve { archivos: [{nombre, url}], metadatos }
    async pieza(guion, alAvanzar) {
      const { id } = await pedir('POST', '/v1/trabajos', guion);
      const t0 = Date.now();
      for (;;) {
        const s = await pedir('GET', `/v1/trabajos/${id}`);
        if (alAvanzar) alAvanzar(s);
        if (s.estado === 'listo') return { archivos: s.archivos || [], metadatos: s.metadatos || {} };
        if (s.estado === 'fallo' || s.estado === 'error') throw new Error(s.error || 'El Estudio no pudo armar la pieza');
        if (Date.now() - t0 > esperaMaxMs) throw new Error('El Estudio tardó demasiado');
        await dormir(intervaloMs);
      }
    },
    async transcribir(urlVideo, alAvanzar) {
      return trabajo('/v1/transcribir', { url: urlVideo }, alAvanzar);
    },
    // pedido: {url, palabras, inicio_s, fin_s, receta}
    async editarRecorte(pedido, alAvanzar) {
      return trabajo('/v1/editar-recorte', pedido, alAvanzar);
    },
    // mirar el crudo: planillas de cuadros {version, duracion_s, cada_s, planillas:[{ruta, desde_s, hasta_s, tiempos_s}]}
    async mirar(pedido, alAvanzar) {
      return trabajo('/v1/mirar', pedido, alAvanzar);
    },
    // un cuadro (imagen) del Estudio, para que lo mire el analista: {tipo, base64}
    async cuadro(ruta) {
      const r = await fetchFn(resolver(ruta), { headers: headers(), signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error(`No pudimos bajar el cuadro ${ruta}: ${r.status}`);
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > 4 * 1024 * 1024) throw new Error('El cuadro pasa de 4 MB');
      const tipo = buf[0] === 0x89 ? 'image/png' : 'image/jpeg';
      return { tipo, base64: buf.toString('base64') };
    },
    // archivo y portada vienen como rutas del Estudio: se bajan con la misma autenticación
    async descargar(ruta, destino) {
      const r = await fetchFn(resolver(ruta), { headers: headers(), signal: AbortSignal.timeout(30 * 60e3) });
      if (!r.ok || !r.body) throw new Error(`No pudimos bajar ${ruta} del Estudio: ${r.status}`);
      await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(destino));
      return destino;
    },
  };
}

// versión con la configuración del entorno
const porDefecto = () => crearEstudio({ url: process.env.ESTUDIO_URL, empresa: process.env.ESTUDIO_EMPRESA, clave: process.env.ESTUDIO_CLAVE });
export const transcribir = (url, f) => porDefecto().transcribir(url, f);
export const editarRecorte = (pedido, f) => porDefecto().editarRecorte(pedido, f);
