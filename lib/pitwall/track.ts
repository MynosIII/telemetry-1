/**
 * Turns a circuit centre line (lon/lat) into what the pit wall needs: an evenly spaced outline,
 * a speed profile built from the corners' radii, braking zones and numbered corners.
 */

export type TrackGeometry = {
  /** Projected points, metres, evenly spaced. */
  x: number[];
  y: number[];
  length: number;
  /** Ideal speed at each point, km/h. */
  speed: number[];
  /** -1 braking, 0 cornering, 1 full throttle */
  phase: number[];
  /** Points where the car would lift and coast before braking. */
  coast: boolean[];
  /** Share of the lap time spent up to each point (0..1). */
  timeShare: number[];
  corners: { number: number; index: number }[];
  path: string;
  viewBox: string;
  /** Map coordinates for each point in the viewBox. */
  px: number[];
  py: number[];
  /** Which kind of car the speed profile was built for. */
  kind: CarKind;
  /** Ideal lap along the speed profile, seconds. */
  lapTime: number;
};

/** The pit wall runs Formula 1 cars; Escudería also runs karts and Fórmula 4 on their own circuits. */
export type CarKind = "f1" | "f4" | "kart";

/**
 * step: metres between outline points. vmax m/s, lateral and brake m/s², accel = low + high at a standstill.
 * gears: forward gears (a kart has one). width: track width in metres for the 3D view. car: model scale.
 */
export const CAR_PROFILE: Record<CarKind, { step: number; vmax: number; lateral: number; brake: number; low: number; high: number; gears: number; width: number; car: number }> = {
  f1: { step: 8, vmax: 92, lateral: 38, brake: 42, low: 3, high: 11, gears: 8, width: 14, car: 1.35 },
  f4: { step: 6, vmax: 66, lateral: 21, brake: 19, low: 2, high: 8, gears: 6, width: 12, car: 1.1 },
  kart: { step: 3, vmax: 31, lateral: 20, brake: 11, low: 1, high: 6, gears: 1, width: 8, car: 0.6 }
};

function smooth(values: number[], radius: number) {
  const n = values.length;
  return values.map((_, i) => {
    let sum = 0;
    for (let k = -radius; k <= radius; k++) sum += values[(i + k + n) % n];
    return sum / (radius * 2 + 1);
  });
}

