/**
 * Rain for PitWall: how wet the track is on a given lap, and the radar picture that goes with it.
 * The radar is drawn from the same timeline the race uses, so what it shows is what will happen.
 */
import { mulberry32 } from "./model";
import type { Weather } from "./race";
import type { TrackGeometry } from "./track";

/** Laps for the shower to soak the whole track, laps at its peak and how fast it dries, for a race of this length. */
export function rainShape(weather: Weather, lapScale = 1) {
  return { ramp: Math.max(1, 2 / lapScale), hold: weather.hold / lapScale, dry: 0.14 * lapScale };
}

export function wetAt(weather: Weather, lap: number, lapScale = 1) {
  const { rainLap, peak } = weather;
  if (rainLap === null || lap < rainLap) return 0;
  const { ramp, hold, dry } = rainShape(weather, lapScale);
  if (lap < rainLap + ramp) return peak * ((lap - rainLap) / ramp);
  if (lap < rainLap + ramp + hold) return peak;
  return Math.max(0, peak - (lap - rainLap - ramp - hold) * dry);
}

/**
 * What the radar predicts, seen from `lap`: the real shower, but its arrival can be off by about a lap
 * and its length by a bit more, and how hard it rains by a little. The arrival error closes in the last
 * lap before the rain, the length error as the shower ends. Everyone on the pit wall sees the same picture.
 */
export function radarWeather(weather: Weather, seed: number, lap: number, lapScale = 1): Weather {
  if (weather.rainLap === null) return weather;
  const random = mulberry32(seed ^ 0x3c6ef3);
  const arrive = (random() * 2 - 1) * 1.1;
  const longer = (random() * 2 - 1) * 1.4;
  const harder = (random() * 2 - 1) * 0.1;
  const { ramp, hold } = rainShape(weather, lapScale);
  const toArrive = weather.rainLap - lap;
  const toEnd = weather.rainLap + ramp + hold - lap;
  const clamp = (x: number) => Math.max(0, Math.min(1, x));
  let rainLap = weather.rainLap + arrive * clamp(toArrive);
  // Before it has rained the radar never puts the shower in the past.
  if (toArrive > 0) rainLap = Math.max(lap + Math.min(0.3, toArrive), rainLap);
  return {
    ...weather,
    rainLap,
    hold: Math.max(0.5, weather.hold + longer * lapScale * clamp(toEnd / 1.5)),
    peak: Math.max(0.2, Math.min(0.95, weather.peak + harder * clamp(toArrive)))
  };
}

/** Direction the weather moves towards, radians in map space. */
export function windAngle(seed: number) {
  return mulberry32(seed ^ 0x51ed27)() * Math.PI * 2;
}

export type RadarCell = { x: number; y: number; r: number; level: number };

function frame(geo: TrackGeometry) {
  const cx = (Math.min(...geo.px) + Math.max(...geo.px)) / 2;
  const cy = (Math.min(...geo.py) + Math.max(...geo.py)) / 2;
  const radius = Math.max(Math.max(...geo.px) - Math.min(...geo.px), Math.max(...geo.py) - Math.min(...geo.py)) / 2 + 30;
  return { cx, cy, radius };
}

/** Area the radar shows: the circuit and a wide ring around it. */
export function radarView(geo: TrackGeometry) {
  const { cx, cy, radius } = frame(geo);
  const half = radius * 2.5;
  return { x: cx - half, y: cy - half, w: half * 2, h: half * 2 };
}

/** Corner the rain reaches first: the one furthest upwind. */
export function firstWetCorner(geo: TrackGeometry, angle: number) {
  const { cx, cy } = frame(geo);
  const wx = Math.cos(angle);
  const wy = Math.sin(angle);
  let best = geo.corners[0]?.number ?? 1;
  let min = Infinity;
  for (const corner of geo.corners) {
    const u = (geo.px[corner.index] - cx) * wx + (geo.py[corner.index] - cy) * wy;
    if (u < min) { min = u; best = corner.number; }
  }
  return best;
}

/**
 * Rain cells at a given race lap. A wet race brings a band that reaches the upwind edge of the circuit
 * on the lap the rain starts and covers it while it rains; a dry race with a forecast gets a band that
 * passes to one side.
 */
export function radarCells(geo: TrackGeometry, weather: Weather, seed: number, laps: number, lap: number, lapScale = 1): RadarCell[] {
  if (weather.rainLap === null && weather.forecast < 0.2) return [];
  const { cx, cy, radius: R } = frame(geo);
  const angle = windAngle(seed);
  const wx = Math.cos(angle);
  const wy = Math.sin(angle);
  const random = mulberry32(seed ^ 0x7ad4);
  const { ramp, hold } = rainShape(weather, lapScale);
  const speed = (2 * R) / ramp;
  const wet = weather.rainLap !== null;
  const start = wet ? weather.rainLap! : laps * (0.3 + random() * 0.4);
  const thickness = speed * (ramp + (wet ? hold : 3 / lapScale));
  const strength = wet ? weather.peak : 0.25 + weather.forecast * 0.5;
  const side = random() < 0.5 ? -1 : 1;
  const lead = -R + speed * (lap - start);
  const cells: RadarCell[] = [];
  const count = 70;
  for (let i = 0; i < count; i++) {
    const behind = random() * thickness;
    // Wet: the band spans the circuit. Dry: it stays well off to one side.
    const lateral = wet ? (random() * 2 - 1) * R * 1.9 : side * (R * 1.5 + random() * R * 1.3);
    const core = 1 - Math.abs((behind / Math.max(1, thickness)) * 2 - 1);
    const level = Math.max(0.12, Math.min(1, strength * (0.45 + core * 0.8) * (0.7 + random() * 0.6)));
    const u = lead - behind;
    cells.push({ x: cx + wx * u - wy * lateral, y: cy + wy * u + wx * lateral, r: R * (0.3 + random() * 0.38), level });
  }
  return cells;
}

/**
 * When the rain reaches each point of the outline, in laps. It starts at the corner furthest upwind and
 * spreads outward from there; the whole circuit is wet after `ramp` laps, the same ramp the race's
 * overall wetness follows.
 */
export function rainArrivals(geo: TrackGeometry, weather: Weather, seed: number, lapScale = 1) {
  if (weather.rainLap === null) return null;
  const first = firstWetCorner(geo, windAngle(seed));
  const origin = geo.corners.find((corner) => corner.number === first)?.index ?? 0;
  const ox = geo.px[origin];
  const oy = geo.py[origin];
  const d = geo.px.map((x, i) => Math.hypot(x - ox, geo.py[i] - oy));
  const max = Math.max(...d);
  const { ramp } = rainShape(weather, lapScale);
  return d.map((value) => weather.rainLap! + ramp * (value / Math.max(1, max)));
}

/** How wet one point of the track is on a given lap (0 dry … peak). */
export function pointWet(arrival: number, weather: Weather, lap: number, lapScale = 1) {
  if (weather.rainLap === null || lap < arrival) return 0;
  const { peak } = weather;
  const { ramp, hold, dry } = rainShape(weather, lapScale);
  const soak = Math.min(0.6, ramp / 2);
  if (lap < arrival + soak) return peak * ((lap - arrival) / soak);
  // The tail of the shower leaves each point in the same order it arrived.
  const leaves = arrival + hold + ramp / 2;
  if (lap < Math.max(arrival + soak, leaves)) return peak;
  return Math.max(0, peak - (lap - Math.max(arrival + soak, leaves)) * dry);
}
