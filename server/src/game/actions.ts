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
  // Exactly one of guided / free (zod 4 keeps refinements inside a discriminated union).
  z
    .strictObject({
      type: z.literal("name_species"),
      speciesId: z.string().max(64),
      guided: z.strictObject({ epithet: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4)]) }).optional(),
      free: z.strictObject({ text: z.string().max(64), acceptTerms: z.literal(true) }).optional(),
    })
    .refine((x) => (x.guided === undefined) !== (x.free === undefined)),
  // Names are reported by species: the server resolves the approved name everyone sees.
  z.strictObject({ type: z.literal("report"), target: z.enum(["name", "plate"]), speciesId: z.string().max(64) }),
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
