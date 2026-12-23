/**
 * Volante: the driving game. The player's car is driven with simple arcade physics (throttle, brake,
 * steering limited by grip); rivals run on rails along the circuit at the speed its corners allow,
 * changing lane to pass. Everything here is plain TypeScript so a race can be run headless.
 */
import { PIT_DRIVERS, PIT_TEAMS, teamOf, type PitDriver, type PitTrack } from "@/lib/pitwall/data";
import { CAR_PROFILE, type TrackGeometry } from "@/lib/pitwall/track";

export type Mode = "laps" | "race";
export type Level = "easy" | "normal" | "hard";
export type Lang = "es" | "en";

export type Input = { throttle: number; brake: number; steer: number };
export type Assists = { throttle: boolean; brake: boolean };

const P = CAR_PROFILE.f1;
/** Volante's circuits are wider than PitWall's drawing and its cars are true to size (1.9 m wide). */
export const TRACK_WIDTH = 17;
export const CAR_SCALE = 1;
export const HALF = TRACK_WIDTH / 2;
const KERB = 1.6;
/** Barriers stand this far from the centre line (matches the 3D track). */
export const WALL = HALF + 9 - 1.1;
const WHEELBASE = 3.4;
const SUBSTEP = 1 / 120;

/** Rival pace as a share of the corners' limit speed. */
const LEVEL_PACE: Record<Level, number> = { easy: 0.84, normal: 0.9, hard: 0.96 };

export type Car = {
  driver: PitDriver;
  color: string;
  player: boolean;
  /** World position (x, z) as the 3D scene draws it, metres. */
  x: number;
  z: number;
  heading: number;
  speed: number;
  /** Front wheel angle, -1..1 of full lock, for the model and the camera. */
  steer: number;
  /** 0..1, how far past the grip the tyres are. */
  slide: number;
  /** Distance raced from the start line, metres (negative on the grid). */
  dist: number;
  /** Fractional outline index nearest the car. */
  index: number;
  /** Signed distance from the centre line. */
  lateral: number;
  lap: number;
  lapStart: number;
  lastLap: number | null;
  bestLap: number | null;
  lapValid: boolean;
  finished: boolean;
  finishTime: number | null;
  surface: "track" | "kerb" | "grass";
  /** Seconds since the car crashed, while it is out of control. */
  crash: { t: number; spin: number } | null;
  /** Seconds left in which the car can't touch others (after a restart onto the track). */
  ghost: number;
  /** Rival only: pace factor and lane offset. */
  pace: number;
  lane: number;
  laneTarget: number;
  grid: number;
};

export type DriveEvent =
  | { kind: "lights"; count: number }
  | { kind: "go" }
  | { kind: "crash"; power: number }
  | { kind: "bump"; power: number }
  | { kind: "lap"; time: number; best: boolean; valid: boolean; lap: number }
  | { kind: "invalid" }
  | { kind: "last-lap" }
  | { kind: "finish"; position: number }
  | { kind: "passed"; code: string }
  | { kind: "got-passed"; code: string };

export type Config = {
  mode: Mode;
  track: PitTrack;
  geo: TrackGeometry;
  driver: string;
  laps: number;
  level: Level;
  /** Grid slot for the player, 1-based, in a race. */
  start: number;
  rivals: number;
  seed: number;
};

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

export class Drive {
  readonly cfg: Config;
  readonly n: number;
  /** Outline in world coordinates. */
  readonly px: Float64Array;
  readonly pz: Float64Array;
  readonly tx: Float64Array;
  readonly tz: Float64Array;
  readonly arc: Float64Array;
  readonly length: number;
  /** Limit speed at each point, m/s. */
  readonly vmax: Float64Array;
  readonly centre: { x: number; y: number; span: number };
  cars: Car[] = [];
  player: Car;
  time = 0;
  /** Seconds since the lights sequence began; the race starts at `goAt`. */
  clock = 0;
  goAt: number;
  started = false;
  done = false;
  events: DriveEvent[] = [];
  private lightsShown = 0;
  private rand: () => number;
  private lastLapCalled = false;
  private lastPosition = 0;

