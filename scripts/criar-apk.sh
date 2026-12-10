#!/usr/bin/env bash
# Cria o APK do Heróis do Saber do zero, sem precisar de sudo nem Android Studio.
# Na primeira vez baixa o Java (JDK 21) e o Android SDK (~1 GB) para uma pasta de ferramentas;
# nas próximas vezes reaproveita tudo.
#
# Uso:   scripts/criar-apk.sh
# Saída: ./herois-do-saber.apk
#
# Pasta das ferramentas (padrão ~/.herois-do-saber-tools). Para mudar: HEROIS_TOOLS=/outro/lugar scripts/criar-apk.sh
# Funciona em Linux e WSL (x86_64).
set -euo pipefail

RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
TOOLS="${HEROIS_TOOLS:-$HOME/.herois-do-saber-tools}"
API=35
BUILD_TOOLS=35.0.0
mkdir -p "$TOOLS"

passo() { printf '\n\033[1;33m▶ %s\033[0m\n' "$*"; }
falha() { printf '\n\033[1;31m❌ %s\033[0m\n' "$*"; exit 1; }

[ "$(uname -s)" = "Linux" ] || falha "Este script é para Linux/WSL. No macOS/Windows use scripts/build-apk.sh com JDK 21 e Android SDK instalados."
[ "$(uname -m)" = "x86_64" ] || falha "Só há suporte para processador x86_64 neste script."
for cmd in curl tar unzip node npm; do
  command -v "$cmd" >/dev/null || falha "Falta o programa '$cmd'. Instale-o e rode de novo."
done

# ---------------------------------------------------------------- Java 21
versao_java() { "$1" -version 2>&1 | head -1 | sed -E 's/.*version "([0-9]+).*/\1/'; }
if [ -x "$TOOLS/jdk/bin/java" ]; then
  export JAVA_HOME="$TOOLS/jdk"
elif command -v java >/dev/null && [ "$(versao_java java)" -ge 21 ] 2>/dev/null; then
  export JAVA_HOME="$(dirname "$(dirname "$(readlink -f "$(command -v java)")")")"
else
  passo "Baixando Java (JDK 21)…"
  rm -rf "$TOOLS/jdk" "$TOOLS/jdk.tar.gz"
  curl -fL --progress-bar -o "$TOOLS/jdk.tar.gz" \
    "https://api.adoptium.net/v3/binary/latest/21/ga/linux/x64/jdk/hotspot/normal/eclipse"
  mkdir -p "$TOOLS/jdk"
  tar -xzf "$TOOLS/jdk.tar.gz" -C "$TOOLS/jdk" --strip-components=1
  rm "$TOOLS/jdk.tar.gz"
  export JAVA_HOME="$TOOLS/jdk"
fi
export PATH="$JAVA_HOME/bin:$PATH"
echo "Java: $(versao_java "$JAVA_HOME/bin/java") em $JAVA_HOME"

# ---------------------------------------------------------------- Android SDK
SDK="${ANDROID_HOME:-$TOOLS/android-sdk}"
SDKMANAGER="$SDK/cmdline-tools/latest/bin/sdkmanager"
if [ ! -x "$SDKMANAGER" ]; then
  SDK="$TOOLS/android-sdk"
  SDKMANAGER="$SDK/cmdline-tools/latest/bin/sdkmanager"
fi
if [ ! -x "$SDKMANAGER" ]; then
  passo "Baixando Android SDK (command-line tools)…"
  ZIP=$(curl -fsSL https://dl.google.com/android/repository/repository2-3.xml \
    | grep -o 'commandlinetools-linux-[0-9]*_latest\.zip' | sort -t- -k3 -n | tail -1)
  [ -n "$ZIP" ] || falha "Não consegui descobrir a versão das command-line tools do Android."
  curl -fL --progress-bar -o "$TOOLS/cmdline.zip" "https://dl.google.com/android/repository/$ZIP"
  rm -rf "$SDK/cmdline-tools"
  mkdir -p "$SDK/cmdline-tools"
  unzip -q "$TOOLS/cmdline.zip" -d "$SDK/cmdline-tools"
  mv "$SDK/cmdline-tools/cmdline-tools" "$SDK/cmdline-tools/latest"
  rm "$TOOLS/cmdline.zip"
fi
export ANDROID_HOME="$SDK"
export ANDROID_SDK_ROOT="$SDK"

if [ ! -d "$SDK/platforms/android-$API" ] || [ ! -d "$SDK/build-tools/$BUILD_TOOLS" ]; then
  passo "Instalando pacotes do Android (plataforma $API)…"
  yes | "$SDKMANAGER" --sdk_root="$SDK" --licenses >/dev/null || true
  "$SDKMANAGER" --sdk_root="$SDK" "platform-tools" "platforms;android-$API" "build-tools;$BUILD_TOOLS"
fi
echo "Android SDK: $SDK"

# ---------------------------------------------------------------- build
cd "$RAIZ"
passo "Instalando dependências do jogo…"
[ -d node_modules ] || npm install

passo "Gerando a versão web do jogo…"
npm run build

passo "Copiando o jogo para o projeto Android…"
echo "sdk.dir=$SDK" > client/android/local.properties
(cd client && npx cap sync android)

passo "Compilando o APK (a primeira vez demora alguns minutos)…"
(cd client/android && ./gradlew --no-daemon -q assembleDebug)

cp client/android/app/build/outputs/apk/debug/app-debug.apk "$RAIZ/herois-do-saber.apk"
printf '\n\033[1;32m✅ APK pronto: %s\033[0m (%s)\n' "$RAIZ/herois-do-saber.apk" "$(du -h "$RAIZ/herois-do-saber.apk" | cut -f1)"
cat <<'MSG'

Para instalar nos celulares Android:
  1. Copie o arquivo herois-do-saber.apk para o celular (cabo USB, Google Drive, WhatsApp…).
  2. Toque no arquivo e permita "instalar apps de fontes desconhecidas".
  3. Abra o app, toque em "Procurar jogo na rede" (ou digite o endereço do telão).
MSG
