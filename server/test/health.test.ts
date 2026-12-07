import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

describe("GET /health", () => {
  it("returns 200 with ok and version", async () => {
    const res = await SELF.fetch("https://gokdiyar.test/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, version: "0.1.0" });
  });

  it("returns 404 JSON for unknown routes", async () => {
    const res = await SELF.fetch("https://gokdiyar.test/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not_found" });
  });
});
