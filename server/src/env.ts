import type { EconomyDO } from "./economy/economy-do";
import type { FeedsDO } from "./feeds/feeds-do";

export interface Env {
  ECONOMY: DurableObjectNamespace<EconomyDO>;
  FEEDS: DurableObjectNamespace<FeedsDO>;
  FIREBASE_PROJECT_ID: string;
  FIREBASE_PROJECT_NUMBER: string;
  /** Comma-separated Firebase app ids (mobilesdk_app_id) allowed by App Check. Empty only in dev. */
  ALLOWED_APP_IDS?: string;
  /** Workers rate-limit bindings (free). Optional so local tools run without them. */
  RL_API?: RateLimit;
  RL_WEB?: RateLimit;
  /** Secret: comma-separated Firebase uids allowed to moderate. Empty or missing = nobody (fails closed). */
  ADMIN_UIDS?: string;
  /** Secret: HMAC key for the public finder handle in the Atlas. */
  ATLAS_SALT?: string;
  /** "dev" enables debug routes. */
  ENV?: string;
}
