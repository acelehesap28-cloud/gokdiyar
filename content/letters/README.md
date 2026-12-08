# Mektuplar (letters content)

Letters are written on the device from these grammars (`apps/gokdiyar/lib/story/`). The JSON
files are generated from `build/*.js` (`node content/letters/build/selin_dawn.js`); edit the
`.js` source, not the JSON. CI copies this folder into the app (`apps/gokdiyar/tool/copy_content.py`)
and checks every option (`letters_lint_test.dart`, `letters_fuzz_test.dart`).

## Selin Aydın — voice sheet
- Cartographer from İstanbul. Precise, dry humour, ink purist; loves measurements, distrusts calm.
- Calls the player "Kaptan" / "Captain". Short sentences; one image per sentence.
- Her mother was Expedition Zero's cartographer. Only hints (handwriting in old notebooks, the
  compass rose, "three flat stones and a pointer"); never explained in Act 0.
- Never describes anyone's face. Never pressures the player (no loss, streak, hurry or guilt).

## Writing rules
- Grammar syntax: `#rule#` expands a rule; `{path}` inserts a value; `{city.name|loc}` adds a
  Turkish case suffix (acc dat loc abl gen ins) — only on names (city, region, crew). `{n:3-6}`
  is a seeded number.
- Common nouns are written already inflected ("göle", "kavanozlarda"); numbers are never suffixed.
- No plural after numerals: "8,7 ölçü Sis Gümüşü", never "ölçüler".
- Exactly one weather tag per letter: fog, rain, clear_night, heat, frost, wind, none, unknown.
  Weather openings must exist for every tag.
- Length: Turkish 65–160 words, English 90–180 (spec §3.7; Turkish needs ~25 % fewer words).
- Turkish and English are written separately, not translated line by line.
- Every option has a stable id; never reuse or renumber ids of shipped fragments (the no-repeat
  memory on players' phones refers to them).
