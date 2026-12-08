// Build-time candidate generation: FLUX.2 [klein] 4B on Cloudflare Workers AI (free tier; founder pick 8 Dec 2026).
// usage: node gen-plates.js [--batch N] [--only id] [--seeds 2]
//   --batch N  : at most N images (API calls) this run (default 5, the safe day budget until cost is known)
//   --only id  : only this species
//   --seeds K  : candidates per species, seeds promptSeed+0 .. promptSeed+K-1 (default 2)
// Writes art-out/candidates/<id>/<seed>.jpg (skips existing: resumable) and appends {id,seed,ms,bytes} to art-out/log.jsonl.
// Exit 3 on HTTP 429 or any quota / neuron error. Never prints the token or request headers.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ART_OUT, REPO_ROOT, buildPrompt, loadCatalog } from "./prompt.js";

export const MODEL = "@cf/black-forest-labs/flux-2-klein-4b"; // founder picked klein 4B (8 Dec 2026): ~104 neurons/image
export const WIDTH = 768;
export const HEIGHT = 1024;
export const STEPS = null; // klein is distilled; no steps parameter

function arg(name, def) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : def;
}

function readDevVars() {
  const path = resolve(REPO_ROOT, ".dev.vars");
  const env = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  if (!env.CF_ACCOUNT_ID || !env.CF_AI_TOKEN) throw new Error(".dev.vars lacks CF_ACCOUNT_ID or CF_AI_TOKEN");
  return env;
}

const QUOTA_RE = /quota|neuron|rate.?limit|too many requests|exceeded|daily (free )?allocation/i;

export function isQuotaError(status, text) {
  return status === 429 || QUOTA_RE.test(text || "");
}

// Anything in the response that looks like usage / cost (headers or JSON), for the cost probe.
function usageHints(res, json) {
  const hints = {};
  for (const [k, v] of res.headers) {
    if (/neuron|usage|cost|ai-/i.test(k) && !/authorization|cookie/i.test(k)) hints[k] = v;
  }
  const u = json?.result?.usage ?? json?.usage;
  if (u !== undefined) hints.usage = u;
  return hints;
}

async function generate(env, s, seed) {
  const fd = new FormData();
  fd.append("prompt", buildPrompt(s));
  fd.append("width", String(WIDTH));
  fd.append("height", String(HEIGHT));
  if (STEPS) fd.append("steps", String(STEPS));
  fd.append("seed", String(seed));
  const url = `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/ai/run/${MODEL}`;
  const t0 = Date.now();
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.CF_AI_TOKEN}` },
    body: fd,
    signal: AbortSignal.timeout(180_000),
  });
  const text = await res.text();
  const ms = Date.now() - t0;
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  const image = json?.result?.image;
  if (!res.ok || !image) {
    const errors = json?.errors ? JSON.stringify(json.errors) : text.slice(0, 300);
    return { ok: false, status: res.status, error: errors.split(env.CF_AI_TOKEN).join("<redacted>"), ms };
  }
  return { ok: true, buf: Buffer.from(image, "base64"), ms, hints: usageHints(res, json) };
}

async function main() {
  const batch = Number(arg("batch", "5"));
  const only = arg("only", null);
  const seeds = Number(arg("seeds", "2"));
  if (!Number.isInteger(batch) || batch < 1 || !Number.isInteger(seeds) || seeds < 1) {
    console.error("usage: node gen-plates.js [--batch N] [--only id] [--seeds K]");
    process.exit(2);
  }
  const catalog = loadCatalog();
  const pool = catalog.species.filter((s) => (only ? s.id === only : s.art !== "approved"));
  if (only && pool.length === 0) { console.error(`unknown species ${only}`); process.exit(2); }

  const jobs = [];
  for (const s of pool) {
    for (let k = 0; k < seeds; k++) {
      const seed = s.promptSeed + k;
      const out = join(ART_OUT, "candidates", s.id, `${seed}.jpg`);
      if (!existsSync(out)) jobs.push({ s, seed, out });
    }
  }
  const todo = jobs.slice(0, batch);
  console.log(`gen-plates: ${jobs.length} missing candidates, generating ${todo.length} now`);

  const env = readDevVars();
  mkdirSync(ART_OUT, { recursive: true });
  let failures = 0;
  for (const { s, seed, out } of todo) {
    const r = await generate(env, s, seed).catch((e) => ({ ok: false, status: 0, error: String(e?.message ?? e), ms: 0 }));
    if (!r.ok) {
      console.error(`${s.id} seed ${seed}: HTTP ${r.status} ${r.error}`);
      if (isQuotaError(r.status, r.error)) {
        console.error("quota reached: stopping cleanly (exit 3). Resume tomorrow; existing files are kept.");
        process.exit(3);
      }
      failures++;
      continue;
    }
    mkdirSync(join(ART_OUT, "candidates", s.id), { recursive: true });
    writeFileSync(out, r.buf);
    const line = { id: s.id, seed, ms: r.ms, bytes: r.buf.length, at: new Date().toISOString() };
    if (Object.keys(r.hints).length) line.hints = r.hints;
    appendFileSync(join(ART_OUT, "log.jsonl"), JSON.stringify(line) + "\n");
    console.log(`${s.id} seed ${seed}: ${r.buf.length} bytes in ${r.ms} ms${line.hints ? " " + JSON.stringify(line.hints) : ""}`);
  }
  process.exit(failures ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(String(e?.message ?? e)); process.exit(1); });
}
