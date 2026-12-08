/* eslint-disable @typescript-eslint/no-explicit-any */
import { z } from "zod";
import { CITY_IDS } from "../feeds/cities";
import { PATRON_IDS } from "./config";

/** Client intents. The server decides every amount. */
export const ActionSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("set_city"), city: z.enum(CITY_IDS) }),
  z.strictObject({ type: z.literal("claim_jars") }),
  z.strictObject({ type: z.literal("claim_draw") }),
  z.strictObject({ type: z.literal("craft_start"), recipe: z.literal("fog_flask") }),
  z.strictObject({ type: z.literal("craft_collect"), craftId: z.string().uuid() }),
  z.strictObject({ type: z.literal("flask_store") }),
  z.strictObject({ type: z.literal("sell_survey"), surveyId: z.string().uuid(), patron: z.enum(PATRON_IDS) }),
  z.strictObject({ type: z.literal("discover") }),
]);
export type Action = z.infer<typeof ActionSchema>;

/** A business outcome (stored and replayed like a success). */
export class GameError extends Error {
  constructor(public readonly code: string, public readonly status: 404 | 409) {
    super(code);
    this.name = "GameError";
  }
}

export type Json = Record<string, any>; // JSON-serialisable response body (kept shallow: deep recursive types break RPC typing)
export type ActResult = { status: number; body: Json };
