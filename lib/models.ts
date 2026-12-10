import registry from "./models.json";

/**
 * Every rating model the site can show. The lab's dataset files
 * (public/laboratorio-historico/data/datasets/<id>.json) are the source; scripts/build-model-summaries.mjs
 * turns each available one into public/models/<id>/ so fichas can switch between them.
 */
export type ModelInfo = {
  id: string; short: string; name: string; nameEn: string;
  description: string; descriptionEn: string; status: "available" | "planned";
};

export const MODELS = registry.models as ModelInfo[];
export const DEFAULT_MODEL_ID = registry.defaultId;
export const AVAILABLE_MODELS = MODELS.filter((model) => model.status === "available");

export function modelInfo(id: string | null | undefined) {
  return MODELS.find((model) => model.id === id);
}

export function isAvailableModel(id: unknown): id is string {
  return typeof id === "string" && AVAILABLE_MODELS.some((model) => model.id === id);
}

/** Per-model summary of one driver, from public/models/<id>/drivers.json. */
export type ModelDriverSummary = {
  name: string; rank: number | null; careerRating: number | null; currentRating: number | null;
  sustainedPrime: number | null; peakRating: number | null; peakSeason: number | null; peakEvent: string | null;
  greatness: number | null; greatnessRank: number | null; races: number;
  expectedWins: number | null; observedWins: number | null; winsAboveExpected: number | null;
};

/** One driver's race-by-race curve: [season, round, rating]. */
export type ModelDriverCurve = { id: string; points: [number, number, number][] };

/** Per-model summary of one chassis, from public/models/<id>/cars/<carId>.json. */
export type ModelCar = {
  id: string; name: string; dominance: number; dominanceRank: number; of: number;
  peak: number; peakSeason: number | null; peakEvent: string | null; averageStrength: number; events: number;
  points: [number, number, number][];
};

export type ModelMeta = { id: string; firstSeason: number; lastSeason: number; drivers: number; cars: number; events: number };
