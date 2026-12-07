"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { trackById, withLength, type PitDriver, type PitTeam } from "@/lib/pitwall/data";
import { mulberry32, rollTyreTruth, type Compound, type Stint } from "@/lib/pitwall/model";
import { Race } from "@/lib/pitwall/race";
import { buildTrack, loadCircuits, type TrackGeometry } from "@/lib/pitwall/track";
import { rollWeather } from "@/lib/pitwall/weekend";
import { applyRace, cat, staffOf, trackFor, type Entry, type Finish, type Game } from "@/lib/escuderia/engine";
import { Broadcast, PACES, PACE_HELP, PACE_LABEL, type RaceCar } from "@/lib/escuderia/race";
import { RaceView } from "@/components/pitwall/RaceView";
import { StrategyView } from "@/components/pitwall/WeekendViews";
import type { Act } from "./Escuderia";

const surname = (name: string) => {
  const parts = name.split(" ");
  return parts.length > 2 && /^(de|da|del|van|von)$/i.test(parts[parts.length - 2]) ? parts.slice(-2).join(" ") : parts[parts.length - 1];
};

/* ---------------- Clasificación ---------------- */

export function GridView({ game, grid, onWatch, onSim, onWall }: {
  game: Game; grid: Entry[]; onWatch: () => void; onSim: () => void; onWall: (() => void) | null;
}) {
  const track = trackFor(game);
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
        <button type="button" className="es-mode is-main" onClick={onWatch}>
          <strong>Ver la carrera</strong>
          <span>Vuelta a vuelta, con órdenes a tus pilotos y alguna decisión en el medio.</span>
        </button>
        {onWall ? (
          <button type="button" className="es-mode" onClick={onWall}>
            <strong>Dirigir desde el muro</strong>
            <span>La carrera entera en PitWall: neumáticos, paradas, nafta y radio con tu piloto.</span>
          </button>
        ) : null}
        <button type="button" className="es-mode" onClick={onSim}>
          <strong>Simular</strong>
          <span>Directo al resultado.</span>
        </button>
      </div>
    </section>
  );
}

/* ---------------- Transmisión ---------------- */

const W = 640;
const H = 250;
const R = 92;
const STRAIGHT = W - 2 * R - 60;

/** A point on the stadium-shaped track, fraction 0..1 from the start line. */
function stadium(f: number): [number, number] {
  const perimeter = 2 * STRAIGHT + 2 * Math.PI * R;
  let d = (((f % 1) + 1) % 1) * perimeter;
  const x0 = 30 + R;
  const y0 = 18 + R;
  if (d < STRAIGHT) return [x0 + d, 18];
  d -= STRAIGHT;
  if (d < Math.PI * R) {
    const a = -Math.PI / 2 + d / R;
    return [x0 + STRAIGHT + Math.cos(a) * R, y0 + Math.sin(a) * R];
  }
  d -= Math.PI * R;
  if (d < STRAIGHT) return [x0 + STRAIGHT - d, y0 + R];
  d -= STRAIGHT;
  const a = Math.PI / 2 + d / R;
  return [x0 + Math.cos(a) * R, y0 + Math.sin(a) * R];
}

const SPEEDS = [1, 2, 4];

