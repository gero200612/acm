#!/bin/bash
# Despliegue automático de ACM + editor: si main de github.com/gero200612/acm cambió, baja ese commit, compila y reinicia.
# Lo corre acm-desplegar.timer cada 2 min. El Estudio (repo privado) se despliega a mano desde la laptop.
set -euo pipefail
. /opt/acm/env/backup.env
cd /opt/acm
NUEVO=$(git ls-remote https://github.com/gero200612/acm refs/heads/main | cut -f1)
[ -n "$NUEVO" ] || exit 0
[ "$NUEVO" = "$(cat src/.acm-commit 2>/dev/null)" ] && exit 0
aviso() { curl -fsS -m 20 -K <(printf 'url = "https://api.telegram.org/bot%s/sendMessage"\n' "$TELEGRAM_BOT_TOKEN") -d chat_id="$TELEGRAM_CHAT_ID" --data-urlencode text="[ACM servidor] $1" >/dev/null || true; }
trap 'aviso "Falló el despliegue de ACM (commit ${NUEVO:0:7}). Sigue corriendo la versión anterior. Revisar: journalctl -u acm-desplegar"' ERR
T=$(mktemp -d); curl -fsSL "https://codeload.github.com/gero200612/acm/tar.gz/$NUEVO" | tar xz -C "$T" --strip-components=1
rm -rf src/acm.viejo; mv src/acm src/acm.viejo; mv "$T" src/acm
if ! docker compose build acm editor -q; then rm -rf src/acm; mv src/acm.viejo src/acm; false; fi
docker compose up -d acm editor
echo "$NUEVO" > src/.acm-commit
echo "desplegado ${NUEVO:0:7}"
