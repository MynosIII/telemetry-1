import { PIT_DRIVERS, teamOf, type PitDriver, type PitTeam, type PitTrack } from "./data";
import {
  ATTACK_DROP_GAP, ATTACK_FUEL, ATTACK_LAPS, ATTACK_PACE, ATTACK_PASS, ATTACK_WEAR, DIRTY_PACE, DIRTY_PASS, DIRTY_WEAR, DRY, FUEL_PACE, OVERTAKE_GAP, OVERTAKE_PACE, OVERTAKE_PASS, dirtyLevel, MODE_FUEL, MODE_PACE, MODE_WEAR, TYRES, carPace, driverTyreCare, fuelPerLap, gaussian, mulberry32,
  planIsLegal, rankPlans, tempPenalty, tempWear, tyreTempTarget, wearPenalty, wetPenalty,
  type Compound, type Lang, type Mode, type Stint, type TyreTruth
} from "./model";
import { indexAtFraction, type TrackGeometry } from "./track";
import { firstWetCorner, radarWeather, rainShape, wetAt, windAngle } from "./weather";
import type { VoiceLine } from "./voice";

export type RadioFrom = "driver" | "race" | "strategy" | "you" | "pit";
export type RadioMessage = { id: number; lap: number; from: RadioFrom; text: string; tone?: "warn" | "bad" | "good"; wear?: number[]; /** Recorded clip the driver says with this call. */ voice?: VoiceLine; /** Team radio after the flag or a crash: read out even when the race runs fast. */ keep?: boolean };

export type Weather = { rainLap: number | null; peak: number; hold: number; forecast: number };

export type RaceConfig = {
  track: PitTrack;
  geo: TrackGeometry;
  lang: Lang;
  grid: string[];
  player: string;
  truth: TyreTruth;
  plan: Stint[];
  fuel: number;
  weather: Weather;
  seed: number;
  casual: boolean;
  /** How well the other teams run their races. Defaults to "normal". */
  difficulty?: Difficulty;
  /** A field of its own instead of the 2026 grid (Escudería runs its races here). Ids in `grid` refer to these. */
  entrants?: { driver: PitDriver; team: PitTeam }[];
  /** Sprint races with no pit stops (karting, Fórmula 4): one set of tyres from start to finish. */
  noPits?: boolean;
};

export type Difficulty = "easy" | "normal" | "hard";
export const DIFFICULTIES: Difficulty[] = ["easy", "normal", "hard"];

/**
 * The rival pit walls. pick: how strongly they take the best plans (higher is better); offset: laps their
 * stops drift from the plan; sc: chance they use a cheap stop under the safety car; scShare: share of the
 * stint they need done to take it; free: chance of an extra stop for fresh tyres under the safety car;
 * cleanAir: they time the stop to rejoin in clean air; pace: seconds a lap given away by worse calls.
 */
/**
 * `rain`: chance per sector of making a weather tyre call once the numbers say it pays.
 * `gamble`: share of the grid that boxes for intermediates a lap before the rain arrives.
 * `margin`: how many pit stops of time a weather tyre change must save over the next laps before the wall calls it.
 */
const AI_LEVEL: Record<Difficulty, { pick: number; offset: number; sc: number; scShare: number; free: number; cleanAir: boolean; pace: number; rain: number; gamble: number; margin: number }> = {
  easy: { pick: 1, offset: 2, sc: 0.3, scShare: 0.75, free: 0, cleanAir: false, pace: 0.3, rain: 0.35, gamble: 0.05, margin: 1.6 },
  normal: { pick: 2, offset: 1.2, sc: 0.75, scShare: 0.5, free: 0.35, cleanAir: false, pace: 0, rain: 0.7, gamble: 0.15, margin: 1.2 },
  hard: { pick: 4, offset: 0.5, sc: 0.97, scShare: 0.4, free: 0.8, cleanAir: true, pace: -0.1, rain: 0.95, gamble: 0.3, margin: 1 }
};

/** Big race-control boards: safety car, rain, green flag. */
export type Banner = { id: number; kind: "sc" | "vsc" | "green" | "rain" | "wet" | "drying" | "chequered"; text: string };

export type Car = {
  driver: PitDriver;
  team: PitTeam;
  player: boolean;
  grid: number;
  dist: number;
  sectors: number[];
  sectorsDone: number;
  lapStart: number;
  lastLap: number | null;
  bestLap: number | null;
  laps: number[];
  lapNoise: number;
  compound: Compound;
  tyreAge: number;
  wear: number;
  temps: [number, number, number, number];
  engine: number;
  fuel: number;
  mode: Mode;
  careful: number | null;
  box: Compound | null;
  pitTimer: number;
  inPit: boolean;
  stops: number;
  stints: { compound: Compound; from: number; to: number | null }[];
  strikes: number;
  penalty: number;
  retired: string | null;
  finished: boolean;
  finishTime: number;
  plan: Stint[];
  planOffset: number;
  pace: number;
  /** Dirty air from the car ahead, 0 (clean) to 1 (under a second). */
  dirty: number;
  /** Seconds to the car ahead on the road, null when nobody is ahead. */
  gapAhead: number | null;
  /** Overtake mode: under a second behind the car ahead, from the second lap. */
  overtake: boolean;
  /** Lap-time factor off the line: reaction and getaway. */
  launch: number;
  /** Wear at the start of the current lap and how much the last full lap took. */
  lapWearStart: number;
  lastLapWear: number;
  punctured: boolean;
  /** "Intentá pasarlo": the car it is going for and the distance by which the move has to be done. */
  attack: { target: string; until: number } | null;
  flags: Set<string>;
};

export type Flag = "green" | "sc" | "vsc" | "chequered";

/** What the engineer can ask on the radio: the first six go to the driver, the rest to the strategists. */
export type Question = "tyres" | "balance" | "engine" | "weather" | "ahead" | "behind" | "life" | "pitExit" | "radar";
export const DRIVER_QUESTIONS: Question[] = ["tyres", "balance", "engine", "weather", "ahead", "behind"];
export const STRATEGY_QUESTIONS: Question[] = ["life", "pitExit", "radar"];

/** Where the car would rejoin after a stop this lap. */
export type PitExit = { position: number; ahead: Car | null; gapAhead: number | null; behind: Car | null; gapBehind: number | null; loss: number };

const L = (lang: Lang, es: string, en: string) => (lang === "en" ? en : es);
const NAMES: Record<Compound, [string, string]> = {
  SOFT: ["blandos", "softs"], MEDIUM: ["medios", "mediums"], HARD: ["duros", "hards"], INTERMEDIATE: ["intermedios", "inters"], WET: ["de lluvia", "full wets"]
};
export const compoundName = (lang: Lang, compound: Compound) => NAMES[compound][lang === "en" ? 1 : 0];

export class Race {
  cfg: RaceConfig;
  cars: Car[];
  order: Car[];
  time = 0;
  flag: Flag = "green";
  flagUntilLap = 0;
  /** The player's mode before the safety car switched the car to lift and coast. */
  private modeBeforeSc: Mode | null = null;
  scCount = 0;
  wet = 0;
  radio: RadioMessage[] = [];
  done = false;
  started = false;
  leaderLap = 0;
  problemCorners: number[];
  /** Speed, throttle and brake through the player's current and previous lap. */
  trace = { current: [] as number[], previous: [] as number[], throttle: [] as number[], brake: [] as number[] };
  /** Real seconds on the grid before the race starts, and when the lights go out. */
  startClock = 0;
  lightsOutAt = 5;
  /** Direction the weather comes from, radians in map space. */
  windAngle = 0;
  banner: Banner | null = null;
  /** Fastest lap of the race so far. */
  fastest: { time: number; car: Car } | null = null;
  private random: () => number;
  private ticks = 0;
  private nextId = 1;
  private lastTraceIndex = -1;

  constructor(cfg: RaceConfig) {
    this.cfg = cfg;
    this.random = mulberry32(cfg.seed);
    const ranked = rankPlans(cfg.track, cfg.truth, 6);
    const burn = fuelPerLap(cfg.track);
    this.cars = cfg.grid.map((id, index) => {
      const entrant = cfg.entrants?.find((x) => x.driver.id === id);
      const driver = entrant?.driver ?? PIT_DRIVERS.find((d) => d.id === id)!;
      const team = entrant?.team ?? teamOf(driver.team);
      const player = id === cfg.player;
      const pick = ranked[Math.min(ranked.length - 1, Math.floor(Math.pow(this.random(), this.ai.pick) * ranked.length))];
      const plan = player ? cfg.plan : cfg.noPits ? [{ compound: cfg.plan[0].compound, laps: cfg.track.laps }] : pick.plan;
      const fuel = player ? cfg.fuel : burn * cfg.track.laps + 0.6 + this.random() * 1.2;
      return {
        driver, team, player, grid: index + 1,
        dist: -index * 0.0035 - 0.004,
        sectors: [], sectorsDone: -1, lapStart: 0, lastLap: null, bestLap: null, laps: [], lapNoise: 0,
        compound: plan[0].compound, tyreAge: 0, wear: 0, temps: [78, 78, 78, 78], engine: 98,
        fuel, mode: "normal", careful: null, box: null, pitTimer: 0, inPit: false, stops: 0,
        stints: [{ compound: plan[0].compound, from: 0, to: null }],
        strikes: 0, penalty: 0, retired: null, finished: false, finishTime: 0,
        plan, planOffset: Math.round((gaussian(this.random) * this.ai.offset) / this.lapScale),
        pace: carPace(team.perf, driver.rating), dirty: 0, gapAhead: null, overtake: false, launch: 1.2, lapWearStart: 0, lastLapWear: 0, punctured: false, attack: null, flags: new Set()
      } satisfies Car;
    });
    this.order = [...this.cars];
    for (const car of this.cars) {
      const dice = this.dice(car, 0, 6);
      // Most starts are clean; now and then someone bogs down or gets a flyer.
      const reaction = gaussian(dice) * 0.025 + (dice() < 0.08 ? 0.07 : 0) - (car.driver.rating - 85) * 0.0012;
      car.launch = 1.2 + reaction;
    }
    this.lightsOutAt = 4.6 + this.random() * 1.6;
    this.windAngle = windAngle(cfg.seed);
    const corners = cfg.geo.corners.map((c) => c.number);
    const pickCorner = () => corners[Math.floor(this.random() * corners.length)] ?? 1;
    const first = pickCorner();
    let second = pickCorner();
    for (let i = 0; i < 5 && second === first; i++) second = pickCorner();
    this.problemCorners = [first, second];
    const player = this.player;
    this.say("you", L(cfg.lang, "Radio check.", "Radio check."));
    this.sayAs("radio_check", "driver", L(cfg.lang, "Fuerte y claro.", "Loud and clear."));
    this.say("strategy", L(cfg.lang,
      `Largamos P${player.grid} con ${compoundName(cfg.lang, player.compound)}. ${this.planText(player.plan)}.`,
      `Starting P${player.grid} on ${compoundName(cfg.lang, player.compound)}. ${this.planText(player.plan)}.`));
    if (cfg.weather.forecast >= 0.3) {
      this.say("strategy", L(cfg.lang,
        `El radar marca ${Math.round(cfg.weather.forecast * 100)}% de lluvia para la segunda mitad.`,
        `Radar shows a ${Math.round(cfg.weather.forecast * 100)}% chance of rain in the second half.`));
    }
  }

