import { Hono } from "hono";
import type { Env } from "./env";

// Placeholder index so the Durable Object stubs below exist in the bundle;
// Task 3 (EconomyDO) and Task 5 (FeedsDO) replace this file's exports.
export { EconomyDO } from "./economy/economy-do";
export { FeedsDO } from "./feeds/do";

const app = new Hono<{ Bindings: Env }>();

app.get("/health", (c) => c.json({ ok: true, version: "0.1.0" }));

app.notFound((c) => c.json({ error: "not_found" }, 404));

export default app;
