#!/usr/bin/env bash
set -euo pipefail

SOURCE_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

for tool in docker; do
  command -v "$tool" >/dev/null || { echo "Missing required executable: $tool" >&2; exit 1; }
done
docker compose version >/dev/null 2>&1 || {
  echo "Docker Compose v2 is required; install the Docker Compose plugin first." >&2
  exit 1
}
test -s "$SOURCE_DIR/.env" || {
  echo "Create $SOURCE_DIR/.env from .env.example and set ACESTEP_API_KEY." >&2
  exit 1
}
grep -Eq '^ACESTEP_API_KEY=.{32,}$' "$SOURCE_DIR/.env" || {
  echo "Set an ACESTEP_API_KEY of at least 32 characters in $SOURCE_DIR/.env." >&2
  exit 1
}

chmod 0600 "$SOURCE_DIR/.env"
cd "$SOURCE_DIR"
docker compose up -d
printf '%s\n' "ACE-Step 1.5 started. Logs: cd \"$SOURCE_DIR\" && docker compose logs -f acestep"
printf '%s\n' 'The model downloads on first start; verify with: curl --fail http://127.0.0.1:8001/health'
