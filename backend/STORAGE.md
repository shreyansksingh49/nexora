# NEXORA SQLite operations

Use Node 24 LTS or newer. Run commands from backend. With no NEXORA_DATA_DIR, development retains backend/data/private/scamshield.db. The installer only backs up source. It does not migrate data or configure recurring backups.

## Private snapshots

Keep the original REPORT_FINGERPRINT_SECRET safe. Changing it breaks access to existing evidence and changes report fingerprints. Separately generate a random 32-byte backup key once and store it securely. For example, use this PowerShell command in a private terminal and save the value in a password manager. Never share it or put it in Git or VITE variables.

    node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"

Provide it as NEXORA_BACKUP_KEY via the backup process environment or local ignored backend/.env. Keep keys separate from archives. Use a new private directory outside the repository on encrypted storage with restricted permissions. On Windows, restrict its ACL to the operating account. Example using existing directories:

    node snapshot.mjs save "D:\NexoraBackups"
    node snapshot.mjs restore "D:\NexoraBackups\actual-filename.nxdb" "D:\NexoraRecovery"

The first command captures a consistent database including committed WAL transactions. The second authenticates the archive and checks SQLite integrity before copying to a new empty directory. It never switches the active database. Allow room for a plaintext temporary copy on the database disk during save and in the private restore directory during recovery. Check for leftover .nx-snapshot-* folders after interruptions. Protect snapshots like live data, including account records, sessions and alerts. Backups exclude .env, external files and browser storage.

## Hosting and recovery

Use one Express instance with a durable local filesystem that supports SQLite WAL locking. Do not use ephemeral storage or shared network filesystems. Before cutover stop writers, save a final snapshot, and restore to an empty private directory on the mounted disk. Use only data authorized for production. For a fresh installation initialize a clean database in an isolated development checkout and snapshot that instead. Set NEXORA_DATA_DIR to the absolute restored directory, keep the same report secret and set NODE_ENV=production and NEXORA_ORIGINS. Apply consistent settings to maintenance jobs. Start the service and verify application data and evidence access before allowing writes. Keep the original disk untouched until verified. After disaster recovery reconcile deletions and invalidate old sessions before reopening access.

Schedule snapshots separately, keep an encrypted off-host copy and regularly test recovery. Expire backups according to your privacy policy. The evidence cleanup command does not purge old snapshots. Run node retention.mjs 90 for a dry run before separately authorizing any deletion. Neither recurring job is installed here.