export function BroadcastView({ game, grid, act, onDone }: { game: Game; grid: Entry[]; act: Act; onDone: () => void }) {
  const race = useMemo(() => new Broadcast(game, grid), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [speed, setSpeed] = useState(1);
  const [paused, setPaused] = useState(false);
  const [, setFrame] = useState(0);
  const progress = useRef(0);
  const state = useRef({ speed, paused });
  state.current = { speed, paused };
  const lapSeconds = 2.6;

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!state.current.paused && !race.prompt && !race.done) {
        progress.current += (dt * state.current.speed) / lapSeconds;
        if (progress.current >= 1) {
          progress.current = 0;
          race.step();
        }
      }
      setFrame((n) => (n + 1) % 1e6);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [race]);

  const finish = () => {
    while (!race.done) {
      if (race.prompt) race.answer(false);
      race.step();
    }
    progress.current = 0;
    setFrame((n) => n + 1);
  };

  const close = () => {
    act((g) => applyRace(g, grid, race.result(), race.notes()));
    onDone();
  };

  const order = race.order;
  const leader = order[0];
  const lapTime = leader.lastLap ?? 90;
  const mine = race.cars.filter((c) => c.e.you);
  const p = race.done ? 0 : progress.current;
  const prompt = race.prompt;
  const promptCar = prompt ? race.cars.find((c) => c.e.id === prompt.carId)! : null;
  const promptFront = prompt ? race.cars.find((c) => c.e.id === prompt.aheadId)! : null;

  return (
    <section className="es-panel es-tv">
      <header className="es-tv-head">
        <div>
          <h2>{trackFor(game).name}</h2>
          <p>{race.done ? "Bandera a cuadros" : race.lap === 0 ? "Largada" : `Vuelta ${Math.min(race.lap + 1, race.laps)} de ${race.laps}`}</p>
        </div>
        <div className="es-tv-controls" role="group" aria-label="Velocidad">
          {!race.done && (
            <>
              <button type="button" aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? "Seguir" : "Pausa"}</button>
              {SPEEDS.map((s) => <button key={s} type="button" aria-pressed={speed === s} onClick={() => setSpeed(s)}>{s}×</button>)}
              <button type="button" onClick={finish}>Ir al final</button>
            </>
          )}
          {race.done && <button type="button" className="pw-primary" onClick={close}>Ver resultado</button>}
        </div>
      </header>
      <div className="es-tv-body">
        <div className="es-tv-track">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Posiciones en pista">
            <rect x={30} y={18} width={W - 60} height={2 * R} rx={R} className="es-tv-asphalt" />
            <rect x={30} y={18} width={W - 60} height={2 * R} rx={R} className="es-tv-line" />
            <line x1={30 + R + 40} x2={30 + R + 40} y1={6} y2={30} className="es-tv-start" />
            {[...order].reverse().filter((c) => !c.out).map((car) => {
              // Gaps drawn wider than they are, so the field reads as a race and not a blob.
              const behind = Math.min(0.92, (race.gap(car) / lapTime) * 2.5);
              const [x, y] = stadium(p - behind + 0.06);
              return (
                <g key={car.e.id} transform={`translate(${x} ${y})`} className={car.e.you ? "es-dot is-you" : "es-dot"}>
                  <circle r={car.e.you ? 8 : 6} fill={car.e.color} />
                  {car.e.you ? <text y={-12}>{surname(car.e.name).slice(0, 3).toUpperCase()}</text> : null}
                </g>
              );
            })}
          </svg>
          <ul className="es-feed" aria-live="polite">
            {[...race.feed].reverse().slice(0, 7).map((item, i) => (
              <li key={race.feed.length - i} className={item.tone ? `is-${item.tone}` : undefined}>
                <small>{item.lap ? `V${item.lap}` : "—"}</small> {item.text}
              </li>
            ))}
          </ul>
        </div>
        <ol className="es-tower">
          {order.map((car, i) => (
            <li key={car.e.id} className={`${car.e.you ? "is-you" : ""}${car.out ? " is-out" : ""}`}>
              <b>{car.out ? "Ab" : i + 1}</b>
              <i style={{ background: car.e.color }} />
              <span>{surname(car.e.name)}</span>
              <code>{car.out ? car.out : i === 0 ? (race.fastest?.id === car.e.id ? "VR" : "") : `+${race.gap(car).toFixed(1)}`}</code>
            </li>
          ))}
        </ol>
      </div>
      <div className="es-pace">
        {mine.map((car) => <PaceCard key={car.e.id} race={race} car={car} position={order.indexOf(car) + 1} />)}
      </div>
      {prompt && promptCar && promptFront && (
        <div className="es-call" role="dialog" aria-label="Decisión">
          <p><b>Vuelta {prompt.lap}.</b> {promptCar.e.name} está pegado a {promptFront.e.name} y no le alcanza para pasarlo limpio.</p>
          <p className="pw-muted">Si se tira: {Math.round(prompt.chance * 100)} % de que salga bien. Si sale mal pierde tiempo, y a veces se tocan.</p>
          <div className="es-actions es-actions-left">
            <button type="button" className="pw-primary" onClick={() => race.answer(true)}>Que se tire</button>
            <button type="button" className="pw-button" onClick={() => race.answer(false)}>Que espere</button>
          </div>
        </div>
      )}
    </section>
  );
}

