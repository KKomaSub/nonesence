#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"/..
: "${ANDROID_HOME:?Set ANDROID_HOME to an Android SDK containing platform 35 and build-tools 35.0.0.}"
bt="$ANDROID_HOME/build-tools/35.0.0"
api="$ANDROID_HOME/platforms/android-35/android.jar"
out="$PWD/android/out"
rm -rf "$out"
mkdir -p "$out/classes" "$out/test"
npm run build
node android/pack.mjs
node --test android/tests/deck.mjs
function compile_java() {
  if command -v javac >/dev/null; then javac "$@"; else java -m jdk.compiler/com.sun.tools.javac.Main "$@"; fi
}
compile_java -encoding UTF-8 -d "$out/test" android/src/Clues.java android/tests/CluesTest.java
java -cp "$out/test" kr.quizpop.studio.CluesTest
"$bt/aapt2" compile --dir android/res -o "$out/res.zip"
"$bt/aapt2" link -I "$api" --manifest android/AndroidManifest.xml -A "$out/assets" -o "$out/app.apk" "$out/res.zip"
compile_java -encoding UTF-8 -source 8 -target 8 -Xlint:-options -bootclasspath "$api:$bt/core-lambda-stubs.jar" -d "$out/classes" android/src/*.java
"$bt/d8" --min-api 26 --lib "$api" --output "$out" "$out"/classes/kr/quizpop/studio/*.class
(cd "$out" && python3 -c 'from zipfile import ZipFile,ZIP_DEFLATED
with ZipFile("app.apk","a",ZIP_DEFLATED) as apk: apk.write("classes.dex")')
"$bt/zipalign" -f -p 4 "$out/app.apk" "$out/aligned.apk"
# Keep the signing key outside the repository. If not provided, use a local development key.
ks="${QUIZ_KEYSTORE:-$HOME/.android/quizpop-development.jks}"
alias="${QUIZ_ALIAS:-quizpop}"
if [ -z "${QUIZ_KEYSTORE:-}" ]; then
  export QUIZ_PASS=android
  mkdir -p "$HOME/.android"
  if [ ! -f "$ks" ]; then
    keytool -genkeypair -keystore "$ks" -alias "$alias" -keyalg RSA -keysize 3072 -validity 9000 -dname "CN=QuizPop Development" -storepass:env QUIZ_PASS
  fi
fi
apk="$out/QuizPop-1.0.0.apk"
"$bt/apksigner" sign --ks "$ks" --ks-key-alias "$alias" --ks-pass env:QUIZ_PASS --out "$apk" "$out/aligned.apk"
"$bt/apksigner" verify --verbose "$apk"
"$bt/aapt" dump permissions "$apk"
echo "$apk"
