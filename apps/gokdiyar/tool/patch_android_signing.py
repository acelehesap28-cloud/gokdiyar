"""Adds a release signing config (read from env vars) to the Flutter-generated
android/app/build.gradle.kts. Runs in CI after `flutter create`. Idempotent.

Env: ANDROID_KEYSTORE_PATH, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD.
When they are missing the release build stays signed with the debug key.
"""
import pathlib
import re
import sys

path = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "android/app/build.gradle.kts")
src = path.read_text(encoding="utf-8")
if "GOKDIYAR_SIGNING" in src:
    print("already patched")
    sys.exit(0)

signing = '''
    // GOKDIYAR_SIGNING: release key from CI secrets (never committed).
    signingConfigs {
        create("release") {
            val ks = System.getenv("ANDROID_KEYSTORE_PATH")
            if (ks != null) {
                storeFile = file(ks)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }
'''
m = re.search(r"\n(\s*)buildTypes\s*\{", src)
if not m:
    sys.exit("buildTypes block not found")
src = src[: m.start()] + "\n" + signing + src[m.start():]

new_src, n = re.subn(
    r'signingConfig\s*=\s*signingConfigs\.getByName\("debug"\)',
    'signingConfig = if (System.getenv("ANDROID_KEYSTORE_PATH") != null) signingConfigs.getByName("release") else signingConfigs.getByName("debug")',
    src,
    count=1,
)
if n != 1:
    sys.exit("release signingConfig line not found")
path.write_text(new_src, encoding="utf-8")
print("patched", path)
