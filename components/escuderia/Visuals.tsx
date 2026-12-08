"use client";

import { useEffect, useState } from "react";
import { CATEGORIES, type CatId } from "@/lib/escuderia/data";
import { GARAGE_PER_CAR, WORKSHOP_PLACES, buyGarage, cat, garageCost, garageNeed, garagePlaces, money, teamStandings, trackFor, YOU, type Game, type SeasonLog } from "@/lib/escuderia/engine";
import type { Act } from "./Escuderia";
import { geoKey, loadEsCircuits, outlinePath } from "@/lib/escuderia/circuits";

/* ---------- tab icons ---------- */

const ICONS: Record<string, string> = {
  // Chequered flag
  fecha: "M5 21V4M5 4h12l-2 4 2 4H5M9 4v8M13 4v8M5 8h12",
  // Wrench
  taller: "M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.8-.7-.7-2.8z",
  // Car, top view
  auto: "M9 3h6l1 5v8l-1 5H9l-1-5V8zM5 6h3M16 6h3M5 18h3M16 18h3M10 10h4",
  // Shopping bag
  tienda: "M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2",
  // Helmet
  equipo: "M4 15a8 8 0 0 1 16-2v4H9l-2 3H5a1 1 0 0 1-1-1zM12 13h8",
  // Handshake-ish: two overlapping tags
  sponsors: "M3 12l6-6h6v6l-6 6zM11 4h6v6M12 9h.01",
  // Bars
  finanzas: "M4 20h16M7 16v-5M12 16V7M17 16v-8"
};

