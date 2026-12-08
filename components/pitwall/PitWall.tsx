"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PIT_DRIVERS, PIT_TEAMS, PIT_TRACKS, RACE_LENGTHS, championshipCalendar, lapsFor, teamOf, trackById, withLength, type PitTrack, type RaceLength } from "@/lib/pitwall/data";
import { mulberry32, rollTyreTruth, type Compound, type Stint, type TyreTruth } from "@/lib/pitwall/model";
import { DIFFICULTIES, Race, type Difficulty, type Weather } from "@/lib/pitwall/race";
import { buildTrack, loadCircuits, type TrackGeometry } from "@/lib/pitwall/track";
import { quickGrid, rollWeather } from "@/lib/pitwall/weekend";
import { SHARE_ID, parseSharedRace, type SharedRace } from "@/lib/pitwall/shared";
import { GameTutorial, TutorialButton } from "@/components/games/GameTutorial";
import { PITWALL_TUTORIAL } from "@/components/games/tutorials";
import { FlagIcon, ShuffleIcon, SignalHighIcon, SignalLowIcon, SignalMediumIcon } from "./icons";
import { DriverFace, ResultTable, ShareRace, Verdict, pointsFor, resultSummary, type ResultRow } from "./RaceResult";
import { RaceView } from "./RaceView";
import { LangContext, useDocumentLang, useLang } from "./ui";
import { GridPreview, Practice, QualifyingView, StrategyView } from "./WeekendViews";

type GameMode = "casual" | "pro" | "champ";

/** Each mode shows its own screen in play: the race in 3D, qualifying, the championship table. */
const MODE_SHOTS: Record<GameMode, string> = {
  casual: "/games/pitwall/modes/casual.jpg",
  pro: "/games/pitwall/modes/pro.jpg",
  champ: "/games/pitwall/modes/champ.jpg"
};

function TrackThumb({ id, className }: { id: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={`pw-track-thumb${className ? ` ${className}` : ""}`} src={`/games/pitwall/tracks/${id}.svg`} alt="" loading="lazy" />;
}
type Phase = "practice" | "quali" | "strategy" | "race" | "results";

type Champ = {
  v: 1;
  rounds: string[];
  round: number;
  driver: string;
  weekend: boolean;
  /** Race distance for every round; older saves have none and run the short race. */
  length?: RaceLength;
  difficulty?: Difficulty;
  points: Record<string, number>;
  /** Fixes each round's weekend, so leaving and coming back does not reroll the weather or the grid. */
  seed?: number;
  log: { track: string; grid: number; pos: number | null; points: number }[];
};

type Weekend = {
  mode: GameMode;
  track: PitTrack;
  driver: string;
  seed: number;
  truth: TyreTruth;
  weather: Weather;
  known: Partial<Record<Compound, number>>;
  grid: string[] | null;
  phase: Phase;
  weekendFormat: boolean;
  length: RaceLength;
  difficulty: Difficulty;
  /** A shared race replayed: the same race luck as the one that was shared. */
  raceSeed?: number;
};

/** The shared race the player came from, to compare at the end. */
type Challenge = { track: string; driver: string; pos: number | null };

const SAVE_KEY = "telemetry-one:pitwall:championship";

function loadChamp(): Champ | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    const data = raw ? (JSON.parse(raw) as Champ) : null;
    return data?.v === 1 ? data : null;
  } catch {
    return null;
  }
}

function roundSeed(champ: Champ) {
  return ((champ.seed ?? 0) + champ.round * 7919) % 1e9;
}

function saveChamp(champ: Champ | null) {
  try {
    if (champ) localStorage.setItem(SAVE_KEY, JSON.stringify(champ));
    else localStorage.removeItem(SAVE_KEY);
  } catch {
    // Private mode: the championship simply won't survive a reload.
  }
}

export function PitWall() {
  const lang = useDocumentLang();
  return (
    <LangContext.Provider value={lang}>
      <Game />
    </LangContext.Provider>
  );
}

function newWeekend(mode: GameMode, base: PitTrack, driver: string, weekendFormat: boolean, length: RaceLength, difficulty: Difficulty, fixedSeed?: number, raceSeed?: number): Weekend {
  const track = withLength(base, length);
  const seed = fixedSeed ?? Math.floor(Math.random() * 1e9);
  const random = mulberry32(seed ^ 0x9e3779b9);
  const truth = rollTyreTruth(random);
  const weather = rollWeather(track, random);
  const known = mode === "casual" ? { SOFT: truth.SOFT, MEDIUM: truth.MEDIUM, HARD: truth.HARD } : {};
  const phase: Phase = weekendFormat ? "practice" : "strategy";
  return { mode, track, driver, seed, truth, weather, known, grid: weekendFormat ? null : quickGrid(track, random).map((e) => e.id), phase, weekendFormat, length, difficulty, raceSeed };
}

