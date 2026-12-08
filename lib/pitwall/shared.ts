import { PIT_DRIVERS, PIT_TRACKS, RACE_LENGTHS, type RaceLength } from "./data";
import type { Compound } from "./model";
import { DIFFICULTIES, type Difficulty } from "./race";

/**
 * A finished PitWall race that a player shared. It carries the whole classification (so the link shows how
 * the race ended) and the weekend settings and seed (so whoever opens it can run the same race).
 */
export type SharedRow = {
  id: string;
  pos: number | null;
  grid: number;
  retired: string | null;
  gap: number;
  lapsDown: number;
  stints: Compound[];
  best: number | null;
};

export type SharedRace = {
  v: 1;
  track: string;
  driver: string;
  length: RaceLength;
  difficulty: Difficulty;
  /** true when the race came after practice and qualifying. */
  weekend: boolean;
  /** Casual mode: the team's plan is fixed and the tyres are known. */
  casual: boolean;
  /** Weekend seed (grid, weather, tyres) and the race's own seed (incidents, rivals' luck). */
  seed: number;
  raceSeed: number;
  rows: SharedRow[];
};

const COMPOUNDS = new Set<Compound>(["SOFT", "MEDIUM", "HARD", "INTERMEDIATE", "WET"]);
const DRIVER_IDS = new Set(PIT_DRIVERS.map((d) => d.id));
const TRACK_IDS = new Set(PIT_TRACKS.map((t) => t.id));

const num = (value: unknown, min: number, max: number) => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
const int = (value: unknown, min: number, max: number) => num(value, min, max) && Number.isInteger(value);

/** Checks a race posted by a browser; returns a clean copy, or null when anything is off. */
export function parseSharedRace(input: unknown): SharedRace | null {
  if (!input || typeof input !== "object") return null;
  const race = input as Record<string, unknown>;
  if (typeof race.track !== "string" || !TRACK_IDS.has(race.track)) return null;
  if (typeof race.driver !== "string" || !DRIVER_IDS.has(race.driver)) return null;
  if (!RACE_LENGTHS.includes(race.length as RaceLength)) return null;
  if (!DIFFICULTIES.includes(race.difficulty as Difficulty)) return null;
  if (!int(race.seed, 0, 2 ** 32) || !int(race.raceSeed, 0, 2 ** 33)) return null;
  if (!Array.isArray(race.rows) || race.rows.length < 2 || race.rows.length > PIT_DRIVERS.length) return null;
  const seen = new Set<string>();
  const rows: SharedRow[] = [];
  for (const raw of race.rows) {
    if (!raw || typeof raw !== "object") return null;
    const row = raw as Record<string, unknown>;
    if (typeof row.id !== "string" || !DRIVER_IDS.has(row.id) || seen.has(row.id)) return null;
    seen.add(row.id);
    if (row.pos !== null && !int(row.pos, 1, PIT_DRIVERS.length)) return null;
    if (!int(row.grid, 1, PIT_DRIVERS.length)) return null;
    if (row.retired !== null && (typeof row.retired !== "string" || row.retired.length > 40)) return null;
    if (!num(row.gap, 0, 100000) || !int(row.lapsDown, 0, 200)) return null;
    if (!Array.isArray(row.stints) || row.stints.length > 12 || !row.stints.every((c) => COMPOUNDS.has(c as Compound))) return null;
    if (row.best !== null && !num(row.best, 0, 1000)) return null;
    rows.push({
      id: row.id, pos: row.pos as number | null, grid: row.grid as number, retired: row.retired as string | null,
      gap: Math.round((row.gap as number) * 1000) / 1000, lapsDown: row.lapsDown as number,
      stints: row.stints as Compound[], best: row.best === null ? null : Math.round((row.best as number) * 1000) / 1000
    });
  }
  if (!seen.has(race.driver)) return null;
  return {
    v: 1, track: race.track, driver: race.driver, length: race.length as RaceLength, difficulty: race.difficulty as Difficulty,
    weekend: race.weekend === true, casual: race.casual === true, seed: race.seed as number, raceSeed: race.raceSeed as number, rows
  };
}

/** Places gained (positive) or lost from the grid; null for a car that didn't finish. */
export function placesGained(row: SharedRow) {
  return row.pos ? row.grid - row.pos : null;
}

export const SHARE_ID = /^[A-Za-z0-9_-]{10}$/;