  constructor(cfg: Config) {
    this.cfg = cfg;
    const geo = cfg.geo;
    const n = geo.x.length;
    this.n = n;
    const minX = Math.min(...geo.x), maxX = Math.max(...geo.x), minY = Math.min(...geo.y), maxY = Math.max(...geo.y);
    this.centre = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, span: Math.max(maxX - minX, maxY - minY) / 2 };
    this.px = new Float64Array(n);
    this.pz = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      this.px[i] = geo.x[i] - this.centre.x;
      this.pz[i] = -(geo.y[i] - this.centre.y);
    }
    this.tx = new Float64Array(n);
    this.tz = new Float64Array(n);
    this.arc = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const dx = this.px[j] - this.px[i];
      const dz = this.pz[j] - this.pz[i];
      const len = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / len;
      this.tz[i] = dz / len;
      this.arc[i + 1] = this.arc[i] + len;
    }
    this.length = this.arc[n];
    // The map's speed profile smooths the corners out; here the car follows the outline itself, so the limit
    // also comes from the outline's own radius over a short chord.
    this.vmax = Float64Array.from(geo.speed, (kmh, i) => {
      let k = 0;
      for (const w of [1, 2, 3]) {
        const a = (i - w + n) % n;
        const b = (i + w) % n;
        const h1 = Math.atan2(this.pz[i] - this.pz[a], this.px[i] - this.px[a]);
        const h2 = Math.atan2(this.pz[b] - this.pz[i], this.px[b] - this.px[i]);
        k = Math.max(k, Math.abs(angleDiff(h2, h1)) / Math.max(1, this.arc[Math.min(n, i + w)] - this.arc[Math.max(0, i - w)] || w * 2 * P.step));
      }
      return Math.min(kmh / 3.6, Math.sqrt((P.lateral * 0.9) / Math.max(k, 1e-5)));
    });
    // A corner's slowest point holds for the points either side of it too.
    const raw = this.vmax.slice();
    for (let i = 0; i < n; i++) this.vmax[i] = Math.min(raw[(i - 1 + n) % n], raw[i], raw[(i + 1) % n]);
    this.rand = mulberry32(cfg.seed);

    const me = PIT_DRIVERS.find((d) => d.id === cfg.driver) ?? PIT_DRIVERS[0];
    const rivals = cfg.mode === "race" ? pickRivals(me, cfg.rivals) : [];
    const total = rivals.length + 1;
    const start = Math.max(1, Math.min(total, cfg.start));
    const order: PitDriver[] = [...rivals];
    order.splice(start - 1, 0, me);
    order.forEach((driver, k) => {
      const car = this.makeCar(driver, driver === me, k + 1);
      this.cars.push(car);
    });
    this.player = this.cars.find((car) => car.player)!;
    // A time trial starts from a standstill just before the line; the clock runs from the line.
    if (cfg.mode === "laps") {
      this.place(this.player, -30, 0);
      this.started = true;
      this.goAt = 0;
    } else {
      this.goAt = 5 * 1 + 0.6 + this.rand() * 1.4;
    }
    this.lastPosition = this.position(this.player);
  }

  private makeCar(driver: PitDriver, player: boolean, grid: number): Car {
    const team = teamOf(driver.team);
    // Rivals: the level sets the pace; the team's car and the driver add a little either way.
    const pace = LEVEL_PACE[this.cfg.level] * (0.975 + (team.perf - 72) / 22 * 0.03 + (driver.rating - 80) / 15 * 0.01);
    const car: Car = {
      driver, color: team.color, player, x: 0, z: 0, heading: 0, speed: 0, steer: 0, slide: 0, dist: 0, index: 0, lateral: 0,
      lap: 0, lapStart: 0, lastLap: null, bestLap: null, lapValid: true, finished: false, finishTime: null, surface: "track",
      crash: null, ghost: 0, pace, lane: 0, laneTarget: 0, grid
    };
    // Grid: two by two, staggered, behind the line.
    const lane = (grid % 2 ? 1 : -1) * 2.6;
    this.place(car, -14 - (grid - 1) * 8, lane);
    car.lane = car.laneTarget = lane;
    return car;
  }

  /** Puts a car at a distance along the lap and a lateral offset, facing along the track. */
  place(car: Car, dist: number, lateral: number) {
    const p = this.at(dist);
    car.x = p.x - p.tz * lateral;
    car.z = p.z + p.tx * lateral;
    car.heading = Math.atan2(p.tz, p.tx);
    car.dist = dist;
    car.index = p.index;
    car.lateral = lateral;
  }

  /** Point, tangent and outline index at a distance along the lap. */
  at(dist: number) {
    const L = this.length;
    const d = ((dist % L) + L) % L;
    let lo = 0, hi = this.n;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.arc[mid] <= d) lo = mid;
      else hi = mid;
    }
    const f = (d - this.arc[lo]) / Math.max(1e-6, this.arc[lo + 1] - this.arc[lo]);
    const j = (lo + 1) % this.n;
    const k = (lo + 2) % this.n;
    const x = this.px[lo] + (this.px[j] - this.px[lo]) * f;
    const z = this.pz[lo] + (this.pz[j] - this.pz[lo]) * f;
    // Blend tangents so headings don't jump at each outline point.
    let tx = this.tx[lo] + (this.tx[j] - this.tx[lo]) * f;
    let tz = this.tz[lo] + (this.tz[j] - this.tz[lo]) * f;
    void k;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    return { x, z, tx, tz, index: lo + f };
  }

  /**
   * Braking zones for the reference boards: where a car at full speed down the straight has to start
   * braking (at the braking assist's rate) for each corner that costs a real drop in speed.
   */
  brakeZones(minDrop = 60 / 3.6) {
    const n = this.n;
    const decel = P.brake * 0.8;
    const v = Float64Array.from(this.vmax);
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 1; j <= n; j++) {
        const i = j % n;
        const k = (i - 1 + n) % n;
        const ds = this.arc[k + 1] - this.arc[k];
        const accel = P.low + P.high * Math.max(0, 1 - v[k] / P.vmax);
        v[i] = Math.min(v[i], Math.sqrt(v[k] * v[k] + 2 * accel * ds));
      }
    }
    const fwd = v.slice();
    for (let pass = 0; pass < 2; pass++) {
      for (let j = n - 1; j >= -1; j--) {
        const i = (j + n) % n;
        const k = (i + 1) % n;
        const ds = this.arc[i + 1] - this.arc[i];
        v[i] = Math.min(v[i], Math.sqrt(v[k] * v[k] + 2 * decel * ds));
      }
    }
    const braking = (i: number) => v[i] < fwd[i] - 0.5;
    const zones: { at: number; entry: number; apex: number }[] = [];
    for (let i = 0; i < n; i++) {
      if (!braking(i) || braking((i - 1 + n) % n)) continue;
      let j = i;
      let steps = 0;
      while (braking(j) && steps++ < n) j = (j + 1) % n;
      let apex = j;
      for (let a = 0; a < 10; a++) if (v[(j + a) % n] < v[apex]) apex = (j + a) % n;
      if (v[i] - v[apex] < minDrop) continue;
      zones.push({ at: this.arc[i], entry: v[i] * 3.6, apex: v[apex] * 3.6 });
    }
    return zones;
  }

  /** Speed limit at a distance along the lap, m/s. */
  limitAt(dist: number) {
    return this.vmax[Math.floor(this.at(dist).index) % this.n];
  }

  /** Highest speed from which the car can still slow for everything in the next stretch. */
  brakeLimit(dist: number, pace: number, decel: number) {
    let allowed = Infinity;
    const step = 6;
    for (let a = 0; a <= 360; a += step) {
      const v = this.limitAt(dist + a) * pace;
      allowed = Math.min(allowed, Math.sqrt(v * v + 2 * decel * a));
    }
    return allowed;
  }

  /** Nearest outline point to (x, z), searched around a known index. */
  private locate(car: Car) {
    const n = this.n;
    const base = Math.round(car.index);
    let best = Infinity;
    let bi = base;
    let bt = 0;
    for (let a = -14; a <= 14; a++) {
      const i = (((base + a) % n) + n) % n;
      const j = (i + 1) % n;
      const sx = this.px[j] - this.px[i];
      const sz = this.pz[j] - this.pz[i];
      const len2 = sx * sx + sz * sz || 1;
      let t = ((car.x - this.px[i]) * sx + (car.z - this.pz[i]) * sz) / len2;
      t = Math.max(0, Math.min(1, t));
      const qx = this.px[i] + sx * t;
      const qz = this.pz[i] + sz * t;
      const d = (car.x - qx) ** 2 + (car.z - qz) ** 2;
      if (d < best) { best = d; bi = i; bt = t; }
    }
    const i = bi;
    const lateral = (car.x - this.px[i]) * -this.tz[i] + (car.z - this.pz[i]) * this.tx[i];
    const s = this.arc[i] + (this.arc[i + 1] - this.arc[i]) * bt;
    return { index: (i + bt) % n, lateral, s };
  }

  position(car: Car) {
    return this.standings().indexOf(car) + 1;
  }

  standings() {
    return [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return b.dist - a.dist;
    });
  }

  /** Advance by dt seconds of real time. */
  step(dt: number, input: Input, assists: Assists) {
    dt = Math.min(dt, 0.1);
    let left = dt;
    while (left > 1e-6) {
      const h = Math.min(SUBSTEP, left);
      this.tick(h, input, assists);
      left -= h;
    }
  }

  private tick(dt: number, input: Input, assists: Assists) {
    if (this.done) return;
    this.clock += dt;
    if (!this.started) {
      const lights = Math.min(5, Math.floor(this.clock));
      if (lights > this.lightsShown) {
        this.lightsShown = lights;
        this.events.push({ kind: "lights", count: lights });
      }
      if (this.clock >= this.goAt) {
        this.started = true;
        this.time = 0;
        this.events.push({ kind: "go" });
      } else return;
    }
    this.time += dt;
    this.drivePlayer(dt, input, assists);
    for (const car of this.cars) if (!car.player) this.driveRival(car, dt);
    this.collide();
    for (const car of this.cars) this.count(car);
    if (this.cfg.mode === "race") {
      const position = this.position(this.player);
      if (!this.player.finished && this.time > 3) {
        if (position < this.lastPosition) {
          const passed = this.standings()[position];
          if (passed) this.events.push({ kind: "passed", code: passed.driver.code });
        } else if (position > this.lastPosition) {
          const by = this.standings()[position - 2];
          if (by) this.events.push({ kind: "got-passed", code: by.driver.code });
        }
      }
      this.lastPosition = position;
    }
  }

  private drivePlayer(dt: number, input: Input, assists: Assists) {
    const car = this.player;
    if (car.finished && this.cfg.mode === "race") {
      // Cool-down: roll on at an easy pace along the track.
      this.onRails(car, dt, 0.55);
      return;
    }
    car.ghost = Math.max(0, car.ghost - dt);
    if (car.crash) {
      const c = car.crash;
      c.t += dt;
      car.heading += c.spin * dt * Math.max(0, 1 - c.t / 1.4);
      car.speed = Math.max(0, car.speed - 30 * dt);
      car.x += Math.cos(car.heading) * car.speed * dt * 0.6;
      car.z += Math.sin(car.heading) * car.speed * dt * 0.6;
      const loc = this.locate(car);
      car.index = loc.index;
      if (Math.abs(loc.lateral) > WALL) {
        const sign = Math.sign(loc.lateral);
        const i = Math.floor(loc.index);
        car.x -= -this.tz[i] * (loc.lateral - sign * WALL);
        car.z -= this.tx[i] * (loc.lateral - sign * WALL);
      }
      if (c.t > 2.6) {
        // Back on the track at the nearest point, pointing the right way.
        const lap = Math.floor(car.dist / this.length);
        const s = this.arc[Math.floor(loc.index)];
        this.place(car, lap * this.length + s, 0);
        car.speed = 0;
        car.crash = null;
        car.ghost = 2;
      }
      return;
    }

    const loc = this.locate(car);
    const abs = Math.abs(loc.lateral);
    car.surface = abs < HALF ? "track" : abs < HALF + KERB ? "kerb" : "grass";
    const grass = car.surface === "grass";

    let throttle = input.throttle;
    let brake = input.brake;
    if (assists.brake) {
      const need = this.brakeLimit(car.dist + 4, 0.97, P.brake * 0.8);
      if (car.speed > need + 0.5) brake = Math.max(brake, Math.min(1, (car.speed - need) / 4));
    }
    // Automatic throttle also lifts when the front starts to slide, like a driver feeling the understeer.
    if (assists.throttle) throttle = brake > 0.05 ? 0 : Math.max(0, Math.min(1, 1 - (car.slide - 0.08) * 3));
    if (car.slide > 0.6) throttle *= 0.6;

    // Longitudinal.
    const top = grass ? 38 : P.vmax;
    let a = throttle * (P.low + P.high * Math.max(0, 1 - car.speed / top));
    a -= brake * P.brake * (grass ? 0.45 : 1) * (car.speed > 0.5 ? 1 : 0);
    a -= 0.004 * car.speed * car.speed * 0.1 + 0.4;
    if (car.speed > top) a -= (car.speed - top) * (grass ? 2.2 : 0.5);
    if (grass) a -= car.speed * 0.25;
    car.speed = Math.max(0, car.speed + a * dt);

    // Steering: the wheel turns towards the input, less lock at speed; grip caps the turn.
    const rate = Math.abs(input.steer) > Math.abs(car.steer) ? 4.2 : 6;
    car.steer += Math.max(-rate * dt, Math.min(rate * dt, input.steer - car.steer));
    const grip = (grass ? 14 : car.surface === "kerb" ? 30 : P.lateral) * (brake > 0.5 ? 0.9 : 1);
    // Full lock asks a little more than the tyres can give at any speed, so the limit is always in reach.
    const lock = Math.min(0.6, Math.atan((WHEELBASE * P.lateral * 1.2) / Math.max(4, car.speed) ** 2));
    const want = (car.speed * Math.tan(car.steer * lock)) / WHEELBASE;
    const lat = Math.abs(want * car.speed);
    let yaw = want;
    if (lat > grip && car.speed > 1) {
      yaw = Math.sign(want) * grip / car.speed;
      const over = (lat - grip) / grip;
      car.speed = Math.max(0, car.speed - Math.min(over, 2) * 5 * dt);
      car.slide += (Math.min(1, over) - car.slide) * Math.min(1, dt * 6);
    } else car.slide += (0 - car.slide) * Math.min(1, dt * 4);
    car.heading += yaw * dt;
    car.x += Math.cos(car.heading) * car.speed * dt;
    car.z += Math.sin(car.heading) * car.speed * dt;

    // Barriers.
    const after = this.locate(car);
    car.index = after.index;
    car.lateral = after.lateral;
    if (Math.abs(after.lateral) > WALL) {
      const i = Math.floor(after.index);
      const nx = -this.tz[i];
      const nz = this.tx[i];
      const sign = Math.sign(after.lateral);
      const into = (Math.cos(car.heading) * nx + Math.sin(car.heading) * nz) * sign * car.speed;
      car.x -= nx * (after.lateral - sign * WALL);
      car.z -= nz * (after.lateral - sign * WALL);
      car.lateral = sign * WALL;
      if (into > 12) this.crashCar(car, into);
      else if (into > 0) {
        // Glancing blow: lose speed and turn along the wall.
        car.speed *= 1 - Math.min(0.5, into / 25);
        const along = Math.atan2(this.tz[i], this.tx[i]);
        const forward = Math.cos(car.heading - along) >= 0 ? along : along + Math.PI;
        car.heading += angleDiff(forward, car.heading) * 0.6;
        if (into > 2) this.events.push({ kind: "bump", power: Math.min(1, into / 12) });
      }
    }
    if (this.cfg.mode === "laps" && car.lapValid && Math.abs(car.lateral) > HALF + KERB + 0.8) {
      car.lapValid = false;
      this.events.push({ kind: "invalid" });
    }
  }

  private crashCar(car: Car, power: number) {
    if (car.crash) return;
    car.crash = { t: 0, spin: (this.rand() < 0.5 ? -1 : 1) * (3 + this.rand() * 3) };
    car.speed *= 0.45;
    car.slide = 1;
    if (this.cfg.mode === "laps") car.lapValid = false;
    this.events.push({ kind: "crash", power: Math.min(1, power / 40) });
  }

  /** Rivals: follow the track at their pace, braking in time, and change lane to get by slower cars. */
  private driveRival(car: Car, dt: number) {
    if (car.finished) {
      this.onRails(car, dt, 0.55);
      return;
    }
    const L = this.length;
    let target = Math.min(this.limitAt(car.dist + 3) * car.pace, this.brakeLimit(car.dist + 3, car.pace, P.brake * 0.75 * car.pace));
    // Traffic: the nearest car ahead in our lane.
    let ahead: Car | null = null;
    let gap = Infinity;
    for (const other of this.cars) {
      if (other === car || other.crash) continue;
      let d = other.dist - car.dist;
      if (d > L / 2) d -= L;
      if (d < -L / 2) d += L;
      if (d <= 0 || d > 40) continue;
      if (Math.abs(other.lateral - car.lane) > 2.4) continue;
      if (d < gap) { gap = d; ahead = other; }
    }
    if (ahead) {
      if (ahead.speed < target - 1 && gap < 30) {
        // Faster: pull out to whichever side is free.
        const options = [car.laneTarget === 0 ? 3.6 : car.laneTarget, -3.6, 3.6, 0].filter((lane) => Math.abs(lane - ahead!.lateral) > 2.8);
        const free = options.find((lane) => !this.cars.some((o) => o !== car && Math.abs(o.lateral - lane) < 2.4 && Math.abs(o.dist - car.dist) < 12));
        if (free !== undefined) car.laneTarget = free;
      }
      if (gap < 9) target = Math.min(target, ahead.speed - (9 - gap) * 0.8);
    } else if (car.laneTarget !== 0 && !this.cars.some((o) => o !== car && Math.abs(o.lateral) < 2.4 && Math.abs(o.dist - car.dist) < 14)) car.laneTarget = 0;
    const accel = P.low + P.high * Math.max(0, 1 - car.speed / P.vmax);
    if (car.speed < target) car.speed = Math.min(target, car.speed + accel * dt * (0.9 + car.pace * 0.1));
    else car.speed = Math.max(Math.max(0, target), car.speed - P.brake * dt);
    car.lane += Math.max(-dt * 2.2, Math.min(dt * 2.2, car.laneTarget - car.lane));
    car.dist += car.speed * dt;
    const before = car.heading;
    this.place(car, car.dist, car.lane);
    car.steer = Math.max(-1, Math.min(1, angleDiff(car.heading, before) / Math.max(dt, 1e-3) * 0.25));
  }

  private onRails(car: Car, dt: number, pace: number) {
    const target = Math.min(this.limitAt(car.dist + 3) * pace, 45);
    car.speed += Math.max(-P.brake * dt, Math.min(P.low * dt * 3, target - car.speed));
    car.dist += car.speed * dt;
    car.lane += (Math.sign(car.lane || 1) * 3 - car.lane) * Math.min(1, dt);
    this.place(car, car.dist, car.lane);
    car.crash = null;
    car.slide = 0;
  }

  private collide() {
    const p = this.player;
    if (p.ghost > 0 || p.crash || (p.finished && this.cfg.mode === "race")) return;
    for (const other of this.cars) {
      if (other === p || other.finished) continue;
      const dx = other.x - p.x;
      const dz = other.z - p.z;
      if (dx * dx + dz * dz > 49) continue;
      // Cars as two circles each, front and rear axle.
      let hit: { nx: number; nz: number; depth: number } | null = null;
      for (const a of [1.6, -1.6]) for (const b of [1.6, -1.6]) {
        const ax = p.x + Math.cos(p.heading) * a;
        const az = p.z + Math.sin(p.heading) * a;
        const bx = other.x + Math.cos(other.heading) * b;
        const bz = other.z + Math.sin(other.heading) * b;
        const d = Math.hypot(bx - ax, bz - az);
        const depth = 1.75 - d;
        if (depth > 0 && (!hit || depth > hit.depth)) hit = { nx: (bx - ax) / (d || 1), nz: (bz - az) / (d || 1), depth };
      }
      if (!hit) continue;
      // Push the player out and nudge the rival's lane the other way.
      p.x -= hit.nx * hit.depth;
      p.z -= hit.nz * hit.depth;
      const i = Math.floor(other.index) % this.n;
      const side = hit.nx * -this.tz[i] + hit.nz * this.tx[i];
      other.lane = Math.max(-HALF + 1, Math.min(HALF - 1, other.lane + side * hit.depth * 0.6));
      other.laneTarget = other.lane;
      const pv = { x: Math.cos(p.heading) * p.speed, z: Math.sin(p.heading) * p.speed };
      const ov = { x: Math.cos(other.heading) * other.speed, z: Math.sin(other.heading) * other.speed };
      const closing = (pv.x - ov.x) * hit.nx + (pv.z - ov.z) * hit.nz;
      if (closing > 18) this.crashCar(p, closing * 1.5);
      else if (closing > 0) {
        p.speed = Math.max(0, p.speed - closing * 0.9);
        other.speed = Math.min(other.speed + closing * 0.3, P.vmax);
        if (closing > 1.5) this.events.push({ kind: "bump", power: Math.min(1, closing / 18) });
      } else if (closing < -1.5) {
        // Hit from behind.
        p.speed += Math.min(6, -closing * 0.4);
        other.speed = Math.max(0, other.speed + closing * 0.6);
        this.events.push({ kind: "bump", power: Math.min(1, -closing / 18) });
      }
    }
  }

  /** Lap counting from the distance raced along the outline. */
  private count(car: Car) {
    const L = this.length;
    if (car.player && !(car.finished && this.cfg.mode === "race")) {
      const i = Math.floor(car.index) % this.n;
      const s = this.arc[i] + (this.arc[i + 1] - this.arc[i]) * (car.index - Math.floor(car.index));
      const was = ((car.dist % L) + L) % L;
      let ds = s - was;
      if (ds < -L / 2) ds += L;
      if (ds > L / 2) ds -= L;
      car.dist += ds;
    }
    const lap = Math.floor(car.dist / L) + 1;
    if (lap <= car.lap) return;
    // Crossing the line for the first time starts lap 1.
    if (car.lap >= 1) {
      const time = this.time - car.lapStart;
      const valid = car.lapValid;
      const best = valid && (car.bestLap === null || time < car.bestLap);
      car.lastLap = time;
      if (best) car.bestLap = time;
      if (car.player) this.events.push({ kind: "lap", time, best, valid, lap: car.lap });
      if (this.cfg.mode === "race" && car.lap >= this.cfg.laps) {
        car.finished = true;
        car.finishTime = this.time;
        if (car.player) {
          this.events.push({ kind: "finish", position: this.position(car) });
        }
      }
    }
    car.lap = lap;
    car.lapStart = this.time;
    car.lapValid = true;
    if (car.player && this.cfg.mode === "race" && lap === this.cfg.laps && !this.lastLapCalled && this.cfg.laps > 1) {
      this.lastLapCalled = true;
      this.events.push({ kind: "last-lap" });
    }
  }

  /** Finishing times for rivals still running when the player is done, from their pace. */
  finishAll() {
    for (const car of this.cars) {
      if (car.finished) continue;
      const left = this.cfg.laps * this.length - car.dist;
      const avg = this.length / (this.cfg.geo.lapTime / Math.max(0.5, car.pace)) || 50;
      car.finished = true;
      car.finishTime = this.time + Math.max(0, left) / avg;
    }
    this.done = true;
  }

  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }
}

function pickRivals(me: PitDriver, count: number): PitDriver[] {
  // The fastest drivers of each team first, so a short grid still has every team.
  const teams = [...PIT_TEAMS].sort((a, b) => b.perf - a.perf);
  const firsts: PitDriver[] = [];
  const seconds: PitDriver[] = [];
  for (const team of teams) {
    const pair = PIT_DRIVERS.filter((d) => d.team === team.id && d !== me).sort((a, b) => b.rating - a.rating);
    if (pair[0]) firsts.push(pair[0]);
    if (pair[1]) seconds.push(pair[1]);
  }
  return [...firsts, ...seconds].slice(0, count).sort((a, b) => {
    const pa = teamOf(a.team).perf * 2 + a.rating;
    const pb = teamOf(b.team).perf * 2 + b.rating;
    return pb - pa;
  });
}

export function angleDiff(a: number, b: number) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function formatLap(seconds: number | null | undefined) {
  if (seconds === null || seconds === undefined || !isFinite(seconds)) return "–:––.–––";
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, "0")}`;
}