  get player() {
    return this.cars.find((car) => car.player)!;
  }

  get lang() {
    return this.cfg.lang;
  }

  /** Per-lap rates were tuned on the base distance: above 1 in a shorter race, below 1 in a longer one. */
  get ai() {
    return AI_LEVEL[this.cfg.difficulty ?? "normal"];
  }

  /** The rain radar as the pit walls see it on `lap`: right in shape, not always right in timing. */
  radarAt(lap: number) {
    return radarWeather(this.cfg.weather, this.cfg.seed, lap, this.lapScale);
  }

  /** Show a race-control board. */
  board(kind: Banner["kind"], text: string) {
    this.banner = { id: this.nextId++, kind, text };
  }

  get lapScale() {
    return this.cfg.track.lapScale ?? 1;
  }

  /** Red lights showing on the gantry (0–5), and whether they have gone out. */
  get lights() {
    return Math.max(0, Math.min(5, Math.floor(this.startClock - 0.4)));
  }

  get lightsOut() {
    return this.startClock >= this.lightsOutAt;
  }

  planText(plan: Stint[]) {
    const lang = this.lang;
    if (plan.length === 1) return L(lang, "Sin paradas", "No stops");
    let lap = 0;
    const stops = plan.slice(0, -1).map((stint, i) => {
      lap += stint.laps;
      return L(lang, `V${lap} a ${compoundName(lang, plan[i + 1].compound)}`, `L${lap} to ${compoundName(lang, plan[i + 1].compound)}`);
    });
    return L(lang, `Plan: ${stops.join(", ")}`, `Plan: ${stops.join(", ")}`);
  }

  say(from: RadioFrom, text: string, tone?: RadioMessage["tone"], wear?: number[], voice?: VoiceLine) {
    this.radio.push({ id: this.nextId++, lap: Math.max(1, Math.min(this.cfg.track.laps, this.leaderLap + 1)), from, text, tone, wear, voice });
    if (this.radio.length > 80) this.radio.splice(0, this.radio.length - 80);
  }

  /** Team radio that is never skipped by the sound, for the exchange after the flag or a crash. */
  private teamRadio(from: RadioFrom, text: string, voice?: VoiceLine, tone?: RadioMessage["tone"]) {
    this.say(from, text, tone, undefined, voice);
    this.radio[this.radio.length - 1].keep = true;
  }

  /** The exchange on the in-lap: the result from the pit wall, the driver's reaction, then the cool-down lap. */
  private radioAtFlag(car: Car, pos: number) {
    const lang = this.lang;
    const gained = car.grid - pos;
    this.teamRadio("you", pos === 1
      ? L(lang, "¡P1! ¡Ganamos! ¡Qué carrera!", "P1! We won! What a race!")
      : pos <= 3
        ? L(lang, `¡P${pos}! ¡Podio! Enorme trabajo.`, `P${pos}! Podium! Massive job.`)
        : pos <= 10
          ? L(lang, `Terminamos P${pos}. Son puntos.`, `We finish P${pos}. That's points.`)
          : L(lang, `P${pos}. Hoy no alcanzó.`, `P${pos}. Not enough today.`), undefined, pos <= 3 ? "good" : undefined);
    if (pos === 1) {
      this.teamRadio("driver", L(lang, "¡Ganamos! ¡Ganamos! ¡Gracias, equipo!", "We won! We won! Thank you, guys!"), "win", "good");
      this.teamRadio("driver", L(lang, "¡Sí, sí, sí! ¡Qué auto! ¡Esta es para todos en la fábrica!", "Yes, yes, yes! What a car! This one's for everyone at the factory!"), "win_2", "good");
    } else if (pos <= 3) {
      this.teamRadio("driver", L(lang, `¡P${pos}! ¡Podio! ¡Gracias, equipo!`, `P${pos}! Podium! Thank you, guys!`), "podium", "good");
      this.teamRadio("driver", L(lang, "¡Lo dejamos todo! Qué buena estrategia, gracias a todos.", "We left everything out there! Great strategy, thanks everyone."), "podium_2", "good");
    } else if (gained >= 5) {
      this.teamRadio("driver", L(lang, `¡Qué remontada! ¡Desde P${car.grid}! ¡Increíble!`, `What a comeback! From P${car.grid}! Incredible!`), "gain_big", "good");
    } else if (gained <= -5) {
      this.teamRadio("driver", L(lang, "Una carrera para olvidar. Lo vemos juntos después.", "One to forget. We'll go through it together later."), "lost_big");
    } else if (pos <= 10) {
      this.teamRadio("driver", L(lang, "Buenos puntos hoy. Le sacamos todo al auto.", "Good points today. We got everything out of the car."), "finish_points");
    } else {
      this.teamRadio("driver", L(lang, "Difícil hoy... no teníamos ritmo. Gracias igual, muchachos.", "Tough one... we didn't have the pace. Thanks anyway, guys."), "finish_low");
    }
    this.teamRadio("you", L(lang, "Vuelta de enfriamiento, cuidá el auto.", "Cool-down lap, look after the car."));
    this.teamRadio("driver", L(lang, "Copiado. Vuelta de enfriamiento, cuido el auto.", "Copy. Cool-down lap, looking after the car."), "cooldown");
  }

  /** A line the driver also says out loud with one of the recorded clips. */
  sayAs(voice: VoiceLine, from: RadioFrom, text: string, tone?: RadioMessage["tone"]) {
    this.say(from, text, tone, undefined, voice);
  }

  /** Engineer's orders to the player's driver. */
  command(kind: Mode | "box" | "cancel" | "careful" | "attack", arg?: Compound | number) {
    const car = this.player;
    if (car.retired || car.finished) return;
    const lang = this.lang;
    if (kind === "attack") {
      this.startAttack(car);
      return;
    }
    if (kind === "box") {
      if (this.cfg.noPits) return;
      car.box = (arg as Compound) ?? car.box ?? "MEDIUM";
      const late = !car.inPit && car.dist - Math.floor(car.dist) > 0.93;
      this.say("you", L(lang, `Box, box. ${cap(compoundName(lang, car.box))}.`, `Box, box. ${cap(compoundName(lang, car.box))}.`));
      this.sayAs(late ? "late_box" : "copy_box", "driver", late
        ? L(lang, "¡Ya pasé la entrada! Entro la próxima.", "Already past the entry! Boxing next lap.")
        : L(lang, "Copiado, entro.", "Copy, boxing."), late ? "warn" : undefined);
      if (late) car.flags.add("late-box");
      return;
    }
    if (kind === "cancel") {
      if (!car.box) return;
      car.box = null;
      this.say("you", L(lang, "Quedate afuera, quedate afuera.", "Stay out, stay out."));
      this.sayAs("stay_out", "driver", L(lang, "Ok, sigo.", "Ok, staying out."));
      return;
    }
    if (kind === "careful") {
      car.careful = arg as number;
      this.say("you", L(lang, `No cortes la curva ${arg}.`, `Don't cut turn ${arg}.`));
      this.sayAs("careful", "driver", L(lang, `Entendido, cuidado en la ${arg}.`, `Understood, careful in ${arg}.`));
      return;
    }
    if (car.mode === kind) return;
    if (car.attack) this.endAttack(car, null);
    car.mode = kind;
    const text: Record<Mode, [string, string, string, string]> = {
      push: ["Push, push. Dale todo.", "Push now, push.", "Copiado, a fondo.", "Copy, flat out."],
      normal: ["Volvé al ritmo de carrera.", "Back to race pace.", "Ok, ritmo.", "Ok, standard."],
      conserve: ["Bajá el ritmo, cuidá las gomas.", "Slow down, look after the tyres.", "Entendido, cuido.", "Understood, saving them."],
      lac: ["Lift and coast antes de cada frenada.", "Lift and coast into every braking zone.", "Lift and coast, copiado.", "Lift and coast, copy."]
    };
    const [yes, yen, des, den] = text[kind];
    this.say("you", L(lang, yes, yen));
    this.sayAs(kind, "driver", L(lang, des, den));
  }

  /** Can the player go for the car ahead right now? Null when yes, otherwise why not. */
  attackBlock(car: Car = this.player): "far" | "none" | "neutral" | "pit" | null {
    if (this.flag === "sc" || this.flag === "vsc" || !this.lightsOut || car.dist < 1) return "neutral";
    if (car.inPit) return "pit";
    const index = this.order.indexOf(car);
    const ahead = this.order[index - 1];
    if (!ahead || ahead.retired || ahead.finished) return "none";
    if (car.gapAhead === null || car.gapAhead >= OVERTAKE_GAP) return "far";
    return null;
  }

  private startAttack(car: Car) {
    const lang = this.lang;
    const index = this.order.indexOf(car);
    const ahead = this.order[index - 1];
    this.say("you", ahead ? L(lang, `Intentá pasar a ${ahead.driver.code}. Todo lo que tengas.`, `Go for ${ahead.driver.code}. Everything you've got.`) : L(lang, "Intentá pasarlo.", "Go for the move."));
    const block = this.attackBlock(car);
    if (block === "far") {
      this.sayAs("attack_far", "driver", L(lang, `Está muy lejos, a ${(car.gapAhead ?? 0).toFixed(1)} s. Primero tengo que llegar a menos de un segundo.`, `He's too far, ${(car.gapAhead ?? 0).toFixed(1)} s. I need to get within a second first.`), "warn");
      return;
    }
    if (block === "none") { this.sayAs("nobody_ahead", "driver", L(lang, "No hay nadie adelante.", "There's nobody ahead.")); return; }
    if (block === "neutral") { this.say("driver", L(lang, "No se puede pasar ahora.", "Can't overtake right now.")); return; }
    if (block === "pit") { this.sayAs("in_pit", "driver", L(lang, "Estoy en boxes.", "I'm in the pit lane.")); return; }
    if (car.attack?.target === ahead.driver.id) return;
    car.attack = { target: ahead.driver.id, until: car.dist + ATTACK_LAPS };
    this.sayAs("attack_go", "driver", L(lang, `Copiado, voy por ${ahead.driver.code}. Esto quema nafta.`, `Copy, going for ${ahead.driver.code}. This will burn fuel.`));
  }

