"""Runs patch_android.py twice on a copy of a freshly generated android/ tree
and checks every insertion is present exactly once. CI: after `flutter create`.

Usage: python3 tool/test_patch_android.py android
"""
import pathlib
import shutil
import subprocess
import sys
import tempfile

src = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "android")
tool = pathlib.Path(__file__).with_name("patch_android.py")
with tempfile.TemporaryDirectory() as d:
    copy = pathlib.Path(d) / "android"
    shutil.copytree(src, copy)
    for _ in range(2):
        subprocess.run([sys.executable, str(tool), str(copy), "--firebase"], check=True)
    settings = (copy / "settings.gradle.kts").read_text(encoding="utf-8")
    app = (copy / "app" / "build.gradle.kts").read_text(encoding="utf-8")
    manifest = (copy / "app" / "src" / "main" / "AndroidManifest.xml").read_text(encoding="utf-8")
    checks = {
        "settings gms": settings.count('id("com.google.gms.google-services") version'),
        "settings crashlytics": settings.count('id("com.google.firebase.crashlytics") version'),
        "app gms": app.count('id("com.google.gms.google-services")\n'),
        "app crashlytics": app.count('id("com.google.firebase.crashlytics")\n'),
        "desugaring flag": app.count("isCoreLibraryDesugaringEnabled = true"),
        "release lint off": app.count("checkReleaseBuilds = false"),
        "proguard file used": app.count('"proguard-rules.pro"'),
        "notification keep rules": (copy / "app" / "proguard-rules.pro").read_text(encoding="utf-8").count("-keep class com.dexterous.** { *; }") if (copy / "app" / "proguard-rules.pro").exists() else 0,
        "desugar lib": app.count("desugar_jdk_libs"),
        "signing": app.count("GOKDIYAR_SIGNING"),
        "release signing switch": app.count('signingConfigs.getByName("release") else'),
        "POST_NOTIFICATIONS": manifest.count("android.permission.POST_NOTIFICATIONS"),
        "BOOT_COMPLETED perm": manifest.count("android.permission.RECEIVE_BOOT_COMPLETED"),
        "receiver": manifest.count("ScheduledNotificationReceiver\""),
        "boot receiver": manifest.count("ScheduledNotificationBootReceiver"),
        "crashlytics off": manifest.count('firebase_crashlytics_collection_enabled" android:value="false"'),
    }
    bad = {k: v for k, v in checks.items() if v != 1}
    if bad:
        sys.exit(f"patch_android FAILED: {bad}")
    print("patch_android OK:", ", ".join(checks))
