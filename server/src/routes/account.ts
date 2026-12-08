import type { Context } from "hono";
import type { Env } from "../env";
import { economyStub } from "./sync";

type C = Context<{ Bindings: Env; Variables: { uid: string } }>;

/** DELETE /v1/account — the signed-in player deletes their account. */
export async function deleteAccountHandler(c: C): Promise<Response> {
  await economyStub(c.env).deleteAccount(c.get("uid"));
  return c.body(null, 204);
}

/** POST /web/hesap-sil — deletion with the account code from Settings (no app needed). */
export async function webDeleteHandler(c: C): Promise<Response> {
  const ip = c.req.header("CF-Connecting-IP") ?? "local";
  if (c.env.RL_WEB && !(await c.env.RL_WEB.limit({ key: `web:${ip}` })).success) return c.json({ error: "RATE_LIMITED" }, 429);
  let code = "";
  const type = c.req.header("content-type") ?? "";
  if (type.includes("application/json")) code = String(((await c.req.json().catch(() => ({}))) as { code?: unknown }).code ?? "");
  else code = String(((await c.req.parseBody().catch(() => ({}))) as Record<string, unknown>)["code"] ?? "");
  code = code.trim().toLowerCase();
  if (!/^[0-9a-f]{16}$/.test(code)) return page(c, 400, DELETE_BAD);
  await economyStub(c.env).deleteByCode(code);
  // Same answer whether or not the code matched: the page never reveals which codes exist.
  return page(c, 200, DELETE_DONE);
}

export const privacyPage = (c: C) => page(c, 200, PRIVACY);
export const deletePage = (c: C) => page(c, 200, DELETE_FORM);

function page(c: C, status: 200 | 400, body: string): Response {
  return c.html(
    `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gökdiyar</title>
<style>body{font:16px/1.55 system-ui,sans-serif;max-width:40rem;margin:2rem auto;padding:0 1rem;color:#1d2330}h1{font-size:1.4rem}h2{font-size:1.1rem;margin-top:2rem}input,button{font:inherit;padding:.5rem}</style></head><body>${body}</body></html>`,
    status,
  );
}

const PRIVACY = `<h1>Gökdiyar — Gizlilik</h1>
<p>Gökdiyar seni tanımaz: hesabın anonimdir. Sakladığımız tek şeyler anonim hesap kimliğin, seçtiğin kamp şehri ve oyundaki eylemlerindir. Konumunu, rehberini, reklam kimliğini almayız; reklam ve analiz aracı kullanmayız.</p>
<p>İşleyenler: hesap girişi için Google Firebase Authentication; yalnız sen kabul ettikten sonra çökme raporları için Google Firebase Crashlytics; oyun sunucusu için Cloudflare Workers. Bu hizmetlerin sunucuları Türkiye dışında olabilir.</p>
<p>Hava verisi: Data from MET Norway (CC BY 4.0).</p>
<p>Hesabını uygulamada Ayarlar → Hesabımı sil ile ya da <a href="/hesap-sil">bu sayfadan</a> hesap kodunla silebilirsin. Silince bakiyelerin ve oyun kayıtların kaldırılır; defterde kalan kayıtlar artık sana bağlanamaz.</p>
<p>Keşfettiğin türler ve önerdiğin adlar; hesabını silince keşiflerin silinir, onaylanmış bir ad Atlas'ta kalır ama artık sana bağlanmaz ('eski bir kâşif').</p>
<h2>Privacy (English)</h2>
<p>Your account is anonymous. We store only an anonymous account id, your chosen camp city and your game actions. No location, contacts, advertising id, ads or analytics. Processors: Google Firebase Authentication; Google Firebase Crashlytics (only after you accept); Cloudflare Workers. Servers may be outside Türkiye. Weather: Data from MET Norway (CC BY 4.0). Delete your account in Settings → Delete my account, or on <a href="/hesap-sil">this page</a> with your account code.</p>
<p>We also keep the species you discover and the names you propose. Deleting your account removes your discoveries; a name that was already approved stays in the Atlas but is no longer linked to you, and its credit reads "a former explorer".</p>`;

const DELETE_FORM = `<h1>Hesabımı sil · Delete my account</h1>
<p>Hesap kodun uygulamada Ayarlar ekranında yazar (16 karakter). Kodu gir ve sil: bakiyelerin ve oyun kayıtların kalıcı olarak kaldırılır.</p>
<p>Your account code is shown in the app under Settings (16 characters). Enter it to permanently delete your balances and game records.</p>
<form method="post" action="/web/hesap-sil"><input name="code" required pattern="[0-9a-fA-F]{16}" maxlength="16" autocomplete="off" aria-label="Hesap kodu"> <button type="submit">Sil · Delete</button></form>`;
const DELETE_DONE = `<h1>Tamam · Done</h1><p>Bu kod bir hesaba aitse, hesap silindi. If this code belonged to an account, it has been deleted.</p>`;
const DELETE_BAD = `<h1>Kod geçersiz · Invalid code</h1><p>Kod 16 karakter olmalı (0–9, a–f). The code must be 16 characters (0–9, a–f). <a href="/hesap-sil">Geri · Back</a></p>`;