  /** The attack is over: `how` says if the move was made, given up, or (null) replaced by another call. */
  private endAttack(car: Car, how: "done" | "lost" | "timeout" | "neutral" | null) {
    car.attack = null;
    if (!car.player || !how) return;
    const lang = this.lang;
    if (how === "done") this.sayAs("attack_done", "driver", L(lang, "Listo. Vuelvo al ritmo que tenía.", "Done. Back to the pace I had."));
    else if (how === "lost") this.sayAs("attack_lost", "driver", L(lang, "Se me escapó, perdí la estela. Dejo de atacar.", "He's got away, I lost the tow. Backing off."), "warn");
    else if (how === "timeout") this.sayAs("attack_timeout", "driver", L(lang, "No hay forma de pasarlo, cuido la nafta.", "No way past, saving fuel now."), "warn");
    else this.say("driver", L(lang, "Neutralizada, dejo de atacar.", "Neutralised, backing off."));
  }

  /** Seconds a stop costs now (the pit lane is slower than the field only under green). */
  stopLoss() {
    const loss = this.cfg.track.pitLoss + 2.4;
    return this.flag === "sc" ? loss / 1.6 : this.flag === "vsc" ? loss / 1.3 : loss;
  }

  /** Where the player would come out if the car boxed on this lap. */
  pitExit(car: Car = this.player): PitExit {
    const loss = this.stopLoss();
    const lap = this.lapTimeOf(car);
    // Everyone else on the road, by how far ahead of us they are in seconds; after the stop we drop back by `loss`.
    const others = this.order
      .filter((other) => other !== car && !other.retired && !other.finished)
      .map((other) => ({ other, gap: (other.dist - car.dist) * lap + (other.inPit ? -other.pitTimer : 0) }))
      .map(({ other, gap }) => ({ other, after: gap + loss }))
      .sort((a, b) => a.after - b.after);
    const front = others.filter((entry) => entry.after > 0);
    const back = others.filter((entry) => entry.after <= 0);
    const ahead = front[0] ?? null;
    const behind = back[back.length - 1] ?? null;
    return {
      position: this.order.filter((other) => other.finished).length + front.length + 1,
      ahead: ahead?.other ?? null,
      gapAhead: ahead ? ahead.after : null,
      behind: behind?.other ?? null,
      gapBehind: behind ? -behind.after : null,
      loss
    };
  }

  /** The engineer asks; the driver or the strategists answer from what the car and the race are doing. */
  ask(question: Question) {
    const car = this.player;
    if (car.retired || car.finished) return;
    const lang = this.lang;
    const t = (es: string, en: string) => L(lang, es, en);
    const askText: Record<Question, [string, string]> = {
      tyres: ["¿Cómo están las gomas?", "How are the tyres?"],
      balance: ["¿Cómo se siente el auto?", "How does the car feel?"],
      engine: ["¿Cómo va el motor?", "How's the engine?"],
      weather: ["¿Cómo ves el clima?", "How's the weather looking?"],
      ahead: ["¿Podés pasarlo?", "Can you pass him?"],
      behind: ["¿Cómo viene el de atrás?", "How's the car behind?"],
      life: ["¿Cuánto les queda a las gomas?", "How long will the tyres last?"],
      pitExit: ["¿Dónde salimos si paramos ahora?", "Where do we come out if we box now?"],
      radar: ["¿Qué muestra el radar?", "What's the radar showing?"]
    };
    this.say("you", t(...askText[question]));
    const { lo, hi } = TYRES[car.compound];
    const temps = car.temps;
    const avg = (temps[0] + temps[1] + temps[2] + temps[3]) / 4;
    const wetTyre = car.compound === "INTERMEDIATE" || car.compound === "WET";
    const index = this.order.indexOf(car);
    const ahead = this.order[index - 1];
    const behind = this.order[index + 1];
    const lapNow = Math.floor(car.dist);
    const pick = (options: string[]) => options[(lapNow + options.length) % options.length];

    if (car.inPit && question !== "radar" && question !== "life") {
      this.sayAs("in_pit", "driver", t("Estoy en boxes, preguntame afuera.", "I'm in the pit lane, ask me when I'm out."));
      return;
    }

    switch (question) {
      case "tyres": {
        // The driver feels grip, not percentages.
        const w = car.wear;
        const tyreVoice: VoiceLine = w < 0.25 ? "tyres_good" : w < 0.5 ? "tyres_ok" : w < 0.7 ? "tyres_dropping" : w < 0.86 ? "tyres_worn" : "tyres_gone";
        let feel = w < 0.25 ? pick([t("Están bien, mucho agarre todavía.", "They're good, plenty of grip."), t("Bien, las gomas responden.", "Fine, the tyres feel strong.")])
          : w < 0.5 ? t("Bien, empieza a notarse algo de degradación.", "Okay, starting to feel some degradation.")
            : w < 0.7 ? t("Están cayendo. Pierdo tracción en las salidas.", "They're going off. Losing traction on exit.")
              : w < 0.86 ? t("Muy gastadas. Patino en cada curva.", "Very worn. Sliding in every corner.")
                : t("¡No queda nada! Así no llego.", "Nothing left! I won't make it like this.");
        if (avg > hi + 3) feel += " " + (temps[0] + temps[1] > temps[2] + temps[3] ? t("Las delanteras están muy calientes.", "The fronts are too hot.") : t("Las traseras se recalientan.", "The rears are overheating."));
        else if (avg < lo - 4) feel += " " + t("Están frías, no entran en temperatura.", "They're cold, not switching on.");
        if (car.dirty > 0.5 && ahead) feel += " " + t(`Atrás de ${ahead.driver.code} se calientan más.`, `Behind ${ahead.driver.code} they heat up more.`);
        this.sayAs(tyreVoice, "driver", feel, w >= 0.7 ? "warn" : undefined);
        return;
      }
      case "balance": {
        const front = (temps[0] + temps[1]) / 2;
        const rear = (temps[2] + temps[3]) / 2;
        const parts: string[] = [];
        if (this.wet > 0.3 && !wetTyre) parts.push(t("¡No hay agarre, es una pista de patinaje!", "No grip, it's like ice out here!"));
        else if (this.wet > 0.05 && !wetTyre) parts.push(t("Hay agua en algunos sectores, cuesta encontrar agarre.", "Water in places, hard to find grip."));
        else if (wetTyre && this.wet < 0.2) parts.push(t("La pista se seca y estas gomas se están destruyendo.", "The track is drying and these tyres are getting destroyed."));
        if (front > rear + 6) parts.push(t("Subvira en las curvas lentas.", "Understeer in the slow corners."));
        else if (rear > front + 6) parts.push(t("Sobrevira a la salida, la cola se mueve.", "Oversteer on exit, the rear is moving."));
        if (car.dirty > 0.5 && ahead) parts.push(t(`Pegado a ${ahead.driver.code} pierdo carga en las curvas rápidas.`, `Close to ${ahead.driver.code} I lose downforce in the fast corners.`));
        else if (car.dirty === 0) parts.push(t("En aire limpio el auto va bien.", "In clean air the car feels good."));
        if (car.fuel < 10) parts.push(t("Liviano, el auto está más vivo.", "Light now, the car is more alive."));
        if (!parts.length) parts.push(t("El balance está bien, sin quejas.", "Balance is good, no complaints."));
        const balanceVoice: VoiceLine = this.wet > 0.3 && !wetTyre ? "balance_ice" : front > rear + 6 ? "balance_under" : rear > front + 6 ? "balance_over" : "balance_ok";
        this.sayAs(balanceVoice, "driver", parts.join(" "));
        return;
      }
      case "engine": {
        const e = car.engine;
        const text = e > 124 ? t("¡Pierde potencia y huele a quemado! Hay que enfriarlo ya.", "It's losing power and I can smell burning! We need to cool it now.")
          : e > 119 ? t("Lo siento caliente, perdemos algo en las rectas.", "It feels hot, losing a bit on the straights.")
            : t("El motor está perfecto.", "Engine feels perfect.");
        const engineVoice: VoiceLine = e > 124 ? "engine_burn" : e > 119 ? "engine_hot" : "engine_ok";
        const margin = this.fuelMargin(car);
        const fuel = margin < -0.15 ? t(` El tablero dice que no nos alcanza la nafta: ${Math.abs(margin).toFixed(1)} vueltas cortos.`, ` The dash says we're short on fuel: ${Math.abs(margin).toFixed(1)} laps.`)
          : margin > 0.8 ? t(" Tengo nafta de sobra para atacar.", " I've got fuel to spare to attack.") : "";
        this.sayAs(engineVoice, "driver", text + fuel, e > 124 || margin < -0.15 ? "bad" : e > 119 ? "warn" : undefined);
        return;
      }
      case "weather": {
        const { rainLap } = this.cfg.weather;
        const lap = this.firstRunning()?.dist ?? 0;
        let text: string;
        const stopped = rainLap !== null && lap > rainLap + rainShape(this.cfg.weather, this.lapScale).ramp;
        const weatherVoice: VoiceLine = this.wet > 0.6 ? "weather_heavy" : this.wet > 0.3 ? "weather_rain" : this.wet > 0.05 ? (stopped ? "weather_stopped" : "weather_drops")
          : rainLap !== null && rainLap - lap < 3 / this.lapScale && rainLap > lap ? "weather_dark" : this.cfg.weather.forecast >= 0.2 ? "weather_clouds" : "weather_dry";
        if (this.wet > 0.6) text = t("Llueve fuerte, casi no veo nada con el spray.", "Raining hard, I can barely see in the spray.");
        else if (this.wet > 0.3) text = t("Llueve parejo, la pista está mojada en todos lados.", "Steady rain, the track is wet everywhere.");
        else if (this.wet > 0.05) text = rainLap !== null && lap > rainLap + rainShape(this.cfg.weather, this.lapScale).ramp
          ? t("Paró de llover, se va formando la línea seca.", "It's stopped, a dry line is coming.")
          : t(`Caen unas gotas, sobre todo en la curva ${this.firstWetCorner()}.`, `A few drops, mostly at turn ${this.firstWetCorner()}.`);
        else if (rainLap !== null && rainLap - lap < 3 / this.lapScale && rainLap > lap) text = t("Se puso muy oscuro de un lado del circuito.", "It's gone really dark on one side of the circuit.");
        else if (this.cfg.weather.forecast >= 0.2) text = t("Hay nubes, pero por ahora seco.", "Some clouds, but dry for now.");
        else text = t("Seco, ni una nube.", "Dry, not a cloud.");
        this.sayAs(weatherVoice, "driver", text);
        return;
      }
      case "ahead": {
        if (!ahead || ahead.retired) { this.sayAs("nobody_ahead", "driver", t("No hay nadie adelante, voy solo.", "Nobody ahead, I'm on my own.")); return; }
        const gap = car.gapAhead ?? 99;
        const delta = this.cleanLap(ahead) - this.cleanLap(car);
        const need = this.cfg.track.overtake + DIRTY_PASS - OVERTAKE_PASS;
        let text: string;
        const aheadVoice: VoiceLine = gap > 4 ? "ahead_far" : delta < 0.1 ? "ahead_cant" : delta < need ? "ahead_need" : car.overtake ? "ahead_om" : "ahead_yes";
        if (gap > 4) text = t(`${ahead.driver.code} está lejos, a ${gap.toFixed(1)} s.`, `${ahead.driver.code} is a long way up the road, ${gap.toFixed(1)} s.`);
        else if (delta < 0.1) text = t(`${ahead.driver.code} va igual o más rápido. No lo voy a pasar.`, `${ahead.driver.code} is as quick or quicker. I can't get him.`);
        else if (delta < need) text = t(`Soy más rápido pero no alcanza: en las curvas pierdo el aire. Necesito más diferencia de gomas.`, `I'm quicker but not enough: I lose the air in the corners. I need a bigger tyre offset.`);
        else text = car.overtake
          ? t(`Con el overtake lo tengo, dame una vuelta.`, `With overtake mode I've got him, give me a lap.`)
          : t(`Soy más rápido. Si me pongo a menos de un segundo, con el overtake lo paso.`, `I'm quicker. Get me under a second and overtake mode will do it.`);
        if (ahead.tyreAge > car.tyreAge + 6 && ahead.compound === car.compound) text += " " + t("Tiene gomas mucho más viejas.", "His tyres are much older.");
        this.sayAs(aheadVoice, "driver", text);
        return;
      }
      case "behind": {
        if (!behind || behind.retired || behind.inPit) { this.sayAs("behind_none", "driver", t("No tengo a nadie cerca atrás.", "Nobody close behind.")); return; }
        const gap = behind.gapAhead ?? 99;
        const faster = this.cleanLap(behind) < this.cleanLap(car) - 0.2;
        const behindVoice: VoiceLine = gap > 3 ? "behind_calm" : gap < OVERTAKE_GAP ? (faster ? "behind_threat" : "behind_hold") : faster ? "behind_closing" : "behind_same";
        const text = gap > 3 ? t(`${behind.driver.code} a ${gap.toFixed(1)} s, sin presión.`, `${behind.driver.code} ${gap.toFixed(1)} s back, no pressure.`)
          : gap < OVERTAKE_GAP ? (faster ? t(`¡${behind.driver.code} está encima con el overtake y es más rápido!`, `${behind.driver.code} is right on me with overtake mode and he's quicker!`) : t(`${behind.driver.code} pegado, pero lo aguanto.`, `${behind.driver.code} is close, but I can hold him.`))
            : faster ? t(`${behind.driver.code} se acerca, viene más rápido.`, `${behind.driver.code} is closing, he's quicker.`) : t(`${behind.driver.code} cerca, mismo ritmo.`, `${behind.driver.code} close, same pace.`);
        this.sayAs(behindVoice, "driver", text, gap < OVERTAKE_GAP && faster ? "warn" : undefined);
        return;
      }
      case "life": {
        // From the lap times the strategists read the wear with some error.
        const rate = TYRES[car.compound].wear * this.cfg.track.abrasion * this.cfg.truth[car.compound] * driverTyreCare(car.driver.rating);
        const noise = 1 + (this.dice(car, lapNow, 7)() - 0.5) * 0.2;
        const left = Math.max(0, Math.floor(((0.75 - car.wear) / rate) * noise));
        const toGo = this.cfg.track.laps - lapNow;
        const text = left >= toGo ? t(`Llegan al final con este ritmo (quedan ${toGo} vueltas).`, `They'll make the end at this pace (${toGo} laps to go).`)
          : left <= 0 ? t("Ya están pasadas. Cada vuelta afuera nos cuesta mucho.", "They're past it. Every lap out costs us a lot.")
            : t(`Unas ${left} vueltas antes de que caigan, según los tiempos.`, `About ${left} laps before they drop off, from the lap times.`);
        this.say("strategy", text, left <= 1 && left < toGo ? "warn" : undefined);
        return;
      }
      case "pitExit": {
        const exit = this.pitExit();
        let text = t(`Saldríamos P${exit.position}`, `We'd come out P${exit.position}`);
        if (exit.ahead && exit.gapAhead !== null) {
          text += exit.gapAhead < 1.5
            ? t(`, ${exit.gapAhead.toFixed(1)} s detrás de ${exit.ahead.driver.code}: aire sucio.`, `, ${exit.gapAhead.toFixed(1)} s behind ${exit.ahead.driver.code}: dirty air.`)
            : exit.gapAhead < 4
              ? t(`, ${exit.gapAhead.toFixed(1)} s detrás de ${exit.ahead.driver.code}, todavía en su estela.`, `, ${exit.gapAhead.toFixed(1)} s behind ${exit.ahead.driver.code}, still in his wake.`)
              : t(`, con ${exit.gapAhead.toFixed(1)} s de aire limpio hasta ${exit.ahead.driver.code}.`, `, with ${exit.gapAhead.toFixed(1)} s of clean air to ${exit.ahead.driver.code}.`);
        } else text += t(", con la pista libre adelante.", ", with a clear track ahead.");
        if (exit.behind && exit.gapBehind !== null && exit.gapBehind < 1.5) text += " " + t(`${exit.behind.driver.code} sale pegado atrás.`, `${exit.behind.driver.code} would be right behind.`);
        if (this.flag === "sc" || this.flag === "vsc") text += " " + t("Bajo neutralización la parada cuesta menos.", "Under neutralisation the stop is cheaper.");
        this.say("strategy", text);
        return;
      }
      case "radar": {
        const lap = this.firstRunning()?.dist ?? 0;
        const seen = this.radarAt(lap);
        const { rainLap, forecast } = seen;
        const { ramp, hold } = rainShape(seen, this.lapScale);
        let text: string;
        if (rainLap === null) text = forecast >= 0.2 ? t("Hay celdas cerca, pero se mueven de costado. No deberían pasar por el circuito.", "There are cells nearby, but they're moving across. They shouldn't hit the circuit.") : t("Radar limpio, nada en camino.", "Radar is clear, nothing coming.");
        else if (lap < rainLap) {
          const eta = Math.max(1, Math.round(rainLap - lap));
          const strength = seen.peak > 0.65 ? t("fuerte", "heavy") : seen.peak > 0.45 ? t("moderada", "moderate") : t("débil", "light");
          text = t(`Lluvia ${strength} en ~${eta} ${eta === 1 ? "vuelta" : "vueltas"}, entra por la curva ${this.firstWetCorner()}. Dura unas ${Math.round(ramp + hold)} vueltas.`, `${strength.charAt(0).toUpperCase() + strength.slice(1)} rain in ~${eta} ${eta === 1 ? "lap" : "laps"}, arriving at turn ${this.firstWetCorner()}. Lasts about ${Math.round(ramp + hold)} laps.`);
        } else if (lap < rainLap + ramp + hold) {
          const left = Math.max(1, Math.round(rainLap + ramp + hold - lap));
          text = t(`Sigue lloviendo unas ${left} ${left === 1 ? "vuelta" : "vueltas"} más; después se va.`, `Rain for about ${left} more ${left === 1 ? "lap" : "laps"}, then it moves away.`);
        } else text = this.wet > 0.2 ? t("La lluvia ya pasó. La pista se va secando.", "The rain has passed. The track is drying.") : t("Ya no hay lluvia en el radar.", "No more rain on the radar.");
        this.say("strategy", text);
        return;
      }
    }
  }

