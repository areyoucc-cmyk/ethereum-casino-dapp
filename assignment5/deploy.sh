#!/usr/bin/env bash
set -euo pipefail

case "${1:-}" in
  aws|gcp|azure) platform="$1" ;;
  *) echo "Usage: bash deploy.sh aws|gcp|azure" >&2; exit 2 ;;
esac
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

docker build --pull --tag casino-lab5 .
if docker container inspect casino-lab5 >/dev/null 2>&1; then
  echo "Container casino-lab5 already exists. Keep it for evidence or remove it explicitly before redeploying." >&2
  exit 1
fi
docker run -d --name casino-lab5 -p 127.0.0.1:8080:8080 -e "PLATFORM=$platform" casino-lab5
for attempt in {1..45}; do
  if curl -fsS http://127.0.0.1:8080/health 2>/dev/null; then
    printf '\n'
    exit 0
  fi
  sleep 1
done
docker logs casino-lab5 >&2
exit 1