export function TabIcon({ id }: { id: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className="es-tab-icon">
      <path d={ICONS[id]} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ---------- circuit outlines ---------- */

type Outlines = Record<string, { line: [number, number][] }>;
function useOutlines() {
  const [outlines, setOutlines] = useState<Outlines | null>(null);
  useEffect(() => {
    let alive = true;
    loadEsCircuits().then((o) => alive && setOutlines(o)).catch(() => {});
    return () => { alive = false; };
  }, []);
  return outlines;
}

/** The season as a row of circuits: where the team finished, and the race coming up. */
export function SeasonStrip({ game }: { game: Game }) {
  const outlines = useOutlines();
  const c = cat(game);
  const standings = teamStandings(game);
  const pos = standings.findIndex((t) => t.id === YOU) + 1;
  const done = game.phase === "summary" ? c.rounds : game.round;
  return (
    <div className="es-season">
      <ol className="es-strip" aria-label="Calendario">
        {Array.from({ length: c.rounds }, (_, i) => {
          const track = trackFor(game, i);
          const key = geoKey(track);
          const line = key ? outlines?.[key]?.line : undefined;
          const state = i < done ? "done" : i === done ? "next" : "later";
          const result = i < done ? game.results?.[i] : undefined;
          return (
            <li key={i} className={`is-${state}`} title={track.name}>
              <svg viewBox="0 0 40 40" aria-hidden="true">
                {line ? <path d={outlinePath(line, 40, 3)} /> : <circle cx="20" cy="20" r="12" />}
              </svg>
              <span>{state === "done" ? (result === undefined ? "✓" : result === null ? "Ab." : `${result}º`) : state === "next" ? "Próxima" : `F${i + 1}`}</span>
            </li>
          );
        })}
      </ol>
      {done > 0 && <p className="es-standing"><b>{pos}º</b> en el campeonato de equipos · {standings[pos - 1]?.points ?? 0} pts</p>}
    </div>
  );
}

/** The next circuit, big, for the race weekend panel. */
export function TrackMap({ game }: { game: Game }) {
  const outlines = useOutlines();
  const key = geoKey(trackFor(game));
  const line = key ? outlines?.[key]?.line : undefined;
  if (!line) return null;
  return (
    <svg className="es-trackmap" viewBox="0 0 160 160" role="img" aria-label={`Trazado de ${trackFor(game).name}`}>
      <path d={outlinePath(line, 160, 10)} />
    </svg>
  );
}

/* ---------- drivers ---------- */

/** A helmet painted in the team's colours. */
export function Helmet({ colors }: { colors: [string, string, string] }) {
  return (
    <svg className="es-helmet" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M4 20a12 12 0 0 1 24-3v6H14l-3 4H6a2 2 0 0 1-2-2z" fill={colors[0]} stroke="#000" strokeWidth="1" />
      <path d="M6 15c5-1 12-1 20 2" stroke={colors[1]} strokeWidth="3" fill="none" />
      <path d="M17 17h11v5H15z" fill="#111" />
      <path d="M17 18h10" stroke={colors[2]} strokeWidth="1" />
    </svg>
  );
}

/* ---------- finances ---------- */

/** Net result of the last rounds, oldest on the left. */
export function CashChart({ game }: { game: Game }) {
  const rows = game.ledger.slice(0, 14).reverse().map((entry) => ({
    label: entry.label,
    net: entry.lines.reduce((sum, [, v]) => sum + v, 0)
  }));
  if (rows.length < 2) return null;
  const max = Math.max(...rows.map((r) => Math.abs(r.net)), 1);
  const w = 100 / rows.length;
  const hasNeg = rows.some((r) => r.net < 0);
  const zero = hasNeg ? 50 : 96;
  const scale = hasNeg ? 46 : 92;
  return (
    <figure className="es-cash">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Resultado neto de las últimas fechas">
        <line x1="0" x2="100" y1={zero} y2={zero} />
        {rows.map((r, i) => {
          const h = (Math.abs(r.net) / max) * scale;
          return (
            <rect key={i} x={i * w + w * 0.18} width={w * 0.64} y={r.net >= 0 ? zero - h : zero} height={Math.max(h, 0.6)} className={r.net >= 0 ? "is-good" : "is-bad"}>
              <title>{`${r.label}: ${r.net >= 0 ? "+" : "−"}${money(Math.abs(r.net))}`}</title>
            </rect>
          );
        })}
      </svg>
      <figcaption>Resultado neto de cada fecha y cierre de temporada, de la más vieja a la última.</figcaption>
    </figure>
  );
}

const LEVEL: Record<CatId, number> = { kart: 1, f4: 2, f3: 3, f2: 4, f1: 5 };

/** Season by season, how high the team climbed and where it finished. */
export function Career({ history }: { history: SeasonLog[] }) {
  if (!history.length) return null;
  return (
    <ol className="es-career" aria-label="Temporadas">
      {history.map((h) => (
        <li key={h.season} title={`Temporada ${h.season}: ${h.pos}º, ${h.points} pts, ${h.wins} victorias`}>
          <div className="es-career-bar" style={{ height: `${LEVEL[h.cat] * 20}%` }} data-cat={h.cat}>
            <b>{h.pos}º</b>
          </div>
          <span>{CATEGORIES.find((c) => c.id === h.cat)?.short ?? h.cat}</span>
          <small>T{h.season}</small>
        </li>
      ))}
    </ol>
  );
}

/* ---------- guardería ---------- */

/** The guardería as boxes: each program car takes its share; two karts fit in one place. */
export function GaragePanel({ game, act }: { game: Game; act: Act }) {
  const places = garagePlaces(game);
  // Each place has two halves. Formula cars take whole places; karts fill any free half.
  const halves: (string | null)[] = Array(places * 2).fill(null);
  const whole: { label: string; places: number }[] = [];
  let karts = 0;
  for (const p of game.programs ?? []) {
    const c = CATEGORIES.find((k) => k.id === p.cat)!;
    if (p.cat === "kart") karts += c.cars;
    else for (let i = 0; i < c.cars; i++) whole.push({ label: c.short, places: GARAGE_PER_CAR[p.cat] });
  }
  let at = 0;
  for (const car of whole) for (let k = 0; k < car.places * 2 && at < halves.length; k++) halves[at++] = car.label;
  for (let i = 0; i < halves.length && karts > 0; i++) if (!halves[i]) { halves[i] = "Kart"; karts--; }
  const cost = garageCost(game);
  return (
    <section className="es-panel es-garage">
      <header className="es-panel-head">
        <h2>Guardería</h2>
        <p>Donde viven los autos de los equipos aparte. Un lugar guarda dos karts, un Fórmula 4 o un Fórmula 3; un Fórmula 2 o un Fórmula 1 ocupan dos. El auto principal va en el taller, que tiene {WORKSHOP_PLACES} lugares.</p>
      </header>
      <ol className="es-garage-grid" aria-label={`${places} lugares`}>
        {Array.from({ length: places }, (_, i) => (
          <li key={i}>
            {halves[i * 2] && halves[i * 2] !== "Kart" && halves[i * 2] === halves[i * 2 + 1]
              ? <span className="is-full is-whole">{halves[i * 2]}</span>
              : [halves[i * 2], halves[i * 2 + 1]].map((label, h) => <span key={h} className={label ? "is-full" : undefined}>{label ?? ""}</span>)}
          </li>
        ))}
      </ol>
      <p className="pw-muted">Ocupados {garageNeed(game).toLocaleString("es-AR")} de {places}.</p>
      <div className="es-actions es-actions-left">
        <button type="button" className="pw-button" disabled={game.money < cost} onClick={() => act(buyGarage)}>Ampliar un lugar · {money(cost)}</button>
      </div>
    </section>
  );
}