  fuelMargin(car: Car) {
    const remaining = this.cfg.track.laps - car.dist;
    return car.fuel / fuelPerLap(this.cfg.track) - remaining;
  }

  lapTimeOf(car: Car) {
    const track = this.cfg.track;
    const avgTemp = (car.temps[0] + car.temps[1] + car.temps[2] + car.temps[3]) / 4;
    let time = track.baseLap - 2.1 + car.pace + TYRES[car.compound].pace + wetPenalty(car.compound, this.wet)
      + wearPenalty(car.wear) + tempPenalty(avgTemp, car.compound) + car.fuel * FUEL_PACE + MODE_PACE[car.mode]
      + car.lapNoise - Math.min(1, this.leaderLap * 0.012 * this.lapScale);
    if (car.careful !== null) time += 0.08;
    if (!car.player) time += this.ai.pace;
    time += car.dirty * DIRTY_PACE - (car.overtake ? OVERTAKE_PACE : 0);
    if (car.attack) time -= ATTACK_PACE;
    if (car.engine > 124) time += 0.5;
    if (car.punctured) time += 25;
    if (car.fuel <= 0) time += 60;
    return time;
  }

  /** Lap time with the air around the car taken out: the pace it has to attack or defend with. */
  cleanLap(car: Car) {
    return this.lapTimeOf(car) - car.dirty * DIRTY_PACE + (car.overtake ? OVERTAKE_PACE : 0) + (car.attack ? ATTACK_PACE : 0);
  }

  step(realDt: number, speed: number) {
    if (this.done) return;
    if (!this.lightsOut) {
      // Formation done, the field sits on the grid while the lights come on one by one.
      // The grid always plays in real time, so the start can be watched.
      if (speed > 0) this.startClock += Math.min(realDt, 0.1);
      if (this.lightsOut) this.say("race", L(this.lang, "Se apagan las luces. ¡Largada!", "Lights out. Away we go!"));
      return;
    }
    this.started = true;
    const track = this.cfg.track;
    // About ten and a half real seconds a lap at ×1, whatever the distance.
    const scale = track.baseLap / 10.5;
    let remaining = Math.min(realDt, 0.1) * scale * speed;
    while (remaining > 0) {
      const dt = Math.min(remaining, 0.4);
      remaining -= dt;
      this.tick(dt);
      if (this.done) break;
    }
    this.recordTrace();
  }

