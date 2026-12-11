#!/bin/bash
# Cada 5 min: ¿están vivos los servicios de ACM y responde acm.ar? Si algo falla 2 veces seguidas avisa por Telegram
# (bot ACM, como mucho 1 aviso por hora por servicio) y avisa cuando vuelve. Estado en /var/lib/acm-vigilar.
. /opt/acm/env/backup.env
E=/var/lib/acm-vigilar; mkdir -p $E
aviso() { curl -fsS -m 20 -K <(printf 'url = "https://api.telegram.org/bot%s/sendMessage"\n' "$TELEGRAM_BOT_TOKEN") -d chat_id="$TELEGRAM_CHAT_ID" --data-urlencode text="[ACM servidor] $1" >/dev/null || true; }
revisar() { # nombre, ok(0/1)
  local n=$1 ok=$2 f=$E/$1
  if [ "$ok" = 0 ]; then
    [ -f $f.avisado ] && aviso "$n volvió a andar."
    rm -f $f.fallas $f.avisado; return
  fi
  local c=$(( $(cat $f.fallas 2>/dev/null || echo 0) + 1 )); echo $c > $f.fallas
  if [ $c -ge 2 ] && { [ ! -f $f.avisado ] || [ $(( $(date +%s) - $(stat -c %Y $f.avisado) )) -ge 3600 ]; }; then
    aviso "$n está caído (revisado $c veces seguidas). Revisar: docker compose -f /opt/acm/compose.yml logs $n"; touch $f.avisado
  fi
}
for s in acm editor estudio searxng cloudflared; do
  st=$(docker compose -f /opt/acm/compose.yml ps --format '{{.State}} {{.Health}}' $s 2>/dev/null)
  case "$st" in running*unhealthy*|"") revisar $s 1;; running*) revisar $s 0;; *) revisar $s 1;; esac
done
curl -fsS -m 15 -o /dev/null https://acm.ar/api/health; revisar acm.ar $?
