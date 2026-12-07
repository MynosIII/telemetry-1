/**
 * Escudería race day: a lap-by-lap race you can watch, speed up or skip, with orders to your drivers and
 * the odd call to make when one of them is stuck behind someone. Seeded by the save, so a reload replays
 * the same race and the only thing that changes the outcome is what you decide.
 */

import {
  BASE_LAP, FAILURES, applyRace, qualifying, raceBlock, raceField, raceRandom, trackFor,
  type Entry, type Finish, type Game
} from "./engine";
import type { CatId } from "./data";

export type Pace = "conservar" | "normal" | "atacar";
export const PACES: Pace[] = ["conservar", "normal", "atacar"];
export const PACE_LABEL: Record<Pace, string> = { conservar: "Cuidar", normal: "Normal", atacar: "Atacar" };
export const PACE_HELP: Record<Pace, string> = {
  conservar: "Más lento, cuida gomas y mecánica.",
  normal: "Ritmo de carrera.",
  atacar: "Más rápido, gasta gomas y castiga el auto."
};

/** Pace in score points, retirement risk and tyre wear for each order. */
const PACE_EFFECT: Record<Pace, { score: number; dnf: number; wear: number }> = {
  conservar: { score: -3, dnf: 0.55, wear: 0.5 },
  normal: { score: 0, dnf: 1, wear: 1 },
  atacar: { score: 4, dnf: 1.7, wear: 1.9 }
};

/** Lap time per point of pace. Small enough that the field stays in sight and there is racing. */
const SECONDS_PER_POINT = 0.015;

export const RACE_LAPS: Record<CatId, number> = { kart: 10, f4: 12, f3: 14, f2: 16, f1: 18 };

export type RaceCar = {
  e: Entry;
  /** Seconds since the start. */
  t: number;
  lastLap: number | null;
  best: number | null;
  /** Day form in score points: drawn once, wider for less consistent drivers. */
  form: number;
  /** Seconds a lap lost to tyre wear. */
  wear: number;
  pace: Pace;
  out?: string;
  outLap?: number;
  /** Lost time stuck behind the car ahead this lap. */
  blocked: boolean;
};

export type FeedItem = { lap: number; text: string; tone?: "good" | "bad" | "you" };
export type Prompt = { carId: string; aheadId: string; chance: number; lap: number };

export class Broadcast {
  laps: number;
  lap = 0;
  cars: RaceCar[];
  grid: Entry[];
  feed: FeedItem[] = [];
  prompt: Prompt | null = null;
  fastest: { id: string; time: number } | null = null;
  private random: () => number;
  private scale: number;
  private passMargin: number;
  private dnfFactor = new Map<string, number>();
  private prompts = new Map<string, number>();
  private autoAnswer: boolean;

  constructor(game: Game, grid: Entry[], opts: { auto?: boolean; random?: () => number } = {}) {
    this.random = opts.random ?? raceRandom(game, 3);
    this.autoAnswer = opts.auto ?? false;
    this.grid = grid;
    this.laps = RACE_LAPS[game.cat];
    this.scale = BASE_LAP[game.cat] / 90;
    // Twisty tracks are hard to pass on: the car behind needs more of an edge.
    this.passMargin = (0.03 + trackFor(game).twist * 0.012) * this.scale;
    this.cars = grid.map((e, i) => ({
      e, t: i * 0.22 * this.scale, lastLap: null, best: null, form: this.gauss() * (3 + (100 - e.cons) / 14),
      wear: 0, pace: "normal", blocked: false
    }));
    for (const car of this.cars) this.dnfFactor.set(car.e.id, car.e.dnf / this.laps);
    const pole = grid[0];
    this.say(0, `${pole.name} sale desde la pole${pole.you ? ": arrancamos adelante de todos" : ""}.`, pole.you ? "you" : undefined);
    for (const [i, e] of grid.entries()) if (e.you && i > 0) this.say(0, `${e.name} larga ${i + 1}º.`, "you");
  }

