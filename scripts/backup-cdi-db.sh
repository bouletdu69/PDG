#!/usr/bin/env bash
set -euo pipefail
umask 077

CONTAINER_NAME="${CONTAINER_NAME:-cdi-db}"
BACKUP_DIR="${BACKUP_DIR:-/home/boule/backups/cdi}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

if ! [[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] || [ "$RETENTION_DAYS" -lt 1 ]; then
  echo "Erreur: RETENTION_DAYS doit être un entier positif (reçu: '$RETENTION_DAYS')." >&2
  exit 1
fi

if command -v readlink >/dev/null 2>&1; then
  normalized_backup_dir="$(readlink -m -- "$BACKUP_DIR")"
else
  normalized_backup_dir="$BACKUP_DIR"
fi

case "$normalized_backup_dir" in
  /var/lib/docker|/var/lib/docker/*|/var/lib/postgresql|/var/lib/postgresql/*)
    echo "Erreur: BACKUP_DIR ne doit pas être situé dans un volume Docker ($normalized_backup_dir)." >&2
    exit 1
    ;;
esac

if ! docker inspect --format '{{.State.Running}}' "$CONTAINER_NAME" 2>/dev/null | grep -qx 'true'; then
  echo "Erreur: le conteneur PostgreSQL '$CONTAINER_NAME' n'est pas en cours d'exécution." >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
target_file="${BACKUP_DIR}/cdi-db-${timestamp}.sql.gz"
tmp_file="${target_file}.tmp.$$"

cleanup() {
  rm -f "$tmp_file"
}
trap cleanup EXIT

docker exec "$CONTAINER_NAME" sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-privileges' \
  | gzip -9 > "$tmp_file"

if [ ! -s "$tmp_file" ]; then
  echo "Erreur: archive pg_dump vide ($tmp_file)." >&2
  exit 1
fi

gzip -t "$tmp_file"
mv "$tmp_file" "$target_file"

find "$BACKUP_DIR" -maxdepth 1 -type f -name 'cdi-db-*.sql.gz' -mtime "+${RETENTION_DAYS}" -delete

echo "Sauvegarde créée: ${target_file} ($(wc -c < "$target_file") octets, rétention ${RETENTION_DAYS} jours)"