  private tick(dt: number) {
    const track = this.cfg.track;
    this.time += dt;
    this.ticks += 1;
    this.updateWeather();
    const burn = fuelPerLap(track);
    const neutral = this.flag === "sc" || this.flag === "vsc";

    for (const car of this.order) {
      if (car.retired || car.finished) continue;
      if (car.inPit) {
        // The pit lane has its own speed limit: while the field crawls behind the safety car,
        // the stop costs about half of what it does under green.
        car.pitTimer -= dt * (this.flag === "sc" ? 1.6 : this.flag === "vsc" ? 1.3 : 1);
        if (car.pitTimer <= 0) this.leavePit(car);
        continue;
      }
      let lapTime = this.lapTimeOf(car);
      // Behind the safety car the field closes up to the car in front; under the VSC everyone runs a delta
      // that is slower for the leader than for the rest, so gaps shrink a little.
      if (this.flag === "vsc") lapTime = Math.max(lapTime, track.baseLap * (car === this.firstRunning() ? 1.3 : 1.22));
      if (this.flag === "sc") lapTime = Math.max(lapTime, track.baseLap * (car === this.firstRunning() ? 1.45 : 1.12));
      if (car.dist < 0.12) lapTime *= car.launch;
      const frac = dt / lapTime;
      car.dist += frac;

      const mode = neutral ? "conserve" : car.mode;
      const wearRate = TYRES[car.compound].wear * track.abrasion * this.cfg.truth[car.compound] * MODE_WEAR[mode]
        * tempWear((car.temps[0] + car.temps[1] + car.temps[2] + car.temps[3]) / 4, car.compound)
        * driverTyreCare(car.driver.rating) * (1 + car.dirty * DIRTY_WEAR) * (neutral ? 0.3 : 1) * (car.attack ? ATTACK_WEAR : 1)
        * (car.compound !== "INTERMEDIATE" && car.compound !== "WET" ? 1 - this.wet * 0.4 : this.wet < 0.25 ? 2.4 : 1);
      car.wear += wearRate * frac;
      car.fuel = Math.max(0, car.fuel - burn * MODE_FUEL[car.mode] * (car.attack ? ATTACK_FUEL : 1) * (neutral ? 0.45 : 1) * frac);

      const target = tyreTempTarget(car.compound, car.mode, track, car.wear, this.wet, car.dirty) - (this.flag === "sc" ? 22 : this.flag === "vsc" ? 10 : 0);
      const k = Math.min(1, frac / 0.35);
      for (let i = 0; i < 4; i++) car.temps[i] += (target + (track.load[i] - 1) * 60 - car.temps[i]) * k;
      const engineTarget = 104 + (track.trackTemp - 30) * 0.4 + (car.attack ? 6 : 0) + (car.mode === "push" ? 9 : car.mode === "lac" ? -7 : car.mode === "conserve" ? -3 : 0) + car.dirty * 5 - (neutral ? 12 : 0);
      car.engine += (engineTarget - car.engine) * Math.min(1, frac / 0.6);

      // Sector and lap lines (counted once, even if traffic pushes the car back a little).
      const reached = Math.floor(car.dist * 3);
      while (car.sectorsDone < reached && !car.finished && !car.retired) {
        car.sectorsDone += 1;
        const s = car.sectorsDone;
        car.sectors[s] = this.time - ((car.dist * 3 - s) / 3) * lapTime;
        if (s === 0) car.lapStart = car.sectors[0];
        else if (s % 3 === 0) this.completeLap(car, s / 3);
        else if (!car.player && !car.inPit && !car.retired && s >= 3 && !this.cfg.noPits) this.aiWeather(car, s);
      }
    }
    this.resolveTraffic(dt);
    this.leaderLap = Math.max(0, Math.floor(this.firstRunning()?.dist ?? 0));
    if (this.flag !== "green" && this.flag !== "chequered" && this.leaderLap >= this.flagUntilLap) this.endNeutral();
    if (this.cars.every((car) => car.finished || car.retired)) this.finish();
  }

  firstWetCorner() {
    return firstWetCorner(this.cfg.geo, this.windAngle);
  }

  firstRunning() {
    return this.order.find((car) => !car.retired);
  }

  private completeLap(car: Car, lapNumber: number) {
    const track = this.cfg.track;
    const lang = this.lang;
    const time = car.sectors[lapNumber * 3] - car.lapStart;
    car.lapStart = car.sectors[lapNumber * 3];
    if (lapNumber >= 1) {
      car.lastLap = time;
      car.laps.push(time);
      if (this.flag === "green" && (!car.bestLap || time < car.bestLap)) {
        const personal = car.bestLap !== null;
        car.bestLap = time;
        if (lapNumber >= 2 && (!this.fastest || time < this.fastest.time)) {
          this.fastest = { time, car };
          if (car.player) this.say("strategy", L(lang, `Vuelta más rápida de la carrera: ${lapClock(time)}.`, `Fastest lap of the race: ${lapClock(time)}.`), "good");
        } else if (car.player && personal && lapNumber >= 3 && !car.flags.has(`pb-${car.stops}`)) {
          car.flags.add(`pb-${car.stops}`);
          this.say("strategy", L(lang, `Mejor vuelta personal, ${lapClock(time)}. Buen ritmo.`, `Personal best, ${lapClock(time)}. Good pace.`));
        }
      }
    }
    car.tyreAge += 1;
    const dice = this.dice(car, lapNumber, 1);
    car.lapNoise = gaussian(dice) * 0.15 * (1 + (90 - car.driver.rating) * 0.02);
    if (car.tyreAge > 1) car.lastLapWear = car.wear - car.lapWearStart;
    car.lapWearStart = car.wear;

    if (this.flag === "chequered" || lapNumber >= track.laps) {
      if (this.flag !== "chequered") {
        this.flag = "chequered";
        this.say("race", L(lang, "Bandera a cuadros.", "Chequered flag."));
        this.board("chequered", L(lang, "BANDERA A CUADROS", "CHEQUERED FLAG"));
      }
      car.finished = true;
      car.finishTime = this.time;
      car.dist = lapNumber;
      // Dry race rule: two different dry compounds, unless the car ran inters or wets.
      if (!this.cfg.noPits && !planIsLegal(car.stints.map((stint) => ({ compound: stint.compound, laps: 1 })))) {
        car.retired = disqualified(lang);
        this.say("race", L(lang, `${car.driver.code} descalificado: no usó dos compuestos de seco.`, `${car.driver.code} disqualified: did not use two dry compounds.`), car.player ? "bad" : undefined);
        return;
      }
      // Running order, so a lapped car crossing the line right behind the winner is not "P2".
      const pos = this.order.filter((other) => !other.retired).indexOf(car) + 1;
      if (pos === 1) this.say("race", L(lang, `Gana ${car.driver.name}.`, `${car.driver.name} wins.`));
      if (car.player) this.radioAtFlag(car, pos);
      return;
    }

    // Pit entry.
    if (car.box && !car.flags.has("late-box")) {
      this.enterPit(car);
    }
    car.flags.delete("late-box");

    if (car.punctured && !car.inPit && this.cfg.noPits) {
      this.retire(car, L(lang, "Pinchazo", "Puncture"));
      return;
    }
    if (car.punctured && !car.inPit) {
      car.box = car.box ?? (this.wet > 0.3 ? "INTERMEDIATE" : "HARD");
      this.enterPit(car);
    }

    // Track limits.
    if (!car.inPit && this.flag === "green") {
      const active = this.problemCorners[lapNumber > track.laps / 2 ? 1 : 0];
      const base = { push: 0.16, normal: 0.05, conserve: 0.02, lac: 0.01 }[car.mode] * (car.player ? 1 : 0.6) * this.lapScale;
      const careful = car.careful === active ? 0.15 : 1;
      if (dice() < base * careful * (1 + (88 - car.driver.rating) * 0.03)) {
        car.strikes += 1;
        const code = car.driver.code;
        if (car.strikes <= 2) { if (car.player) this.say("race", L(lang, `${code}: límites de pista en la curva ${active}. Advertencia ${car.strikes}.`, `${code}: track limits at turn ${active}. Warning ${car.strikes}.`), "warn"); }
        else if (car.strikes === 3) this.say("race", L(lang, `${code}: bandera blanca y negra por límites de pista (curva ${active}).`, `${code}: black and white flag for track limits (turn ${active}).`), car.player ? "bad" : undefined);
        else {
          car.penalty += 5;
          this.say("race", L(lang, `${code}: 5 segundos de penalización por límites de pista.`, `${code}: 5 second time penalty for track limits.`), car.player ? "bad" : undefined);
        }
        if (car.player) car.flags.add(`corner-${active}`);
        if (!car.player && car.strikes >= 2) car.careful = active;
      }
    }

    // Incidents.
    if (!car.inPit && this.flag === "green" && lapNumber >= 1) {
      const slickInWet = car.compound !== "INTERMEDIATE" && car.compound !== "WET" && this.wet > 0.4;
      let risk = 0.0022 * track.incidents * (car.mode === "push" ? 1.6 : 1) * (1 + this.wet * 3) * (slickInWet ? 4 : 1) * (this.scCount ? 0.5 : 1);
      if (car.player) {
        // A small share of bad luck is always there; the rest is how the risk is managed:
        // pushing, slicks on a wet track or tyres past the cliff multiply it.
        const exposure = 0.3 + (car.mode === "push" ? 1.8 : 0) + (car.attack ? 1.2 : 0) + (slickInWet ? 4 : 0) + (car.wear > 0.9 ? 2 : 0);
        risk = 0.0022 * track.incidents * exposure * (1 + this.wet * 3) * (this.cfg.casual ? 0.6 : 1);
      }
      risk *= this.lapScale;
      if (car.engine > 124) risk += (car.engine - 124) * 0.01;
      if (dice() < risk) this.retire(car, car.engine > 124 && dice() < 0.5 ? L(lang, "Motor", "Engine") : L(lang, "Accidente", "Crash"));
    }
    if (car.wear > 1 && !car.punctured && dice() < 0.3) {
      car.punctured = true;
      this.say(car.player ? "driver" : "race", car.player ? L(lang, "¡Pinchazo! ¡Pinchazo! Entro.", "Puncture! Puncture! Boxing.") : L(lang, `${car.driver.code} con un pinchazo.`, `${car.driver.code} has a puncture.`), car.player ? "bad" : undefined, undefined, car.player ? "puncture" : undefined);
    }
    if (car.fuel <= 0 && !car.retired) this.retire(car, L(lang, "Sin nafta", "Out of fuel"));

    if (car.player) this.playerLapRadio(car, lapNumber);
    else if (!this.cfg.noPits) this.aiDecide(car, lapNumber);
  }

