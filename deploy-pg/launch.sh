#!/usr/bin/env bash
set -euo pipefail
: "${DATABASE_URL:?Set a server-side session connection URI}"
: "${REPORT_FINGERPRINT_SECRET:?Set a persistent 64 hex secret}"
: "${NEXORA_ORIGINS:?Set exact allowed origins}"
external=${PORT:-10000}
[[ "$external" =~ ^[1-9][0-9]{1,4}$ && "$external" != 5001 && "$external" != 8000 ]] || exit 2
sed "s/listen 5000;/listen $external;/" /etc/nginx/nginx.conf > /tmp/nexora.conf
nginx -t -c /tmp/nexora.conf
export NEXORA_HOST=127.0.0.1 PORT=5001 AI_SERVICE_URL=http://127.0.0.1:8000
trap 'kill $(jobs -pr) 2>/dev/null || true; wait || true' EXIT
trap 'exit 143' TERM
trap 'exit 130' INT
cd /app/ai-service
env -i PATH="$PATH" PYTHONUNBUFFERED=1 python -m uvicorn main:app --host 127.0.0.1 --port 8000 &
cd /app/backend
node pg/server.js &
env -i PATH="$PATH" nginx -c /tmp/nexora.conf -g 'daemon off;' &
wait -n
exit 1
