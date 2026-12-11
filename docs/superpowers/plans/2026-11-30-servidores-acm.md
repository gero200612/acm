# Servidores de ACM: sacar el editor y el Estudio de la laptop

Hoy ACM (panel y base) corre en el VPS de OVH con Coolify, y el editor + el Estudio corren en la laptop de Gero con un túnel fijo
(editor-local.acm.ar → puerto 4000, `~/Documents/acm/editor-local/levantar.sh`). Si la laptop se apaga o se suspende, no se edita nada.
Esta semana entra el pago: se compra el servidor y se muda todo.

## 1. Comprar y dar acceso
- [x] [Gero] Comprar el servidor del editor (referencia: Contabo Cloud VPS 30, 8 núcleos, 24 GB; CPU alcanza para Whisper, el encuadre y Remotion). Separado del de Efaysto — cambiado: Cloud VPS 6 (6 núcleos, 12 GB, 200 GB SSD, UE, mensual), vmi3837070, 77.216.250.0, comprado 11/12
- [x] [Gero] Acceso como los demás: SSH solo por la VPN, con clave + «Autorizar» en Telegram; Claude avisa antes de cada ssh — hecho 11/12: SSH solo por Tailscale como sincro, clave + contraseña + Autorizar en el bot ACM; root afuera
- [x] [Claude] Base del sistema: actualizaciones, firewall (solo 80/443 públicos o nada si va todo por túnel), Docker, usuario sin root para los servicios — hecho 11/12: nada entra por la IP pública (ni 80/443), todo por el túnel `acm`; Docker, vigía, swap 8 GB

## 2. Estudio
- [x] [Claude] Construir la imagen del Estudio desde la rama `editor-acm` de sincro-agents (ya pusheada 70f43cb; es un servicio aparte: NO se mergea a `dev`) — hecho 11/12: imagen acm-estudio:local, desplegada a mano (repo privado)
- [x] [Claude] Binarios y modelos: Whisper (`sincro-whisper` + modelos), encuadre por hablante y reconocimiento del dirigente (`sincro-encuadre`, `sincro-dirigente` + modelos), ffmpeg completo — vienen en la imagen del Estudio; ffmpeg completo no (queda la aproximación del adelanto)
- [x] [Claude] Volumen `/datos`: caché de crudos (hasta 50 GB), música con su `indice.json`, fuentes (Barlow Condensed, Montserrat, Bootzy vienen en la imagen) — caché y fuentes sí; el banco de música no existía en la laptop: queda vacío
- [x] [Claude] Empresa «acm» y su clave (`ESTUDIO_CLAVES`), `FAL_KEY` para la portada Chango — hecho 11/12 (/opt/acm/env/estudio.env)
- [x] [Claude] SearXNG (buscador de fotos de portada) en un contenedor al lado, solo interno — hecho 11/12: contenedor searxng, solo interno

## 3. Editor
- [x] [Claude] Imagen desde `acm/editor`, volumen `/data` (base `editor.db`, `entregas/`, banco de `fondos/`) — hecho 11/12
- [x] [Claude] Variables: `EDITOR_TOKEN` (el mismo que tiene ACM), `EDITOR_PUBLIC_URL`, `ACM_URL=https://acm.punchi.dev`, `ESTUDIO_URL` (interno), `ESTUDIO_EMPRESA`, `ESTUDIO_CLAVE`, `ANTHROPIC_API_KEY`, `SEARXNG_URL` — hecho 11/12 (/opt/acm/env/editor.env); ACM_URL interno http://acm:3000
- [x] [Claude] Dominio con HTTPS para el editor (ACM le baja los videos); el Estudio sin dominio público — hecho 11/12: editor.acm.ar por el túnel; el Estudio sin dominio
- [x] [Claude] Mudar desde la laptop la base del editor y el banco de fondos (`~/.cache/acm-local/editor`) para no perder pedidos de rehacer ni fotos ya elegidas — hecho 11/12 (510 MB) + análisis del Estudio (3,3 GB)

## 4. ACM apunta al servidor nuevo
- [x] [Gero] Crear el bucket R2 `acm-media` (CORS para acm.punchi.dev + token) y cargar `ACM_R2_*` en `~/.sincro/acm-apps.env` — hecho 11/12 (CORS también acm.ar/www.acm.ar, token solo de ese bucket), cargado en Coolify con apps.py junto con TELEGRAM_*
- [x] [Gero] Cargar `EDITOR_URL`, `EDITOR_PUBLIC_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` y correr `vps/apps.py` — cambiado: ACM ya no está en Coolify; vive en el mismo servidor con /opt/acm/env/acm.env (EDITOR_URL=http://editor:4000)
- [x] [Claude] Mudar ACM (panel + base) de OVH/Coolify al servidor nuevo — hecho 11/12: OVH se había suspendido por falta de pago (USD 10, pagado); base y claves pasadas por R2, app borrada de Coolify; acm.ar, www.acm.ar y acm.punchi.dev por el túnel `acm`; despliegue automático con acm-desplegar.timer (main de GitHub cada 2 min); archivos en `servidor/`
- [ ] [Claude] Salud: `GET /v1/salud` del Estudio, `/health` del editor, `/api/health` de ACM y `GET /api/editor/aprendizajes/<id>` con el token → 200
- [ ] [Claude] Un crudo real de punta a punta en el servidor nuevo (transcribir → momentos → editar → portada → Para aprobar) y un rehacer con tiempo
- [ ] [Gero] Apagar el editor y el túnel de la laptop (y dejar `levantar.sh` solo como plan B)

## 5. Que no se caiga
- [x] [Claude] Reinicio automático de los contenedores y aviso por Telegram si el editor o el Estudio no responden — hecho 11/12: restart unless-stopped + acm-vigilar.timer cada 5 min (servicios y acm.ar) avisa por el bot ACM
- [x] [Claude] Copia diaria de `editor.db` y de la base de ACM a R2, con una prueba de restaurar — hecho 11/12: acm-backup.timer 04:00 a acm-media/backups/, 30 días; restaurar-prueba.sh dio igual que la base viva
- [ ] [Claude] Borrado automático de entregas viejas y tope de la caché de crudos, para que no se llene el disco
- [ ] [Claude] Anotar en la memoria cómo entrar, dónde está cada cosa y cómo se recupera