  private enterPit(car: Car) {
    const track = this.cfg.track;
    const lang = this.lang;
    const dice = this.dice(car, Math.floor(car.dist), 2);
    const stopTime = 2.2 + Math.abs(gaussian(dice)) * 0.3 + (dice() < 0.05 ? (car.player ? 0.6 + dice() : 2 + dice() * 4) : 0);
    car.inPit = true;
    car.attack = null;
    car.pitTimer = track.pitLoss + stopTime;
    car.flags.add(`stop-${stopTime.toFixed(1)}`);
    if (car.player) {
      const wear = track.load.map((load) => Math.round(Math.min(1.2, car.wear * load) * 100));
      this.say("pit", L(lang, `Desgaste al entrar (${car.tyreAge} vueltas de ${compoundName(lang, car.compound)})`, `Wear at entry (${car.tyreAge} laps on ${compoundName(lang, car.compound)})`), undefined, wear);
      this.say("pit", L(lang, `Detenido ${stopTime.toFixed(1)} s`, `Stationary ${stopTime.toFixed(1)} s`), stopTime > 4 ? "bad" : undefined);
    } else {
      const player = this.player;
      const gapPos = Math.abs(this.order.indexOf(car) - this.order.indexOf(player));
      const justBehind = this.order.indexOf(car) === this.order.indexOf(player) + 1 && (car.gapAhead ?? 99) < 3;
      if (justBehind && !player.retired && !player.box && this.flag === "green" && this.wet < 0.3) {
        this.say("strategy", L(lang, `${car.driver.code} paró detrás nuestro, pone ${compoundName(lang, car.box!)}. Ojo con el undercut.`, `${car.driver.code} has pitted behind us for ${compoundName(lang, car.box!)}. Watch the undercut.`), "warn");
      } else if (gapPos <= 3 && !player.retired) this.say("strategy", L(lang, `${car.driver.code} entra a boxes, pone ${compoundName(lang, car.box!)}.`, `${car.driver.code} pits for ${compoundName(lang, car.box!)}.`));
    }
  }

  private leavePit(car: Car) {
    car.inPit = false;
    car.compound = car.box ?? car.compound;
    car.box = null;
    car.wear = 0;
    car.tyreAge = 0;
    car.temps = [72, 72, 72, 72];
    car.punctured = false;
    car.stops += 1;
    const lap = Math.floor(car.dist);
    const last = car.stints[car.stints.length - 1];
    last.to = lap;
    car.stints.push({ compound: car.compound, from: lap, to: null });
    for (const key of [...car.flags]) if (key.startsWith("stop-") || key.startsWith("wear-") || key.startsWith("temp-")) car.flags.delete(key);
    if (car.player && !car.retired) {
      const lang = this.lang;
      this.order = [...this.cars].sort(byRunningOrder);
      const position = this.order.filter((other) => !other.retired).indexOf(car) + 1;
      const ahead = this.order[this.order.indexOf(car) - 1];
      const gap = ahead && !ahead.retired ? (ahead.dist - car.dist) * this.lapTimeOf(car) : null;
      this.say("strategy", gap !== null && gap < 6
        ? L(lang, `Salimos P${position}, ${gap.toFixed(1)} s detrás de ${ahead.driver.code}. Calentá las gomas.`, `Out in P${position}, ${gap.toFixed(1)} s behind ${ahead.driver.code}. Get heat in the tyres.`)
        : L(lang, `Salimos P${position}. Calentá las gomas.`, `Out in P${position}. Get heat in the tyres.`));
    }
  }

  private retire(car: Car, reason: string) {
    car.retired = reason;
    car.inPit = false;
    const lang = this.lang;
    if (car.player && reason === L(lang, "Accidente", "Crash")) {
      this.teamRadio("you", L(lang, "¿Estás bien? Hablame.", "Are you okay? Talk to me."), undefined, "bad");
      this.teamRadio("driver", L(lang, "Estoy bien, estoy bien... Perdón, muchachos. Se me fue.", "I'm okay, I'm okay... Sorry, guys. I lost it."), "crash_ok", "bad");
    } else if (car.player && reason === L(lang, "Motor", "Engine")) {
      this.teamRadio("driver", L(lang, "¡No, no, no! ¡Perdí el motor! Se terminó.", "No, no, no! I've lost the engine! It's over."), "engine_out", "bad");
    } else {
      this.say(car.player ? "driver" : "race", car.player ? L(lang, "Se terminó. Lo siento, equipo.", "It's over. Sorry, guys.") : L(lang, `${car.driver.name} abandona (${reason.toLowerCase()}).`, `${car.driver.name} retires (${reason.toLowerCase()}).`), car.player ? "bad" : undefined, undefined, car.player ? "out" : undefined);
    }
    if (reason === L(lang, "Accidente", "Crash") && this.flag === "green" && this.scCount < 2 && Math.floor(car.dist) < this.cfg.track.laps - 1) {
      this.scCount += 1;
      const sc = this.dice(null, this.leaderLap, 3)() < 0.55;
      this.flag = sc ? "sc" : "vsc";
      this.flagUntilLap = this.leaderLap + (sc ? (this.dice(null, this.leaderLap, 8)() < 0.5 ? 3 : 4) : 2);
      if (sc) this.liftAndCoastBehindSc();
      this.say("race", sc ? L(lang, "SAFETY CAR desplegado.", "SAFETY CAR deployed.") : L(lang, "SAFETY CAR VIRTUAL desplegado.", "VIRTUAL SAFETY CAR deployed."), "warn");
      this.board(sc ? "sc" : "vsc", sc ? "SAFETY CAR" : L(lang, "SAFETY CAR VIRTUAL", "VIRTUAL SAFETY CAR"));
    }
  }

  /** Behind the safety car every car saves fuel; the player's call comes back at the restart. */
  private liftAndCoastBehindSc() {
    if (this.player.attack) this.endAttack(this.player, "neutral");
    for (const car of this.cars) if (!car.player && !car.retired && !car.finished) car.mode = "lac";
    const player = this.player;
    if (player.retired || player.finished || player.mode === "lac") return;
    this.modeBeforeSc = player.mode;
    player.mode = "lac";
    this.sayAs("sc_lac", "driver", L(this.lang, "Safety car. Paso a lift and coast.", "Safety car. Switching to lift and coast."));
  }

  private endNeutral() {
    const lang = this.lang;
    const player = this.player;
    if (this.flag === "sc" && this.modeBeforeSc && player.mode === "lac" && !player.retired && !player.finished) {
      player.mode = this.modeBeforeSc;
      this.sayAs("restart", "driver", L(lang, "Relanzamiento. Vuelvo al modo de antes.", "Restart. Back to the previous mode."));
    }
    this.modeBeforeSc = null;
    this.say("race", this.flag === "sc" ? L(lang, "El safety car entra. Bandera verde.", "Safety car in. Green flag.") : L(lang, "VSC terminado. Bandera verde.", "VSC ending. Green flag."));
    this.board("green", L(lang, "PISTA LIBRE", "TRACK CLEAR"));
    this.flag = "green";
  }

  private updateWeather() {
    const { rainLap } = this.cfg.weather;
    const lap = (this.firstRunning()?.dist ?? 0);
    if (rainLap === null) return;
    const before = this.wet;
    this.wet = wetAt(this.cfg.weather, lap, this.lapScale);
    const { ramp } = rainShape(this.cfg.weather, this.lapScale);
    const lang = this.lang;
    if (before === 0 && this.wet > 0) {
      this.sayAs("rain_start", "driver", L(lang, `Empieza a llover en la curva ${this.firstWetCorner()}.`, `It's starting to rain at turn ${this.firstWetCorner()}.`), "warn");
      this.say("race", L(lang, `Lluvia en la curva ${this.firstWetCorner()}.`, `Rain at turn ${this.firstWetCorner()}.`));
      this.board("rain", L(lang, `LLUVIA · CURVA ${this.firstWetCorner()}`, `RAIN · TURN ${this.firstWetCorner()}`));
    }
    if (before < 0.3 && this.wet >= 0.3) {
      this.say("race", L(lang, "Pista declarada mojada.", "Track declared wet."));
      this.board("wet", L(lang, "PISTA MOJADA", "TRACK DECLARED WET"));
    }
    if (before > 0.2 && this.wet <= 0.2 && lap > rainLap + ramp) {
      this.sayAs("drying", "driver", L(lang, "Se está secando, ya hay una línea seca.", "It's drying, there's a dry line now."));
      this.board("drying", L(lang, "PISTA SECÁNDOSE", "TRACK DRYING"));
    }
    const seen = this.radarAt(lap).rainLap!;
    if (this.wet === 0 && seen - lap <= 3 && seen - lap > 2 && !this.radio.some((m) => m.text.includes("~3"))) {
      this.say("strategy", L(lang, "Lluvia en ~3 vueltas según el radar.", "Rain in ~3 laps on the radar."));
    }
  }

  private resolveTraffic(dt: number) {
    const sorted = [...this.cars].sort(byRunningOrder);
    const neutral = this.flag === "sc" || this.flag === "vsc";
    const track = this.cfg.track;
    let ahead: Car | null = null;
    const clean = (car: Car) => this.cleanLap(car);
    for (const car of sorted) {
      if (car.retired) continue;
      if (car.inPit || car.finished) { car.dirty = 0; car.overtake = false; car.gapAhead = null; continue; }
      if (!ahead) { ahead = car; car.dirty = 0; car.overtake = false; car.gapAhead = null; continue; }
      const myLap = this.lapTimeOf(car);
      const gapSeconds = (ahead.dist - car.dist) * myLap;
      car.gapAhead = gapSeconds;
      car.dirty = neutral || car.dist < 0.3 ? 0 : dirtyLevel(gapSeconds);
      const overtake = !neutral && this.flag !== "chequered" && car.dist >= 1 && gapSeconds < OVERTAKE_GAP;
      if (car.player && overtake && !car.overtake && !car.flags.has(`om-${ahead.driver.id}`)) {
        car.flags.add(`om-${ahead.driver.id}`);
        this.sayAs("overtake_on", "driver", L(this.lang, `Overtake disponible sobre ${ahead.driver.code}.`, `Overtake mode on ${ahead.driver.code}.`));
      }
      car.overtake = overtake;
      if (car.attack) {
        const target = this.cars.find((other) => other.driver.id === car.attack!.target);
        if (neutral) this.endAttack(car, "neutral");
        else if (!target || target.retired || target.inPit || target.dist < car.dist) this.endAttack(car, "done");
        else if (target !== ahead || gapSeconds > ATTACK_DROP_GAP) this.endAttack(car, "lost");
        else if (car.dist > car.attack.until) this.endAttack(car, "timeout");
      }
      const minGap = (this.flag === "sc" ? 0.45 : 0.25) / myLap;
      if (car.dist > ahead.dist - minGap) {
        // Pace on clean air against what the move needs: the wake in the corners makes it harder,
        // overtake mode on the straight makes it easier.
        const delta = clean(ahead) - clean(car);
        const need = track.overtake + DIRTY_PASS - (car.overtake ? OVERTAKE_PASS : 0) - (car.attack?.target === ahead.driver.id ? ATTACK_PASS : 0);
        const chance = neutral || this.flag === "chequered" ? 0 : Math.max(0, Math.min(0.35, (delta - need) * 0.1 + (car.mode === "push" ? 0.04 : 0) + (car.attack ? 0.05 : 0))) * dt;
        if (this.dice(car, this.ticks, 4)() < chance) {
          car.dist = Math.max(car.dist, ahead.dist + 0.0008);
          if (car.player) this.sayAs("passed", "driver", L(this.lang, `¡Adentro! Pasé a ${ahead.driver.code}.`, `Got him! Passed ${ahead.driver.code}.`), "good");
          if (car.attack?.target === ahead.driver.id) this.endAttack(car, "done");
          if (ahead.player) this.sayAs("got_passed", "driver", L(this.lang, `Me pasó ${car.driver.code}.`, `${car.driver.code} got past.`), "warn");
        } else {
          car.dist = ahead.dist - minGap;
        }
      }
      ahead = car;
    }
    this.order = [...this.cars].sort(byRunningOrder);
  }

