import type { EconomyDO } from "./economy/economy-do";
import type { FeedsDO } from "./feeds/feeds-do";

export interface Env {
  ECONOMY: DurableObjectNamespace<EconomyDO>;
  FEEDS: DurableObjectNamespace<FeedsDO>;
  DB: D1Database;
  FIREBASE_PROJECT_ID: string;
  FIREBASE_PROJECT_NUMBER: string;
  /** "dev" enables debug routes. */
  ENV?: string;
}
