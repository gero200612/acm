#!/bin/bash
# Backup diario de ACM a R2 (acm-media/backups/AAAA-MM-DD/): bases de ACM y del editor (copia consistente con sqlite .backup) + fondos del editor.
# Guarda 30 días. Si falla, avisa por Telegram (bot ACM). Lo corre acm-backup.timer a las 04:00.
set -euo pipefail
. /opt/acm/env/backup.env
D=$(date +%F); T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
aviso() { curl -fsS -m 20 "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/sendMessage" -d chat_id="$TELEGRAM_CHAT_ID" --data-urlencode text="[ACM servidor] $1" >/dev/null || true; }
trap 'aviso "Falló el backup diario a R2 ($D). Revisar: journalctl -u acm-backup"; rm -rf "$T"' ERR
SQ="apk add -q sqlite >/dev/null"
docker run --rm -v acm_acm-data:/d -v "$T":/o alpine sh -c "$SQ && sqlite3 /d/acm.db '.backup /o/acm.db' && sqlite3 /o/acm.db 'PRAGMA integrity_check' | grep -qx ok"
docker run --rm -v acm_editor-data:/d -v "$T":/o alpine sh -c "$SQ && sqlite3 /d/editor.db '.backup /o/editor.db' && sqlite3 /o/editor.db 'PRAGMA integrity_check' | grep -qx ok && tar czf /o/editor-fondos.tgz -C /d fondos"
gzip "$T"/*.db
RC="docker run --rm -e RCLONE_CONFIG_R2_TYPE=s3 -e RCLONE_CONFIG_R2_PROVIDER=Cloudflare -e RCLONE_CONFIG_R2_ACCESS_KEY_ID=$R2_KEY -e RCLONE_CONFIG_R2_SECRET_ACCESS_KEY=$R2_SECRET -e RCLONE_CONFIG_R2_ENDPOINT=https://$R2_ACCOUNT.r2.cloudflarestorage.com -e RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true -v $T:/o rclone/rclone:latest"
$RC copy /o "r2:acm-media/backups/$D" -q
$RC delete r2:acm-media/backups --min-age 30d -q --rmdirs || true
echo "backup $D ok: $(du -sh "$T" | cut -f1)"
