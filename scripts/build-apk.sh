#!/usr/bin/env bash
# Gera o APK de instalação direta (debug) em ./herois-do-saber.apk
# Pré-requisitos: JDK 21 e Android SDK (command-line tools) com ANDROID_HOME definido.
set -e
cd "$(dirname "$0")/.."

if ! command -v java >/dev/null; then
  echo "❌ Java não encontrado. Instale o JDK 21 (ex.: sudo apt install openjdk-21-jdk ou https://adoptium.net)."; exit 1
fi
JV=$(java -version 2>&1 | head -1 | sed -E 's/.*version "([0-9]+).*/\1/')
if [ "${JV:-0}" -lt 21 ]; then echo "❌ Precisa do JDK 21 ou mais novo (encontrado: $JV)."; exit 1; fi

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
if [ ! -d "$SDK" ]; then
  cat <<MSG
❌ Android SDK não encontrado. Instale as "command-line tools":
   1) Baixe em https://developer.android.com/studio#command-line-tools-only
   2) Extraia em \$HOME/Android/Sdk/cmdline-tools/latest
   3) Rode: \$HOME/Android/Sdk/cmdline-tools/latest/bin/sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0"
   4) export ANDROID_HOME=\$HOME/Android/Sdk
MSG
  exit 1
fi
export ANDROID_HOME="$SDK"
echo "sdk.dir=$SDK" > client/android/local.properties

[ -d node_modules ] || npm install
npm run build
(cd client && npx cap sync android)
(cd client/android && ./gradlew assembleDebug)
cp client/android/app/build/outputs/apk/debug/app-debug.apk ./herois-do-saber.apk
echo "✅ APK pronto: $(pwd)/herois-do-saber.apk"
echo "   Copie para o celular e instale (permita 'instalar apps de fontes desconhecidas')."
