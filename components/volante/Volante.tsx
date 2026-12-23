"use client";

import { useCallback, useEffect, useState } from "react";
import { PIT_DRIVERS, PIT_TEAMS, PIT_TRACKS, trackById } from "@/lib/pitwall/data";
import { buildTrack, loadCircuits, type TrackGeometry } from "@/lib/pitwall/track";
import { formatLap, type Assists, type Config, type Level, type Mode } from "@/lib/volante/sim";
import { bestLaps, type BestLap } from "@/lib/volante/records";
import { DriverFace } from "@/components/pitwall/RaceResult";
import { LangContext, useDocumentLang, useLang } from "@/components/pitwall/ui";
import { DriveView, type Controls } from "./DriveView";

type Start = "back" | "middle" | "pole";
type Setup = {
  mode: Mode;
  driver: string;
  track: string;
  laps: number;
  level: Level;
  start: Start;
  controls: Controls;
  assists: Assists;
};

const STORE = "telemetry-one:volante:setup";
const RIVALS = 11;
const LAPS = [3, 5, 10];

function defaults(): Setup {
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  return { mode: "race", driver: "colapinto", track: "australia", laps: 3, level: "normal", start: "middle", controls: "buttons", assists: { throttle: touch, brake: touch } };
}

/** Volante: pick a car and a circuit, then drive it. */
export function Volante() {
  const lang = useDocumentLang();
  return (
    <LangContext.Provider value={lang}>
      <VolanteGame />
    </LangContext.Provider>
  );
}

