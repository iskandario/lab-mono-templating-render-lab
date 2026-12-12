#!/usr/bin/env bash
set -Eeuo pipefail

# Lenovo headless server installer for the Templating Render Lab + Eva adapter.
# Safe by default: it never repartitions or formats a disk.

APP_SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
CONFIG_DIR="${EVA_SERVER_CONFIG_DIR:-/etc/eva-server}"
DATA_DIR="${EVA_SERVER_DATA_DIR:-}"
STACK_NAME="eva-render-lab"
SERVER_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
SERVER_IP="${SERVER_IP:-127.0.0.1}"
DATA_MOUNT_GUARD=""

log() { printf '[eva-installer] %s\n' "$*"; }
die() { printf '[eva-installer] ERROR: %s\n' "$*" >&2; exit 1; }
trap 'die "failed at line $LINENO"' ERR

[[ "$(id -u)" == 0 ]] || die "запустите от root: sudo bash deploy/lenovo-server/install.sh"
command -v systemctl >/dev/null || die "нужен systemd (Ubuntu/Debian Server рекомендуется)"
command -v apt-get >/dev/null || die "сейчас поддержан Debian/Ubuntu через apt"

if [[ -z "$DATA_DIR" ]]; then
  # Prefer a mounted ORICO volume, but never mount/format anything automatically.
  for candidate in /mnt/orico /media/orico /Volumes/ORICO; do
    if mountpoint -q "$candidate" 2>/dev/null; then DATA_DIR="$candidate/eva-server-data"; break; fi
  done
fi
if [[ -z "$DATA_DIR" ]] && command -v findmnt >/dev/null; then
  orico_mount="$(findmnt -rn -o TARGET,LABEL 2>/dev/null | awk '$2 == "ORICO" { print $1; exit }')"
  [[ -n "$orico_mount" ]] && DATA_DIR="$orico_mount/eva-server-data"
fi
[[ -n "$DATA_DIR" ]] || die "ORICO не найден. Подключите и смонтируйте диск с label ORICO или задайте EVA_SERVER_DATA_DIR=/path"