  private playerLapRadio(car: Car, lap: number) {
    const lang = this.lang;
    const { hi, lo } = TYRES[car.compound];
    const avg = (car.temps[0] + car.temps[1] + car.temps[2] + car.temps[3]) / 4;
    if (car.wear > 0.62 && !car.flags.has("wear-1")) {
      car.flags.add("wear-1");
      this.sayAs("wear_1", "driver", L(lang, "Las gomas empiezan a caer.", "Tyres are starting to go off."), "warn");
    } else if (car.wear > 0.84 && !car.flags.has("wear-2")) {
      car.flags.add("wear-2");
      this.sayAs("wear_2", "driver", L(lang, "¡No me queda goma! ¿Cuándo paramos?", "I've got no tyres left! When are we boxing?"), "bad");
    }
    if (avg > hi + 3 && !car.flags.has("temp-hot")) {
      car.flags.add("temp-hot");
      const front = car.temps[0] + car.temps[1] > car.temps[2] + car.temps[3];
      this.sayAs(front ? "front_hot" : "rear_hot", "driver", front ? L(lang, "Las delanteras se recalientan.", "Fronts are overheating.") : L(lang, "Las traseras se recalientan, patina.", "Rears are overheating, it's sliding."), "warn");
    } else if (avg < hi) car.flags.delete("temp-hot");
    if (avg < lo - 6 && this.flag === "green" && car.tyreAge >= 2 && !car.flags.has("temp-cold")) {
      car.flags.add("temp-cold");
      this.sayAs("cold", "driver", L(lang, "No logro calentar las gomas.", "I can't get temperature in the tyres."), "warn");
    } else if (avg > lo) car.flags.delete("temp-cold");
    if (car.engine > 121 && !car.flags.has("engine")) {
      car.flags.add("engine");
      this.say("strategy", L(lang, `Motor a ${Math.round(car.engine)} °C. Hay que enfriarlo.`, `Engine at ${Math.round(car.engine)} °C. We need to cool it.`), "warn");
    } else if (car.engine < 116) car.flags.delete("engine");
    const margin = this.fuelMargin(car);
    if (lap >= 2 && margin < -0.15 && !car.flags.has("fuel")) {
      car.flags.add("fuel");
      this.say("strategy", L(lang, `Estamos ${Math.abs(margin).toFixed(1)} vueltas cortos de nafta.`, `We're ${Math.abs(margin).toFixed(1)} laps short on fuel.`), "bad");
    } else if (margin > 0.2) car.flags.delete("fuel");

    const toGo = this.cfg.track.laps - lap;
    if (!this.cfg.noPits && !car.box && (toGo === 3 || toGo === 2) && !planIsLegal(car.stints.map((stint) => ({ compound: stint.compound, laps: 1 })))) {
      this.say("strategy", L(lang, "Todavía no usamos dos compuestos de seco. Si no paramos, nos descalifican.", "We still haven't used two dry compounds. If we don't stop, we're disqualified."), "bad");
    }

    // Pre-planned window (Casual leans on this).
    let planned = 0;
    const stintIndex = car.stops;
    for (let i = 0; i <= stintIndex && i < car.plan.length - 1; i++) planned += car.plan[i].laps;
    const nextStint = car.plan[stintIndex + 1];
    const neutral = this.flag === "sc" || this.flag === "vsc";
    const tyreLife = nextStint ? this.lapsLeftInStint(car, lap) * TYRES[nextStint.compound].wear * this.cfg.track.abrasion * this.cfg.truth[nextStint.compound] : 9;
    if (neutral && nextStint && !car.box && this.wet < 0.3 && planned - lap >= 1 && planned - lap <= 6 / this.lapScale && tyreLife < 0.85 && !car.flags.has(`sc-call-${this.scCount}`)) {
      car.flags.add(`sc-call-${this.scCount}`);
      this.say("strategy", L(lang, `${this.flag === "sc" ? "Safety car" : "VSC"}: parar ahora cuesta la mitad. Los ${compoundName(lang, nextStint.compound)} llegan al final de la tanda.`, `${this.flag === "sc" ? "Safety car" : "VSC"}: a stop now costs half. The ${compoundName(lang, nextStint.compound)} will last the stint.`));
    } else if (nextStint && planned - lap === 1 && !car.box && this.wet < 0.3) {
      this.say("strategy", L(lang, `Ventana abierta: box en esta vuelta por ${compoundName(lang, nextStint.compound)}.`, `Window open: box this lap for ${compoundName(lang, nextStint.compound)}.`));
    }
    if (this.wet > 0.3 && car.compound !== "INTERMEDIATE" && car.compound !== "WET" && !car.flags.has("rain-call")) {
      car.flags.add("rain-call");
      this.sayAs("need_inters", "driver", L(lang, "¡No hay agarre! Necesito intermedios.", "No grip at all! I need inters."), "bad");
    }

    // Race-distance calls.
    if (toGo === 5 && this.cfg.track.laps >= 10) this.say("strategy", L(lang, "Quedan cinco vueltas.", "Five laps to go."));
    if (toGo === 1) this.say("strategy", L(lang, "Última vuelta. Traelo a casa.", "Last lap. Bring it home."));
    if (lap >= 2 && margin > 1.2 && toGo > 3 && toGo < this.cfg.track.laps / 2 && !car.flags.has("fuel-spare")) {
      car.flags.add("fuel-spare");
      this.say("strategy", L(lang, `Tenemos ${margin.toFixed(1)} vueltas de nafta de sobra. Podés atacar.`, `We have ${margin.toFixed(1)} laps of fuel in hand. You can attack.`), "good");
    }
    if (car.engine < 116 && car.flags.has("engine-hot-told")) {
      car.flags.delete("engine-hot-told");
      this.say("strategy", L(lang, "El motor ya está en temperatura normal.", "Engine temperature is back to normal."), "good");
    }
    if (car.flags.has("engine")) car.flags.add("engine-hot-told");
    if (car.tyreAge === 2 && avg >= lo && avg <= hi && !car.inPit && this.flag === "green") {
      this.sayAs("tyres_warm", "driver", pickLine(lap, [
        L(lang, "Gomas en temperatura, ya tengo agarre.", "Tyres are in the window, grip's there now."),
        L(lang, "Las gomas ya entraron, vamos.", "Tyres are switched on, let's go.")
      ]));
    }

    // Gaps every few laps, the way a race engineer keeps the driver up to date.
    const index = this.order.indexOf(car);
    const ahead = this.order[index - 1];
    const every = Math.max(3, Math.round(4 / this.lapScale));
    if (this.flag === "green" && !car.inPit && lap >= 2 && toGo > 1 && lap % every === 0) {
      const position = this.order.filter((other) => !other.retired).indexOf(car) + 1;
      const behindCar = this.order[index + 1];
      const parts: string[] = [L(lang, `P${position}.`, `P${position}.`)];
      if (ahead && !ahead.retired && car.gapAhead !== null) parts.push(L(lang, `${ahead.driver.code} adelante a ${car.gapAhead.toFixed(1)}.`, `${ahead.driver.code} ahead, ${car.gapAhead.toFixed(1)}.`));
      if (behindCar && !behindCar.retired && !behindCar.inPit && behindCar.gapAhead !== null && behindCar.gapAhead < 8) parts.push(L(lang, `${behindCar.driver.code} atrás a ${behindCar.gapAhead.toFixed(1)}.`, `${behindCar.driver.code} behind, ${behindCar.gapAhead.toFixed(1)}.`));
      if (car.lastLap && ahead?.lastLap && !ahead.retired) {
        const delta = car.lastLap - ahead.lastLap;
        if (Math.abs(delta) >= 0.15) parts.push(delta < 0 ? L(lang, `Le descontamos ${(-delta).toFixed(1)} en la última.`, `We took ${(-delta).toFixed(1)} out of him last lap.`) : L(lang, `Nos sacó ${delta.toFixed(1)} en la última.`, `He was ${delta.toFixed(1)} quicker last lap.`));
      }
      this.say("strategy", parts.join(" "));
    }
    // Stuck in the wake for a few laps.
    if (ahead && car.dirty > 0.8 && !car.attack && this.flag === "green") {
      const key = `stuck-${ahead.driver.id}`;
      const laps = Number([...car.flags].find((flag) => flag.startsWith(key + ":"))?.split(":")[1] ?? 0) + 1;
      for (const flag of [...car.flags]) if (flag.startsWith(key + ":")) car.flags.delete(flag);
      car.flags.add(`${key}:${laps}`);
      if (laps === 3) this.sayAs("stuck", "driver", L(lang, `Estoy atascado atrás de ${ahead.driver.code}, las gomas sufren en su aire.`, `I'm stuck behind ${ahead.driver.code}, the tyres are suffering in his air.`), "warn");
    }

    // Who is close.
    const behind = this.order[index + 1];
    if (behind && !behind.retired && !behind.inPit && this.flag === "green") {
      const gap = (car.dist - behind.dist) * this.lapTimeOf(behind);
      const faster = this.lapTimeOf(behind) < this.lapTimeOf(car) - 0.2;
      if (gap < 1 && faster && !car.flags.has(`threat-${behind.driver.id}`)) {
        car.flags.add(`threat-${behind.driver.id}`);
        this.sayAs("faster_behind", "driver", L(lang, `${behind.driver.code} viene más rápido.`, `${behind.driver.code} is faster behind.`));
      }
    }
  }

