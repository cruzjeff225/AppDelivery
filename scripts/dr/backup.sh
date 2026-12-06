#!/usr/bin/env bash
# Respaldo lógico de la base (esquema "public") en formato custom de pg_dump.
# Uso:  DATABASE_URL=... ./scripts/dr/backup.sh [directorio_destino]
# Si BACKUP_PASSPHRASE está definida, el archivo se cifra con AES-256 y se elimina el original.
# Para restaurar uno cifrado:
#   openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in X.dump.enc -out X.dump
# Nota: el dump de Supabase incluye "ALTER TABLE ... SET (pg_attver=N)", que un PostgreSQL estándar
# rechaza; ver docs/estrategia-respaldos-drp.md §5.2 para restaurarlo fuera de Supabase.
set -euo pipefail

: "${DATABASE_URL:?Define DATABASE_URL}"
dest="${1:-./backups}"
mkdir -p "$dest"
file="$dest/backup_appdelivery_$(date +%Y%m%d%H%M%S).dump"

pg_dump "$DATABASE_URL" -n public -Fc --no-owner --no-privileges -f "$file"
# Comprueba que el archivo es legible y contiene datos antes de darlo por bueno.
tables=$(pg_restore -l "$file" | grep -c 'TABLE DATA' || true)
[ "$tables" -gt 0 ] || { echo "Respaldo inválido: no contiene datos" >&2; rm -f "$file"; exit 1; }

if [ -n "${BACKUP_PASSPHRASE:-}" ]; then
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE -in "$file" -out "$file.enc"
  rm -f "$file"
  file="$file.enc"
fi
echo "Respaldo creado: $file ($(wc -c < "$file") bytes, $tables tablas con datos)"
