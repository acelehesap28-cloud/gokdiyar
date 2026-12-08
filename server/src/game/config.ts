// Economy tunables: single source is content/economy/v1.json (spec 00 §4.3).
import { z } from "zod";
import raw from "../../../content/economy/v1.json";

export const MATERIAL_IDS = ["fog_silver", "rain_glass", "sun_amber", "frost_quartz", "wind_thread", "star_salt"] as const;
export type MaterialId = (typeof MATERIAL_IDS)[number];
export const PATRON_IDS = ["sterling", "academy"] as const;
export type PatronId = (typeof PATRON_IDS)[number];
export const SURVEY_CATEGORIES = ["species", "map", "route", "botanical"] as const;
export type SurveyCategory = (typeof SURVEY_CATEGORIES)[number];

const Material = z.enum(MATERIAL_IDS);
const pos = z.number().positive();
const Patron = z.object({ currency: z.string().regex(/^[a-z_]{1,32}$/), baseMinor: z.number().int().positive(), specialty: z.array(z.enum(SURVEY_CATEGORIES)) });

export const GameConfigSchema = z.strictObject({
  version: z.literal(1),
  materials: z.record(
    Material,
    z.strictObject({
      weather: z.enum(["fog", "rain", "heat", "frost", "wind", "clear_night"]),
      baseMilliPerHour: z.number().int().positive(),
      svuPerUnit: pos,
    }),
  ),
  live: z.array(z.enum(["fog_silver", "rain_glass", "star_salt"])).min(1),
  yield: z.strictObject({ alpha: pos, min: pos, max: pos, witnessBonus: z.number().min(0), jarHours: z.number().int().positive(), targetMonthlySvu: pos }),
  steadyDraw: z.strictObject({ perSignatureMilli: z.number().int().positive(), rotatingMilli: z.number().int().positive() }),
  tarnish: z.strictObject({ graceDays: z.number().int().positive(), keepBasisPoints: z.number().int().min(1).max(10000) }),
  flask: z.strictObject({
    inputs: z.partialRecord(Material, z.number().int().positive()),
    craftMinutes: z.number().int().positive(),
    capacityMilli: z.number().int().positive(),
    protectDays: z.number().int().positive(),
    maxActiveCrafts: z.number().int().positive(),
  }),
  patrons: z.strictObject({ sterling: Patron, academy: Patron }),
  specialtyPremium: z.number().min(0),
  demand: z.strictObject({
    exponent: pos, min: pos, max: pos, targetPerActivePlayerWeek: pos, dailyBudgetFactor: pos,
    activeMinDays: z.number().int().positive(), activeMinAgeDays: z.number().int().min(0),
    minActivePlayers: z.number().int().positive(),
  }),
  limits: z.strictObject({ dailyPatronSales: z.number().int().positive() }),
  relocation: z.strictObject({ cooldownDays: z.number().int().positive(), packingHours: z.number().int().positive() }),
  discovery: z.strictObject({
    firstPremiumBp: z.number().int().min(0).max(10000),
    premiumRanks: z.number().int().positive(),
    rarityWeights: z.strictObject({ common: z.number().int().positive(), uncommon: z.number().int().positive(), rare: z.number().int().positive() }),
  }),
  naming: z.strictObject({
    enabled: z.boolean(),
    minLen: z.number().int().positive(),
    maxLen: z.number().int().positive(),
    reportWindowH: z.number().int().positive(),
    hideAtReports: z.number().int().positive(),
  }),
});
export type GameConfig = z.infer<typeof GameConfigSchema>;

export const GAME: GameConfig = GameConfigSchema.parse(raw);

/** Materials minted in this build (spec 00 §5.1: fog, rain, clear night). */
export type LiveMaterial = "fog_silver" | "rain_glass" | "star_salt";
export const LIVE_MATERIALS: readonly LiveMaterial[] = GAME.live;

export const MATERIAL_OF = {
  fog: "fog_silver",
  rain: "rain_glass",
  heat: "sun_amber",
  frost: "frost_quartz",
  wind: "wind_thread",
  clear_night: "star_salt",
} as const satisfies Record<string, MaterialId>;
