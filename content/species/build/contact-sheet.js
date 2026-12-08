// Builds art-out/contact-sheet.html: a self-contained page (base64 thumbnails, no network) for the
// founder to approve plates on a phone. Shows art-out/precheck.json (on-sight rejects, art bible §8).
// Choices export as JSON in the shape of content/species/approvals.json.
// usage: node contact-sheet.js
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { ART_OUT, REPO_ROOT, loadCatalog } from "./prompt.js";

const TR = {
  weather: { fog: "Sis", rain: "Yağmur", clear_night: "Açık gece" },
  rarity: { common: "Yaygın", uncommon: "Seyrek", rare: "Nadir" },
  kind: { flora: "Bitki", fauna: "Hayvan" },
  bodyPlan: {
    medusa: "süzülen çan (denizanası biçimi)",
    moth: "güve (üstten görünüm)",
    lichen: "liken yelpazesi",
    seed: "uçan tohum",
    reed: "cam saz",
    lantern: "spor feneri",
  },
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function readJson(path, fallback) {
  try { return JSON.parse(readFileSync(path, "utf8")); } catch { return fallback; }
}

async function thumb(file) {
  const buf = await sharp(file).resize({ width: 320 }).jpeg({ quality: 78, mozjpeg: true }).toBuffer();
  return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

export async function buildSheet() {
  const catalog = loadCatalog();
  const precheck = readJson(join(ART_OUT, "precheck.json"), {});
  const approvals = readJson(resolve(REPO_ROOT, "content/species/approvals.json"), {});
  const cards = [];
  let candidateCount = 0;
  for (const s of catalog.species) {
    const dir = join(ART_OUT, "candidates", s.id);
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".jpg")).sort() : [];
    if (!files.length) continue;
    const cands = [];
    for (const f of files) {
      const seed = Number(f.slice(0, -4));
      const pc = precheck[s.id]?.[String(seed)] ?? "kontrol edilmedi";
      cands.push({ seed, src: await thumb(join(dir, f)), precheck: pc });
      candidateCount++;
    }
    cards.push({ s, cands });
  }

  const pending = catalog.species.filter((s) => !cards.some((c) => c.s.id === s.id) && s.art !== "approved").length;
  const body = cards.map(({ s, cands }) => {
    const prior = approvals[s.id];
    const candHtml = cands.map((c) => {
      const ok = c.precheck === "ok";
      const reject = c.precheck.startsWith("reject");
      return `<figure class="cand">
        <img src="${c.src}" width="320" height="427" alt="${esc(s.id)} aday ${c.seed}" loading="lazy">
        <figcaption>
          <span class="seed">tohum ${c.seed}</span>
          <span class="pc ${ok ? "pc-ok" : reject ? "pc-bad" : "pc-unk"}">${ok ? "ön kontrol: temiz" : esc(c.precheck.replace(/^reject:\s*/, "ön kontrol: ret — "))}</span>
        </figcaption>
        <button type="button" class="btn approve" data-act="approved" data-seed="${c.seed}" ${reject ? "disabled title=\"Sanat kitabı §8: yüz, göz, yazı ya da imza var\"" : ""}>Onayla</button>
      </figure>`;
    }).join("");
    const swatches = s.palette.map((h) => `<i style="background:${esc(h)}" title="${esc(h)}"></i>`).join("");
    return `<article class="card" data-id="${esc(s.id)}" data-default-seed="${cands[0].seed}">
      <header>
        <h2>${esc(s.id)}</h2>
        <p class="meta">${TR.kind[s.kind]} · ${TR.bodyPlan[s.bodyPlan]} · ${TR.weather[s.weather]} · ${TR.rarity[s.rarity]}</p>
        <p class="habitat">${esc(s.text.tr.habitat)}</p>
        <div class="swatches" aria-label="renk paleti">${swatches}</div>
      </header>
      <div class="cands">${candHtml}${cands.length < 2 ? `<div class="cand missing">ikinci aday yarınki kotayla üretilecek</div>` : ""}</div>
      <p class="note">${esc(s.text.tr.note)}</p>
      <div class="actions">
        <button type="button" class="btn" data-act="regenerate">Yeniden üret</button>
        <button type="button" class="btn danger" data-act="rejected">Reddet</button>
        <button type="button" class="btn ghost" data-act="clear">Seçimi temizle</button>
      </div>
      <label class="notefield">Not <input type="text" maxlength="200" placeholder="isteğe bağlı" value="${esc(prior?.note ?? "")}"></label>
      <p class="status" aria-live="polite"></p>
    </article>`;
  }).join("\n");

  const html = `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tür Levhası Seçimi</title>
<style>
:root{--bg:#f3f0e8;--card:#fffdf8;--ink:#23211c;--muted:#6b665c;--line:#ddd6c8;--ok:#2f6b4a;--okbg:#e3f0e7;--bad:#9b2f22;--badbg:#f7e1dc;--unk:#7a6a2b;--unkbg:#f4ecd2;--accent:#3b5b8c;--chosen:#3b5b8c}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--bg:#16171a;--card:#202226;--ink:#ece8df;--muted:#a39d91;--line:#34373d;--ok:#8fd1a8;--okbg:#1f3328;--bad:#f0a093;--badbg:#3a2320;--unk:#e3cf8a;--unkbg:#35301c;--accent:#9db8e8;--chosen:#9db8e8}}
:root[data-theme="dark"]{--bg:#16171a;--card:#202226;--ink:#ece8df;--muted:#a39d91;--line:#34373d;--ok:#8fd1a8;--okbg:#1f3328;--bad:#f0a093;--badbg:#3a2320;--unk:#e3cf8a;--unkbg:#35301c;--accent:#9db8e8;--chosen:#9db8e8}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:760px;margin:0 auto;padding:20px 16px 120px}
h1{font-size:1.5rem;margin:0 0 4px}
.lead{color:var(--muted);margin:0 0 20px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin:0 0 20px}
.card.chosen-approved{border-color:var(--ok);box-shadow:0 0 0 2px var(--ok)}
.card.chosen-rejected{border-color:var(--bad)}
.card.chosen-regenerate{border-color:var(--unk)}
h2{font-size:1.05rem;margin:0;font-family:ui-monospace,Consolas,monospace}
.meta,.habitat{margin:2px 0;color:var(--muted);font-size:.92rem}
.swatches{display:flex;gap:4px;margin:8px 0 12px}
.swatches i{width:22px;height:22px;border-radius:50%;border:1px solid var(--line);display:block}
.cands{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.cand{margin:0;display:flex;flex-direction:column;gap:6px;min-width:0}
.cand img{width:100%;height:auto;border-radius:10px;display:block;background:var(--line);outline:3px solid transparent;outline-offset:2px}
.cand.picked img{outline-color:var(--chosen)}
.cand.missing{border:1px dashed var(--line);border-radius:10px;display:flex;align-items:center;justify-content:center;text-align:center;color:var(--muted);font-size:.85rem;padding:12px;aspect-ratio:3/4}
figcaption{display:flex;flex-direction:column;gap:3px;font-size:.8rem}
.seed{color:var(--muted);font-family:ui-monospace,Consolas,monospace}
.pc{padding:2px 8px;border-radius:999px;width:fit-content;max-width:100%}
.pc-ok{background:var(--okbg);color:var(--ok)}.pc-bad{background:var(--badbg);color:var(--bad)}.pc-unk{background:var(--unkbg);color:var(--unk)}
.note{font-size:.92rem;margin:12px 0}
.actions{display:flex;flex-wrap:wrap;gap:8px}
.btn{font:inherit;font-size:.92rem;padding:9px 14px;min-height:44px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink);cursor:pointer}
.btn.approve{border-color:var(--ok);color:var(--ok);background:var(--okbg)}
.btn.danger{border-color:var(--bad);color:var(--bad)}
.btn.ghost{border-style:dashed}
.btn:disabled{opacity:.45;cursor:not-allowed}
.notefield{display:flex;flex-direction:column;gap:4px;margin-top:12px;font-size:.85rem;color:var(--muted)}
.notefield input{font:inherit;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:8px 10px;min-height:44px}
.status{min-height:1.2em;margin:8px 0 0;font-size:.88rem;font-weight:600}
.export{position:fixed;left:0;right:0;bottom:0;background:var(--card);border-top:1px solid var(--line);padding:10px 16px}
.export .row{max-width:760px;margin:0 auto;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.export .count{flex:1;min-width:120px;color:var(--muted);font-size:.9rem}
textarea{width:100%;max-width:760px;display:block;margin:8px auto 0;font:12px/1.4 ui-monospace,Consolas,monospace;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:8px;height:120px}
textarea[hidden]{display:none}
</style>
</head>
<body>
<main>
<h1>Tür levhası seçimi</h1>
<p class="lead">${cards.length} tür, ${candidateCount} aday. Henüz adayı olmayan ${pending} tür sonraki günlerin kotasıyla gelecek. Her tür için beğendiğin adayı <b>Onayla</b>; olmadıysa <b>Yeniden üret</b> ya da <b>Reddet</b>. Ön kontrolde yüz, göz, yazı ya da imza görülen aday onaylanamaz (sanat kitabı §8). Bitince alttan JSON'u kopyala.</p>
${body || "<p>Henüz aday yok.</p>"}
</main>
<div class="export"><div class="row">
<span class="count" id="count">0 seçim</span>
<button type="button" class="btn" id="copy">JSON'u kopyala</button>
<button type="button" class="btn" id="dl">İndir</button>
<button type="button" class="btn ghost" id="show">Göster</button>
</div><textarea id="out" readonly hidden></textarea></div>
<script>
(function(){
  var KEY = "gokdiyar-plate-choices-v1";
  var choices = {};
  try { choices = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { choices = {}; }
  var prior = ${JSON.stringify(approvals).replace(/</g, "\\u003c")};
  Object.keys(prior).forEach(function(id){ if (!choices[id]) choices[id] = prior[id]; });
  function today(){ return new Date().toISOString().slice(0,10); }
  function save(){ try { localStorage.setItem(KEY, JSON.stringify(choices)); } catch (e) {} }
  var LABEL = { approved: "Onaylandı", regenerate: "Yeniden üretilecek", rejected: "Reddedildi" };
  function render(){
    document.querySelectorAll(".card").forEach(function(card){
      var c = choices[card.dataset.id];
      card.classList.remove("chosen-approved","chosen-rejected","chosen-regenerate");
      card.querySelectorAll(".cand").forEach(function(f){ f.classList.remove("picked"); });
      var st = card.querySelector(".status");
      if (!c) { st.textContent = ""; return; }
      card.classList.add("chosen-" + c.decision);
      if (c.decision === "approved") {
        var b = card.querySelector('.approve[data-seed="' + c.seed + '"]');
        if (b) b.closest(".cand").classList.add("picked");
      }
      st.textContent = LABEL[c.decision] + (c.decision === "approved" ? " · tohum " + c.seed : "");
    });
    var json = JSON.stringify(choices, null, 2);
    document.getElementById("out").value = json;
    document.getElementById("count").textContent = Object.keys(choices).length + " seçim";
  }
  document.addEventListener("click", function(e){
    var b = e.target.closest("button[data-act]"); if (!b || b.disabled) return;
    var card = b.closest(".card"); var id = card.dataset.id; var act = b.dataset.act;
    if (act === "clear") { delete choices[id]; }
    else {
      var note = card.querySelector(".notefield input").value.trim();
      var entry = { seed: Number(b.dataset.seed || (choices[id] && choices[id].seed) || card.dataset.defaultSeed), decision: act, date: today() };
      if (note) entry.note = note;
      choices[id] = entry;
    }
    save(); render();
  });
  document.addEventListener("input", function(e){
    if (!e.target.matches(".notefield input")) return;
    var id = e.target.closest(".card").dataset.id; var c = choices[id]; if (!c) return;
    var v = e.target.value.trim(); if (v) c.note = v; else delete c.note; save(); render();
  });
  document.getElementById("copy").addEventListener("click", function(){
    var t = document.getElementById("out"); var btn = this;
    function done(){ btn.textContent = "Kopyalandı"; setTimeout(function(){ btn.textContent = "JSON'u kopyala"; }, 1500); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t.value).then(done, function(){ t.hidden = false; t.select(); });
    else { t.hidden = false; t.select(); try { document.execCommand("copy"); done(); } catch (e) {} }
  });
  document.getElementById("dl").addEventListener("click", function(){
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([document.getElementById("out").value], { type: "application/json" }));
    a.download = "approvals.json"; document.body.appendChild(a); a.click(); a.remove();
  });
  document.getElementById("show").addEventListener("click", function(){ var t = document.getElementById("out"); t.hidden = !t.hidden; });
  render();
})();
</script>
</body>
</html>
`;
  const out = join(ART_OUT, "contact-sheet.html");
  writeFileSync(out, html);
  return { out, species: cards.length, candidates: candidateCount };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildSheet().then((r) => console.log(`${r.out}: ${r.species} species, ${r.candidates} candidates`)).catch((e) => { console.error(String(e?.message ?? e)); process.exit(1); });
}
