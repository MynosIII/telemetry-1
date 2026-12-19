import type { PitTrack } from "./data";

export type Compound = "SOFT" | "MEDIUM" | "HARD" | "INTERMEDIATE" | "WET";
export type Mode = "push" | "normal" | "conserve" | "lac";
export type Lang = "es" | "en";
export type Stint = { compound: Compound; laps: number };

export const DRY: Compound[] = ["SOFT", "MEDIUM", "HARD"];
export const ALL_COMPOUNDS: Compound[] = ["SOFT", "MEDIUM", "HARD", "INTERMEDIATE", "WET"];

/** pace: seconds per lap against a new soft. wear: share of the tyre used per lap. lo/hi: working window, °C. */
export const TYRES: Record<Compound, { pace: number; wear: number; lo: number; hi: number; heat: number }> = {
  SOFT: { pace: 0, wear: 0.066, lo: 85, hi: 105, heat: 4 },
  MEDIUM: { pace: 0.5, wear: 0.045, lo: 90, hi: 112, heat: 0 },
  HARD: { pace: 0.95, wear: 0.031, lo: 95, hi: 120, heat: -3 },
  INTERMEDIATE: { pace: 1.6, wear: 0.05, lo: 60, hi: 95, heat: 0 },
  WET: { pace: 3.2, wear: 0.04, lo: 50, hi: 85, heat: 0 }
};

export const MODE_PACE: Record<Mode, number> = { push: -0.55, normal: 0, conserve: 0.55, lac: 0.75 };
export const MODE_WEAR: Record<Mode, number> = { push: 1.4, normal: 1, conserve: 0.7, lac: 0.8 };
export const MODE_FUEL: Record<Mode, number> = { push: 1.16, normal: 1, conserve: 0.94, lac: 0.8 };
export const MODE_HEAT: Record<Mode, number> = { push: 14, normal: 0, conserve: -7, lac: -11 };

/**
 * Dirty air. Within a second of the car ahead the wake is at its worst; it fades out by eight seconds.
 * It costs lap time, heats the tyres (so they wear faster) and makes passing in the corners harder.
 */
export const DIRTY_RANGE = 8;
export const DIRTY_PACE = 0.3;
export const DIRTY_HEAT = 9;
export const DIRTY_WEAR = 0.15;
/** Overtake mode: under a second behind, extra electric power on the straights. */
export const OVERTAKE_GAP = 1;
export const OVERTAKE_PACE = 0.22;
export const OVERTAKE_PASS = 0.35;
/** Following through the corners: extra pace the attacker needs to make a move stick. */
export const DIRTY_PASS = 0.25;
/**
 * "Intentá pasarlo": everything the car has, only from under a second behind, until the move is done.
 * Faster than push and better on the brakes into the corner, at a big cost in fuel and tyres.
 */
export const ATTACK_PACE = 0.4;
export const ATTACK_PASS = 0.6;
export const ATTACK_FUEL = 1.55;
export const ATTACK_WEAR = 1.35;
/** The attack is called off when the gap opens past this, or after this many laps without the move. */
export const ATTACK_DROP_GAP = 1.6;
export const ATTACK_LAPS = 2;

const PLAN_DIRTY = 0.3;

export function dirtyLevel(gap: number | null) {
  if (gap === null || gap >= DIRTY_RANGE) return 0;
  if (gap <= OVERTAKE_GAP) return 1;
  const k = (DIRTY_RANGE - gap) / (DIRTY_RANGE - OVERTAKE_GAP);
  return k * k;
}

/** Race fuel: 70 kg for the full distance on standard pace. */
export const RACE_FUEL = 70;
export const FUEL_PACE = 0.03;

export function fuelPerLap(track: PitTrack) {
  return RACE_FUEL / track.laps;
}

/** Extra seconds per lap for running `compound` on a track `wet` (0 dry … 1 flooded). */
export function wetPenalty(compound: Compound, wet: number) {
  if (compound === "INTERMEDIATE") return 1.6 + Math.max(0, 0.3 - wet) * 14 + Math.max(0, wet - 0.7) * 16 - TYRES.INTERMEDIATE.pace;
  if (compound === "WET") return 3.2 + Math.max(0, 0.65 - wet) * 14 - TYRES.WET.pace;
  return wet * 20;
}

export function wearPenalty(wear: number) {
  const cliff = Math.max(0, wear - 0.72);
  return wear * 1.3 + cliff * cliff * 40 + (wear > 1 ? 6 : 0);
}

