import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env";

/** External data feeds (MET Norway, ECB, metals, BTC). Implemented in Task 5. */
export class FeedsDO extends DurableObject<Env> {}
