// usage: node gen.js <model> <outBase> <prompt> [inputImage]
const fs = require("fs"), path = require("path");
const env = Object.fromEntries(fs.readFileSync("C:/Users/Lenovo/Desktop/human/.dev.vars", "utf8").trim().split(/\r?\n/).map(l => l.split("=")));
const [model, out, prompt, input] = process.argv.slice(2);
(async () => {
  const fd = new FormData();
  fd.append("prompt", prompt);
  fd.append("width", "768"); fd.append("height", "1344"); fd.append("seed", "7");
  if (model.includes("flux-2-dev")) fd.append("steps", "28");
  if (input) fd.append("input_image_0", new Blob([fs.readFileSync(input)], { type: "image/jpeg" }), path.basename(input));
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/ai/run/@cf/black-forest-labs/${model}`, { method: "POST", headers: { Authorization: "Bearer " + env.CF_AI_TOKEN }, body: fd });
  const j = await r.json();
  if (!j.result || !j.result.image) { console.log("ERR", JSON.stringify(j).slice(0, 400)); process.exit(1); }
  fs.writeFileSync(out, Buffer.from(j.result.image, "base64"));
  console.log(out, fs.statSync(out).size);
})();