export function tempPenalty(temp: number, compound: Compound) {
  const { lo, hi } = TYRES[compound];
  const off = temp < lo ? lo - temp : temp > hi ? temp - hi : 0;
  return Math.min(2.5, off * 0.035);
}

export function tempWear(temp: number, compound: Compound) {
  const { lo, hi } = TYRES[compound];
  if (temp > hi) return 1 + (temp - hi) * 0.04;
  if (temp < lo) return 1 + (lo - temp) * 0.015;
  return 1;
}

/** Steady tyre temperature for a mode, before the per-corner load. */
export function tyreTempTarget(compound: Compound, mode: Mode, track: PitTrack, wear: number, wet: number, dirty: number) {
  return 96 + TYRES[compound].heat + MODE_HEAT[mode] + dirty * DIRTY_HEAT + (track.trackTemp - 35) * 0.5 + wear * 10 - wet * 38;
}

export function carPace(teamPerf: number, rating: number) {
  return (95 - teamPerf) * 0.07 + (95 - rating) * 0.05;
}

export function driverTyreCare(rating: number) {
  return 1 - (rating - 85) * 0.006;
}

/** Truth for one weekend: how much each compound wears compared to the book. */
export type TyreTruth = Record<Compound, number>;

export function rollTyreTruth(random: () => number): TyreTruth {
  const roll = () => 0.82 + random() * 0.4;
  return { SOFT: roll(), MEDIUM: roll(), HARD: roll(), INTERMEDIATE: 1, WET: 1 };
}

/** Race time on standard pace for a plan, used by the strategists and the AI. */
export function estimatePlan(track: PitTrack, truth: TyreTruth, plan: Stint[], fuel = RACE_FUEL + 1) {
  const burn = fuelPerLap(track);
  let time = 0;
  let load = fuel;
  plan.forEach((stint, index) => {
    if (index) time += track.pitLoss + 2.5;
    let wear = 0;
    const rate = TYRES[stint.compound].wear * track.abrasion * truth[stint.compound];
    for (let lap = 0; lap < stint.laps; lap++) {
      // Plans assume some running in traffic: a third of the worst of the dirty air.
      const temp = tyreTempTarget(stint.compound, "normal", track, wear, 0, PLAN_DIRTY);
      time += track.baseLap - 2.1 + TYRES[stint.compound].pace + wearPenalty(wear) + tempPenalty(temp, stint.compound) + load * FUEL_PACE + (lap === 0 ? 0.6 : 0);
      wear += rate * tempWear(temp, stint.compound) * (1 + PLAN_DIRTY * DIRTY_WEAR);
      load -= burn;
    }
  });
  return time;
}

export function planIsLegal(plan: Stint[]) {
  return new Set(plan.map((stint) => stint.compound)).size > 1 || plan.some((stint) => stint.compound === "INTERMEDIATE" || stint.compound === "WET");
}

/** Every one- and two-stop dry plan, best first. */
export function rankPlans(track: PitTrack, truth: TyreTruth, limit = 6) {
  const laps = track.laps;
  const results: { plan: Stint[]; time: number }[] = [];
  for (const a of DRY) for (const b of DRY) {
    if (a === b) continue;
    for (let s = 3; s <= laps - 3; s++) {
      const plan = [{ compound: a, laps: s }, { compound: b, laps: laps - s }];
      results.push({ plan, time: estimatePlan(track, truth, plan) });
    }
  }
  for (const a of DRY) for (const b of DRY) for (const c of DRY) {
    if (a === b && b === c) continue;
    for (let s1 = 3; s1 <= laps - 6; s1++) for (let s2 = s1 + 3; s2 <= laps - 3; s2++) {
      const plan = [{ compound: a, laps: s1 }, { compound: b, laps: s2 - s1 }, { compound: c, laps: laps - s2 }];
      results.push({ plan, time: estimatePlan(track, truth, plan) });
    }
  }
  results.sort((x, y) => x.time - y.time);
  // Keep distinct shapes so the AI does not all pick the same plan.
  const seen = new Set<string>();
  const out: typeof results = [];
  for (const entry of results) {
    const key = entry.plan.map((stint) => stint.compound[0]).join("");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(entry);
    if (out.length >= limit) break;
  }
  return out;
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gaussian(random: () => number) {
  const u = Math.max(1e-9, random());
  const v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function formatLap(seconds: number | null | undefined) {
  if (seconds == null || !Number.isFinite(seconds)) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, "0")}`;
}

export function formatGap(seconds: number) {
  return `+${seconds.toFixed(seconds >= 100 ? 1 : 3)}`;
}
