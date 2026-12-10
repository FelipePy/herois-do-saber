#!/usr/bin/env bash
# Inicia o servidor do jogo (Linux/macOS). Uso: scripts/iniciar.sh [--rapido]
set -e
cd "$(dirname "$0")/.."
command -v node >/dev/null || { echo "Instale o Node.js 20 ou mais novo: https://nodejs.org"; exit 1; }
[ -d node_modules ] || npm install
npm run build
exec npx tsx server/src/index.ts "$@"
