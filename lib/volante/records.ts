/**
 * Best laps for the time trial, one per circuit, kept in the browser with a ghost of the lap:
 * the car's position every tenth of a second and how far round the lap it was.
 */

const STORE = "telemetry-one:volante:best";
export const GHOST_RATE = 10;

export type BestLap = { time: number; driver: string; at: number; frames: number[] };

function read(): Record<string, BestLap> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(STORE) ?? "{}");
  } catch {
    return {};
  }
}

export function bestLaps() {
  return read();
}

export function bestLap(track: string): BestLap | null {
  return read()[track] ?? null;
}

export function saveBestLap(track: string, lap: BestLap) {
  const all = read();
  all[track] = lap;
  try {
    window.localStorage.setItem(STORE, JSON.stringify(all));
  } catch {
    // Storage full or private mode: keep only this one.
    try { window.localStorage.setItem(STORE, JSON.stringify({ [track]: lap })); } catch { /* nothing to do */ }
  }
}

/** Frames are flattened [distance into the lap, x, z, heading]. */
export class GhostTape {
  frames: number[] = [];
  private clock = 0;

  reset() {
    this.frames = [];
    this.clock = 0;
  }

  record(dt: number, lapDist: number, x: number, z: number, h: number) {
    this.clock += dt;
    if (this.frames.length && this.clock < 1 / GHOST_RATE) return;
    this.clock = 0;
    this.frames.push(Math.round(lapDist * 10) / 10, Math.round(x * 100) / 100, Math.round(z * 100) / 100, Math.round(h * 1000) / 1000);
  }
}

/** Where the ghost is `t` seconds into its lap. */
export function ghostAt(frames: number[], t: number) {
  const count = frames.length / 4;
  if (!count) return null;
  const f = Math.max(0, Math.min(count - 1.001, t * GHOST_RATE));
  const i = Math.floor(f);
  const u = f - i;
  const a = i * 4;
  const b = Math.min(count - 1, i + 1) * 4;
  let dh = frames[b + 3] - frames[a + 3];
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  return { x: frames[a + 1] + (frames[b + 1] - frames[a + 1]) * u, z: frames[a + 2] + (frames[b + 2] - frames[a + 2]) * u, h: frames[a + 3] + dh * u };
}

/** Seconds the ghost took to reach a distance into the lap, for the live gap. */
export function ghostTimeAt(frames: number[], dist: number) {
  const count = frames.length / 4;
  if (count < 2) return null;
  let lo = 0;
  let hi = count - 1;
  if (dist <= frames[0]) return 0;
  if (dist >= frames[hi * 4]) return null;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid * 4] <= dist) lo = mid;
    else hi = mid;
  }
  const d0 = frames[lo * 4];
  const d1 = frames[hi * 4];
  return (lo + (d1 > d0 ? (dist - d0) / (d1 - d0) : 0)) / GHOST_RATE;
}