if [[ "$DATA_DIR" == /media/* || "$DATA_DIR" == /mnt/* || "$DATA_DIR" == /Volumes/* ]]; then
  parent_mount="$(dirname "$DATA_DIR")"
  mountpoint -q "$parent_mount" || die "путь данных не является смонтированным диском: $parent_mount"
  DATA_MOUNT_GUARD="ExecStartPre=/usr/bin/mountpoint -q $parent_mount"
fi
log "Installing runtime packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y ca-certificates curl git ufw openssl
apt-get install -y lm-sensors >/dev/null 2>&1 || log "lm-sensors недоступен; пропускаю необязательный пакет"

if ! command -v docker >/dev/null; then
  apt-get install -y docker.io
fi
if ! docker compose version >/dev/null 2>&1; then
  apt-get install -y docker-compose-plugin >/dev/null 2>&1 || apt-get install -y docker-compose-v2 >/dev/null 2>&1 || true
fi
docker compose version >/dev/null 2>&1 || die "Docker Compose v2 plugin не найден в apt. Установите docker-compose-plugin и повторите запуск"
systemctl enable --now docker

mkdir -p "$CONFIG_DIR" "$DATA_DIR/postgres" "$DATA_DIR/logs" /opt/eva-layer
chmod 700 "$CONFIG_DIR"

if [[ ! -f "$CONFIG_DIR/.env" ]]; then
  jwt="$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  pepper="$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  db_password="$(openssl rand -hex 24)"
  cat > "$CONFIG_DIR/.env" <<EOF
COMPOSE_PROJECT_NAME=$STACK_NAME
POSTGRES_DB=render_lab
POSTGRES_USER=postgres
POSTGRES_PASSWORD=$db_password
JWT_SECRET=$jwt
PASSWORD_PEPPER=$pepper
POSTGRES_HOST_IP=127.0.0.1
POSTGRES_HOST_PORT=5432
BACKEND_HOST_IP=0.0.0.0
BACKEND_HOST_PORT=8000
FRONTEND_HOST_IP=0.0.0.0
FRONTEND_HOST_PORT=4173
VITE_API_URL=http://$SERVER_IP:8000
CORS_ORIGINS=http://$SERVER_IP:4173
EVA_COMMAND=
EVA_HEALTH_URL=http://127.0.0.1:4173/
EOF
  chmod 600 "$CONFIG_DIR/.env"
fi

cat > "$CONFIG_DIR/server-compose.yml" <<EOF
services:
  db:
    volumes:
      - "$DATA_DIR/postgres:/var/lib/postgresql/data"
EOF

cat > /opt/eva-layer/eva-layer.sh <<'EOF'
#!/usr/bin/env bash
set -Eeuo pipefail
source /etc/eva-server/.env
log() { printf '%s eva-layer %s\n' "$(date --iso-8601=seconds)" "$*"; }
if [[ -z "${EVA_COMMAND:-}" ]]; then
  log "adapter is ready; set EVA_COMMAND in /etc/eva-server/.env to attach Eva runtime"
  while :; do sleep 60; done
fi
log "starting configured Eva command"
exec bash -lc "$EVA_COMMAND"
EOF
chmod 755 /opt/eva-layer/eva-layer.sh

cat > /etc/systemd/system/eva-render-lab.service <<EOF
[Unit]
Description=Eva Render Lab Docker stack
Requires=docker.service
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
WorkingDirectory=$APP_SOURCE_DIR
$DATA_MOUNT_GUARD
ExecStart=/usr/bin/docker compose --env-file $CONFIG_DIR/.env -f $APP_SOURCE_DIR/docker-compose.yml -f $CONFIG_DIR/server-compose.yml up -d --build
ExecStop=/usr/bin/docker compose --env-file $CONFIG_DIR/.env -f $APP_SOURCE_DIR/docker-compose.yml -f $CONFIG_DIR/server-compose.yml down
RemainAfterExit=yes
TimeoutStartSec=0

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/eva-layer.service <<'EOF'
[Unit]
Description=Eva adapter layer
After=eva-render-lab.service
Requires=eva-render-lab.service

[Service]
ExecStart=/opt/eva-layer/eva-layer.sh
Restart=always
RestartSec=5
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/etc/eva-server /opt/eva-layer

[Install]
WantedBy=multi-user.target
EOF

cat > /usr/local/sbin/eva-server-health <<'EOF'
#!/usr/bin/env bash
set -Eeuo pipefail
url="${EVA_HEALTH_URL:-http://127.0.0.1:8000/}"
for attempt in 1 2 3; do
  if curl --fail --silent --show-error --max-time 10 "$url" >/dev/null \
    && systemctl is-active --quiet eva-render-lab.service \
    && systemctl is-active --quiet eva-layer.service; then
    exit 0
  fi
  sleep 5
done
exit 1
EOF
chmod 755 /usr/local/sbin/eva-server-health

cat > /etc/systemd/system/eva-server-health.service <<'EOF'
[Unit]
Description=Eva server health check
OnFailure=eva-server-recover.service

[Service]
Type=oneshot
EnvironmentFile=/etc/eva-server/.env
ExecStart=/usr/local/sbin/eva-server-health
EOF
cat > /etc/systemd/system/eva-server-recover.service <<'EOF'
[Unit]
Description=Recover Eva server after failed health checks

[Service]
Type=oneshot
ExecStart=/bin/systemctl restart eva-render-lab.service eva-layer.service
EOF
cat > /etc/systemd/system/eva-server-health.timer <<'EOF'
[Unit]
Description=Run Eva server health check

[Timer]
OnBootSec=90s
OnUnitActiveSec=60s
Unit=eva-server-health.service

[Install]
WantedBy=timers.target
EOF

# Keep the machine awake on AC, but retain kernel thermal safety mechanisms.
mkdir -p /etc/systemd/logind.conf.d /etc/systemd/sleep.conf.d
cat > /etc/systemd/logind.conf.d/eva-server.conf <<'EOF'
[Login]
HandleLidSwitch=ignore
HandleLidSwitchExternalPower=ignore
IdleAction=ignore
EOF
cat > /etc/systemd/sleep.conf.d/eva-server.conf <<'EOF'
[Sleep]
AllowSuspend=no
AllowHibernation=no
AllowHybridSleep=no
AllowSuspendThenHibernate=no
EOF

if [[ -d /sys/devices/system/cpu/cpu0/cpufreq ]]; then
  apt-get install -y linux-tools-generic >/dev/null 2>&1 || apt-get install -y linux-tools-common >/dev/null 2>&1 || true
fi

cat > /etc/systemd/system/eva-performance.service <<'EOF'
[Unit]
Description=Keep Eva server CPU governor at performance when supported
After=local-fs.target

[Service]
Type=oneshot
ExecStart=/bin/sh -c 'command -v cpupower >/dev/null && cpupower frequency-set -g performance || true'
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
EOF

if command -v ufw >/dev/null; then
  ufw --force default deny incoming
  ufw --force default allow outgoing
  ufw allow 4173/tcp comment 'Eva Render Lab UI'
  ufw allow 8000/tcp comment 'Eva Render Lab API'
  ufw allow ssh
  ufw --force enable
fi

systemctl daemon-reload
systemctl enable eva-render-lab.service eva-layer.service eva-server-health.timer eva-performance.service
systemctl start eva-render-lab.service
systemctl start eva-layer.service eva-server-health.timer eva-performance.service

log "Waiting for the UI to become ready"
for _ in $(seq 1 120); do
  if curl --fail --silent --max-time 3 http://127.0.0.1:4173/ >/dev/null; then break; fi
  sleep 5
done
curl --fail --silent --max-time 5 http://127.0.0.1:4173/ >/dev/null || die "стек запущен, но UI не ответил за 10 минут; смотрите journalctl -u eva-render-lab"

log "Installed. UI: http://<lenovo-ip>:4173"
log "Config: $CONFIG_DIR/.env"
log "Data: $DATA_DIR"
log "Verify: systemctl --no-pager --full status eva-render-lab eva-layer eva-server-health.timer eva-performance"
