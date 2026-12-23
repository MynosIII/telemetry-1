"use client";

import { useEffect, useRef, useState } from "react";
import { POINTS } from "@/lib/pitwall/data";
import type { VoiceLine } from "@/lib/pitwall/voice";
import { gearFor } from "@/lib/pitwall/track";
import { Drive, formatLap, type Assists, type Config, type DriveEvent } from "@/lib/volante/sim";
import { GhostTape, bestLap, ghostAt, ghostTimeAt, saveBestLap, type BestLap } from "@/lib/volante/records";
import { DriverFace } from "@/components/pitwall/RaceResult";
import { useSoundSettings } from "@/components/pitwall/sound";
import { useLang } from "@/components/pitwall/ui";
import type { CameraMode } from "./scene";
import { DriveAudio } from "./sound";

export type Controls = "buttons" | "tilt";

type Hud = {
  speed: number;
  gear: number;
  lap: number;
  position: number;
  lapTime: number;
  last: number | null;
  best: number | null;
  delta: number | null;
  valid: boolean;
  lights: number;
  started: boolean;
  dot: { x: number; y: number; player: boolean; color: string }[];
};

type RadioLine = { id: number; from: "engineer" | "driver"; text: string };
type Toast = { id: number; text: string; tone?: "good" | "bad" };

const CAMERAS: CameraMode[] = ["chase", "far", "tcam"];

