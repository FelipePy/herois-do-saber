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

# O cloudflared mostra o link ALGUNS SEGUNDOS ANTES de ele existir no DNS. Se alguém abrir o link nesse
# intervalo, o roteador/provedor guarda a resposta "esse site não existe" por minutos e o link parece quebrado
# para todo mundo daquela rede. Por isso esperamos o link ficar pronto ANTES de mostrá-lo, perguntando a um
# DNS público pela internet (DNS sobre HTTPS) — sem consultar o DNS da rede local.
HOST="${URL#https://}"
dns_pronto() {
  curl -s -m 5 -H 'accept: application/dns-json' "https://cloudflare-dns.com/dns-query?name=$HOST&type=A" | grep -q '"Answer"' \
    || curl -s -m 5 "https://dns.google/resolve?name=$HOST&type=A" | grep -q '"Answer"'
}
printf "▶ Esperando o link ficar pronto na internet"
PRONTO=""
for _ in $(seq 1 90); do
  if grep -q "Registered tunnel connection" "$LOG" && dns_pronto; then PRONTO=1; break; fi
  kill -0 $CF_PID 2>/dev/null || { echo; tail -5 "$LOG"; falha "O cloudflared parou. Confira a internet e tente de novo."; }
  printf "."
  sleep 1
done
echo
if [ -z "$PRONTO" ]; then
  echo "⚠️  Não consegui confirmar que o link está pronto (o DNS público pode estar bloqueado nesta rede)."
  echo "    Esperando mais 20 segundos por segurança…"
  sleep 20
fi
# alguns segundos a mais para o endereço chegar aos outros servidores de DNS
sleep 5
echo "✅ Link pronto: $URL"
echo "   Se algum celular disser que o site não existe, espere 1 a 2 minutos e tente de novo"
echo "   (ou desligue e ligue o Wi-Fi/dados do celular)."

npx tsx server/src/index.ts --url="$URL" --sem-abrir "$@"
