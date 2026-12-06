import { PIT_DRIVERS, teamOf, type PitDriver, type PitTeam, type PitTrack } from "./data";
import {
  DRY, FUEL_PACE, MODE_FUEL, MODE_PACE, MODE_WEAR, TYRES, carPace, driverTyreCare, fuelPerLap, gaussian, mulberry32,
  planIsLegal, rankPlans, tempPenalty, tempWear, tyreTempTarget, wearPenalty, wetPenalty,
  type Compound, type Lang, type Mode, type Stint, type TyreTruth
} from "./model";
import { indexAtFraction, type TrackGeometry } from "./track";

export type RadioFrom = "driver" | "race" | "strategy" | "you" | "pit";
export type RadioMessage = { id: number; lap: number; from: RadioFrom; text: string; tone?: "warn" | "bad" | "good"; wear?: number[] };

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
};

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
  dirty: boolean;
  punctured: boolean;
  flags: Set<string>;
};

export type Flag = "green" | "sc" | "vsc" | "chequered";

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
  scCount = 0;
  wet = 0;
  radio: RadioMessage[] = [];
  done = false;
  started = false;
  leaderLap = 0;
  problemCorners: number[];
  /** Speed, throttle and brake through the player's current and previous lap. */
  trace = { current: [] as number[], previous: [] as number[], throttle: [] as number[], brake: [] as number[] };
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
      const driver = PIT_DRIVERS.find((d) => d.id === id)!;
      const team = teamOf(driver.team);
      const player = id === cfg.player;
      const pick = ranked[Math.min(ranked.length - 1, Math.floor(Math.pow(this.random(), 2) * ranked.length))];
      const plan = player ? cfg.plan : pick.plan;
      const fuel = player ? cfg.fuel : burn * cfg.track.laps + 0.6 + this.random() * 1.2;
      return {
        driver, team, player, grid: index + 1,
        dist: -index * 0.0035 - 0.004,
        sectors: [], sectorsDone: -1, lapStart: 0, lastLap: null, bestLap: null, laps: [], lapNoise: 0,
        compound: plan[0].compound, tyreAge: 0, wear: 0, temps: [78, 78, 78, 78], engine: 98,
        fuel, mode: "normal", careful: null, box: null, pitTimer: 0, inPit: false, stops: 0,
        stints: [{ compound: plan[0].compound, from: 0, to: null }],
        strikes: 0, penalty: 0, retired: null, finished: false, finishTime: 0,
        plan, planOffset: Math.round(gaussian(this.random) * 1.2),
        pace: carPace(team.perf, driver.rating), dirty: false, punctured: false, flags: new Set()
      } satisfies Car;
    });
    this.order = [...this.cars];
    const corners = cfg.geo.corners.map((c) => c.number);
    const pickCorner = () => corners[Math.floor(this.random() * corners.length)] ?? 1;
    const first = pickCorner();
    let second = pickCorner();
    for (let i = 0; i < 5 && second === first; i++) second = pickCorner();
    this.problemCorners = [first, second];
    const player = this.player;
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

  say(from: RadioFrom, text: string, tone?: RadioMessage["tone"], wear?: number[]) {
    this.radio.push({ id: this.nextId++, lap: Math.max(1, Math.min(this.cfg.track.laps, this.leaderLap + 1)), from, text, tone, wear });
    if (this.radio.length > 80) this.radio.splice(0, this.radio.length - 80);
  }

  /** Engineer's orders to the player's driver. */
  command(kind: Mode | "box" | "cancel" | "careful", arg?: Compound | number) {
    const car = this.player;
    if (car.retired || car.finished) return;
    const lang = this.lang;
    if (kind === "box") {
      car.box = (arg as Compound) ?? car.box ?? "MEDIUM";
      const late = !car.inPit && car.dist - Math.floor(car.dist) > 0.93;
      this.say("you", L(lang, `Box, box. ${cap(compoundName(lang, car.box))}.`, `Box, box. ${cap(compoundName(lang, car.box))}.`));
      this.say("driver", late
        ? L(lang, "¡Ya pasé la entrada! Entro la próxima.", "Already past the entry! Boxing next lap.")
        : L(lang, "Copiado, entro.", "Copy, boxing."), late ? "warn" : undefined);
      if (late) car.flags.add("late-box");
      return;
    }
    if (kind === "cancel") {
      if (!car.box) return;
      car.box = null;
      this.say("you", L(lang, "Quedate afuera, quedate afuera.", "Stay out, stay out."));
      this.say("driver", L(lang, "Ok, sigo.", "Ok, staying out."));
      return;
    }
    if (kind === "careful") {
      car.careful = arg as number;
      this.say("you", L(lang, `No cortes la curva ${arg}.`, `Don't cut turn ${arg}.`));
      this.say("driver", L(lang, `Entendido, cuidado en la ${arg}.`, `Understood, careful in ${arg}.`));
      return;
    }
    if (car.mode === kind) return;
    car.mode = kind;
    const text: Record<Mode, [string, string, string, string]> = {
      push: ["Push, push. Dale todo.", "Push now, push.", "Copiado, a fondo.", "Copy, flat out."],
      normal: ["Volvé al ritmo de carrera.", "Back to race pace.", "Ok, ritmo.", "Ok, standard."],
      conserve: ["Bajá el ritmo, cuidá las gomas.", "Slow down, look after the tyres.", "Entendido, cuido.", "Understood, saving them."],
      lac: ["Lift and coast antes de cada frenada.", "Lift and coast into every braking zone.", "Lift and coast, copiado.", "Lift and coast, copy."]
    };
    const [yes, yen, des, den] = text[kind];
    this.say("you", L(lang, yes, yen));
    this.say("driver", L(lang, des, den));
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
      + car.lapNoise - Math.min(1, this.leaderLap * 0.012);
    if (car.careful !== null) time += 0.08;
    if (car.dirty) time += 0.15;
    if (car.engine > 124) time += 0.5;
    if (car.punctured) time += 25;
    if (car.fuel <= 0) time += 60;
    return time;
  }

  step(realDt: number, speed: number) {
    if (this.done) return;
    this.started = true;
    const track = this.cfg.track;
    const scale = track.baseLap / (200 / track.laps);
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
        car.pitTimer -= dt * (this.flag === "sc" ? 1.6 : this.flag === "vsc" ? 1.5 : 1);
        if (car.pitTimer <= 0) this.leavePit(car);
        continue;
      }
      let lapTime = this.lapTimeOf(car);
      if (this.flag === "vsc") lapTime = Math.max(lapTime, track.baseLap * 1.35);
      if (this.flag === "sc") lapTime = Math.max(lapTime, track.baseLap * (car === this.firstRunning() ? 1.45 : 1.25));
      if (!this.started || this.time < 1) lapTime *= 1.2;
      const frac = dt / lapTime;
      car.dist += frac;

      const mode = neutral ? "conserve" : car.mode;
      const wearRate = TYRES[car.compound].wear * track.abrasion * this.cfg.truth[car.compound] * MODE_WEAR[mode]
        * tempWear((car.temps[0] + car.temps[1] + car.temps[2] + car.temps[3]) / 4, car.compound)
        * driverTyreCare(car.driver.rating) * (car.dirty ? 1.1 : 1) * (neutral ? 0.3 : 1)
        * (car.compound !== "INTERMEDIATE" && car.compound !== "WET" ? 1 - this.wet * 0.4 : this.wet < 0.25 ? 2.4 : 1);
      car.wear += wearRate * frac;
      car.fuel = Math.max(0, car.fuel - burn * MODE_FUEL[car.mode] * (neutral ? 0.45 : 1) * frac);

      const target = tyreTempTarget(car.compound, car.mode, track, car.wear, this.wet, car.dirty) - (this.flag === "sc" ? 22 : this.flag === "vsc" ? 15 : 0);
      const k = Math.min(1, frac / 0.35);
      for (let i = 0; i < 4; i++) car.temps[i] += (target + (track.load[i] - 1) * 60 - car.temps[i]) * k;
      const engineTarget = 104 + (track.trackTemp - 30) * 0.4 + (car.mode === "push" ? 9 : car.mode === "lac" ? -7 : car.mode === "conserve" ? -3 : 0) + (car.dirty ? 7 : 0) - (neutral ? 12 : 0);
      car.engine += (engineTarget - car.engine) * Math.min(1, frac / 0.6);

      // Sector and lap lines (counted once, even if traffic pushes the car back a little).
      const reached = Math.floor(car.dist * 3);
      while (car.sectorsDone < reached && !car.finished && !car.retired) {
        car.sectorsDone += 1;
        const s = car.sectorsDone;
        car.sectors[s] = this.time - ((car.dist * 3 - s) / 3) * lapTime;
        if (s === 0) car.lapStart = car.sectors[0];
        else if (s % 3 === 0) this.completeLap(car, s / 3);
      }
    }
    this.resolveTraffic(dt);
    this.leaderLap = Math.max(0, Math.floor(this.firstRunning()?.dist ?? 0));
    if (this.flag !== "green" && this.flag !== "chequered" && this.leaderLap >= this.flagUntilLap) this.endNeutral();
    if (this.cars.every((car) => car.finished || car.retired)) this.finish();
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
      if (this.flag === "green" && (!car.bestLap || time < car.bestLap)) car.bestLap = time;
    }
    car.tyreAge += 1;
    const dice = this.dice(car, lapNumber, 1);
    car.lapNoise = gaussian(dice) * 0.15 * (1 + (90 - car.driver.rating) * 0.02);

    if (this.flag === "chequered" || lapNumber >= track.laps) {
      if (this.flag !== "chequered") {
        this.flag = "chequered";
        this.say("race", L(lang, "Bandera a cuadros.", "Chequered flag."));
      }
      car.finished = true;
      car.finishTime = this.time;
      car.dist = lapNumber;
      // Dry race rule: two different dry compounds, unless the car ran inters or wets.
      if (!planIsLegal(car.stints.map((stint) => ({ compound: stint.compound, laps: 1 })))) {
        car.retired = disqualified(lang);
        this.say("race", L(lang, `${car.driver.code} descalificado: no usó dos compuestos de seco.`, `${car.driver.code} disqualified: did not use two dry compounds.`), car.player ? "bad" : undefined);
        return;
      }
      // Running order, so a lapped car crossing the line right behind the winner is not "P2".
      const pos = this.order.filter((other) => !other.retired).indexOf(car) + 1;
      if (pos === 1) this.say("race", L(lang, `Gana ${car.driver.name}.`, `${car.driver.name} wins.`));
      if (car.player) {
        this.say("driver", pos <= 3 ? L(lang, `¡P${pos}! ¡Gracias, equipo!`, `P${pos}! Thank you, guys!`) : L(lang, `P${pos}. Gracias, equipo.`, `P${pos}. Thanks, guys.`), pos <= 3 ? "good" : undefined);
      }
      return;
    }

    // Pit entry.
    if (car.box && !car.flags.has("late-box")) {
      this.enterPit(car);
    }
    car.flags.delete("late-box");

    if (car.punctured && !car.inPit) {
      car.box = car.box ?? (this.wet > 0.3 ? "INTERMEDIATE" : "HARD");
      this.enterPit(car);
    }

    // Track limits.
    if (!car.inPit && this.flag === "green") {
      const active = this.problemCorners[lapNumber > track.laps / 2 ? 1 : 0];
      const base = { push: 0.16, normal: 0.05, conserve: 0.02, lac: 0.01 }[car.mode] * (car.player ? 1 : 0.6);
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
        // The player's car only goes off when the call was wrong: pushing, slicks on a wet track,
        // or tyres past the cliff. A clean, well-managed race is never ended by dice.
        const mistakes = (car.mode === "push" ? 1.6 : 0) + (slickInWet ? 4 : 0) + (car.wear > 0.9 ? 2 : 0);
        risk = 0.0022 * track.incidents * mistakes * (1 + this.wet * 3) * (this.cfg.casual ? 0.6 : 1);
      }
      if (car.engine > 124) risk += (car.engine - 124) * 0.01;
      if (dice() < risk) this.retire(car, car.engine > 124 && dice() < 0.5 ? L(lang, "Motor", "Engine") : L(lang, "Accidente", "Crash"));
    }
    if (car.wear > 1 && !car.punctured && dice() < 0.3) {
      car.punctured = true;
      this.say(car.player ? "driver" : "race", car.player ? L(lang, "¡Pinchazo! ¡Pinchazo! Entro.", "Puncture! Puncture! Boxing.") : L(lang, `${car.driver.code} con un pinchazo.`, `${car.driver.code} has a puncture.`), car.player ? "bad" : undefined);
    }
    if (car.fuel <= 0 && !car.retired) this.retire(car, L(lang, "Sin nafta", "Out of fuel"));

    if (car.player) this.playerLapRadio(car, lapNumber);
    else this.aiDecide(car, lapNumber);
  }

  private enterPit(car: Car) {
    const track = this.cfg.track;
    const lang = this.lang;
    const dice = this.dice(car, Math.floor(car.dist), 2);
    const stopTime = 2.2 + Math.abs(gaussian(dice)) * 0.3 + (dice() < 0.05 ? (car.player ? 0.6 + dice() : 2 + dice() * 4) : 0);
    car.inPit = true;
    car.pitTimer = track.pitLoss + stopTime;
    car.flags.add(`stop-${stopTime.toFixed(1)}`);
    if (car.player) {
      const wear = track.load.map((load) => Math.round(Math.min(1.2, car.wear * load) * 100));
      this.say("pit", L(lang, `Desgaste al entrar (${car.tyreAge} vueltas de ${compoundName(lang, car.compound)})`, `Wear at entry (${car.tyreAge} laps on ${compoundName(lang, car.compound)})`), undefined, wear);
      this.say("pit", L(lang, `Detenido ${stopTime.toFixed(1)} s`, `Stationary ${stopTime.toFixed(1)} s`), stopTime > 4 ? "bad" : undefined);
    } else {
      const player = this.player;
      const gapPos = Math.abs(this.order.indexOf(car) - this.order.indexOf(player));
      if (gapPos <= 3 && !player.retired) this.say("strategy", L(lang, `${car.driver.code} entra a boxes, pone ${compoundName(lang, car.box!)}.`, `${car.driver.code} pits for ${compoundName(lang, car.box!)}.`));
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
  }

  private retire(car: Car, reason: string) {
    car.retired = reason;
    car.inPit = false;
    const lang = this.lang;
    this.say(car.player ? "driver" : "race", car.player ? L(lang, "Se terminó. Lo siento, equipo.", "It's over. Sorry, guys.") : L(lang, `${car.driver.name} abandona (${reason.toLowerCase()}).`, `${car.driver.name} retires (${reason.toLowerCase()}).`), car.player ? "bad" : undefined);
    if (reason === L(lang, "Accidente", "Crash") && this.flag === "green" && this.scCount < 2 && Math.floor(car.dist) < this.cfg.track.laps - 1) {
      this.scCount += 1;
      const sc = this.dice(null, this.leaderLap, 3)() < 0.55;
      this.flag = sc ? "sc" : "vsc";
      this.flagUntilLap = this.leaderLap + (sc ? 3 : 2);
      this.say("race", sc ? L(lang, "SAFETY CAR desplegado.", "SAFETY CAR deployed.") : L(lang, "SAFETY CAR VIRTUAL desplegado.", "VIRTUAL SAFETY CAR deployed."), "warn");
    }
  }

  private endNeutral() {
    const lang = this.lang;
    this.say("race", this.flag === "sc" ? L(lang, "El safety car entra. Bandera verde.", "Safety car in. Green flag.") : L(lang, "VSC terminado. Bandera verde.", "VSC ending. Green flag."));
    this.flag = "green";
  }

  private updateWeather() {
    const { rainLap, peak, hold } = this.cfg.weather;
    const lap = (this.firstRunning()?.dist ?? 0);
    if (rainLap === null) return;
    const before = this.wet;
    if (lap < rainLap) this.wet = 0;
    else if (lap < rainLap + 2) this.wet = peak * ((lap - rainLap) / 2);
    else if (lap < rainLap + 2 + hold) this.wet = peak;
    else this.wet = Math.max(0, peak - (lap - rainLap - 2 - hold) * 0.14);
    const lang = this.lang;
    if (before === 0 && this.wet > 0) this.say("driver", L(lang, `Empieza a llover en la curva ${this.problemCorners[0]}.`, `It's starting to rain at turn ${this.problemCorners[0]}.`), "warn");
    if (before < 0.3 && this.wet >= 0.3) this.say("race", L(lang, "Pista declarada mojada.", "Track declared wet."));
    if (before > 0.2 && this.wet <= 0.2 && lap > rainLap + 2) this.say("driver", L(lang, "Se está secando, ya hay una línea seca.", "It's drying, there's a dry line now."));
    if (Math.floor(lap) === rainLap - 3 && !this.radio.some((m) => m.text.includes("~3"))) {
      this.say("strategy", L(lang, "Lluvia en ~3 vueltas según el radar.", "Rain in ~3 laps on the radar."));
    }
  }

  private resolveTraffic(dt: number) {
    const sorted = [...this.cars].sort(byRunningOrder);
    const neutral = this.flag === "sc" || this.flag === "vsc";
    const track = this.cfg.track;
    let ahead: Car | null = null;
    for (const car of sorted) {
      if (car.retired) continue;
      if (car.inPit || car.finished) { car.dirty = false; continue; }
      if (!ahead) { ahead = car; car.dirty = false; continue; }
      const myLap = this.lapTimeOf(car);
      const gapSeconds = (ahead.dist - car.dist) * myLap;
      car.dirty = !neutral && gapSeconds < 1;
      const minGap = (this.flag === "sc" ? 0.6 : 0.25) / myLap;
      if (car.dist > ahead.dist - minGap) {
        const delta = this.lapTimeOf(ahead) - myLap;
        const chance = neutral || this.flag === "chequered" ? 0 : Math.max(0, Math.min(0.35, (delta - track.overtake) * 0.1 + (car.mode === "push" ? 0.04 : 0))) * dt;
        if (this.dice(car, this.ticks, 4)() < chance) {
          car.dist = Math.max(car.dist, ahead.dist + 0.0008);
          if (car.player) this.say("driver", L(this.lang, `¡Adentro! Pasé a ${ahead.driver.code}.`, `Got him! Passed ${ahead.driver.code}.`), "good");
          if (ahead.player) this.say("driver", L(this.lang, `Me pasó ${car.driver.code}.`, `${car.driver.code} got past.`), "warn");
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
      this.say("driver", L(lang, "Las gomas empiezan a caer.", "Tyres are starting to go off."), "warn");
    } else if (car.wear > 0.84 && !car.flags.has("wear-2")) {
      car.flags.add("wear-2");
      this.say("driver", L(lang, "¡No me queda goma! ¿Cuándo paramos?", "I've got no tyres left! When are we boxing?"), "bad");
    }
    if (avg > hi + 3 && !car.flags.has("temp-hot")) {
      car.flags.add("temp-hot");
      const front = car.temps[0] + car.temps[1] > car.temps[2] + car.temps[3];
      this.say("driver", front ? L(lang, "Las delanteras se recalientan.", "Fronts are overheating.") : L(lang, "Las traseras se recalientan, patina.", "Rears are overheating, it's sliding."), "warn");
    } else if (avg < hi) car.flags.delete("temp-hot");
    if (avg < lo - 6 && this.flag === "green" && car.tyreAge >= 2 && !car.flags.has("temp-cold")) {
      car.flags.add("temp-cold");
      this.say("driver", L(lang, "No logro calentar las gomas.", "I can't get temperature in the tyres."), "warn");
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
    if (!car.box && (toGo === 3 || toGo === 2) && !planIsLegal(car.stints.map((stint) => ({ compound: stint.compound, laps: 1 })))) {
      this.say("strategy", L(lang, "Todavía no usamos dos compuestos de seco. Si no paramos, nos descalifican.", "We still haven't used two dry compounds. If we don't stop, we're disqualified."), "bad");
    }

    // Pre-planned window (Casual leans on this).
    let planned = 0;
    const stintIndex = car.stops;
    for (let i = 0; i <= stintIndex && i < car.plan.length - 1; i++) planned += car.plan[i].laps;
    const nextStint = car.plan[stintIndex + 1];
    const neutral = this.flag === "sc" || this.flag === "vsc";
    const tyreLife = nextStint ? this.lapsLeftInStint(car, lap) * TYRES[nextStint.compound].wear * this.cfg.track.abrasion * this.cfg.truth[nextStint.compound] : 9;
    if (neutral && nextStint && !car.box && this.wet < 0.3 && planned - lap >= 1 && planned - lap <= 6 && tyreLife < 0.85 && !car.flags.has(`sc-call-${this.scCount}`)) {
      car.flags.add(`sc-call-${this.scCount}`);
      this.say("strategy", L(lang, `${this.flag === "sc" ? "Safety car" : "VSC"}: parar ahora cuesta la mitad. Los ${compoundName(lang, nextStint.compound)} llegan al final de la tanda.`, `${this.flag === "sc" ? "Safety car" : "VSC"}: a stop now costs half. The ${compoundName(lang, nextStint.compound)} will last the stint.`));
    } else if (nextStint && planned - lap === 1 && !car.box && this.wet < 0.3) {
      this.say("strategy", L(lang, `Ventana abierta: box en esta vuelta por ${compoundName(lang, nextStint.compound)}.`, `Window open: box this lap for ${compoundName(lang, nextStint.compound)}.`));
    }
    if (this.wet > 0.3 && car.compound !== "INTERMEDIATE" && car.compound !== "WET" && !car.flags.has("rain-call")) {
      car.flags.add("rain-call");
      this.say("driver", L(lang, "¡No hay agarre! Necesito intermedios.", "No grip at all! I need inters."), "bad");
    }

    // Who is close.
    const index = this.order.indexOf(car);
    const behind = this.order[index + 1];
    if (behind && !behind.retired && !behind.inPit && this.flag === "green") {
      const gap = (car.dist - behind.dist) * this.lapTimeOf(behind);
      const faster = this.lapTimeOf(behind) < this.lapTimeOf(car) - 0.2;
      if (gap < 1 && faster && !car.flags.has(`threat-${behind.driver.id}`)) {
        car.flags.add(`threat-${behind.driver.id}`);
        this.say("driver", L(lang, `${behind.driver.code} viene más rápido.`, `${behind.driver.code} is faster behind.`));
      }
    }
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
    if (this.wet > 0.32 && dryCompound && dice() < 0.6) car.box = this.wet > 0.75 ? "WET" : "INTERMEDIATE";
    else if (this.wet > 0.75 && car.compound === "INTERMEDIATE" && dice() < 0.4) car.box = "WET";
    else if (this.wet < 0.2 && !dryCompound && this.cfg.weather.rainLap !== null && lap > this.cfg.weather.rainLap + 2 && dice() < 0.55) {
      car.box = remaining < 10 ? "SOFT" : "MEDIUM";
    } else if (dryCompound && this.wet < 0.3) {
      if (next && lap >= planned + car.planOffset - 1 && remaining > 1) car.box = next.compound;
      else if (next && (this.flag === "sc" || this.flag === "vsc") && planned + car.planOffset - lap <= 6 && remaining > 3 && dice() < 0.6
        && this.lapsLeftInStint(car, lap) * TYRES[next.compound].wear * track.abrasion * this.cfg.truth[next.compound] < 0.85) car.box = next.compound;
      else if (car.wear > 0.86 && remaining > 2) car.box = remaining < 8 ? "SOFT" : remaining < 14 ? "MEDIUM" : "HARD";
      else if (remaining <= 2 && !planIsLegal(car.stints.map((s) => ({ compound: s.compound, laps: 1 })))) car.box = next && next.compound !== car.compound ? next.compound : DRY.find((c) => c !== car.compound)!;
    }
    if (car.box && car.box === car.compound && dryCompound && car.stints.length === 1 && remaining > 2) {
      car.box = DRY.find((c) => c !== car.compound)!;
    }
    // Pace.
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
      const base = geo.speed[i] * factor * neutral * (car.mode === "push" ? 1.01 : 1);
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

function cap(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