function VolanteGame() {
  const { t, lang } = useLang();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [geo, setGeo] = useState<TrackGeometry | null>(null);
  const [geoError, setGeoError] = useState(false);
  const [cfg, setCfg] = useState<Config | null>(null);
  const [records, setRecords] = useState<Record<string, BestLap>>({});

  useEffect(() => {
    let saved: Partial<Setup> = {};
    try { saved = JSON.parse(window.localStorage.getItem(STORE) ?? "{}"); } catch { /* fresh */ }
    const base = defaults();
    setSetup({ ...base, ...saved, assists: { ...base.assists, ...saved.assists } });
    setRecords(bestLaps());
  }, []);

  const update = (patch: Partial<Setup>) => {
    setSetup((current) => {
      if (!current) return current;
      const next = { ...current, ...patch };
      try { window.localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* private mode */ }
      return next;
    });
  };

  const trackId = setup?.track;
  useEffect(() => {
    if (!trackId) return;
    setGeo(null);
    setGeoError(false);
    let live = true;
    loadCircuits()
      .then((all) => { if (live) setGeo(buildTrack(all[trackById(trackId).geo].line)); })
      .catch(() => { if (live) setGeoError(true); });
    return () => { live = false; };
  }, [trackId]);

  const go = async () => {
    if (!setup || !geo) return;
    if (setup.controls === "tilt") {
      // iPhone asks once for the motion sensors, and only from a tap.
      const Orientation = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
      try { await Orientation?.requestPermission?.(); } catch { /* falls back to buttons below if denied */ }
    }
    // On a phone the drive screen takes the whole display.
    if (window.matchMedia("(pointer: coarse)").matches && !document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
    const total = RIVALS + 1;
    setCfg({
      mode: setup.mode,
      track: trackById(setup.track),
      geo,
      driver: setup.driver,
      laps: setup.laps,
      level: setup.level,
      start: setup.start === "pole" ? 1 : setup.start === "back" ? total : Math.ceil(total / 2) + 1,
      rivals: RIVALS,
      seed: Math.floor(Math.random() * 2 ** 31)
    });
    window.scrollTo({ top: 0 });
  };

  const restart = useCallback(() => {
    setCfg((current) => (current ? { ...current, seed: Math.floor(Math.random() * 2 ** 31) } : current));
  }, []);
  const exit = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    setCfg(null);
    setRecords(bestLaps());
  }, []);

  if (cfg && setup) {
    return <DriveView key={cfg.seed} cfg={cfg} assists={setup.assists} controls={setup.controls} onRestart={restart} onExit={exit} />;
  }
  if (!setup) return <div className="volante" />;

  const option = <T extends string | number>(value: T, current: T, label: string, onPick: (value: T) => void, hint?: string) => (
    <button key={String(value)} type="button" role="radio" aria-checked={value === current} onClick={() => onPick(value)}>
      <b>{label}</b>{hint ? <small>{hint}</small> : null}
    </button>
  );

  return (
    <div className="volante">
      <section className="vl-setup-section">
        <h2>{t("Modo", "Mode")}</h2>
        <div className="vl-options vl-modes" role="radiogroup" aria-label={t("Modo", "Mode")}>
          {option<Mode>("race", setup.mode, t("Carrera", "Race"), (mode) => update({ mode }), t("Contra la parrilla, de 3 a 10 vueltas.", "Against the grid, 3 to 10 laps."))}
          {option<Mode>("laps", setup.mode, t("Vuelta rápida", "Time trial"), (mode) => update({ mode }), t("Solo en pista contra tu mejor vuelta y su fantasma.", "Alone on track against your best lap and its ghost."))}
        </div>
      </section>

      <section className="vl-setup-section">
        <h2>{t("Piloto", "Driver")}</h2>
        <div className="pw-drivers vl-drivers" role="radiogroup" aria-label={t("Piloto", "Driver")}>
          {PIT_TEAMS.flatMap((team) => PIT_DRIVERS.filter((x) => x.team === team.id).map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={setup.driver === x.id} style={{ "--team": team.color } as React.CSSProperties} onClick={() => update({ driver: x.id })}>
              <DriverFace id={x.id} size={38} />
              <span><b>{x.name}</b><small>{team.name}</small></span>
            </button>
          )))}
        </div>
      </section>

      <section className="vl-setup-section">
        <h2>{t("Circuito", "Circuit")}</h2>
        <div className="pw-tracks vl-tracks" role="radiogroup" aria-label={t("Circuito", "Circuit")}>
          {PIT_TRACKS.map((track) => (
            <button key={track.id} type="button" role="radio" aria-checked={setup.track === track.id} onClick={() => update({ track: track.id })}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="pw-track-thumb" src={`/games/pitwall/tracks/${track.id}.svg`} alt="" loading="lazy" />
              <b>{lang === "en" ? track.en : track.es}</b>
              {records[track.id] ? <code>{formatLap(records[track.id].time)}</code> : null}
            </button>
          ))}
        </div>
      </section>

      {setup.mode === "race" ? (
        <section className="vl-setup-section vl-setup-row">
          <div>
            <h2>{t("Vueltas", "Laps")}</h2>
            <div className="vl-options" role="radiogroup" aria-label={t("Vueltas", "Laps")}>
              {LAPS.map((laps) => option(laps, setup.laps, String(laps), (value) => update({ laps: value })))}
            </div>
          </div>
          <div>
            <h2>{t("Largada", "Start")}</h2>
            <div className="vl-options" role="radiogroup" aria-label={t("Largada", "Start")}>
              {option<Start>("pole", setup.start, "Pole", (start) => update({ start }))}
              {option<Start>("middle", setup.start, t("Mitad", "Midfield"), (start) => update({ start }))}
              {option<Start>("back", setup.start, t("Último", "Last"), (start) => update({ start }))}
            </div>
          </div>
          <div>
            <h2>{t("Rivales", "Rivals")}</h2>
            <div className="vl-options" role="radiogroup" aria-label={t("Rivales", "Rivals")}>
              {option<Level>("easy", setup.level, t("Fácil", "Easy"), (level) => update({ level }))}
              {option<Level>("normal", setup.level, "Normal", (level) => update({ level }))}
              {option<Level>("hard", setup.level, t("Difícil", "Hard"), (level) => update({ level }))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="vl-setup-section vl-setup-row">
        <div>
          <h2>{t("Ayudas", "Assists")}</h2>
          <div className="vl-checks">
            <label><input type="checkbox" checked={setup.assists.throttle} onChange={(event) => update({ assists: { ...setup.assists, throttle: event.target.checked } })} /> {t("Acelerador automático", "Automatic throttle")}</label>
            <label><input type="checkbox" checked={setup.assists.brake} onChange={(event) => update({ assists: { ...setup.assists, brake: event.target.checked } })} /> {t("Frenada asistida", "Braking assist")}</label>
          </div>
        </div>
        <div className="vl-only-touch">
          <h2>{t("En el celular", "On a phone")}</h2>
          <div className="vl-options" role="radiogroup" aria-label={t("Controles en el celular", "Phone controls")}>
            {option<Controls>("buttons", setup.controls, t("Botones", "Buttons"), (controls) => update({ controls }))}
            {option<Controls>("tilt", setup.controls, t("Inclinar", "Tilt"), (controls) => update({ controls }))}
          </div>
        </div>
      </section>

      <div className="vl-go">
        <p className="pw-muted vl-hint">
          {t("Teclado: flechas o WASD, espacio frena, C cambia la cámara. En el celular: botones en pantalla o inclinando el teléfono.", "Keyboard: arrows or WASD, space brakes, C changes camera. On a phone: on-screen buttons or tilt the phone.")}
        </p>
        <button type="button" className="pw-primary" disabled={!geo} onClick={go}>
          {geoError ? t("No se pudo cargar el circuito", "Couldn't load the circuit") : !geo ? t("Cargando el circuito…", "Loading the circuit…") : setup.mode === "race" ? t("A la grilla", "To the grid") : t("A la pista", "On track")}
        </button>
      </div>
    </div>
  );
}