function Game() {
  const { t, lang } = useLang();
  const [screen, setScreen] = useState<"menu" | "setup" | "weekend" | "standings">("menu");
  const [mode, setMode] = useState<GameMode>("casual");
  const [champ, setChamp] = useState<Champ | null>(null);
  const [weekend, setWeekend] = useState<Weekend | null>(null);
  const [race, setRace] = useState<Race | null>(null);
  const [results, setResults] = useState<ResultRow[] | null>(null);
  const [geo, setGeo] = useState<TrackGeometry | null>(null);
  const [geoError, setGeoError] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => setChamp(loadChamp()), []);

  // A shared race link (/juegos/pitwall?carrera=<id>) starts that same weekend: same GP, driver, grid, weather and luck.
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("carrera");
    if (!id || !SHARE_ID.test(id)) return;
    window.history.replaceState(null, "", window.location.pathname);
    fetch(`/api/pitwall/carreras/${id}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        const shared = parseSharedRace(data);
        if (!shared) return;
        const mine = shared.rows.find((row) => row.id === shared.driver)!;
        setChallenge({ track: shared.track, driver: shared.driver, pos: mine.pos });
        startWeekend(shared.casual ? "casual" : "pro", shared.track, shared.driver, shared.weekend, shared.length, shared.difficulty, shared.seed, shared.raceSeed);
      })
      .catch(() => undefined);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Each new step starts at the top of the game, with the site header out of the way.
  const phase = weekend?.phase;
  useEffect(() => {
    if (screen === "menu") return;
    top.current?.scrollIntoView({ block: "start" });
  }, [screen, phase]);

  useEffect(() => {
    if (!weekend) return;
    setGeo(null);
    setGeoError(false);
    loadCircuits()
      .then((all) => setGeo(buildTrack(all[weekend.track.geo].line)))
      .catch(() => setGeoError(true));
  }, [weekend?.track.geo]); // eslint-disable-line react-hooks/exhaustive-deps

  const random = useMemo(() => (weekend ? mulberry32(weekend.seed) : Math.random), [weekend?.seed]); // eslint-disable-line react-hooks/exhaustive-deps

  const scrollTop = () => top.current?.scrollIntoView({ block: "start" });
  const go = (patch: Partial<Weekend>) => {
    setWeekend((current) => (current ? { ...current, ...patch } : current));
    scrollTop();
  };

  const startWeekend = (m: GameMode, trackId: string | null, driver: string, format: boolean, length: RaceLength, difficulty: Difficulty, seed?: number, raceSeed?: number) => {
    const track = trackId ? trackById(trackId) : PIT_TRACKS[Math.floor(Math.random() * PIT_TRACKS.length)];
    setWeekend(newWeekend(m, track, driver, format, length, difficulty, seed, raceSeed));
    setRace(null);
    setResults(null);
    setScreen("weekend");
    scrollTop();
  };

  const startRace = (plan: Stint[], fuel: number) => {
    if (!weekend || !geo || !weekend.grid) return;
    setRace(new Race({
      track: weekend.track, geo, lang, grid: weekend.grid, player: weekend.driver, truth: weekend.truth,
      plan, fuel, weather: weekend.weather, seed: weekend.raceSeed ?? weekend.seed + 7, casual: weekend.mode === "casual", difficulty: weekend.difficulty
    }));
    go({ phase: "race" });
  };

  // Same race again from the grid: same plan and fuel, new luck (championship rounds keep theirs).
  const attempts = useRef(0);
  const restartRace = () => {
    if (!race || !weekend) return;
    attempts.current += 1;
    const seed = weekend.mode === "champ" ? race.cfg.seed : weekend.seed + 7 + attempts.current * 7919;
    setRace(new Race({ ...race.cfg, plan: race.cfg.plan.map((stint) => ({ ...stint })), seed }));
    setResults(null);
    go({ phase: "race" });
  };

  const finishRace = () => {
    if (!race || !weekend) return;
    let scored = 0;
    const rows: ResultRow[] = race.results().map((row) => {
      const pos = row.retired ? null : ++scored;
      return {
        id: row.car.driver.id, pos, gap: row.gap, lapsDown: row.lapsDown, retired: row.retired,
        stints: row.car.stints.map((s) => s.compound), points: pointsFor(pos), grid: row.car.grid, best: row.car.bestLap
      };
    });
    setResults(rows);
    if (weekend.mode === "champ" && champ) {
      const points = { ...champ.points };
      for (const row of rows) points[row.id] = (points[row.id] ?? 0) + row.points;
      const mine = rows.find((row) => row.id === champ.driver)!;
      const next: Champ = { ...champ, round: champ.round + 1, points, log: [...champ.log, { track: weekend.track.id, grid: mine.grid, pos: mine.pos, points: mine.points }] };
      setChamp(next);
      saveChamp(next);
    }
    go({ phase: "results" });
  };

  const startChampionship = (count: number, driver: string, format: boolean, length: RaceLength, difficulty: Difficulty) => {
    const next: Champ = { v: 1, rounds: championshipCalendar(count), round: 0, driver, weekend: format, length, difficulty, points: {}, log: [], seed: Math.floor(Math.random() * 1e9) };
    setChamp(next);
    saveChamp(next);
    startWeekend("champ", next.rounds[0], driver, format, length, difficulty, roundSeed(next));
  };

  const nextRound = (c: Champ) => {
    if (c.round >= c.rounds.length) {
      setScreen("standings");
      return;
    }
    let current = c;
    if (current.seed === undefined) {
      current = { ...c, seed: Math.floor(Math.random() * 1e9) };
      setChamp(current);
      saveChamp(current);
    }
    startWeekend("champ", current.rounds[current.round], current.driver, current.weekend, current.length ?? "short", current.difficulty ?? "normal", roundSeed(current));
  };

  const title = weekend ? (lang === "en" ? weekend.track.en : weekend.track.es) : "";

  return (
    <div className="pitwall" ref={top}>
      <GameTutorial id="pitwall" name="PitWall" steps={PITWALL_TUTORIAL} />
      {screen === "menu" && (
        <Menu
          champ={champ}
          onPick={(m) => { setMode(m); setScreen("setup"); scrollTop(); }}
          onContinue={() => champ && nextRound(champ)}
          onStandings={() => setScreen("standings")}
        />
      )}
      {screen === "setup" && (
        <Setup
          mode={mode}
          onBack={() => setScreen("menu")}
          onStart={(trackId, driver, count, format, length, difficulty) => {
            if (mode === "champ") startChampionship(count, driver, format, length, difficulty);
            else startWeekend(mode, trackId, driver, mode === "pro", length, difficulty);
          }}
        />
      )}
      {screen === "standings" && champ && (
        <Standings champ={champ} onMenu={() => setScreen("menu")} onNext={() => nextRound(champ)} onAbandon={() => { saveChamp(null); setChamp(null); setScreen("menu"); }} />
      )}
      {screen === "weekend" && weekend && (
        <>
          <WeekendBar weekend={weekend} champ={weekend.mode === "champ" ? champ : null} onQuit={() => { setRace(null); setWeekend(null); setScreen("menu"); }} />
          {geoError ? <p className="replay-error">{t("No se pudo cargar el circuito. Probá de nuevo.", "Couldn't load the circuit. Try again.")}</p> : null}
          {!geo && !geoError ? <p className="replay-loading">{t("Cargando el circuito…", "Loading the circuit…")}</p> : null}
          {geo && weekend.phase === "practice" && (
            <Practice track={weekend.track} truth={weekend.truth} driver={weekend.driver} random={random} known={weekend.known} setKnown={(known) => setWeekend({ ...weekend, known })} onDone={() => go({ phase: "quali" })} />
          )}
          {geo && weekend.phase === "quali" && (
            <QualifyingView track={weekend.track} driver={weekend.driver} random={random} onDone={(grid) => go({ grid, phase: "strategy" })} />
          )}
          {geo && weekend.phase === "strategy" && weekend.grid && (
            <StrategyView
                track={weekend.track}
                known={weekend.known}
                weather={weekend.weather}
                gridPos={weekend.grid.indexOf(weekend.driver) + 1}
                editable={weekend.mode !== "casual"}
                measured={weekend.mode !== "casual"}
                onStart={startRace}
              >
                {!weekend.weekendFormat ? <GridPreview grid={weekend.grid} player={weekend.driver} /> : null}
              </StrategyView>
          )}
          {weekend.phase === "race" && race && <RaceView key={race.cfg.seed} race={race} title={title} onFinish={finishRace} onRestart={restartRace} />}
          {weekend.phase === "results" && results && (
            <Results
              rows={results}
              weekend={weekend}
              title={title}
              champ={weekend.mode === "champ" ? champ : null}
              share={{
                v: 1, track: weekend.track.id, driver: weekend.driver, length: weekend.length, difficulty: weekend.difficulty,
                weekend: weekend.weekendFormat, casual: weekend.mode === "casual", seed: weekend.seed, raceSeed: race?.cfg.seed ?? weekend.seed + 7,
                rows: results.map(({ id, pos, grid, retired, gap, lapsDown, stints, best }) => ({ id, pos, grid, retired, gap, lapsDown, stints, best }))
              }}
              challenge={challenge}
              onRestart={restartRace}
              onOther={() => startWeekend(weekend.mode, PIT_TRACKS.filter((track) => track.id !== weekend.track.id)[Math.floor(Math.random() * (PIT_TRACKS.length - 1))].id, weekend.driver, weekend.weekendFormat, weekend.length, weekend.difficulty)}
              onMenu={() => { setWeekend(null); setScreen("menu"); }}
              onStandings={() => setScreen("standings")}
            />
          )}
        </>
      )}
    </div>
  );
}

function Menu({ champ, onPick, onContinue, onStandings }: { champ: Champ | null; onPick: (m: GameMode) => void; onContinue: () => void; onStandings: () => void }) {
  const { t } = useLang();
  const modes: [GameMode, string, string][] = [
    ["casual", "Casual", t("Una carrera. La estrategia viene armada: vos das las órdenes desde el muro.", "One race. The strategy is ready: you give the orders from the pit wall.")],
    ["pro", "Pro", t("Un fin de semana: tandas largas, clasificación, estrategia propia y carrera.", "A full weekend: long runs, qualifying, your own strategy and the race.")],
    ["champ", t("Campeonato", "Championship"), t("5, 10 o todas las fechas. Puntos, tabla de pilotos y de constructores.", "5, 10 or every round. Points, drivers' and constructors' standings.")]
  ];
  const active = champ && champ.round < champ.rounds.length;
  return (
    <div className="pw-menu">
      <div className="pw-modes-list">
        {modes.map(([m, label, copy]) => (
          <button key={m} type="button" className="pw-mode-row" onClick={() => onPick(m)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={MODE_SHOTS[m]} alt="" />
            <span className="pw-mode-copy">
              <b>{label}</b>
              <span>{copy}</span>
            </span>
          </button>
        ))}
        {champ ? (
          <div className="pw-continue">
            <span>{active
              ? t(`Campeonato en curso: fecha ${champ.round + 1} de ${champ.rounds.length}, con ${PIT_DRIVERS.find((d) => d.id === champ.driver)?.name}.`, `Championship in progress: round ${champ.round + 1} of ${champ.rounds.length}, with ${PIT_DRIVERS.find((d) => d.id === champ.driver)?.name}.`)
              : t("Campeonato terminado.", "Championship finished.")}</span>
            {active ? <button type="button" className="pw-primary" onClick={onContinue}>{t("Continuar", "Continue")}</button> : null}
            <button type="button" className="pw-button" onClick={onStandings}>{t("Tabla", "Standings")}</button>
          </div>
        ) : null}
      </div>
      <details className="pw-help">
        <summary>{t("Cómo se juega", "How to play")}</summary>
        <ul>
          <li>{t("Push gana tiempo pero calienta y gasta las gomas. Bajá el ritmo para cuidarlas.", "Push gains time but heats and wears the tyres. Slow down to save them.")}</li>
          <li>{t("Push también gasta bastante más nafta: si atacás mucho, después vas a tener que ahorrar.", "Push also burns a lot more fuel: attack too much and you'll have to save later.")}</li>
          <li>{t("Lift & coast ahorra nafta y enfría el motor, a costa de tiempo por vuelta.", "Lift & coast saves fuel and cools the engine, at a cost per lap.")}</li>
          <li>{t("Detrás de otro auto (hasta unos 8 segundos) el aire sucio te frena y recalienta las gomas. A menos de un segundo tenés el modo overtake y pasar es más fácil. En aire limpio se rueda más rápido: elegí bien dónde salís de boxes.", "Behind another car (up to about 8 seconds) dirty air slows you and overheats the tyres. Under a second you get overtake mode and passing is easier. Clean air is faster: choose where you rejoin from the pits.")}</li>
          <li>{t("Preguntale al piloto por las gomas, el auto, el motor o el clima, y a estrategia dónde salís si parás o qué muestra el radar.", "Ask the driver about the tyres, the car, the engine or the weather, and strategy where you'd rejoin or what the radar shows.")}</li>
          <li>{t("El desgaste no se ve en pista: lo dicen los tiempos, las temperaturas y el piloto. Al parar, boxes te informa el de cada rueda.", "Wear isn't shown on track: lap times, temperatures and the driver tell you. At the stop the crew reports each tyre.")}</li>
          <li>{t("Box hay que pedirlo antes del final de la vuelta. Bajo safety car, parar cuesta mucho menos.", "Call box before the end of the lap. Under the safety car a stop costs much less.")}</li>
          <li>{t("Con tres avisos por límites de pista llega la bandera blanca y negra; después, 5 segundos por cada uno.", "Three track limits warnings bring the black and white flag; after that, 5 seconds each.")}</li>
        </ul>
      </details>
      <TutorialButton id="pitwall" />
    </div>
  );
}

type SetupStep = "driver" | "race" | "length" | "rivals";

function Setup({ mode, onBack, onStart }: { mode: GameMode; onBack: () => void; onStart: (trackId: string | null, driver: string, count: number, format: boolean, length: RaceLength, difficulty: Difficulty) => void }) {
  const { t, lang } = useLang();
  const [step, setStep] = useState<SetupStep>("driver");
  const [driver, setDriver] = useState("colapinto");
  const [trackId, setTrackId] = useState<string>("");
  const [count, setCount] = useState(5);
  const [format, setFormat] = useState(false);
  const [length, setLength] = useState<RaceLength>("short");
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const top = useRef<HTMLDivElement>(null);
  const chosen = trackId ? trackById(trackId) : null;
  const lengthLabel = (value: RaceLength) => value === "full"
    ? (chosen && mode !== "champ" ? t(`Distancia real (${lapsFor(chosen, "full")} vueltas)`, `Full distance (${lapsFor(chosen, "full")} laps)`) : t("Distancia real", "Full distance"))
    : t(`${lapsFor(PIT_TRACKS[0], value)} vueltas`, `${lapsFor(PIT_TRACKS[0], value)} laps`);
  const lengthNote: Record<RaceLength, string> = {
    short: t("Unos 3 minutos a ×1.", "About 3 minutes at ×1."),
    medium: t("Unos 4 minutos y medio a ×1.", "About 4 and a half minutes at ×1."),
    full: t("Toda la carrera, para simular en serio. Hay ×8.", "The whole race, for a proper simulation. ×8 available.")
  };
  const difficultyLabel: Record<Difficulty, [string, string]> = {
    easy: [t("Fácil", "Easy"), t("Los otros equipos se equivocan seguido con la estrategia.", "The other teams often get their strategy wrong.")],
    normal: [t("Normal", "Normal"), t("Rivales que hacen bien su carrera y aprovechan los safety cars.", "Rivals run good races and use the safety cars.")],
    hard: [t("Difícil", "Hard"), t("Muros casi perfectos: mejores planes, paradas con safety car y salida en aire limpio.", "Near-perfect pit walls: best plans, safety car stops and rejoining in clean air.")]
  };
  const titles: Record<GameMode, string> = { casual: "Casual", pro: "Pro", champ: t("Campeonato", "Championship") };
  const steps: [SetupStep, string][] = [
    ["driver", t("Piloto", "Driver")],
    ["race", mode === "champ" ? t("Campeonato", "Championship") : t("Gran Premio", "Grand Prix")],
    ["length", t("Vueltas", "Laps")],
    ["rivals", t("Rivales", "Rivals")]
  ];
  const index = steps.findIndex(([key]) => key === step);
  const go = (next: SetupStep) => {
    setStep(next);
    top.current?.scrollIntoView({ block: "start" });
  };
  const advance = () => (index < steps.length - 1 ? go(steps[index + 1][0]) : onStart(trackId || null, driver, count, format, length, difficulty));
  const d = PIT_DRIVERS.find((x) => x.id === driver)!;
  const summary: Record<SetupStep, string> = {
    driver: d.name.split(" ").slice(-1)[0],
    race: mode === "champ"
      ? `${count === PIT_TRACKS.length ? t("Temporada completa", "Full season") : t(`${count} carreras`, `${count} races`)} · ${format ? t("fin de semana", "full weekend") : t("estrategia y carrera", "strategy and race")}`
      : chosen ? (lang === "en" ? chosen.en.replace(/ GP$/, "") : chosen.es.replace(/^GP de (la |los )?/, "")) : t("Al azar", "Random"),
    length: lengthLabel(length),
    rivals: difficultyLabel[difficulty][0]
  };

  return (
    <div className="pw-stage pw-setup" ref={top}>
      <div className="pw-stage-head">
        <h2>{titles[mode]}</h2>
      </div>
      <ol className="pw-setup-steps">
        {steps.map(([key, label], i) => (
          <li key={key} className={i === index ? "is-current" : i < index ? "is-done" : undefined}>
            {i < index ? (
              <button type="button" onClick={() => go(key)}>
                <small>{label}</small>
                <b>
                  {key === "driver" ? <DriverFace id={driver} size={20} /> : key === "race" && chosen && mode !== "champ" ? <TrackThumb id={chosen.id} className="is-tiny" /> : null}
                  {summary[key]}
                </b>
              </button>
            ) : (
              <span><small>{label}</small>{i === index ? null : <b>—</b>}</span>
            )}
          </li>
        ))}
      </ol>

      {step === "driver" && (
        <section className="pw-setup-pane">
          <h3>{t("¿De quién vas a ser ingeniero?", "Whose race engineer will you be?")}</h3>
          <div className="pw-drivers">
            {PIT_TEAMS.flatMap((team) => PIT_DRIVERS.filter((x) => x.team === team.id).map((x) => (
              <button key={x.id} type="button" aria-pressed={driver === x.id} style={{ "--team": team.color } as React.CSSProperties} onClick={() => { setDriver(x.id); go("race"); }}>
                <DriverFace id={x.id} size={44} />
                <span><b>{x.name}</b><small>{team.name}</small></span>
              </button>
            )))}
          </div>
        </section>
      )}

      {step === "race" && (
        <section className="pw-setup-pane">
          {mode === "champ" ? (
            <>
              <h3>{t("¿Cuántas fechas?", "How many rounds?")}</h3>
              <div className="pw-options">
                {[5, 10, PIT_TRACKS.length].map((value) => (
                  <button key={value} type="button" aria-pressed={count === value} onClick={() => setCount(value)}>
                    <b>{value === PIT_TRACKS.length ? t("Temporada completa", "Full season") : t(`${value} carreras`, `${value} races`)}</b>
                  </button>
                ))}
              </div>
              <h3>{t("Cada fecha", "Each round")}</h3>
              <div className="pw-options">
                <button type="button" aria-pressed={!format} onClick={() => setFormat(false)}><b>{t("Estrategia y carrera", "Strategy and race")}</b><small>{t("La grilla sale de una clasificación rápida.", "The grid comes from a quick qualifying.")}</small></button>
                <button type="button" aria-pressed={format} onClick={() => setFormat(true)}><b>{t("Fin de semana completo", "Full weekend")}</b><small>{t("Libres, clasificación, estrategia y carrera.", "Practice, qualifying, strategy and race.")}</small></button>
              </div>
            </>
          ) : (
            <>
              <h3>{t("¿Dónde corremos?", "Where are we racing?")}</h3>
              <div className="pw-tracks" role="radiogroup" aria-label={t("Gran Premio", "Grand Prix")}>
                <button type="button" role="radio" aria-checked={trackId === ""} onClick={() => setTrackId("")}>
                  <ShuffleIcon size={40} className="pw-track-thumb is-icon" />
                  <b>{t("Al azar", "Random")}</b>
                </button>
                {PIT_TRACKS.map((track) => (
                  <button key={track.id} type="button" role="radio" aria-checked={trackId === track.id} onClick={() => setTrackId(track.id)}>
                    <TrackThumb id={track.id} />
                    <b>{lang === "en" ? track.en : track.es}</b>
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {step === "length" && (
        <section className="pw-setup-pane">
          <h3>{t("¿Cuántas vueltas?", "How many laps?")}</h3>
          <div className="pw-options">
            {RACE_LENGTHS.map((value) => (
              <button key={value} type="button" className="pw-option-visual" aria-pressed={length === value} onClick={() => { setLength(value); go("rivals"); }}>
                <span className="pw-laps-visual" aria-hidden="true">
                  {chosen && mode !== "champ" ? <TrackThumb id={chosen.id} /> : <FlagIcon size={26} />}
                  <i><em style={{ width: `${value === "short" ? 22 : value === "medium" ? 40 : 100}%` }} /></i>
                </span>
                <span><b>{lengthLabel(value)}</b><small>{lengthNote[value]}</small></span>
              </button>
            ))}
          </div>
        </section>
      )}

      {step === "rivals" && (
        <section className="pw-setup-pane">
          <h3>{t("¿Qué tan buenos son los otros muros?", "How good are the other pit walls?")}</h3>
          <div className="pw-options">
            {DIFFICULTIES.map((value) => (
              <button key={value} type="button" className="pw-option-visual" aria-pressed={difficulty === value} onClick={() => setDifficulty(value)}>
                <span className="pw-level" aria-hidden="true">{value === "easy" ? <SignalLowIcon size={34} /> : value === "normal" ? <SignalMediumIcon size={34} /> : <SignalHighIcon size={34} />}</span>
                <span><b>{difficultyLabel[value][0]}</b><small>{difficultyLabel[value][1]}</small></span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="pw-actions pw-setup-actions">
        <button type="button" className="pw-button" onClick={() => (index === 0 ? onBack() : go(steps[index - 1][0]))}>{t("Volver", "Back")}</button>
        {step !== "driver" ? (
          <button type="button" className="pw-primary" onClick={advance}>{index === steps.length - 1 ? t("Empezar", "Start") : t("Seguir", "Next")}</button>
        ) : null}
      </div>
    </div>
  );
}

function WeekendBar({ weekend, champ, onQuit }: { weekend: Weekend; champ: Champ | null; onQuit: () => void }) {
  const { t, lang } = useLang();
  const d = PIT_DRIVERS.find((x) => x.id === weekend.driver)!;
  const steps: [Phase, string][] = weekend.weekendFormat
    ? [["practice", t("Libres", "Practice")], ["quali", t("Clasificación", "Qualifying")], ["strategy", t("Estrategia", "Strategy")], ["race", t("Carrera", "Race")]]
    : [["strategy", t("Estrategia", "Strategy")], ["race", t("Carrera", "Race")]];
  const current = steps.findIndex(([phase]) => phase === weekend.phase);
  return (
    <div className="pw-weekend-bar">
      <DriverFace id={weekend.driver} size={40} />
      <TrackThumb id={weekend.track.id} className="is-small" />
      <div>
        <strong>{lang === "en" ? weekend.track.en : weekend.track.es}</strong>
        <span>
          {champ ? t(`Fecha ${Math.min(champ.round + 1, champ.rounds.length)} de ${champ.rounds.length} · `, `Round ${Math.min(champ.round + 1, champ.rounds.length)} of ${champ.rounds.length} · `) : ""}
          {d.name} · {teamOf(d.team).name}
        </span>
      </div>
      <ol className="pw-steps">
        {steps.map(([phase, label], i) => <li key={phase} className={i === current ? "is-current" : i < current || weekend.phase === "results" ? "is-done" : undefined}>{label}</li>)}
      </ol>
      <button type="button" className="pw-link" onClick={onQuit}>{t("Salir", "Quit")}</button>
    </div>
  );
}

function Results({ rows, weekend, title, champ, share, challenge, onRestart, onOther, onMenu, onStandings }: {
  rows: ResultRow[]; weekend: Weekend; title: string; champ: Champ | null; share: SharedRace; challenge: Challenge | null;
  onRestart: () => void; onOther: () => void; onMenu: () => void; onStandings: () => void;
}) {
  const { t, lang } = useLang();
  const mine = rows.find((row) => row.id === weekend.driver)!;
  const d = PIT_DRIVERS.find((x) => x.id === weekend.driver)!;
  let summary = resultSummary(mine, weekend.driver, lang);
  if (challenge && challenge.track === weekend.track.id && challenge.driver === weekend.driver) {
    summary += challenge.pos
      ? t(` En la carrera compartida: P${challenge.pos}.`, ` In the shared race: P${challenge.pos}.`)
      : t(" En la carrera compartida: abandono.", " In the shared race: DNF.");
  }
  const text = mine.pos
    ? t(`PitWall · ${title}: P${mine.pos} con ${d.name} (largó P${mine.grid}).`, `PitWall · ${title}: P${mine.pos} with ${d.name} (started P${mine.grid}).`)
    : t(`PitWall · ${title}: abandono con ${d.name}.`, `PitWall · ${title}: DNF with ${d.name}.`);
  const finished = champ && champ.round >= champ.rounds.length;
  return (
    <div className="pw-stage">
      <div className="pw-stage-head">
        <h2>{t("Resultado", "Result")} · {title}</h2>
      </div>
      <Verdict mine={mine} driver={weekend.driver} summary={summary} />
      <ResultTable rows={rows} player={weekend.driver} />
      <ShareRace key={`${share.seed}-${share.track}`} race={share} text={text} />
      <div className="pw-actions">
        {champ ? (
          <>
            <button type="button" className="pw-button" onClick={onMenu}>{t("Menú", "Menu")}</button>
            <button type="button" className="pw-primary" onClick={onStandings}>{finished ? t("Tabla final", "Final standings") : t("Tabla y siguiente fecha", "Standings and next round")}</button>
          </>
        ) : (
          <>
            <button type="button" className="pw-button" onClick={onMenu}>{t("Menú", "Menu")}</button>
            <button type="button" className="pw-button" onClick={onRestart}>{t("Reiniciar", "Restart")}</button>
            <button type="button" className="pw-primary" onClick={onOther}>{t("Otra carrera", "Another race")}</button>
          </>
        )}
      </div>
    </div>
  );
}

function Standings({ champ, onMenu, onNext, onAbandon }: { champ: Champ; onMenu: () => void; onNext: () => void; onAbandon: () => void }) {
  const { t, lang } = useLang();
  const [confirm, setConfirm] = useState(false);
  const drivers = PIT_DRIVERS.map((d) => ({ d, points: champ.points[d.id] ?? 0 })).sort((a, b) => b.points - a.points);
  const teams = PIT_TEAMS.map((team) => ({ team, points: PIT_DRIVERS.filter((d) => d.team === team.id).reduce((sum, d) => sum + (champ.points[d.id] ?? 0), 0) })).sort((a, b) => b.points - a.points);
  const finished = champ.round >= champ.rounds.length;
  const me = PIT_DRIVERS.find((d) => d.id === champ.driver)!;
  const myPos = drivers.findIndex((row) => row.d.id === champ.driver) + 1;
  const myTeamPos = teams.findIndex((row) => row.team.id === me.team) + 1;
  const next = !finished ? trackById(champ.rounds[champ.round]) : null;
  return (
    <div className="pw-stage">
      <div className="pw-stage-head">
        <h2>{finished ? t("Campeonato terminado", "Championship over") : t(`Después de ${champ.round} de ${champ.rounds.length} fechas`, `After ${champ.round} of ${champ.rounds.length} rounds`)}</h2>
        <p>
          {finished
            ? myPos === 1 ? t(`${me.name} es campeón del mundo.`, `${me.name} is world champion.`) : t(`${me.name} terminó P${myPos}; ${teamOf(me.team).name}, P${myTeamPos} entre constructores.`, `${me.name} finished P${myPos}; ${teamOf(me.team).name}, P${myTeamPos} among constructors.`)
            : t(`Próxima fecha: ${next ? next.es : ""}.`, `Next round: ${next ? next.en : ""}.`)}
        </p>
      </div>
      <div className="pw-standings">
        <section className="replay-panel">
          <h2>{t("Pilotos", "Drivers")}</h2>
          <table>
            <tbody>
              {drivers.map(({ d, points }, i) => (
                <tr key={d.id} className={d.id === champ.driver ? "is-player" : undefined}>
                  <td>{i + 1}</td><td><span className="tower-driver"><i style={{ background: teamOf(d.team).color }} /><b>{d.name}</b></span></td><td>{points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="replay-panel">
          <h2>{t("Constructores", "Constructors")}</h2>
          <table>
            <tbody>
              {teams.map(({ team, points }, i) => (
                <tr key={team.id} className={team.id === me.team ? "is-player" : undefined}>
                  <td>{i + 1}</td><td><span className="tower-driver"><i style={{ background: team.color }} /><b>{team.name}</b></span></td><td>{points}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {champ.log.length ? (
            <>
              <h2 className="pw-sub">{t("Tus carreras", "Your races")}</h2>
              <ol className="pw-log">
                {champ.log.map((entry, i) => {
                  const track = trackById(entry.track);
                  return <li key={i}><span>{lang === "en" ? track.en : track.es}</span><span>P{entry.grid} → {entry.pos ? `P${entry.pos}` : t("Abandono", "DNF")}</span><b>{entry.points ? `+${entry.points}` : ""}</b></li>;
                })}
              </ol>
            </>
          ) : null}
        </section>
      </div>
      <div className="pw-actions">
        {finished ? (
          <button type="button" className="pw-button" onClick={onAbandon}>{t("Nuevo campeonato", "New championship")}</button>
        ) : (
          <button type="button" className="pw-link" onClick={() => (confirm ? onAbandon() : setConfirm(true))}>{confirm ? t("Tocá de nuevo para borrar el campeonato", "Tap again to delete the championship") : t("Abandonar campeonato", "Abandon championship")}</button>
        )}
        <button type="button" className="pw-button" onClick={onMenu}>{t("Menú", "Menu")}</button>
        {!finished ? <button type="button" className="pw-primary" onClick={onNext}>{t("Siguiente fecha", "Next round")}</button> : null}
      </div>
    </div>
  );
}
