// La voz de Isi con Azure (SDK de Speech): el audio WAV y el momento de cada palabra (para la boca y los subtítulos).
// Voz elegida por Gero el 15/12/2026: it-IT-GiuseppeMultilingualNeural hablando en español rioplatense (la más parecida,
// por huella de voz, a la de @telodigoconia). Clave y región: AZURE_SPEECH_KEY / AZURE_SPEECH_REGION.
import sdk from 'microsoft-cognitiveservices-speech-sdk';

export const VOZ_ISI = process.env.ISI_VOZ || 'it-IT-GiuseppeMultilingualNeural';
const escXml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function ssmlIsi(texto, { voz = VOZ_ISI, velocidad = '+6%' } = {}) {
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="es-AR"><voice name="${voz}"><lang xml:lang="es-AR"><prosody rate="${velocidad}">${escXml(texto)}</prosody></lang></voice></speak>`;
}

// → { wav: Buffer, palabras: [{ texto, desde, hasta }] } (segundos)
export function sintetizar(texto, { clave = process.env.AZURE_SPEECH_KEY, region = process.env.AZURE_SPEECH_REGION, voz = VOZ_ISI, timeoutMs = 120000 } = {}) {
  if (!clave || !region) return Promise.reject(new Error('Faltan AZURE_SPEECH_KEY y AZURE_SPEECH_REGION en el editor: sin eso Isi no habla.'));
  return new Promise((ok, mal) => {
    const config = sdk.SpeechConfig.fromSubscription(clave, region);
    config.speechSynthesisOutputFormat = sdk.SpeechSynthesisOutputFormat.Riff24Khz16BitMonoPcm;
    const s = new sdk.SpeechSynthesizer(config, null);
    const palabras = [];
    const t = setTimeout(() => { try { s.close(); } catch {} mal(new Error('Azure tardó demasiado en generar la voz')); }, timeoutMs);
    s.wordBoundary = (_x, e) => {
      if (e.boundaryType !== sdk.SpeechSynthesisBoundaryType.Word) return;
      const desde = e.audioOffset / 1e7;
      palabras.push({ texto: e.text, desde: Math.round(desde * 100) / 100, hasta: Math.round((desde + e.duration / 1e7) * 100) / 100 });
    };
    s.speakSsmlAsync(ssmlIsi(texto, { voz }), (r) => {
      clearTimeout(t); try { s.close(); } catch {}
      if (r.reason === sdk.ResultReason.SynthesizingAudioCompleted) return ok({ wav: Buffer.from(r.audioData), palabras });
      const d = sdk.CancellationDetails.fromResult(r);
      mal(new Error(`Azure no generó la voz: ${d.errorDetails || d.reason}`));
    }, (e) => { clearTimeout(t); try { s.close(); } catch {} mal(new Error(`Azure no generó la voz: ${e}`)); });
  });
}

// Une las palabras que dijo Azure con las de cada escena: devuelve el índice de la primera palabra de cada escena.
// Azure separa por espacios igual que el texto, así que se cuentan palabras (sin puntuación suelta).
export function primerasPalabras(escenas, palabras) {
  const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const dichas = palabras.map((p) => norm(p.texto));
  let j = 0;
  return escenas.map((e) => {
    const primera = String(e.texto).split(/\s+/).map(norm).find(Boolean) || '';
    const k = dichas.findIndex((d, i) => i >= j && d === primera);
    const idx = k >= 0 ? k : j;
    j = idx + Math.max(1, String(e.texto).split(/\s+/).filter((w) => norm(w)).length - 1);
    return Math.min(idx, palabras.length - 1);
  });
}
