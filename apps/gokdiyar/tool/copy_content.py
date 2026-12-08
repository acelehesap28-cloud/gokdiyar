"""Copies repo-root content into the app's assets before a build or test
(Flutter only bundles files inside the package). Idempotent.

- content/letters -> assets/letters
- content/species/catalog.v1.json -> assets/species/catalog.json, and each
  approved species' content/species/plates/<id>/{plate,thumb,mask}.webp ->
  assets/species/<id>-{plate,thumb,mask}.webp (flat: Flutter bundles only the
  files directly inside a listed asset directory). A species whose art is "approved" must have all three
  files; every other species ships without a plate (the app shows a paper
  placeholder)."""
import json
import pathlib
import shutil
import sys

app = pathlib.Path(__file__).resolve().parent.parent
content = app.parent.parent / "content"

src = content / "letters"
dst = app / "assets" / "letters"
if dst.exists():
    shutil.rmtree(dst)
shutil.copytree(src, dst, ignore=shutil.ignore_patterns("*.md", "*.js", "build"))
print("copied", sum(1 for _ in dst.rglob("*.json")), "letter files to", dst)

species_dst = app / "assets" / "species"
if species_dst.exists():
    shutil.rmtree(species_dst)
species_dst.mkdir(parents=True)
catalog_src = content / "species" / "catalog.v1.json"
shutil.copyfile(catalog_src, species_dst / "catalog.json")
plates = 0
for sp in json.loads(catalog_src.read_text(encoding="utf-8"))["species"]:
    if sp.get("art") != "approved":
        continue
    plate_dir = content / "species" / "plates" / sp["id"]
    for f in ("plate", "thumb", "mask"):
        if not (plate_dir / f"{f}.webp").is_file():
            sys.exit(f"approved species {sp['id']} has no {plate_dir / f}.webp")
        shutil.copyfile(plate_dir / f"{f}.webp", species_dst / f"{sp['id']}-{f}.webp")
    plates += 1
print("copied the species catalog and", plates, "approved plates to", species_dst)
