# NEXORA launch checks

Use Node 24 LTS or newer. Run the app as an unprivileged service with NODE_ENV=production. Follow STORAGE.md before first launch. Keep the AI service private on loopback. Set AI_SERVICE_URL to its base origin without a trailing slash. Serve the frontend over HTTPS and route /api and /admin to Express. Configure NEXORA_ORIGINS with the exact HTTPS origin. Keep /ready and /health accessible to local monitoring.

## AI status

GET /health checks the Express process. GET /ready checks the AI root with a 2.5 second timeout and a five second cache. Production requires model_loaded true and demo false. A failed probe returns 503. Check once per minute and alert after repeated failure. Keep URL scanning available during an AI outage. No external monitor is installed.

Before enabling production, independently validate the chosen model and confirm the AI root and /predict expose the correct demo boolean. Production rejects predictions unless demo is explicitly false. Do not change a label just to pass readiness. Test with known safe and suspicious messages. Hybrid responses require a valid verdict, indicators array, explanation, rule verdict, ML prediction (scam or legitimate) and numeric scam score from 0 to 100.

## Proxy

NEXORA_PROXY_MODE defaults to direct. Use loopback only with one trusted proxy on the same private machine, NEXORA_HOST=127.0.0.1, and no public access to port 5000. Have the proxy overwrite X-Forwarded-For with the actual client address. Do not use this mode with other proxy chains or a CDN in front without configuring and validating client addresses separately. Confirm two independent clients get independent rate limits before launch.

## Nightly backup template for Linux

Example paths assume a dedicated nexora user and Node 24+ at /usr/bin/node. Adjust paths to the actual host. Follow STORAGE.md. Use a separate private archive directory on encrypted storage and a protected environment file readable by the backup user only, outside Git. Set NODE_ENV=production, NEXORA_DATA_DIR, REPORT_FINGERPRINT_SECRET and a distinct NEXORA_BACKUP_KEY there. Use shell-compatible assignments. Do not include secrets directly in crontab.

Run a manual snapshot and verify restoration to a new empty directory first. Example entry for the nexora user's crontab, daily at 02:15 server time

    15 2 * * * (umask 077 && cd /opt/nexora/backend && set -a && . /etc/nexora/backup.env && set +a && /usr/bin/flock -n /srv/nexora-backups/.lock /usr/bin/node snapshot.mjs save /srv/nexora-backups) || /usr/bin/logger -p user.err 'NEXORA backup failed'

Ensure cron runs, monitor failures and archive age, transfer encrypted archives off-host and test a restore periodically. Define expiry for old archives and check disk capacity. The installer does not enable cron, transfer data, change keys, provision a proxy or delete anything from the database.
