"use client";

import { useEffect, useMemo, useState } from "react";
import { trackById, withLength, type PitDriver, type PitTeam, type PitTrack } from "@/lib/pitwall/data";
import { RACE_FUEL, mulberry32, rollTyreTruth, type Compound, type Stint } from "@/lib/pitwall/model";
import { Race } from "@/lib/pitwall/race";
import { buildTrack, loadCircuits, type CarKind, type TrackGeometry } from "@/lib/pitwall/track";
import { rollWeather } from "@/lib/pitwall/weekend";
import { applyRace, cat, staffOf, trackFor, type Entry, type Finish, type Game } from "@/lib/escuderia/engine";
import type { CatId } from "@/lib/escuderia/data";
import { RaceView } from "@/components/pitwall/RaceView";
import { StrategyView } from "@/components/pitwall/WeekendViews";
import type { Act } from "./Escuderia";

const surname = (name: string) => {
  const parts = name.split(" ");
  return parts.length > 2 && /^(de|da|del|van|von)$/i.test(parts[parts.length - 2]) ? parts.slice(-2).join(" ") : parts[parts.length - 1];
};

/* ---------------- Clasificación ---------------- */

export function GridView({ game, grid, onRace, onSim }: {
  game: Game; grid: Entry[]; onRace: () => void; onSim: () => void;
}) {
  const track = trackFor(game);
  const noPits = NO_PITS.includes(game.cat);
  return (
    <section className="es-panel es-quali">
      <header className="es-panel-head">
        <h2>Clasificación · {track.name}</h2>
        <p>Así larga la carrera. Elegí cómo la querés vivir.</p>
      </header>
      <ol className="es-gridlist">
        {grid.map((e, i) => (
          <li key={e.id} className={e.you ? "is-you" : undefined}>
            <b>{i + 1}</b>
            <i style={{ background: e.color }} />
            <span>{e.name}</span>
            <small>{e.team}</small>
          </li>
        ))}
      </ol>
      <div className="es-modes">
        <button type="button" className="es-mode is-main" onClick={onRace}>
          <strong>Correr la carrera</strong>
          <span>{noPits
            ? "En la pista, desde el muro: ritmo, gomas, límites de pista y radio con tu piloto. Sin paradas."
            : "Desde el muro, como en PitWall: neumáticos, paradas, nafta, clima y radio con tu piloto."}</span>
        </button>
        <button type="button" className="es-mode" onClick={onSim}>
          <strong>Simular</strong>
          <span>Directo al resultado.</span>
        </button>
      </div>
    </section>
  );
}

/* ---------------- Desde el muro (PitWall) ---------------- */

/** Maps a 0–100 car or driver score of the category onto PitWall's team performance and driver rating. */
function toPit(entries: Entry[]) {
  const used = new Set<string>();
  return entries.map((e) => {
    let code = surname(e.name).normalize("NFD").replace(/[̀-ͯ]/g, "").slice(0, 3).toUpperCase();
    for (let n = 1; used.has(code); n++) code = code.slice(0, 2) + n;
    used.add(code);
    const team: PitTeam = { id: e.teamId, name: e.team, color: e.color, perf: 72 + Math.max(-10, Math.min(115, e.car)) * 0.23 };
    const driver: PitDriver = { id: e.id, name: e.name, code, team: e.teamId, rating: 74 + Math.max(-20, Math.min(120, e.driver)) * 0.22 };
    return { driver, team };
  });
}

/** Sprint categories: one set of tyres, no stops. */
export const NO_PITS: CatId[] = ["kart", "f4"];
const KIND: Record<CatId, CarKind> = { kart: "kart", f4: "f4", f3: "f1", f2: "f1", f1: "f1" };
const SPRINT_LAPS: Partial<Record<CatId, number>> = { kart: 12, f4: 14 };

let esCircuits: Promise<Record<string, { name: string; line: [number, number][] }>> | null = null;
/** PitWall's Formula 1 circuits plus Escudería's kartódromos and Argentine autódromos. */
function loadAll() {
  esCircuits ??= Promise.all([loadCircuits(), fetch("/maps/escuderia-circuits.json").then((r) => r.json())]).then(([a, b]) => ({ ...a, ...b }));
  return esCircuits;
}

