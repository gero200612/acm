#!/bin/bash
# Prueba de restauración: baja el backup de hoy de R2 a una carpeta temporal y compara contra la base viva.
set -e; . /opt/acm/env/backup.env; T=$(mktemp -d)
docker run --rm --env-file /opt/acm/env/rclone.env -v $T:/o rclone/rclone:latest copy r2:acm-media/backups/${1:-$(date +%F)} /o -q
ls -lh $T | tail -n +2
docker run --rm -v $T:/o -v acm_acm-data:/d alpine sh -c 'apk add -q sqlite >/dev/null; gunzip /o/acm.db.gz /o/editor.db.gz; for t in projects accounts reels posts users; do echo "$t restaurado=$(sqlite3 /o/acm.db "select count(*) from $t") vivo=$(sqlite3 /d/acm.db "select count(*) from $t")"; done; echo "editor.db integridad=$(sqlite3 /o/editor.db "pragma integrity_check")"; tar tzf /o/editor-fondos.tgz | wc -l | sed "s/^/fondos: archivos=/"'
rm -rf $T