  private gauss() {
    let u = 0;
    while (u === 0) u = this.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * this.random());
  }

  private say(lap: number, text: string, tone?: FeedItem["tone"]) {
    this.feed.push({ lap, text, tone });
  }

  get done() {
    return this.lap >= this.laps;
  }

  /** Running order: cars still racing by time, then retirements by how far they got. */
  get order() {
    const running = this.cars.filter((c) => !c.out).sort((a, b) => a.t - b.t);
    const out = this.cars.filter((c) => c.out).sort((a, b) => (b.outLap ?? 0) - (a.outLap ?? 0));
    return [...running, ...out];
  }

  setPace(id: string, pace: Pace) {
    const car = this.cars.find((c) => c.e.id === id);
    if (!car || car.out || this.done) return;
    if (car.pace !== pace) this.say(this.lap, `${car.e.name.split(" ")[0]}: ${pace === "atacar" ? "a fondo, empujá" : pace === "conservar" ? "cuidá el auto" : "ritmo normal"}.`, "you");
    car.pace = pace;
  }

  /** One lap for everybody. Does nothing while a call is waiting for an answer. */
  step() {
    if (this.done || this.prompt) return;
    const lapNo = this.lap + 1;
    const before = this.order.filter((c) => !c.out);
    // Lap times.
    const times = new Map<RaceCar, number>();
    for (const car of before) {
      const fx = PACE_EFFECT[car.pace];
      car.wear += 0.006 * this.scale * fx.wear;
      const pace = car.e.score + car.form + fx.score;
      const time = this.baseLap - pace * SECONDS_PER_POINT * this.scale + car.wear + this.gauss() * 0.07 * this.scale + (lapNo === 1 ? 4 * this.scale : 0);
      times.set(car, time);
    }
    // Retirements.
    for (const car of before) {
      const risk = (this.dnfFactor.get(car.e.id) ?? 0) * PACE_EFFECT[car.pace].dnf;
      if (this.random() < risk) {
        car.out = FAILURES[Math.floor(this.random() * FAILURES.length)];
        car.outLap = lapNo;
        this.say(lapNo, `${car.e.name} abandona: ${car.out.toLowerCase()}.`, car.e.you ? "bad" : undefined);
      }
    }
    // Run the lap in road order: a quicker car only gets by with enough of an edge.
    const running = before.filter((c) => !c.out);
    let ahead: RaceCar | null = null;
    let aheadTime = 0;
    for (const car of running) {
      const lap = times.get(car)!;
      let t = car.t + lap;
      car.blocked = false;
      if (ahead) {
        const minGap = 0.15 * this.scale;
        if (t < aheadTime + minGap) {
          const edge = (times.get(ahead)! - lap);
          const close = car.t - ahead.t < 1 * this.scale;
          if (close && edge > this.passMargin) {
            // Clean pass.
            t = Math.min(t, aheadTime - minGap * 0.5);
            this.passed(lapNo, car, ahead);
          } else {
            t = aheadTime + minGap + this.random() * 0.1 * this.scale;
            car.blocked = true;
          }
        }
      }
      const real = t - car.t;
      car.lastLap = real;
      if (lapNo > 1 && (car.best === null || real < car.best)) car.best = real;
      if (lapNo > 1 && (!this.fastest || real < this.fastest.time)) this.fastest = { id: car.e.id, time: real };
      car.t = t;
      ahead = car;
      aheadTime = t;
    }
    this.lap = lapNo;
    if (this.lap === this.laps) {
      const winner = this.order[0];
      this.say(lapNo, `¡Bandera a cuadros! Gana ${winner.e.name} (${winner.e.team}).`, winner.e.you ? "good" : undefined);
      return;
    }
    if (this.lap === this.laps - 1) this.say(lapNo, "Última vuelta.");
    // A call for the wall: one of yours is stuck and close enough to try something.
    const order = this.order.filter((c) => !c.out);
    for (let i = 1; i < order.length; i++) {
      const car = order[i];
      if (!car.e.you || !car.blocked || (this.prompts.get(car.e.id) ?? 0) >= 2 || this.lap < 2) continue;
      const front = order[i - 1];
      const edge = (car.e.score + car.form + PACE_EFFECT[car.pace].score) - (front.e.score + front.form + PACE_EFFECT[front.pace].score);
      const chance = Math.max(0.15, Math.min(0.85, 0.45 + edge * 0.04 + (car.e.driver - 50) * 0.003));
      this.prompts.set(car.e.id, (this.prompts.get(car.e.id) ?? 0) + 1);
      const prompt = { carId: car.e.id, aheadId: front.e.id, chance, lap: this.lap };
      if (this.autoAnswer) {
        this.prompt = prompt;
        this.answer(false);
      } else {
        this.prompt = prompt;
      }
      break;
    }
  }

  private get baseLap() {
    return 90 * this.scale;
  }

  private passed(lap: number, car: RaceCar, ahead: RaceCar) {
    const order = this.order.filter((c) => !c.out);
    const pos = order.indexOf(ahead) + 1;
    if (car.e.you || ahead.e.you || pos <= 3) {
      const tone = car.e.you ? "good" : ahead.e.you ? "bad" : undefined;
      this.say(lap, `${car.e.name} pasa a ${ahead.e.name}${pos <= 3 ? ` por el ${pos}º puesto` : ""}.`, tone);
    }
  }

  /** The answer to a call: try the move or sit and wait. */
  answer(go: boolean) {
    const prompt = this.prompt;
    if (!prompt) return;
    this.prompt = null;
    const car = this.cars.find((c) => c.e.id === prompt.carId)!;
    const front = this.cars.find((c) => c.e.id === prompt.aheadId)!;
    if (!go) {
      if (!this.autoAnswer) this.say(this.lap, `${car.e.name.split(" ")[0]} espera detrás de ${front.e.name}.`, "you");
      return;
    }
    const roll = this.random();
    if (roll < prompt.chance) {
      const gap = 0.2 * this.scale;
      [car.t, front.t] = [front.t, front.t + gap];
      if (car.t > front.t) [car.t, front.t] = [front.t - gap, car.t];
      this.say(this.lap, `¡Se tiró por adentro! ${car.e.name} pasa a ${front.e.name}.`, "good");
    } else if (roll > 0.94) {
      car.out = "Choque";
      car.outLap = this.lap;
      this.say(this.lap, `${car.e.name} se tiró, se tocaron y queda afuera.`, "bad");
    } else {
      car.t += 1.1 * this.scale;
      this.say(this.lap, `${car.e.name} intentó, se pasó de largo y perdió tiempo.`, "bad");
    }
  }

  /** Seconds behind the leader. */
  gap(car: RaceCar) {
    const leader = this.order[0];
    return car.t - leader.t;
  }

  result(): Finish[] {
    return this.order.map((c) => (c.out ? { id: c.e.id, out: c.out } : { id: c.e.id }));
  }

  notes(): string[] {
    const notes: string[] = [];
    if (this.fastest) {
      const car = this.cars.find((c) => c.e.id === this.fastest!.id)!;
      if (car.e.you) notes.push(`Vuelta rápida para ${car.e.name}.`);
    }
    return notes;
  }
}

/** The whole race at once, for "simular" and for the headless bots. */
export function runRace(game: Game, paces?: (lap: number, laps: number) => Pace) {
  if (raceBlock(game)) return;
  const grid = qualifying(game, raceField(game));
  const race = new Broadcast(game, grid, { auto: true });
  while (!race.done) {
    if (paces) for (const car of race.cars) if (car.e.you) race.setPace(car.e.id, paces(race.lap, race.laps));
    race.step();
  }
  applyRace(game, grid, race.result(), race.notes());
}
