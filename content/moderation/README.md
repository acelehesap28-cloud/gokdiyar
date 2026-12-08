# Moderation word lists

`blocklist.tr.txt` and `blocklist.en.txt` are the blocklists for player-proposed species names (plan 1D, D6; spec 04 §465).

## Source and licence

- **Source:** written by hand for Gökdiyar, December 2026. Nothing was copied from a third-party list, so there is no outside licence to honour (spec 04 §465 asks for a clear licence on any third-party list).
- **Licence:** same as this repository.

## Format

- One entry per line, already in the normalized form produced by `foldForMatch` (plan 1D Task 3): lowercase `a–z` only, with Turkish letters folded (ç→c, ğ→g, ı→i, ö→o, ş→s, ü→u) and spaces removed.
  - Example: a full name such as "Donald Trump" is listed as `donaldtrump`.
- No comments and no blank lines, so the loader can stay a plain split.
- Matching (Task 3):
  - An entry of **4 or more** letters matches as a substring of the folded name, with separators removed.
  - An entry of **3 or fewer** letters (`sik`, `amk`, `ass`, `kkk`…) matches only a whole word.

## What the lists cover

Spec 04 §465 forbids:
- profanity and slurs
- sexual content
- drugs and gambling
- hate terms
- real living or recent people, politics and religion
- brands

Each list holds:
- **Profanity, sexual terms and common spellings.** TR examples: `orospu`, `siktir`, `amcik`, plus variants such as `orosbu` and `orspu`. EN examples: `fuck`, `cunt`, `cocksuck`.
- **Slurs and hate terms:** `zenci`, `gavur`, `nigger`, `faggot`, `hitler`, `swastika`, `kkk` and others.
- **Drugs and gambling:** `eroin`, `kokain`, `bonzai`, `kumarhane`, `iddaa`, `cocaine`, `fentanyl`, `casino`, `roulette` and others.
- **Political and religious figures, parties and organizations:**
  - TR: `erdogan`, `ataturk`, `imamoglu`, `ocalan`, `akp`, `chp`, `pkk`, `feto`, `allah`, `peygamber` and others.
  - EN: `donaldtrump`, `putin`, `xijinping`, `jesus`, `muhammad` and others.
- **Major brands:**
  - TR: `turkcell`, `trendyol`, `migros`, `ulker` and others.
  - EN: `cocacola`, `google`, `tiktok`, `pokemon` and others.

## Curation rules

The rules below keep false positives low.

- **No 4+ letter entry that is a common innocent substring.** Left out for that reason:
  - `anal` (kanal), `anus` (manus), `rape` (grape), `coon` (cocoon), `spic` (spice), `paki` (Pakistan), `meth` (method), `weed` (seaweed), `crack` (crackle)
  - `trump` (trumpet), `biden` (Bidens, a plant genus), `amazon`, `apple`, `nike` (nikel)
  - `nazi` (Nazım), `esrar` (esrarengiz), `yarak` (uyarak, koyarak), `amina` (laminar, Laminaria)
- **Short or ambiguous words are listed only in a longer, unambiguous form.** Examples: `aminakoyim`, `cocksuck`, `rapist`, `pedophil`, `crystalmeth`, `donaldtrump`, `joebiden`.
- **The first ten entries of each list are 4+ letters.** The Task 3 bypass corpus uses them, including the hyphen-joined variant.
- **Guided names must never match.** Every guided name (any genus × any epithet in `content/species/catalog.v1.json`) must pass these lists. Task 3 tests this. One genus was renamed because of it: `photothalla` + `h…` folds to contain `allah`.

## Changing a list

- Add entries in normalized form only.
- Re-run `cd server && npx vitest run`. The species-catalog and names tests check the format and the guided-name collisions.
- A list is a first filter, not the whole of moderation:
  - Free-text names always wait for the founder's review (plan D6).
  - Approved names can still be reported.
