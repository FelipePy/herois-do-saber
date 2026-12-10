#!/usr/bin/env bash
# Inicia o jogo com um link público temporário (túnel gratuito da Cloudflare).
# Os celulares entram pelo link/QR code de qualquer rede com internet — não precisa configurar Wi-Fi nem Firewall.
#
# Uso: scripts/online.sh [--rapido]      (ou: npm run online)
#
# Atenção: precisa de internet; os dados da partida passam pela Cloudflare; o link muda a cada execução
# e quem tiver o link consegue entrar enquanto o jogo estiver aberto.
set -euo pipefail

RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
TOOLS="${HEROIS_TOOLS:-$HOME/.herois-do-saber-tools}"
CF="$TOOLS/cloudflared"
LOG="$TOOLS/cloudflared.log"
mkdir -p "$TOOLS"
cd "$RAIZ"

falha() { printf '\n\033[1;31m❌ %s\033[0m\n' "$*"; exit 1; }

if [ ! -x "$CF" ]; then
  case "$(uname -m)" in
    x86_64) ARQ=amd64 ;; aarch64|arm64) ARQ=arm64 ;; *) falha "Processador não suportado: $(uname -m)" ;;
  esac
  echo "▶ Baixando cloudflared (uma vez só)…"
  curl -fL --progress-bar -o "$CF" "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-$ARQ"
  chmod +x "$CF"
fi

[ -d node_modules ] || npm install
npm run build

echo "▶ Criando o link público…"
: > "$LOG"
"$CF" tunnel --no-autoupdate --url http://localhost:2567 > "$LOG" 2>&1 &
CF_PID=$!
trap 'kill $CF_PID 2>/dev/null || true' EXIT INT TERM

URL=""
for _ in $(seq 1 40); do
  URL=$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$LOG" | head -1 || true)
  [ -n "$URL" ] && break
  kill -0 $CF_PID 2>/dev/null || { tail -5 "$LOG"; falha "O cloudflared parou. Confira a internet e tente de novo."; }
  sleep 0.5
done
[ -n "$URL" ] || { tail -5 "$LOG"; falha "Não consegui criar o link público (sem internet?)."; }

npx tsx server/src/index.ts --url="$URL" --sem-abrir "$@"
