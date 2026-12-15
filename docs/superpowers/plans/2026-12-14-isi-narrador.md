# Isi te cuenta: narrador automático (lunes y jueves)

Pedido de Gero (14/12/2026): Isi, la narradora animada del boceto, hace sola dos videos por semana (lunes y jueves) para las cuentas «Isi te cuenta» (FB, IG, YouTube, público `isi_te_cuenta` del proyecto Posse, id 3) y los deja en «Para aprobar». **Investiga antes de cada video** (noticias nuevas), elige el mejor tema y arma el video. Línea: a favor de Posse (1999-2023) y en contra de la gestión Lanús (desde dic. 2023), con datos verdaderos y su fuente; lo que dice un opositor va como declaración. Ficha «NO USAR»: los robos bajaron con Lanús.

Primero un video completo en producción para ver la calidad; después, el calendario.

## Arquitectura

- **Editor** (`acm/editor`): trabajo nuevo `narrador`.
  1. Investiga: SearXNG del servidor (noticias de San Isidro de los últimos días) → Claude (Haiku) lee y resume en fichas nuevas → `POST /api/projects/3/knowledge/import` (fichas «Isi · …», sin repetir fuente).
  2. Elige tema y escribe guion (Sonnet, salida estructurada): 6-8 escenas tipadas (`gancho`, `presento`, `dato`, `contraste`, `cita`, `cierre`), cada dato con su fuente; nada de temas ya usados (lista de guiones anteriores).
  3. Pide el video al Estudio (`/v1/trabajos` con tipo `isi`).
  4. Sube el reel a ACM como `listo`, público `isi_te_cuenta`, pendiente de aprobación.
- **Estudio** (`sincro-agents/estudio`, rama `editor-acm`): composición Remotion `Isi` (1080×1920): personaje vectorial con poses y boca al compás de la voz, subtítulo palabra por palabra en pastilla, escenas animadas por tipo (cifra que cuenta, antes/después Posse vs. ahora, cita con fuente), colores de Posse (#184571, #B6CD5C, crema), música del banco muy de fondo. Voz: Azure es-AR (las marcas de palabra de Azure dan los tiempos).
- **ACM**: disparo lunes y jueves (cron del panel) y un botón/endpoint «Generar ahora» para pruebas.

## Bloqueo

- [ ] Gero carga `AZURE_SPEECH_KEY` y `AZURE_SPEECH_REGION` en `/opt/acm/env/estudio.env` del servidor (sin eso no hay voz y no se muestra Isi).

## Pasos

- [x] Cuentas FB/IG/YouTube «Isi te cuenta» creadas y conectadas en Posse; público `isi_te_cuenta` asignado (14/12).
- [x] Banco inicial: 10 fichas «Isi · …» en Investigación de Posse (copia en `~/Documents/acm/isi/banco-isi-2026-12-14.json`).
- [x] Estudio: Isi como `narrador: 'isi'` del motor de piezas (guion → voz Azure → escenas + Isi), con pruebas (sincro-agents 7cf237e). — cambió: en vez de una composición aparte, se suma al motor de piezas existente
- [x] Editor: trabajo `narrador` (investigar → guion → Estudio → subir a ACM), con pruebas sin red (Claude y SearXNG falsos).
- [x] ACM: `POST /api/projects/:id/narrador` (Generar ahora) y rutas del editor (`/api/editor/narrador/*`, `/api/editor/narrado`).
- [ ] ACM: disparo lunes/jueves 10:00 (hora AR) para el proyecto 3, público `isi_te_cuenta`, y botón en la pantalla.
- [ ] Desplegar (Estudio a mano con pase; acm/editor por main) y correr un video completo en producción.
- [ ] Gero mira el video; ajustes de calidad.
- [ ] Activar el calendario lunes y jueves.
