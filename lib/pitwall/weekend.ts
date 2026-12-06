import { PIT_DRIVERS, teamOf, type PitTrack } from "./data";
import { TYRES, carPace, fuelPerLap, gaussian, rankPlans, type Compound, type Stint, type TyreTruth } from "./model";
import type { Weather } from "./race";

export function rollWeather(track: PitTrack, random: () => number): Weather {
  const rainy = random() < track.rain * 0.8;
  if (!rainy) return { rainLap: null, peak: 0, hold: 0, forecast: Math.round(track.rain * random() * 60) / 100 };
  return {
    rainLap: Math.round(track.laps * (0.35 + random() * 0.35)),
    peak: 0.35 + random() * 0.5,
    hold: 2 + Math.floor(random() * 5),
    forecast: Math.round((0.5 + random() * 0.35) * 100) / 100
  };
}

/** One quick flying lap per driver, for races without a qualifying session to play. */
export function quickGrid(track: PitTrack, random: () => number) {
  return PIT_DRIVERS.map((driver) => ({
    id: driver.id,
    time: track.baseLap - 3 + carPace(teamOf(driver.team).perf, driver.rating) + gaussian(random) * 0.18
  })).sort((a, b) => a.time - b.time);
}

/** Pace of a long run on `compound`: six laps on a fuel load, as the practice program shows them. */
export function longRun(track: PitTrack, truth: TyreTruth, compound: Compound, driverId: string, random: () => number) {
  const driver = PIT_DRIVERS.find((d) => d.id === driverId)!;
  const pace = carPace(teamOf(driver.team).perf, driver.rating);
  const rate = TYRES[compound].wear * track.abrasion * truth[compound];
  const laps: number[] = [];
  let wear = 0;
  let fuel = 40;
  for (let i = 0; i < 6; i++) {
    const cliff = Math.max(0, wear - 0.72);
    laps.push(track.baseLap - 2.1 + pace + TYRES[compound].pace + wear * 1.3 + cliff * cliff * 40 + fuel * 0.03 + gaussian(random) * 0.1);
    wear += rate;
    fuel -= fuelPerLap(track);
  }
  return { laps, wearPerLap: rate, life: Math.floor(0.72 / rate) };
}

/** What the team believes about tyre wear: the measured value where practice ran, the book otherwise. */
export function believedTruth(known: Partial<Record<Compound, number>>): TyreTruth {
  return { SOFT: known.SOFT ?? 1, MEDIUM: known.MEDIUM ?? 1, HARD: known.HARD ?? 1, INTERMEDIATE: 1, WET: 1 };
}

export function suggestedPlan(track: PitTrack, truth: TyreTruth): Stint[] {
  return rankPlans(track, truth, 1)[0].plan;
}

export type QualiEntry = { id: string; best: number | null; deleted: boolean; out: boolean };

/** A condensed three-part qualifying. Session clock runs in seconds of session time. */
export class Qualifying {
  track: PitTrack;
  player: string;
  random: () => number;
  segment = 0;
  clock = 0;
  entries: QualiEntry[];
  runs = new Map<string, { start: number; limit: boolean }[]>();
  onTrack = new Map<string, { start: number; limit: boolean }>();
  playerRuns = 0;
  log: { id: number; text: string; tone?: "good" | "bad" | "warn" }[] = [];
  done = false;
  eliminated: string[][] = [[], [], []];
  private nextId = 1;
  private lang: "es" | "en";

  static LENGTH = [720, 600, 480];
  static LAP = 150;

  constructor(track: PitTrack, player: string, random: () => number, lang: "es" | "en") {
    this.track = track;
    this.player = player;
    this.random = random;
    this.lang = lang;
    this.entries = PIT_DRIVERS.map((driver) => ({ id: driver.id, best: null, deleted: false, out: false }));
    this.startSegment(0);
  }

  private startSegment(segment: number) {
    this.segment = segment;
    this.clock = Qualifying.LENGTH[segment];
    this.playerRuns = 0;
    this.onTrack.clear();
    for (const entry of this.entries) {
      if (!entry.out) entry.best = null;
      if (entry.out) this.runs.delete(entry.id);
      if (entry.id === this.player || entry.out) continue;
      const length = Qualifying.LENGTH[segment];
      const first = length - (60 + this.random() * 200);
      const second = 80 + this.random() * 140;
      this.runs.set(entry.id, [{ start: first, limit: this.random() < 0.3 }, { start: second, limit: this.random() < 0.45 }]);
    }
  }

  get running() {
    return this.entries.filter((entry) => !entry.out);
  }

