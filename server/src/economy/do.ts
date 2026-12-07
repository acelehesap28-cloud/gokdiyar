import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env";

/** Single-writer economy ledger. Implemented in Task 3. */
export class EconomyDO extends DurableObject<Env> {}