/** The race as PitWall runs it: a Grand Prix circuit, or a sprint on a kartódromo or an Argentine autódromo. */
function pitTrackOf(game: Game, geo: TrackGeometry): PitTrack {
  const track = trackFor(game);
  if (track.pit) return withLength(trackById(track.pit), "short");
  const kart = game.cat === "kart";
  const load: PitTrack["load"] = track.twist >= 6 ? [1.05, 0.98, 1.02, 0.95] : [0.97, 0.97, 1.04, 1.02];
  return {
    id: `es-${track.geo}`, geo: track.geo!, es: track.name, en: track.name, laps: SPRINT_LAPS[game.cat] ?? 14,
    baseLap: Math.round(geo.lapTime * 1.04 * 10) / 10,
    // A medium lasts the race at standard pace; pushing all the way finds the cliff in the last laps.
    abrasion: 0.85 + track.bumps * 0.015,
    overtake: kart ? 0.3 : 0.5, pitLoss: 30, trackTemp: 38, rain: 0, incidents: kart ? 1.3 : 1.1, load, lapScale: 1
  };
}

export function WallView({ game, grid, act, onDone }: { game: Game; grid: Entry[]; act: Act; onDone: () => void }) {
  const esTrack = trackFor(game);
  const noPits = NO_PITS.includes(game.cat);
  const [geo, setGeo] = useState<TrackGeometry | null>(null);
  const [failed, setFailed] = useState(false);
  const [race, setRace] = useState<Race | null>(null);
  const player = grid.find((e) => e.you)!;
  const geoKey = esTrack.pit ? trackById(esTrack.pit).geo : esTrack.geo;

  useEffect(() => {
    if (!geoKey) { setFailed(true); return; }
    loadAll().then((all) => setGeo(buildTrack(all[geoKey].line, KIND[game.cat]))).catch(() => setFailed(true));
  }, [geoKey, game.cat]);

  const setup = useMemo(() => {
    if (!geo) return null;
    const track = pitTrackOf(game, geo);
    const random = mulberry32(game.seed + game.season * 31 + game.round * 977);
    const truth = rollTyreTruth(random);
    const weather = rollWeather(track, random);
    // A good track engineer knows the tyres; without one you only know the medium.
    const engineer = staffOf(game, "pista");
    const known: Partial<Record<Compound, number>> = engineer && engineer.skill >= 55 ? { SOFT: truth.SOFT, MEDIUM: truth.MEDIUM, HARD: truth.HARD } : { MEDIUM: truth.MEDIUM };
    return { track, truth, weather, known, seed: Math.floor(random() * 1e9) };
  }, [geo]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = (plan: Stint[], fuel: number) => {
    if (!geo || !setup) return;
    setRace(new Race({
      track: setup.track, geo, lang: "es", grid: grid.map((e) => e.id), player: player.id, truth: setup.truth, plan, fuel,
      weather: setup.weather, seed: setup.seed, casual: false, difficulty: "normal", entrants: toPit(grid), noPits
    }));
  };

  // Sprints go straight to the lights: one set of mediums and a full tank.
  useEffect(() => {
    if (noPits && setup && !race) start([{ compound: "MEDIUM", laps: setup.track.laps }], RACE_FUEL * 1.2);
  }, [setup]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = () => {
    if (!race) return;
    const rows = race.results();
    const result: Finish[] = rows.map((row) => (row.retired ? { id: row.car.driver.id, out: row.retired } : { id: row.car.driver.id }));
    act((g) => applyRace(g, grid, result, ["Carrera corrida desde el muro."]));
    onDone();
  };

  if (failed) return <section className="es-panel"><p>No se pudo cargar el circuito. Probá simular la carrera.</p><button className="pw-button" type="button" onClick={onDone}>Volver</button></section>;
  if (!geo || !setup) return <section className="es-panel"><p className="pw-muted">Cargando el circuito…</p></section>;
  return (
    <div className="pitwall es-wall">
      {race ? (
        <RaceView race={race} title={`${cat(game).name} · ${esTrack.name}`} onFinish={finish} />
      ) : (
        <StrategyView track={setup.track} known={setup.known} weather={setup.weather} gridPos={grid.indexOf(player) + 1} editable measured onStart={start}>
          <p className="pw-muted">
            Manejás el auto de {player.name}; el otro corre con la estrategia del equipo.
            {Object.keys(setup.known).length < 3 ? " Sin un ingeniero de pista bueno solo conocés el neumático medio." : ""}
          </p>
        </StrategyView>
      )}
    </div>
  );
}