export function buildTrack(line: [number, number][], kind: CarKind = "f1"): TrackGeometry {
  const { step: STEP, vmax: V_MAX, lateral: LATERAL, brake: BRAKE, low, high } = CAR_PROFILE[kind];
  const lat0 = line[0][1];
  const lon0 = line[0][0];
  const cos = Math.cos((lat0 * Math.PI) / 180);
  let raw = line.map(([lon, lat]) => [(lon - lon0) * cos * 111320, (lat - lat0) * 110540] as [number, number]);
  const first = raw[0];
  const last = raw[raw.length - 1];
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) > 1) raw = [...raw, first];

  // Resample evenly.
  const xs: number[] = [];
  const ys: number[] = [];
  let carry = 0;
  for (let i = 0; i < raw.length - 1; i++) {
    const [ax, ay] = raw[i];
    const [bx, by] = raw[i + 1];
    const seg = Math.hypot(bx - ax, by - ay);
    let d = carry;
    while (d < seg) {
      xs.push(ax + ((bx - ax) * d) / seg);
      ys.push(ay + ((by - ay) * d) / seg);
      d += STEP;
    }
    carry = d - seg;
  }
  const n = xs.length;
  const sx = smooth(smooth(xs, 2), 2);
  const sy = smooth(smooth(ys, 2), 2);

  // Curvature from the heading change over a short window.
  const W = 3;
  const curvature = sx.map((_, i) => {
    const a = (i - W + n) % n;
    const b = (i + W) % n;
    const h1 = Math.atan2(sy[i] - sy[a], sx[i] - sx[a]);
    const h2 = Math.atan2(sy[b] - sy[i], sx[b] - sx[i]);
    let d = h2 - h1;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d) / (W * STEP);
  });
  const k = smooth(curvature, 2);
  const limit = k.map((value) => Math.min(V_MAX, Math.sqrt(LATERAL / Math.max(value, 1e-5))));

  // Forward (traction) and backward (braking) passes, twice to settle the wrap-around.
  const v = [...limit];
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 1; j <= n; j++) {
      const i = j % n;
      const prev = v[(i - 1 + n) % n];
      const accel = low + high * (1 - prev / V_MAX);
      v[i] = Math.min(v[i], Math.sqrt(prev * prev + 2 * accel * STEP));
    }
    for (let j = n - 1; j >= -1; j--) {
      const i = (j + n) % n;
      const next = v[(i + 1) % n];
      v[i] = Math.min(v[i], Math.sqrt(next * next + 2 * BRAKE * STEP));
    }
  }

  const phase = v.map((value, i) => {
    const next = v[(i + 1) % n];
    if (next < value - 0.4) return -1;
    if (value < limit[i] - 0.5 || next > value + 0.2 || value > V_MAX - 1) return 1;
    return 0;
  });
  const coast = v.map((_, i) => {
    if (phase[i] === -1) return false;
    for (let a = 1; a <= 14; a++) if (phase[(i + a) % n] === -1 && v[i] > V_MAX * 0.65) return true;
    return false;
  });

  const times = v.map((value) => STEP / value);
  const total = times.reduce((sum, t) => sum + t, 0);
  const timeShare: number[] = [];
  let acc = 0;
  for (const t of times) {
    timeShare.push(acc / total);
    acc += t;
  }

  // Corners: local speed minima clearly below the straights around them.
  const corners: { number: number; index: number }[] = [];
  for (let i = 0; i < n; i++) {
    const value = v[i];
    if (value > V_MAX * 0.82) continue;
    let isMin = true;
    for (let a = -10; a <= 10 && isMin; a++) if (a && v[(i + a + n) % n] < value) isMin = false;
    if (!isMin) continue;
    let before = 0;
    let after = 0;
    for (let a = 1; a <= 30; a++) {
      before = Math.max(before, v[(i - a + n) % n]);
      after = Math.max(after, v[(i + a) % n]);
    }
    if (Math.min(before, after) - value < V_MAX * 0.065) continue;
    if (corners.length && i - corners[corners.length - 1].index < 14) continue;
    corners.push({ number: corners.length + 1, index: i });
  }

  // Map projection.
  const minX = Math.min(...sx);
  const maxX = Math.max(...sx);
  const minY = Math.min(...sy);
  const maxY = Math.max(...sy);
  const range = Math.max(maxX - minX, maxY - minY);
  const scale = 900 / range;
  const pad = 60;
  const width = (maxX - minX) * scale + pad * 2;
  const height = (maxY - minY) * scale + pad * 2;
  const px = sx.map((value) => pad + (value - minX) * scale);
  const py = sy.map((value) => height - pad - (value - minY) * scale);
  const path = px.map((value, i) => `${i ? "L" : "M"}${value.toFixed(1)},${py[i].toFixed(1)}`).join("") + "Z";

  return {
    x: sx,
    y: sy,
    length: n * STEP,
    speed: v.map((value) => value * 3.6),
    phase,
    coast,
    timeShare,
    corners,
    path,
    viewBox: `0 0 ${width.toFixed(0)} ${height.toFixed(0)}`,
    px,
    py,
    kind,
    lapTime: total
  };
}

/** Index of the outline point a car reaches after `fraction` of its lap time. */
export function indexAtFraction(track: TrackGeometry, fraction: number) {
  const share = track.timeShare;
  const f = ((fraction % 1) + 1) % 1;
  let lo = 0;
  let hi = share.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (share[mid] <= f) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function gearFor(speed: number, kind: CarKind = "f1") {
  if (kind === "kart") return 1;
  const bands = kind === "f4" ? [0, 70, 105, 140, 175, 205] : [0, 85, 120, 155, 190, 225, 260, 292];
  let gear = 1;
  for (let i = 0; i < bands.length; i++) if (speed >= bands[i]) gear = i + 1;
  return gear;
}

let cache: Promise<Record<string, { name: string; line: [number, number][] }>> | null = null;
export function loadCircuits() {
  cache ??= fetch("/maps/f1-circuits.json").then((response) => response.json());
  return cache;
}

/** Fractional outline index a car reaches after `fraction` of its lap time, for smooth movement. */
export function floatIndexAtFraction(track: TrackGeometry, fraction: number) {
  const share = track.timeShare;
  const n = share.length;
  const f = ((fraction % 1) + 1) % 1;
  const i = indexAtFraction(track, f);
  const a = share[i];
  const b = i + 1 < n ? share[i + 1] : 1;
  return i + (b > a ? Math.min(1, (f - a) / (b - a)) : 0);
}