  sendOut(limit: boolean) {
    if (this.onTrack.has(this.player) || this.playerRuns >= 2 || this.clock <= 0 || this.done) return false;
    this.playerRuns += 1;
    this.onTrack.set(this.player, { start: this.clock, limit });
    return true;
  }

  step(sessionSeconds: number) {
    if (this.done) return;
    const before = this.clock;
    this.clock = Math.max(-Qualifying.LAP, this.clock - sessionSeconds);
    for (const [id, runs] of this.runs) {
      for (const run of runs) if (before > run.start && this.clock <= run.start && !this.onTrack.has(id)) this.onTrack.set(id, run);
    }
    for (const [id, run] of [...this.onTrack]) {
      if (this.clock > run.start - Qualifying.LAP) continue;
      this.onTrack.delete(id);
      // Half the run is the out lap: the flying lap has to start before the flag.
      if (run.start < Qualifying.LAP / 2) {
        if (id === this.player) this.say(this.L("No llegaste a abrir la vuelta antes de la bandera.", "Didn't start the lap before the flag."), "bad");
        continue;
      }
      this.completeLap(id, run);
    }
    if (this.clock <= 0 && this.onTrack.size === 0) this.endSegment();
  }

  private completeLap(id: string, run: { start: number; limit: boolean }) {
    const driver = PIT_DRIVERS.find((d) => d.id === id)!;
    const entry = this.entries.find((e) => e.id === id)!;
    const length = Qualifying.LENGTH[this.segment];
    const elapsed = (length - run.start) / 60;
    const busy = [...this.onTrack.values()].filter((other) => Math.abs(other.start - run.start) < 25).length;
    let time = this.track.baseLap - 3 + carPace(teamOf(driver.team).perf, driver.rating) - elapsed * 0.012 - this.segment * 0.12 + gaussian(this.random) * 0.13;
    if (run.limit) time -= 0.16;
    const isPlayer = id === this.player;
    if (this.random() < 0.05 + busy * 0.03) {
      time += 0.3 + this.random() * 0.6;
      if (isPlayer) this.say(this.L("Tráfico en el último sector. Perdimos tiempo.", "Traffic in the last sector. Lost time."), "warn");
    }
    if (run.limit && this.random() < 0.22) {
      if (isPlayer) this.say(this.L("Vuelta borrada por límites de pista.", "Lap deleted for track limits."), "bad");
      return;
    }
    if (entry.best === null || time < entry.best) entry.best = time;
    if (isPlayer) {
      const pos = this.standing().findIndex((e) => e.id === id) + 1;
      this.say(this.L(`Vuelta completa: P${pos} provisorio.`, `Lap complete: provisional P${pos}.`), "good");
    }
  }

  private say(text: string, tone?: "good" | "bad" | "warn") {
    this.log.push({ id: this.nextId++, text, tone });
  }

  private L(es: string, en: string) {
    return this.lang === "en" ? en : es;
  }

  standing() {
    return [...this.running].sort((a, b) => (a.best ?? 999) - (b.best ?? 999));
  }

  private endSegment() {
    if (this.segment === 2) {
      this.done = true;
      if (!this.entries.find((e) => e.id === this.player)!.out) {
        const pos = this.standing().findIndex((e) => e.id === this.player) + 1;
        this.say(this.L(`Largamos P${pos}.`, `We start P${pos}.`), "good");
      }
      return;
    }
    const standing = this.standing();
    const cut = this.segment === 0 ? 16 : 10;
    const out = standing.slice(cut);
    const playerAlive = !this.entries.find((e) => e.id === this.player)!.out;
    for (const entry of out) entry.out = true;
    this.eliminated[this.segment] = out.map((entry) => entry.id);
    if (!playerAlive) {
      // Already out: nothing to tell.
    } else if (out.some((entry) => entry.id === this.player)) {
      this.say(this.L(`Eliminados en Q${this.segment + 1}.`, `Knocked out in Q${this.segment + 1}.`), "bad");
    } else {
      this.say(this.L(`Pasamos a Q${this.segment + 2}.`, `Through to Q${this.segment + 2}.`), "good");
    }
    // Freeze the times of eliminated drivers by keeping them; start next segment.
    this.startSegment(this.segment + 1);
    if (this.entries.find((e) => e.id === this.player)!.out) {
      // Simulate the rest without the player.
      while (!this.done) this.step(30);
    }
  }

  /** Final grid: Q3 order, then Q2 and Q1 eliminations by their times. */
  grid() {
    const finalists = this.standing().map((entry) => entry.id);
    return [...finalists, ...this.eliminated[1], ...this.eliminated[0]];
  }
}
