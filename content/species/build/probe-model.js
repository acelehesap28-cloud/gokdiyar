// One-off cost/quality probe for another Workers AI image model (build time only).
// usage: node probe-model.js <model> <speciesId> <seed> [width height]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildPrompt } from "./prompt.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../..");
const env = Object.fromEntries(fs.readFileSync(path.join(root, ".dev.vars"), "utf8").trim().split(/\r?\n/).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const catalog = JSON.parse(fs.readFileSync(path.join(root, "content/species/catalog.v1.json"), "utf8"));
const [model, id, seed, w = "768", h = "1024"] = process.argv.slice(2);
const s = catalog.species.find((x) => x.id === id);
const fd = new FormData();
fd.append("prompt", buildPrompt(s));
fd.append("width", w);
fd.append("height", h);
fd.append("seed", seed);
const t = Date.now();
const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/ai/run/${model}`, { method: "POST", headers: { Authorization: "Bearer " + env.CF_AI_TOKEN }, body: fd });
const neurons = r.headers.get("cf-ai-neurons");
const j = await r.json();
if (!j.result?.image) { console.log("ERR", r.status, JSON.stringify(j.errors ?? j).slice(0, 300)); process.exit(1); }
const out = path.join(root, "art-out/probe", `${id}-${model.split("/").pop()}-${seed}.jpg`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.from(j.result.image, "base64"));
console.log(JSON.stringify({ model, neurons, ms: Date.now() - t, bytes: fs.statSync(out).size, out }));