  /**
   * Weather calls, checked at every sector line so a pit wall can bring the car in on the lap the rain
   * arrives. Each wall reads the same radar the player sees (with its errors) and weighs the lap time of
   * every tyre over the next laps against the cost of a stop: inters as soon as they are quicker, full
   * wets only when it rains hard enough and long enough to pay for them, slicks again once the line dries.
   * Some gamble on intermediates a lap early when the radar shows a real shower coming.
   */
  private aiWeather(car: Car, sector: number) {
    if (car.box) return false;
    const weather = this.cfg.weather;
    if (weather.rainLap === null) return false;
    const lap = sector / 3;
    const remaining = this.cfg.track.laps - lap;
    const rainTyre = car.compound === "INTERMEDIATE" || car.compound === "WET";
    if (remaining < 1) return rainTyre;
    const ai = this.ai;
    const seen = this.radarAt(lap);
    // What the track will be like over the next laps: what it is now, then what the radar says.
    const now = wetAt(seen, lap, this.lapScale);
    const wetIn = (k: number) => Math.max(0, Math.min(1, wetAt(seen, lap + k, this.lapScale) + (this.wet - now) * Math.max(0, 1 - k)));
    const horizon = Math.min(remaining, 8 / this.lapScale);
    const lapCost = (compound: Compound, wet: number) => TYRES[compound].pace + wetPenalty(compound, wet);
    const stintCost = (compound: Compound) => {
      let total = 0;
      for (let k = 0.5; k < horizon; k++) total += lapCost(compound, wetIn(k));
      return total;
    };
    const slick: Compound = remaining < 10 / this.lapScale ? "SOFT" : "MEDIUM";
    const stay = stintCost(car.compound);
    let best: Compound | null = null;
    let bestCost = stay - this.cfg.track.pitLoss * ai.margin;
    for (const option of ["INTERMEDIATE", "WET", slick] as Compound[]) {
      if (option === car.compound || (!rainTyre && option !== "INTERMEDIATE" && option !== "WET")) continue;
      // Only switch once the new tyre is already the quicker one on the lap out of the pits.
      if (lapCost(option, wetIn(1)) >= lapCost(car.compound, wetIn(1))) continue;
      const cost = stintCost(option);
      if (cost < bestCost) { best = option; bestCost = cost; }
    }
    if (best && this.dice(car, sector, 6)() < ai.rain) {
      car.box = best;
      return true;
    }
    if (!rainTyre) {
      // A lap before the shower: the gamblers come in now (one draw per car and race).
      const eta = (seen.rainLap ?? lap) - lap;
      const gambler = this.dice(car, 0, 7)() < ai.gamble;
      if (gambler && seen.peak > 0.45 && eta > 0 && eta <= 1.1 && remaining > 3 / this.lapScale) {
        car.box = "INTERMEDIATE";
        return true;
      }
      return false;
    }
    // Still on rain tyres and nothing to change yet: no dry-weather plan applies.
    return true;
  }

  private aiDecide(car: Car, lap: number) {
    const track = this.cfg.track;
    const remaining = track.laps - lap;
    const dice = this.dice(car, lap, 5);
    // Planned stop.
    let planned = 0;
    for (let i = 0; i <= car.stops && i < car.plan.length - 1; i++) planned += car.plan[i].laps;
    const next = car.plan[car.stops + 1];
    const dryCompound = car.compound !== "INTERMEDIATE" && car.compound !== "WET";
    if (this.aiWeather(car, lap * 3)) { /* weather call */ }
    else if (dryCompound) {
      const ai = this.ai;
      const neutral = this.flag === "sc" || this.flag === "vsc";
      const due = planned + car.planOffset;
      const stintStart = car.stints[car.stints.length - 1].from;
      const stintShare = (lap - stintStart) / Math.max(1, due - stintStart);
      if (next && ai.cleanAir && !neutral && lap >= due - 3 && lap < due - 1 && remaining > 3) {
        // The best pit walls move the stop a lap or two to rejoin in clean air.
        const exit = this.pitExit(car);
        if (exit.gapAhead === null || exit.gapAhead > 2.5) car.box = next.compound;
      }
      if (car.box) { /* already called */ }
      else if (next && lap >= due - 1 && remaining > 1) car.box = next.compound;
      else if (next && neutral && remaining > 3 && (stintShare >= ai.scShare || due - lap <= 6 / this.lapScale) && dice() < ai.sc) {
        // Cheap stop under the safety car: take it if some compound lasts to the end of the next stint.
        const lapsAfter = this.lapsLeftInStint(car, lap);
        const lasts = (compound: Compound) => lapsAfter * TYRES[compound].wear * track.abrasion * this.cfg.truth[compound] < 0.85;
        const choice = [next.compound, "MEDIUM", "HARD"].find((c) => lasts(c as Compound)) as Compound | undefined;
        if (choice) car.box = choice;
      } else if (!next && neutral && remaining > 3 && car.wear > 0.35 && dice() < ai.free) {
        // No stop left in the plan: fresh tyres for the restart if it costs no places (or the risk is worth it).
        const fresh = (["SOFT", "MEDIUM", "HARD"] as Compound[]).find((c) => remaining * TYRES[c].wear * track.abrasion * this.cfg.truth[c] < 0.8);
        const exit = this.pitExit(car);
        const now = this.order.filter((other) => !other.retired).indexOf(car) + 1;
        if (fresh && exit.position <= now + (ai.cleanAir ? 0 : 1)) car.box = fresh;
      }
      // Box before the tyre goes past the end: what's left has to cover another lap at the last lap's rate.
      else if ((car.wear > 0.86 || car.wear + car.lastLapWear * 1.4 > 0.96) && remaining > 2) car.box = remaining < 8 / this.lapScale ? "SOFT" : remaining < 14 / this.lapScale ? "MEDIUM" : "HARD";
      else if (remaining <= 2 && !planIsLegal(car.stints.map((s) => ({ compound: s.compound, laps: 1 })))) car.box = next && next.compound !== car.compound ? next.compound : DRY.find((c) => c !== car.compound)!;
    }
    if (car.box && car.box === car.compound && dryCompound && car.stints.length === 1 && remaining > 2) {
      car.box = DRY.find((c) => c !== car.compound)!;
    }
    // Pace.
    if (this.flag === "sc") { car.mode = "lac"; return; }
    const avg = (car.temps[0] + car.temps[1] + car.temps[2] + car.temps[3]) / 4;
    const index = this.order.indexOf(car);
    const ahead = this.order[index - 1];
    const close = ahead && !ahead.inPit && (ahead.dist - car.dist) * this.lapTimeOf(car) < 1.2;
    if (this.fuelMargin(car) < 0.15) car.mode = "lac";
    else if (car.engine > 121 || avg > TYRES[car.compound].hi + 4) car.mode = "conserve";
    else if (car.wear > 0.86) car.mode = "conserve";
    else if (remaining <= 2 && car.wear < 0.8) car.mode = "push";
    else if (close && car.wear < 0.5 && dice() < 0.5) car.mode = "push";
    else car.mode = "normal";
  }

  /**
   * Dice for one car on one lap (or tick): the same seed always gives the same draws, so the
   * engineer's calls change what their own car does without reshuffling everyone else's race.
   */
  private dice(car: Car | null, step: number, purpose: number) {
    let h = Math.imul(this.cfg.seed ^ 0x2545f491, 0x9e3779b1);
    h = Math.imul(h ^ ((car?.grid ?? 0) + 1), 0x85ebca6b);
    h = Math.imul(h ^ (step + 1), 0xc2b2ae35);
    h = Math.imul(h ^ purpose, 0x27d4eb2f);
    return mulberry32(h ^ (h >>> 15));
  }

  /** Laps from `lap` to the end of the stint that would follow a stop now: to the next planned stop, or the flag. */
  private lapsLeftInStint(car: Car, lap: number) {
    let planned = 0;
    for (let i = 0; i <= car.stops + 1 && i < car.plan.length - 1; i++) planned += car.plan[i].laps;
    const end = car.plan.length > car.stops + 2 ? planned : this.cfg.track.laps;
    return end - lap;
  }

  private finish() {
    this.done = true;
  }

  /** Results with penalties applied. */
  results() {
    const finishers = this.order.filter((car) => !car.retired);
    const scored = finishers.map((car) => {
      const lapsDown = this.cfg.track.laps - Math.floor(car.dist);
      return { car, lapsDown, time: car.finishTime + car.penalty };
    });
    scored.sort((a, b) => a.lapsDown - b.lapsDown || a.time - b.time);
    const leaderTime = scored[0]?.time ?? this.time;
    const retired = this.order.filter((car) => car.retired).sort((a, b) => b.dist - a.dist);
    return [
      ...scored.map(({ car, lapsDown, time }) => ({ car, lapsDown, gap: time - leaderTime, retired: null as string | null })),
      ...retired.map((car) => ({ car, lapsDown: this.cfg.track.laps - Math.floor(car.dist), gap: 0, retired: car.retired }))
    ];
  }

  /** Gap to the leader and to the car ahead at the last timing line both crossed. */
  gaps(car: Car) {
    const leader = this.order[0];
    const index = this.order.indexOf(car);
    const ahead = this.order[index - 1];
    const k = car.sectors.length - 1;
    const lapsDown = Math.floor((leader.sectors.length - car.sectors.length) / 3);
    const gapAt = (other: Car | undefined) => (other && k >= 0 && other.sectors[k] !== undefined && car.sectors[k] !== undefined ? car.sectors[k] - other.sectors[k] : null);
    return { leader: car === leader ? null : gapAt(leader), interval: ahead ? gapAt(ahead) : null, lapsDown: Math.max(0, lapsDown) };
  }

  private recordTrace() {
    const car = this.player;
    if (!car || car.retired) return;
    const geo = this.cfg.geo;
    const frac = car.dist - Math.floor(car.dist);
    if (car.dist < 0) return;
    const index = car.inPit ? 0 : indexAtFraction(geo, frac);
    if (index < this.lastTraceIndex - geo.speed.length / 2) {
      this.trace.previous = this.trace.current;
      this.trace.current = [];
      this.trace.throttle = [];
      this.trace.brake = [];
    }
    if (car.inPit) { this.lastTraceIndex = -1; return; }
    const lapTime = this.lapTimeOf(car);
    const factor = Math.max(0.45, Math.min(1.04, (this.cfg.track.baseLap - 2) / lapTime));
    const neutral = this.flag === "sc" ? 0.62 : this.flag === "vsc" ? 0.7 : 1;
    const start = this.lastTraceIndex < 0 || index < this.lastTraceIndex ? index : this.lastTraceIndex + 1;
    for (let i = start; i <= index; i++) {
      const coast = car.mode === "lac" && geo.coast[i];
      const base = geo.speed[i] * factor * neutral * (car.mode === "push" ? 1.01 : 1) * (car.attack ? 1.012 : 1);
      this.trace.current[i] = coast ? base * 0.95 : base;
      this.trace.throttle[i] = coast ? 0 : geo.phase[i] === 1 ? 100 : geo.phase[i] === 0 ? 45 + (i % 7) * 4 : 0;
      this.trace.brake[i] = !coast && geo.phase[i] === -1 ? 100 : 0;
    }
    this.lastTraceIndex = index;
  }
}

export function disqualified(lang: Lang) {
  return L(lang, "Descalificado", "Disqualified");
}

function byRunningOrder(a: Car, b: Car) {
  if (!!a.retired !== !!b.retired) return a.retired ? 1 : -1;
  return b.dist - a.dist || a.finishTime - b.finishTime;
}

function lapClock(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return m ? `${m}:${s.toFixed(3).padStart(6, "0")}` : s.toFixed(3);
}

function pickLine(seed: number, lines: string[]) {
  return lines[Math.abs(seed) % lines.length];
}

function cap(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
