"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LAP, type Lang } from "@/lib/formularare/game";

type Circuits = Record<string, { name: string; line: [number, number][] }>;

let cache: Promise<Circuits> | null = null;
const circuits = () => (cache ??= fetch("/maps/f1-circuits.json").then((r) => r.json()));

const W = 1000;
const MAX_H = 560;
const PAD = 40;

/** The day's circuit as an SVG polyline, with the length along it so a distance can be placed on the lap. */
function layout(line: [number, number][]) {
  const lat = line.reduce((s, p) => s + p[1], 0) / line.length;
  const k = Math.cos((lat * Math.PI) / 180);
  const pts = line.map(([x, y]) => [x * k, -y]);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min((W - PAD * 2) / (x1 - x0), (MAX_H - PAD * 2) / (y1 - y0));
  // The picture is as tall as the circuit needs, so a long flat track doesn't leave an empty box.
  const H = Math.max(300, Math.round((y1 - y0) * scale + PAD * 2));
  const ox = (W - (x1 - x0) * scale) / 2;
  const oy = (H - (y1 - y0) * scale) / 2;
  const xy = pts.map(([x, y]) => [ox + (x - x0) * scale, oy + (y - y0) * scale] as [number, number]);
  if (xy.length && (xy[0][0] !== xy[xy.length - 1][0] || xy[0][1] !== xy[xy.length - 1][1])) xy.push(xy[0]);
  const cum = [0];
  for (let i = 1; i < xy.length; i++) cum.push(cum[i - 1] + Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]));
  return { xy, cum, length: cum[cum.length - 1], H };
}

type Layout = ReturnType<typeof layout>;

function at(track: Layout, distance: number) {
  const target = (Math.max(0, Math.min(LAP, distance)) / LAP) * track.length;
  let i = 1;
  while (i < track.cum.length - 1 && track.cum[i] < target) i++;
  const span = track.cum[i] - track.cum[i - 1] || 1;
  const f = (target - track.cum[i - 1]) / span;
  const [a, b] = [track.xy[i - 1], track.xy[i]];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] as const;
}

/** The lap: other players sit where they finished, the player's car moves on with each answer. */
export function RareTrack({ seed, distance, others, lang }: { seed: number; distance: number; others: number[]; lang: Lang }) {
  const [all, setAll] = useState<Circuits | null>(null);
  const [shown, setShown] = useState(distance);
  const frame = useRef(0);
  const from = useRef(distance);

  useEffect(() => { void circuits().then(setAll).catch(() => undefined); }, []);

  // Glide from the old distance to the new one.
  useEffect(() => {
    const start = performance.now();
    const begin = from.current;
    cancelAnimationFrame(frame.current);
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / 1100);
      const eased = 1 - Math.pow(1 - p, 3);
      const value = begin + (distance - begin) * eased;
      from.current = value;
      setShown(value);
      if (p < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [distance]);

  const entry = useMemo(() => {
    if (!all) return null;
    const keys = Object.keys(all).sort();
    const key = keys[seed % keys.length];
    return { name: all[key].name, track: layout(all[key].line) };
  }, [all, seed]);

  const passed = others.filter((x) => x < shown).length;

  if (!entry) return <div className="fr-track is-empty" aria-hidden="true" />;
  const { track, name } = entry;
  const done = (Math.min(LAP, shown) / LAP) * track.length;
  const car = at(track, shown);
  const flag = at(track, 0);
  const path = track.xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

  return (
    <figure className="fr-track">
      <svg viewBox={`0 0 ${W} ${track.H}`} role="img" aria-label={lang === "en" ? `${name}: you are at ${Math.round(shown)} of ${LAP}` : `${name}: vas en ${Math.round(shown)} de ${LAP}`}>
        <path d={path} className="fr-track-base" />
        <path d={path} className="fr-track-done" strokeDasharray={`${done} ${track.length}`} />
        <rect x={flag[0] - 11} y={flag[1] - 11} width={22} height={22} className="fr-track-flag" />
        {others.map((value, i) => {
          const [x, y] = at(track, value);
          // Several players on the same mark spread a little so they read as a group.
          const jitter = ((i * 37) % 13) - 6;
          return <circle key={i} cx={x + jitter} cy={y - jitter} r={9} className={value < shown ? "fr-other is-passed" : "fr-other"} />;
        })}
        <circle cx={car[0]} cy={car[1]} r={16} className="fr-car" />
      </svg>
      <figcaption>
        <span>{name}</span>
        {others.length ? <span>{lang === "en" ? `Passed ${passed} of ${others.length}` : `Pasaste a ${passed} de ${others.length}`}</span> : null}
      </figcaption>
    </figure>
  );
}