function PaceCard({ race, car, position }: { race: Broadcast; car: RaceCar; position: number }) {
  const wear = Math.min(100, (car.wear / (0.006 * 1.9 * race.laps)) * 100);
  return (
    <div className={`es-pace-card${car.out ? " is-out" : ""}`}>
      <div className="es-pace-who">
        <i style={{ background: car.e.color }} />
        <strong>{car.e.name}</strong>
        <span>{car.out ? `Abandonó: ${car.out.toLowerCase()}` : `${position}º`}</span>
      </div>
      <div className="es-wear" title="Desgaste de gomas"><span>Gomas</span><i style={{ width: `${100 - wear}%` }} /></div>
      <div className="es-choice" role="group" aria-label={`Ritmo de ${car.e.name}`}>
        {PACES.map((pace) => (
          <button key={pace} type="button" title={PACE_HELP[pace]} aria-pressed={car.pace === pace} disabled={!!car.out || race.done} onClick={() => race.setPace(car.e.id, pace)}>
            {PACE_LABEL[pace]}
          </button>
        ))}
      </div>
    </div>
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

export function WallView({ game, grid, act, onDone }: { game: Game; grid: Entry[]; act: Act; onDone: () => void }) {
  const pitId = trackFor(game).pit!;
  const track = useMemo(() => withLength(trackById(pitId), "short"), [pitId]);
  const setup = useMemo(() => {
    const random = mulberry32(game.seed + game.season * 31 + game.round * 977);
    const truth = rollTyreTruth(random);
    const weather = rollWeather(track, random);
    // A good track engineer knows the tyres; without one you only know the medium.
    const engineer = staffOf(game, "pista");
    const known: Partial<Record<Compound, number>> = engineer && engineer.skill >= 55 ? { SOFT: truth.SOFT, MEDIUM: truth.MEDIUM, HARD: truth.HARD } : { MEDIUM: truth.MEDIUM };
    return { truth, weather, known, seed: Math.floor(random() * 1e9) };
  }, [track]); // eslint-disable-line react-hooks/exhaustive-deps
  const [geo, setGeo] = useState<TrackGeometry | null>(null);
  const [failed, setFailed] = useState(false);
  const [race, setRace] = useState<Race | null>(null);
  const player = grid.find((e) => e.you)!;

  useEffect(() => {
    loadCircuits().then((all) => setGeo(buildTrack(all[track.geo].line))).catch(() => setFailed(true));
  }, [track.geo]);

  const start = (plan: Stint[], fuel: number) => {
    if (!geo) return;
    setRace(new Race({
      track, geo, lang: "es", grid: grid.map((e) => e.id), player: player.id, truth: setup.truth, plan, fuel,
      weather: setup.weather, seed: setup.seed, casual: false, difficulty: "normal", entrants: toPit(grid)
    }));
  };

  const finish = () => {
    if (!race) return;
    const rows = race.results();
    const result: Finish[] = rows.map((row) => (row.retired ? { id: row.car.driver.id, out: row.retired } : { id: row.car.driver.id }));
    act((g) => applyRace(g, grid, result, ["Carrera dirigida desde el muro."]));
    onDone();
  };

  if (failed) return <section className="es-panel"><p>No se pudo cargar el circuito. Probá ver la carrera o simularla.</p><button className="pw-button" type="button" onClick={onDone}>Volver</button></section>;
  if (!geo) return <section className="es-panel"><p className="pw-muted">Cargando el circuito…</p></section>;
  return (
    <div className="pitwall es-wall">
      {race ? (
        <RaceView race={race} title={`${cat(game).name} · ${trackFor(game).name}`} onFinish={finish} />
      ) : (
        <StrategyView track={track} known={setup.known} weather={setup.weather} gridPos={grid.indexOf(player) + 1} editable measured onStart={start}>
          <p className="pw-muted">
            Manejás el auto de {player.name}; el otro corre con la estrategia del equipo.
            {Object.keys(setup.known).length < 3 ? " Sin un ingeniero de pista bueno solo conocés el neumático medio." : ""}
          </p>
        </StrategyView>
      )}
    </div>
  );
}
