import { trackById } from "@/lib/pitwall/data";
import { loadCircuits } from "@/lib/pitwall/track";
import type { Track } from "./data";

type Outline = { name: string; line: [number, number][] };
let all: Promise<Record<string, Outline>> | null = null;

/** PitWall's Formula 1 circuits plus Escudería's kartódromos and Argentine autódromos, keyed by geo id. */
export function loadEsCircuits() {
  all ??= Promise.all([loadCircuits(), fetch("/maps/escuderia-circuits.json").then((r) => r.json())]).then(([a, b]) => ({ ...a, ...b }));
  return all;
}

/** Key of a calendar track in the circuit maps. */
export function geoKey(track: Track): string | null {
  if (track.geo) return track.geo;
  if (track.pit) {
    try {
      return trackById(track.pit).geo;
    } catch {
      return null;
    }
  }
  return null;
}

/** Projects a lon/lat outline into an SVG path that fits a size × size box. */
export function outlinePath(line: [number, number][], size: number, pad = 4) {
  if (line.length < 2) return "";
  const lat0 = (line.reduce((s, p) => s + p[1], 0) / line.length) * (Math.PI / 180);
  const pts = line.map(([lon, lat]) => [lon * Math.cos(lat0), -lat]);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  const k = (size - pad * 2) / span;
  const ox = pad + (size - pad * 2 - (maxX - minX) * k) / 2;
  const oy = pad + (size - pad * 2 - (maxY - minY) * k) / 2;
  return pts.map(([x, y], i) => `${i ? "L" : "M"}${(ox + (x - minX) * k).toFixed(1)} ${(oy + (y - minY) * k).toFixed(1)}`).join(" ") + "Z";
}
