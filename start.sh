#!/usr/bin/env bash
set -euo pipefail

cleanup() {
    kill $(jobs -pr) 2>/dev/null || true
    wait || true
}

trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 130' INT

cd /app/ai-service
python -m uvicorn main:app \
    --host 127.0.0.1 --port 8000 &

cd /app/backend
node server.js &

nginx -g 'daemon off;' &

wait -n
exit 1