export function DriveView({ cfg, assists, controls, onExit, onRestart }: {
  cfg: Config; assists: Assists; controls: Controls; onExit: () => void; onRestart: () => void;
}) {
  const { t, lang } = useLang();
  const host = useRef<HTMLDivElement>(null);
  const [sound, setSound] = useSoundSettings();
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const [camera, setCamera] = useState<CameraMode>("chase");
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const [hud, setHud] = useState<Hud | null>(null);
  const [radio, setRadio] = useState<RadioLine[]>([]);
  const [toast, setToast] = useState<Toast | null>(null);
  const [end, setEnd] = useState<null | { drive: Drive; record: boolean }>(null);
  const [failed, setFailed] = useState(false);
  const [crashed, setCrashed] = useState(false);
  const input = useRef({ left: false, right: false, up: false, down: false, tilt: 0 });
  const driveRef = useRef<Drive | null>(null);
  const audioRef = useRef<DriveAudio | null>(null);
  const finishRef = useRef<() => void>(() => {});

  useEffect(() => {
    const drive = new Drive(cfg);
    driveRef.current = drive;
    const audio = new DriveAudio(lang);
    audioRef.current = audio;
    const s = soundRef.current;
    audio.configure(s.on, s.volume, s.voice);
    const mobile = window.matchMedia("(pointer: coarse)").matches;
    let disposed = false;
    let raf = 0;
    let scene: ReturnType<typeof import("./scene").mountScene> | null = null;
    const best: { lap: BestLap | null } = { lap: cfg.mode === "laps" ? bestLap(cfg.track.id) : null };
    const tape = new GhostTape();
    let record = false;
    let radioId = 0;
    let toastId = 0;
    let lastVoice = -99;
    let chain = Promise.resolve();
    const say = (from: RadioLine["from"], text: string, voice?: VoiceLine) => {
      chain = chain.then(async () => {
        if (disposed) return;
        const id = ++radioId;
        setRadio((lines) => [...lines.slice(-3), { id, from, text }]);
        if (from === "engineer") await audio.engineer();
        else if (voice) await audio.driver(voice);
        await new Promise((resolve) => window.setTimeout(resolve, 350));
      });
    };
    const pop = (text: string, tone?: Toast["tone"]) => {
      const id = ++toastId;
      setToast({ id, text, tone });
      window.setTimeout(() => setToast((current) => (current?.id === id ? null : current)), 2200);
    };
    const name = drive.player.driver.name.split(" ")[0];

    // The radio after the flag: the pit wall first, then the driver answers.
    const finish = () => {
      if (drive.done && cfg.mode === "race") return;
      if (cfg.mode === "race") {
        drive.finishAll();
        const position = drive.position(drive.player);
        const gained = drive.player.grid - position;
        audio.finish();
        if (position === 1) {
          say("engineer", t(`¡P1! ¡Ganaste el ${cfg.track.es}! Qué carrera, ${name}.`, `P1! You won the ${cfg.track.en}! What a race, ${name}.`));
          say("driver", t("¡Ganamos! ¡Ganamos! ¡Gracias, equipo!", "We won! We won! Thank you, guys!"), "win");
        } else if (position <= 3) {
          say("engineer", t(`P${position}, ¡es podio! Muy bien manejado.`, `P${position}, that's a podium! Very well driven.`));
          say("driver", t("¡Podio! ¡Gracias, equipo!", "Podium! Thank you, guys!"), "podium");
        } else {
          const extra = gained > 0
            ? t(` Ganaste ${gained} ${gained === 1 ? "posición" : "posiciones"}.`, ` You gained ${gained} ${gained === 1 ? "place" : "places"}.`)
            : gained < 0 ? t(" La próxima vamos por más.", " We'll go for more next time.") : "";
          say("engineer", t(`Terminaste P${position}.${extra}`, `You finished P${position}.${extra}`));
          say("driver", t("Gracias, equipo.", "Thanks, guys."), "finish");
        }
      } else {
        drive.done = true;
        const bestTime = drive.player.bestLap;
        say("engineer", bestTime
          ? t(`Sesión terminada. Mejor vuelta ${formatLap(bestTime)}${record ? ", récord personal" : ""}.`, `Session over. Best lap ${formatLap(bestTime)}${record ? ", a personal best" : ""}.`)
          : t("Sesión terminada. Sin vueltas válidas esta vez.", "Session over. No valid laps this time."));
        say("driver", t("Gracias, equipo.", "Thanks, guys."), "finish");
      }
      setEnd({ drive, record });
    };
    finishRef.current = finish;

    const handle = (event: DriveEvent) => {
      switch (event.kind) {
        case "lights": audio.light(); break;
        case "go":
          audio.start();
          break;
        case "crash":
          audio.crash(event.power);
          scene?.impact(event.power);
          setCrashed(true);
          window.setTimeout(() => setCrashed(false), 2600);
          if (cfg.mode === "race" && drive.time - lastVoice > 8) {
            lastVoice = drive.time;
            say("engineer", t("¿Estás bien? El auto sigue andando, volvé con cuidado.", "Are you okay? The car still runs, rejoin carefully."));
          }
          break;
        case "bump":
          audio.bump(event.power);
          scene?.nudge(event.power);
          break;
        case "invalid":
          pop(t("Vuelta anulada: límites de pista", "Lap deleted: track limits"), "bad");
          break;
        case "lap": {
          if (cfg.mode === "laps") {
            if (event.valid && (!best.lap || event.time < best.lap.time)) {
              record = true;
              best.lap = { time: event.time, driver: cfg.driver, at: Date.now(), frames: tape.frames };
              saveBestLap(cfg.track.id, best.lap);
              pop(t(`Récord personal · ${formatLap(event.time)}`, `Personal best · ${formatLap(event.time)}`), "good");
              say("engineer", t(`Vuelta récord, ${formatLap(event.time)}. Muy bien.`, `Personal best, ${formatLap(event.time)}. Nice.`));
            } else pop(`${t("Vuelta", "Lap")} ${event.lap} · ${formatLap(event.time)}${event.valid ? "" : ` · ${t("anulada", "deleted")}`}`, event.valid ? undefined : "bad");
          }
          tape.reset();
          break;
        }
        case "last-lap":
          say("engineer", t("Última vuelta. Traelo a casa.", "Last lap. Bring it home."));
          break;
        case "passed":
          if (drive.time - lastVoice > 14) {
            lastVoice = drive.time;
            say("driver", t("¡Adentro! ¡Lo pasé!", "Got him! I'm through!"), "passed");
          }
          break;
        case "got-passed":
          if (drive.time - lastVoice > 14) {
            lastVoice = drive.time;
            say("driver", t("Me pasó.", "He got past."), "got_passed");
          }
          break;
        case "finish":
          window.setTimeout(() => finishRef.current(), 1800);
          break;
      }
    };

    (async () => {
      try {
        const THREE = await import("three");
        const { mountScene } = await import("./scene");
        if (disposed || !host.current) return;
        scene = mountScene(THREE, host.current, drive, mobile);
      } catch {
        setFailed(true);
        return;
      }
      let last = performance.now();
      let frame = 0;
      const loop = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const i = input.current;
        const steerKeys = (i.right ? 1 : 0) - (i.left ? 1 : 0);
        const steer = controls === "tilt" && !steerKeys ? i.tilt : steerKeys;
        const pedals = { throttle: i.up ? 1 : 0, brake: i.down ? 1 : 0, steer };
        const running = !pausedRef.current;
        if (running) {
          drive.step(dt, pedals, assists);
          for (const event of drive.drainEvents()) handle(event);
          const p = drive.player;
          if (cfg.mode === "laps" && drive.started && p.lap >= 1 && !p.crash) {
            const lapDist = p.dist - (p.lap - 1) * drive.length;
            tape.record(dt, lapDist, p.x, p.z, p.heading);
          }
        }
        const p = drive.player;
        // What the throttle is doing, for the engine note (automatic throttle included).
        const throttle = drive.started ? (assists.throttle ? (pedals.brake ? 0 : 1 - Math.min(1, p.slide * 2)) : pedals.throttle) : pedals.throttle || 0.3;
        audio.update(p, throttle, running, !drive.started);
        const s = soundRef.current;
        audio.configure(s.on, s.volume, s.voice);
        const lapTime = !drive.started ? 0 : p.lap >= 1 ? drive.time - p.lapStart : drive.time;
        let ghost = null;
        let delta: number | null = null;
        if (best.lap && cfg.mode === "laps" && p.lap >= 1) {
          ghost = ghostAt(best.lap.frames, lapTime);
          const lapDist = p.dist - (p.lap - 1) * drive.length;
          const ref = ghostTimeAt(best.lap.frames, lapDist);
          if (ref !== null && lapDist > 50) delta = lapTime - ref;
        }
        scene?.render(running ? dt : 0, cameraRef.current, ghost);
        if (frame++ % 4 === 0) {
          const geo = cfg.geo;
          const dots = drive.standings().map((car) => {
            const idx = Math.max(0, Math.min(geo.px.length - 1, Math.round(car.index) % geo.px.length));
            return { x: geo.px[idx], y: geo.py[idx], player: car.player, color: car.color };
          });
          setHud({
            speed: Math.round(p.speed * 3.6),
            gear: p.speed < 0.5 ? 0 : gearFor(p.speed * 3.6),
            lap: Math.max(1, p.lap),
            position: drive.position(p),
            lapTime,
            last: p.lastLap,
            best: cfg.mode === "laps" ? best.lap?.time ?? p.bestLap : p.bestLap,
            delta,
            valid: p.lapValid,
            lights: drive.started ? 0 : Math.min(5, Math.floor(drive.clock)),
            started: drive.started,
            dot: dots
          });
        }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      scene?.dispose();
      audio.close();
    };
  }, [cfg]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard.
  useEffect(() => {
    const set = (code: string, on: boolean) => {
      const i = input.current;
      if (code === "ArrowLeft" || code === "KeyA") i.left = on;
      else if (code === "ArrowRight" || code === "KeyD") i.right = on;
      else if (code === "ArrowUp" || code === "KeyW") i.up = on;
      else if (code === "ArrowDown" || code === "KeyS" || code === "Space") i.down = on;
      else return false;
      return true;
    };
    const down = (event: KeyboardEvent) => {
      audioRef.current?.resume();
      if ((event.target as HTMLElement)?.closest?.("input, select, textarea")) return;
      if (set(event.code, true)) { event.preventDefault(); return; }
      if (event.repeat) return;
      if (event.code === "KeyC") setCamera((c) => CAMERAS[(CAMERAS.indexOf(c) + 1) % CAMERAS.length]);
      else if (event.code === "KeyP" || event.code === "Escape") setPaused((p) => !p);
      else if (event.code === "KeyM") setSound({ on: !soundRef.current.on });
      else if (event.code === "KeyR") onRestart();
    };
    const up = (event: KeyboardEvent) => { if (set(event.code, false)) event.preventDefault(); };
    const blur = () => { input.current = { ...input.current, left: false, right: false, up: false, down: false }; };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [onRestart, setSound]);

  // Tilt: the phone's roll steers, whichever way up it is held.
  useEffect(() => {
    if (controls !== "tilt") return;
    const orient = (event: DeviceOrientationEvent) => {
      const angle = (screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0) as number;
      let roll = 0;
      if (angle === 90) roll = event.beta ?? 0;
      else if (angle === -90 || angle === 270) roll = -(event.beta ?? 0);
      else roll = event.gamma ?? 0;
      const dead = 2.5;
      const value = Math.abs(roll) < dead ? 0 : (roll - Math.sign(roll) * dead) / 22;
      input.current.tilt = Math.max(-1, Math.min(1, value));
    };
    window.addEventListener("deviceorientation", orient);
    return () => window.removeEventListener("deviceorientation", orient);
  }, [controls]);

  // Pause when the tab is hidden.
  useEffect(() => {
    const hide = () => { if (document.hidden) setPaused(true); };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);

  const hold = (key: "left" | "right" | "up" | "down") => ({
    onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
      event.preventDefault();
      audioRef.current?.resume();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      input.current[key] = true;
    },
    onPointerUp: () => { input.current[key] = false; },
    onPointerCancel: () => { input.current[key] = false; },
    onLostPointerCapture: () => { input.current[key] = false; },
    onContextMenu: (event: React.MouseEvent) => event.preventDefault()
  });

  const drive = driveRef.current;
  const total = cfg.mode === "race" ? cfg.rivals + 1 : 1;
  const geo = cfg.geo;

  return (
    <div className={`vl-drive${crashed ? " is-crashed" : ""}`} onPointerDown={() => audioRef.current?.resume()}>
      <div ref={host} className="vl-canvas" role="img" aria-label={t("Vista del auto en la pista", "View of the car on track")} />
      {failed ? <p className="vl-error">{t("Tu navegador no pudo abrir la vista 3D.", "Your browser couldn't open the 3D view.")}</p> : null}
      {crashed ? <div className="vl-crash" aria-live="assertive">{t("ACCIDENTE", "CRASH")}</div> : null}

      {hud ? (
        <>
          <div className="vl-hud-top">
            <div className="vl-hud-block">
              {cfg.mode === "race" ? (
                <>
                  <b className="vl-pos">P{hud.position}<small>/{total}</small></b>
                  <span>{t("Vuelta", "Lap")} {Math.min(hud.lap, cfg.laps)}/{cfg.laps}</span>
                </>
              ) : (
                <>
                  <b className="vl-pos">{t("V", "L")}{hud.lap}</b>
                  <span>{t("Vuelta rápida", "Time trial")}</span>
                </>
              )}
            </div>
            <div className="vl-hud-block vl-times">
              <code className={hud.valid ? undefined : "is-bad"}>{formatLap(hud.lapTime)}</code>
              {hud.delta !== null ? <code className={hud.delta <= 0 ? "is-good" : "is-bad"}>{hud.delta <= 0 ? "−" : "+"}{Math.abs(hud.delta).toFixed(2)}</code> : null}
              <small>{t("Mejor", "Best")} {formatLap(hud.best)}</small>
              {hud.last !== null ? <small>{t("Última", "Last")} {formatLap(hud.last)}</small> : null}
            </div>
            <svg className="vl-map" viewBox={geo.viewBox} aria-hidden="true">
              <path d={geo.path} />
              {hud.dot.map((d, k) => (
                <circle key={k} cx={d.x} cy={d.y} r={d.player ? 26 : 18} fill={d.player ? "#ffffff" : d.color} stroke={d.player ? "#e10600" : "none"} strokeWidth={10} />
              )).reverse()}
            </svg>
          </div>

          <div className="vl-speed" aria-live="off">
            <b>{hud.speed}</b><small>km/h</small><i>{hud.gear || "N"}</i>
          </div>

          {!hud.started && cfg.mode === "race" ? (
            <div className="vl-lights" aria-label={t("Semáforo de largada", "Start lights")}>
              {[1, 2, 3, 4, 5].map((k) => <span key={k} className={hud.lights >= k ? "is-on" : undefined} />)}
            </div>
          ) : null}
        </>
      ) : null}

      {toast ? <div key={toast.id} className={`vl-toast${toast.tone ? ` is-${toast.tone}` : ""}`} role="status">{toast.text}</div> : null}

      {radio.length && !end ? (
        <ul className="vl-radio" aria-live="polite">
          {radio.slice(-2).map((line) => (
            <li key={line.id} className={`is-${line.from}`}><span>{line.from === "engineer" ? t("BOX", "PIT") : drive?.player.driver.code}</span>{line.text}</li>
          ))}
        </ul>
      ) : null}

      <div className="vl-tools">
        <button type="button" onClick={() => setPaused(true)} aria-label={t("Pausa", "Pause")}>II</button>
        <button type="button" onClick={() => setCamera((c) => CAMERAS[(CAMERAS.indexOf(c) + 1) % CAMERAS.length])} aria-label={t("Cambiar cámara", "Change camera")}>
          {camera === "chase" ? t("CÁM 1", "CAM 1") : camera === "far" ? t("CÁM 2", "CAM 2") : t("CÁM 3", "CAM 3")}
        </button>
        <button type="button" onClick={() => setSound({ on: !sound.on })} aria-pressed={!sound.on} aria-label={sound.on ? t("Silenciar", "Mute") : t("Activar sonido", "Unmute")}>
          {sound.on ? "♪" : "×"}
        </button>
      </div>

      <div className={`vl-pad${controls === "tilt" ? " is-tilt" : ""}`}>
        {controls === "buttons" ? (
          <div className="vl-pad-steer">
            <button type="button" aria-label={t("Izquierda", "Left")} {...hold("left")}>◀</button>
            <button type="button" aria-label={t("Derecha", "Right")} {...hold("right")}>▶</button>
          </div>
        ) : <div />}
        <div className="vl-pad-pedals">
          <button type="button" className="is-brake" {...hold("down")}>{t("FRENO", "BRAKE")}</button>
          {!assists.throttle ? <button type="button" className="is-gas" {...hold("up")}>{t("ACELERAR", "THROTTLE")}</button> : null}
        </div>
      </div>

      {paused && !end ? (
        <div className="vl-overlay" role="dialog" aria-modal="true" aria-label={t("Pausa", "Paused")}>
          <div className="vl-panel">
            <h2>{t("Pausa", "Paused")}</h2>
            <div className="vl-panel-actions">
              <button type="button" className="pw-primary" onClick={() => setPaused(false)}>{t("Seguir", "Resume")}</button>
              <button type="button" className="pw-button" onClick={onRestart}>{t("Reiniciar", "Restart")}</button>
              {cfg.mode === "laps" ? <button type="button" className="pw-button" onClick={() => { setPaused(false); finishRef.current(); }}>{t("Terminar sesión", "End session")}</button> : null}
              <button type="button" className="pw-link" onClick={onExit}>{t("Cambiar auto o circuito", "Change car or circuit")}</button>
            </div>
            <label className="vl-volume">
              <span>{t("Volumen", "Volume")}</span>
              <input type="range" min={0} max={1} step={0.05} value={sound.volume} onChange={(event) => setSound({ volume: Number(event.target.value), on: true })} />
            </label>
            <p className="pw-muted vl-keys">{t("Teclado: flechas o WASD · Espacio frena · C cámara · P pausa · M sonido · R reiniciar", "Keyboard: arrows or WASD · Space brakes · C camera · P pause · M sound · R restart")}</p>
          </div>
        </div>
      ) : null}

      {cfg.mode === "laps" && !end && hud?.started ? (
        <button type="button" className="vl-end-session" onClick={() => finishRef.current()}>{t("Terminar", "End")}</button>
      ) : null}

      {end ? <EndScreen drive={end.drive} record={end.record} radio={radio} onRestart={onRestart} onExit={onExit} /> : null}
    </div>
  );
}

function EndScreen({ drive, record, radio, onRestart, onExit }: { drive: Drive; record: boolean; radio: RadioLine[]; onRestart: () => void; onExit: () => void }) {
  const { t, lang } = useLang();
  const cfg = drive.cfg;
  const rows = drive.standings();
  const winner = rows[0]?.finishTime ?? 0;
  const me = drive.player;
  const position = rows.indexOf(me) + 1;
  return (
    <div className="vl-overlay vl-end" role="dialog" aria-modal="true" aria-labelledby="vl-end-title">
      <div className="vl-panel vl-panel-wide">
        <h2 id="vl-end-title">
          {cfg.mode === "race"
            ? position === 1 ? t("¡Ganaste!", "You won!") : t(`Terminaste P${position}`, `You finished P${position}`)
            : record ? t("Récord personal", "Personal best") : t("Sesión terminada", "Session over")}
        </h2>
        <p className="pw-muted">{lang === "en" ? cfg.track.en : cfg.track.es}{cfg.mode === "race" ? ` · ${cfg.laps} ${t("vueltas", "laps")}` : ""}</p>
        <ul className="vl-radio vl-radio-end" aria-live="polite">
          {radio.map((line) => (
            <li key={line.id} className={`is-${line.from}`}><span>{line.from === "engineer" ? t("BOX", "PIT") : me.driver.code}</span>{line.text}</li>
          ))}
        </ul>
        {cfg.mode === "race" ? (
          <table className="vl-results">
            <thead>
              <tr><th>#</th><th>{t("Piloto", "Driver")}</th><th>{t("Tiempo", "Time")}</th><th>{t("Mejor vuelta", "Best lap")}</th><th>{t("Pts", "Pts")}</th></tr>
            </thead>
            <tbody>
              {rows.map((car, k) => (
                <tr key={car.driver.id} className={car.player ? "is-you" : undefined}>
                  <td>{k + 1}</td>
                  <td><span className="vl-driver"><DriverFace id={car.driver.id} size={26} />{car.driver.name}</span></td>
                  <td><code>{k === 0 ? formatLap(car.finishTime) : `+${((car.finishTime ?? 0) - winner).toFixed(3)}`}</code></td>
                  <td><code>{formatLap(car.bestLap)}</code></td>
                  <td>{POINTS[k] ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <dl className="vl-summary">
            <div><dt>{t("Mejor vuelta", "Best lap")}</dt><dd><code>{formatLap(me.bestLap)}</code></dd></div>
            <div><dt>{t("Récord en este circuito", "Record on this circuit")}</dt><dd><code>{formatLap(bestLap(cfg.track.id)?.time)}</code></dd></div>
            <div><dt>{t("Vueltas", "Laps")}</dt><dd>{Math.max(0, me.lap - 1)}</dd></div>
          </dl>
        )}
        <div className="vl-panel-actions">
          <button type="button" className="pw-primary" onClick={onRestart}>{cfg.mode === "race" ? t("Correr de nuevo", "Race again") : t("Otra tanda", "Go again")}</button>
          <button type="button" className="pw-button" onClick={onExit}>{t("Cambiar auto o circuito", "Change car or circuit")}</button>
        </div>
      </div>
    </div>
  );
}
