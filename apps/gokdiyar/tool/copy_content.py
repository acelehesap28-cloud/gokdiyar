"""Copies content/letters (repo root) into the app's assets/letters before a
build or test (Flutter only bundles files inside the package). Idempotent."""
import pathlib
import shutil

app = pathlib.Path(__file__).resolve().parent.parent
src = app.parent.parent / "content" / "letters"
dst = app / "assets" / "letters"
if dst.exists():
    shutil.rmtree(dst)
shutil.copytree(src, dst, ignore=shutil.ignore_patterns("*.md", "*.js", "build"))
print("copied", sum(1 for _ in dst.rglob("*.json")), "letter files to", dst)
