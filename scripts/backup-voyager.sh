#!/usr/bin/env bash
# Creates a private SQLite and photo snapshot for Voyager's Compose project.
# Run from the directory containing compose.yaml and data/. Pass an existing backup directory.
# Stops the app during the snapshot and restores its previous running state on exit.
set -euo pipefail
umask 077

if [[ $# -ne 1 ]]; then
  echo 'Usage: backup-voyager.sh BACKUP_DIRECTORY (from the Compose project)' >&2
  exit 2
fi

backup_dir=$(cd -- "$1" && pwd -P)
data_dir=$(cd -- data && pwd -P)
# The documented bind mount is a real directory containing the migrated database.
if [[ -L data || ! -f data/app.db ]]; then
  echo 'Expected a data/ directory containing app.db in the Compose project.' >&2
  exit 2
fi
# The archive must be outside the directory being archived.
case "$backup_dir/" in
  "$data_dir/"*) echo 'Choose a backup directory outside data/.' >&2; exit 2 ;;
esac

# Prevent two backups from stopping and starting the same app at different times.
exec 9>.familypassportmap-backup.lock
if ! flock -n 9; then
  echo 'A FamilyPassportMap backup is already running.' >&2
  exit 1
fi

archive="$backup_dir/familypassportmap-files-$(date +%F).tar.gz"
staged_archive=$(mktemp "${archive}.partial.XXXXXX")
restart_app=false

# Discards the temporary archive and restores the app if it was running.
finish() {
  local backup_status=$?
  if ! rm -f -- "$staged_archive"; then backup_status=1; fi
  if [[ $restart_app == true ]] && ! docker compose start app; then backup_status=1; fi
  exit "$backup_status"
}

trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

running=$(docker compose ps --status running --status restarting --services app)
if [[ $running == app ]]; then restart_app=true; fi
docker compose stop app

tar -czf "$staged_archive" data
tar -tzf "$staged_archive" >/dev/null
# Keep an earlier archive available if this attempt failed before publication.
mv -f -- "$staged_archive" "$archive"
