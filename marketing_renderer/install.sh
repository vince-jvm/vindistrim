#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this installer as root." >&2
  exit 1
fi

SOURCE_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="/opt/vindi-marketing-renderer"
ENV_FILE="/etc/vindi-marketing-renderer.env"
NGINX_MAIN="/etc/nginx/nginx.conf"
RTMP_CONFIG_DIR="/etc/nginx/rtmp.d"
RTMP_CONFIG="$RTMP_CONFIG_DIR/vindi-streaming.conf"
SITE_AVAILABLE="/etc/nginx/sites-available/marketing-renderer"
SITE_ENABLED="/etc/nginx/sites-enabled/marketing-renderer"
CERT_DIR="/etc/letsencrypt/live/marketing-renderer-ip"

for tool in python3 ffmpeg ffprobe nginx systemctl; do
  command -v "$tool" >/dev/null || { echo "Missing required executable: $tool" >&2; exit 1; }
done
if [[ ! -f /usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf ]]; then
  apt-get install -y --no-install-recommends fonts-dejavu-core
fi
if ! command -v espeak-ng >/dev/null; then
  apt-get install -y --no-install-recommends espeak-ng
fi
if [[ ! -f /usr/lib/nginx/modules/ngx_rtmp_module.so ]]; then
  apt-get install -y --no-install-recommends libnginx-mod-rtmp
fi
test -s "$CERT_DIR/fullchain.pem" || { echo "Missing IP certificate at $CERT_DIR; issue it with Certbot first." >&2; exit 1; }
test -s "$CERT_DIR/privkey.pem" || { echo "Missing certificate private key at $CERT_DIR." >&2; exit 1; }

install -d -o root -g root -m 0755 "$APP_DIR"
install -d -o root -g root -m 0755 "$RTMP_CONFIG_DIR"
install -d -o www-data -g www-data -m 0755 /var/www/hls /var/www/hls/live
install -o root -g root -m 0644 "$SOURCE_DIR/app.py" "$APP_DIR/app.py"
install -o root -g root -m 0644 "$SOURCE_DIR/../rtmp_server/nginx-rtmp.conf" "$RTMP_CONFIG"
install -o root -g root -m 0644 "$SOURCE_DIR/vindi-marketing-renderer.service" /etc/systemd/system/vindi-marketing-renderer.service
install -o root -g root -m 0644 "$SOURCE_DIR/vindi-marketing-renderer.nginx.conf" "$SITE_AVAILABLE"
install -o root -g root -m 0755 "$SOURCE_DIR/vindi-marketing-renderer.reload-nginx" /usr/local/sbin/vindi-marketing-renderer-reload-nginx
install -d -o root -g root -m 0755 /etc/letsencrypt/renewal-hooks/deploy
install -o root -g root -m 0755 "$SOURCE_DIR/vindi-marketing-renderer.reload-nginx" /etc/letsencrypt/renewal-hooks/deploy/50-vindi-marketing-renderer-nginx

if [[ ! -f "$ENV_FILE" ]]; then
  printf '%s\n' 'MARKETING_SUPABASE_URL=https://rhmnqimurdtzpnhdsymi.supabase.co' 'MARKETING_SUPABASE_ANON_KEY=' 'RTMP_WEBHOOK_SECRET=' > "$ENV_FILE"
fi
chown root:root "$ENV_FILE"
chmod 0600 "$ENV_FILE"
grep -q '^MARKETING_SUPABASE_URL=https://[^[:space:]]*\.supabase\.co$' "$ENV_FILE" || {
  echo "Set MARKETING_SUPABASE_URL to the production Supabase project URL in $ENV_FILE." >&2
  exit 1
}
grep -q '^MARKETING_SUPABASE_ANON_KEY=.' "$ENV_FILE" || { echo "Set MARKETING_SUPABASE_ANON_KEY in $ENV_FILE." >&2; exit 1; }
grep -q '^RTMP_WEBHOOK_SECRET=.' "$ENV_FILE" || { echo "Set a random RTMP_WEBHOOK_SECRET in $ENV_FILE and in Supabase Edge Function secrets." >&2; exit 1; }

if ! grep -Fq 'include /etc/nginx/rtmp.d/*.conf;' "$NGINX_MAIN"; then
  cp -a "$NGINX_MAIN" "$NGINX_MAIN.before-vindi-rtmp"
  python3 - "$NGINX_MAIN" <<'PY'
from pathlib import Path
import sys

path = Path(sys.argv[1])
content = path.read_text()
marker = 'http {'
if content.count(marker) != 1:
    raise SystemExit('Could not safely locate the nginx http block; no include added.')
path.write_text(content.replace(marker, 'include /etc/nginx/rtmp.d/*.conf;\n\n' + marker, 1))
PY
fi

ln -sfn "$SITE_AVAILABLE" "$SITE_ENABLED"
if ! nginx -t; then
  rm -f "$SITE_ENABLED"
  if [[ -f "$NGINX_MAIN.before-vindi-rtmp" ]]; then cp -a "$NGINX_MAIN.before-vindi-rtmp" "$NGINX_MAIN"; fi
  echo "Nginx test failed; the new renderer site was disabled." >&2
  exit 1
fi

systemctl daemon-reload
systemctl enable --now vindi-marketing-renderer.service
systemctl reload nginx
curl --fail --silent --show-error http://127.0.0.1:8002/healthz
printf '\nRenderer installed. HTTPS endpoint: https://139.162.128.115/marketing-renderer\n'
if ! command -v espeak-ng >/dev/null; then
  echo "Optional: install espeak-ng to enable local voiceovers: apt-get install espeak-ng"
fi