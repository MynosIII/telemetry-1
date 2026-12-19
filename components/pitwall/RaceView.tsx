"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ALL_COMPOUNDS, MODE_FUEL, MODE_PACE, MODE_WEAR, TYRES, fuelPerLap, formatLap, type Compound, type Mode } from "@/lib/pitwall/model";
import { DRIVER_QUESTIONS, STRATEGY_QUESTIONS, compoundName, disqualified, type Car, type Question, type Race, type RadioMessage } from "@/lib/pitwall/race";
import { gearFor, indexAtFraction } from "@/lib/pitwall/track";
import { pointWet, radarCells, radarView, rainArrivals } from "@/lib/pitwall/weather";
import { KeyboardIcon, Maximize2Icon, Minimize2Icon, Volume2Icon, VolumeXIcon } from "./icons";
import { RaceAudio, useSoundSettings, type SoundSettings } from "./sound";
import { Track3D } from "./Track3D";
import { SpeedControl, Tyre, compoundLabel, useLang } from "./ui";

/** Race-control boards that bring a sped-up race back to real time, so the call can be made. */
const SLOW_FOR = new Set(["sc", "vsc", "rain", "wet"]);
const RADIO_BIG = "telemetry-one:pitwall:radio-big";

export function RaceView({ race, title, onFinish, onRestart }: { race: Race; title: string; onFinish: () => void; onRestart?: () => void }) {
  const { t } = useLang();
  const [speed, setSpeed] = useState(1);
  const [, setFrame] = useState(0);
  const [boxCompound, setBoxCompound] = useState<Compound>(() => race.player.plan[1]?.compound ?? "HARD");
  const [view3d, setView3d] = useState(true);
  const [tab, setTab] = useState<MobileTab>("car");
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const root = useRef<HTMLDivElement>(null);
  const [sound, setSound] = useSoundSettings();
  const audio = useRef<RaceAudio | null>(null);
  const [panel, setPanel] = useState<"keys" | "sound" | null>(null);
  const [radioBig, setRadioBigState] = useState(false);
  const [slowNote, setSlowNote] = useState<string | null>(null);
  const resumeSpeed = useRef(1);
  const speedOptions = race.cfg.track.laps > 30 ? [1, 2, 4, 8] : [1, 2, 4];
  const setRadioBig = (value: boolean) => {
    setRadioBigState(value);
    try { window.localStorage.setItem(RADIO_BIG, value ? "1" : "0"); } catch { /* private mode */ }
  };
  useEffect(() => { setRadioBigState(window.localStorage.getItem(RADIO_BIG) === "1"); }, []);

  // Sound: one audio graph per race, started on the first click or key press the browser allows.
  useEffect(() => {
    if (typeof window === "undefined" || !(window.AudioContext ?? (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext)) return;
    const player = new RaceAudio(race);
    audio.current = player;
    player.configure(sound);
    player.resume();
    const wake = () => player.resume();
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    return () => {
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      player.close();
      audio.current = null;
    };
  }, [race]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { audio.current?.configure(sound); }, [sound]);

  // On a phone the race screen fills the viewport, so bring it to the top when it opens.
  useEffect(() => {
    if (window.matchMedia("(max-width: 900px)").matches) root.current?.scrollIntoView({ block: "start" });
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastPaint = 0;
    let lastBanner = race.banner?.id ?? 0;
    let punctured = race.player.punctured;
    const slowDown = (why: string) => {
      if (speedRef.current <= 1) return;
      speedRef.current = 1;
      setSpeed(1);
      setSlowNote(why);
    };
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (speedRef.current > 0) race.step(dt, speedRef.current);
      // Key moments drop a sped-up race to ×1 so the call can be made in time.
      const banner = race.banner;
      if (banner && banner.id !== lastBanner) {
        lastBanner = banner.id;
        if (SLOW_FOR.has(banner.kind)) slowDown(banner.text);
      }
      if (race.player.punctured !== punctured) {
        punctured = race.player.punctured;
        if (punctured) slowDown(race.lang === "en" ? "PUNCTURE" : "PINCHAZO");
      }
      audio.current?.update(race.done ? 0 : speedRef.current);
      if (now - lastPaint > 120) {
        lastPaint = now;
        setFrame((n) => n + 1);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [race]);

  const player = race.player;
  // Next planned compound follows the stint the car is on.
  const stops = player.stops;
  useEffect(() => {
    const next = player.plan[stops + 1]?.compound;
    if (next) setBoxCompound(next);
  }, [stops, player.plan]);

  useEffect(() => {
    if (!slowNote) return;
    const timer = window.setTimeout(() => setSlowNote(null), 4000);
    return () => window.clearTimeout(timer);
  }, [slowNote]);

  // Keyboard: space pauses, arrows change speed and pace, letters give the main orders.
  const keyState = useRef({ speed, boxCompound, view3d, radioBig, sound });
  keyState.current = { speed, boxCompound, view3d, radioBig, sound };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (target && (target.isContentEditable || /^(TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (target?.tagName === "INPUT") {
        const type = (target as HTMLInputElement).type;
        // Sliders keep their arrows; checkboxes and sliders still take the letter shortcuts.
        if (type !== "range" && type !== "checkbox") return;
        if (type === "range" && key.startsWith("Arrow")) return;
      }
      // A focused button would also be pressed by the space bar.
      if (key === " " && target && target !== document.body) target.blur();
      const state = keyState.current;
      const car = race.player;
      const handled = () => event.preventDefault();
      if (key === " " || key === "Spacebar") {
        handled();
        if (race.done) return;
        if (state.speed > 0) { resumeSpeed.current = state.speed; setSpeed(0); }
        else setSpeed(resumeSpeed.current || 1);
        return;
      }
      if (key === "ArrowRight" || key === "+" || key === "=") {
        handled();
        const next = speedOptions.find((option) => option > state.speed);
        setSpeed(next ?? speedOptions[speedOptions.length - 1]);
        return;
      }
      if (key === "ArrowLeft" || key === "-") {
        handled();
        const lower = [...speedOptions].reverse().find((option) => option < state.speed);
        setSpeed(lower ?? speedOptions[0]);
        return;
      }
      if (key === "ArrowUp" || key === "ArrowDown") {
        handled();
        const index = PACE_ORDER.indexOf(car.mode) + (key === "ArrowUp" ? 1 : -1);
        if (index >= 0 && index < PACE_ORDER.length) race.command(PACE_ORDER[index]);
        return;
      }
      if (key === "b" && !race.cfg.noPits) {
        handled();
        if (car.box) race.command("cancel");
        else if (!car.inPit) race.command("box", state.boxCompound);
        return;
      }
      if (/^[1-5]$/.test(key) && !race.cfg.noPits) {
        handled();
        const compound = ALL_COMPOUNDS[Number(key) - 1];
        setBoxCompound(compound);
        if (car.box) race.command("box", compound);
        return;
      }
      if (key === "a") { handled(); race.command("attack"); return; }
      if (key === "c") {
        const warned = [...car.flags].filter((flag) => flag.startsWith("corner-")).map((flag) => Number(flag.slice(7)));
        const corner = warned[warned.length - 1];
        if (corner) { handled(); race.command("careful", corner); }
        return;
      }
      if (key === "r") { handled(); setRadioBig(!state.radioBig); return; }
      if (key === "v") { handled(); setView3d(!state.view3d); return; }
      if (key === "m") { handled(); setSound({ on: !state.sound.on }); return; }
      if (key === "?" || key === "h") { handled(); setPanel((open) => (open === "keys" ? null : "keys")); return; }
      if (key === "Escape") setPanel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [race]); // eslint-disable-line react-hooks/exhaustive-deps

  const lap = Math.min(race.cfg.track.laps, race.leaderLap + 1);
  const flagLabel: Record<string, string> = {
    green: t("Bandera verde", "Green flag"),
    sc: "Safety car",
    vsc: t("Safety car virtual", "Virtual safety car"),
    chequered: t("Bandera a cuadros", "Chequered flag")
  };
  const wetLabel = race.wet < 0.05 ? t("Seca", "Dry") : race.wet < 0.3 ? t("Húmeda", "Damp") : race.wet < 0.7 ? t("Mojada", "Wet") : t("Muy mojada", "Very wet");

  return (
    <div className="pw-race" ref={root}>
      <div className="replay-status pw-status">
        <div className="replay-status-title">
          <strong>{t("Vuelta", "Lap")} {lap}/{race.cfg.track.laps}</strong>
          <small className="sr-only">{title}</small>
        </div>
        <div className={`replay-flag flag-${race.flag === "chequered" ? "chequered" : race.flag}`}><i aria-hidden="true" />{flagLabel[race.flag]}</div>
        <dl className="replay-weather">
          <div><dt>{t("Pista", "Track")}</dt><dd className={race.wet >= 0.3 ? "is-rain" : undefined}>{wetLabel}</dd></div>
          <div><dt>{t("Asfalto", "Asphalt")}</dt><dd>{Math.round(race.cfg.track.trackTemp - race.wet * 12)} °C</dd></div>
          {race.cfg.weather.forecast >= 0.2 && <div><dt>{t("Lluvia", "Rain")}</dt><dd>{Math.round(race.cfg.weather.forecast * 100)}%</dd></div>}
        </dl>
        <div className="pw-status-end">
          {race.done ? (
            <button type="button" className="pw-primary" onClick={onFinish}>{t("Ver resultado", "See result")}</button>
          ) : (
            <SpeedControl speed={speed} setSpeed={setSpeed} options={speedOptions} />
          )}
          <div className="pw-tools">
            <button type="button" className="pw-tool" aria-pressed={panel === "sound"} aria-label={t("Sonido", "Sound")} title={t("Sonido (M)", "Sound (M)")} onClick={() => setPanel(panel === "sound" ? null : "sound")}>
              {sound.on ? <Volume2Icon size={18} /> : <VolumeXIcon size={18} />}
            </button>
            <button type="button" className="pw-tool pw-tool-keys" aria-pressed={panel === "keys"} aria-label={t("Atajos de teclado", "Keyboard shortcuts")} title={t("Atajos de teclado (?)", "Keyboard shortcuts (?)")} onClick={() => setPanel(panel === "keys" ? null : "keys")}>
              <KeyboardIcon size={18} />
            </button>
            {panel === "sound" ? <SoundPanel sound={sound} setSound={setSound} /> : null}
            {panel === "keys" ? <KeysPanel noPits={!!race.cfg.noPits} onClose={() => setPanel(null)} /> : null}
          </div>
        </div>
      </div>

      <div className={`pw-wall${radioBig ? " is-radio-big" : ""}`}>
        <div className="pw-col-orders">
          <Orders race={race} boxCompound={boxCompound} setBoxCompound={setBoxCompound} />
          <div className={`pw-m-pane${tab === "radio" ? " is-active" : ""}`}>
            <Questions race={race} />
            <RadioFeed messages={race.radio} big={radioBig} onToggle={() => setRadioBig(!radioBig)} />
          </div>
        </div>
        <div className="pw-col-car">
          <section className="replay-panel pw-map-panel">
            <div className="pw-view-switch" role="group" aria-label={t("Vista", "View")}>
              <button type="button" aria-pressed={!view3d} onClick={() => setView3d(false)}>{t("Mapa", "Map")}</button>
              <button type="button" aria-pressed={view3d} onClick={() => setView3d(true)}>3D</button>
            </div>
            {view3d ? <Track3D race={race} /> : <TrackMap race={race} />}
            {!race.lightsOut ? <StartLights race={race} /> : null}
            <RaceBanner race={race} />
            {slowNote ? <p className="pw-slow-note" role="status">{t("Velocidad ×1", "Speed ×1")} · {slowNote}</p> : null}
            <RaceEnd race={race} onFinish={onFinish} onRestart={onRestart} />
          </section>
          <div className={`pw-m-pane${tab === "car" ? " is-active" : ""}`}>
            <CarPanel race={race} car={player} />
          </div>
        </div>
        <div className={`pw-m-pane${tab === "table" ? " is-active" : ""}`}>
          <Tower race={race} />
        </div>
        {/* Phone layout: the latest radio call and tabs between the map and the orders. */}
        <RadioTicker messages={race.radio} onOpen={() => setTab("radio")} />
        <div className="pw-m-tabs" role="tablist" aria-label={t("Paneles", "Panels")}>
          {([["car", t("Auto", "Car")], ["radio", t("Radio", "Radio")], ["table", t("Posiciones", "Standings")]] as [MobileTab, string][]).map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Orders({ race, boxCompound, setBoxCompound }: { race: Race; boxCompound: Compound; setBoxCompound: (c: Compound) => void }) {
  const { t, lang } = useLang();
  const car = race.player;
  const out = !!car.retired || car.finished;
  const warned = [...car.flags].filter((flag) => flag.startsWith("corner-")).map((flag) => Number(flag.slice(7)));
  const corner = warned[warned.length - 1];
  let planned = 0;
  for (let i = 0; i <= car.stops && i < car.plan.length - 1; i++) planned += car.plan[i].laps;
  const next = car.plan[car.stops + 1];
  return (
    <section className="replay-panel pw-orders" aria-label={t("Órdenes", "Orders")}>
      <PaceSlider race={race} disabled={out} />
      <AttackButton race={race} disabled={out} />
      {corner ? (
        <button type="button" className="pw-careful" disabled={out || car.careful === corner} onClick={() => race.command("careful", corner)}>
          {car.careful === corner ? t(`Cuidando la curva ${corner}`, `Careful at turn ${corner}`) : t(`No cortes la curva ${corner}`, `Don't cut turn ${corner}`)}
        </button>
      ) : null}
      {race.cfg.noPits ? null : (
        <div className="pw-box">
          <div className="pw-box-tyres" role="radiogroup" aria-label={t("Neumático para la parada", "Tyre for the stop")}>
            {ALL_COMPOUNDS.map((compound) => (
              <button key={compound} type="button" role="radio" aria-checked={boxCompound === compound} disabled={out} onClick={() => {
                setBoxCompound(compound);
                if (car.box) race.command("box", compound);
              }} title={compoundLabel(compound, lang)}>
                <Tyre compound={compound} />
              </button>
            ))}
          </div>
          {car.box ? (
            <button type="button" className="pw-boxcall is-armed" disabled={out || car.inPit} onClick={() => race.command("cancel")}>
              {car.inPit ? t("En boxes", "In the pits") : t("Box esta vuelta · cancelar", "Box this lap · cancel")}
            </button>
          ) : (
            <button type="button" className="pw-boxcall" disabled={out || car.inPit} onClick={() => race.command("box", boxCompound)}>
              {car.inPit ? t("En boxes", "In the pits") : `Box, box · ${compoundLabel(boxCompound, lang)}`}
            </button>
          )}
        </div>
      )}
      <p className="pw-plan">
        {race.cfg.noPits
          ? t("Sin paradas: una sola goma de la largada a la bandera.", "No stops: one set of tyres from start to flag.")
          : next && car.dist < planned
          ? t(`Plan: parada en la V${planned} a ${compoundName(lang, next.compound)}`, `Plan: stop on L${planned} for ${compoundName(lang, next.compound)}`)
          : car.stops ? t(`${car.stops} ${car.stops === 1 ? "parada hecha" : "paradas hechas"}`, `${car.stops} ${car.stops === 1 ? "stop" : "stops"} done`) : t("Sin más paradas en el plan", "No more stops planned")}
        {car.strikes ? <span className={car.strikes >= 3 ? "is-bad" : "is-warn"}> · {t("Límites", "Limits")} {car.strikes}{car.penalty ? ` · +${car.penalty} s` : ""}</span> : null}
      </p>
    </section>
  );
}

/** Pace modes from the most saving to the most aggressive, as they sit on the slider. */
const PACE_ORDER: Mode[] = ["lac", "conserve", "normal", "push"];

/**
 * One control for the pace call: drag or tap a stop. The call goes on the radio once the slider settles,
 * so sliding across the scale is a single order and not one per stop.
 */
function PaceSlider({ race, disabled }: { race: Race; disabled: boolean }) {
  const { t } = useLang();
  const car = race.player;
  const labels: Record<Mode, string> = { lac: "Lift & coast", conserve: t("Bajá el ritmo", "Slow down"), normal: t("Ritmo", "Standard"), push: "Push" };
  const [value, setValue] = useState(() => PACE_ORDER.indexOf(car.mode));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Follow calls made elsewhere (lift and coast behind the safety car) when nothing is pending here.
  useEffect(() => {
    if (!timer.current) setValue(PACE_ORDER.indexOf(car.mode));
  }, [car.mode]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const commit = (index: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const mode = PACE_ORDER[index];
    if (mode !== race.player.mode) race.command(mode);
  };
  const pick = (index: number, now: boolean) => {
    setValue(index);
    if (now) return commit(index);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => commit(index), 260);
  };
  const mode = PACE_ORDER[value];
  const pct = (factor: number) => `${factor >= 1 ? "+" : "−"}${Math.round(Math.abs(factor - 1) * 100)}%`;
  const effect = mode === "normal"
    ? t("Referencia: el ritmo del plan.", "Reference: the planned pace.")
    : `${MODE_PACE[mode] < 0 ? "−" : "+"}${Math.abs(MODE_PACE[mode]).toFixed(2)} s/${t("v", "lap")} · ${t("nafta", "fuel")} ${pct(MODE_FUEL[mode])} · ${t("gomas", "tyres")} ${pct(MODE_WEAR[mode])}`;
  return (
    <div className={`pw-pace is-${mode}`} style={{ "--pace": value / (PACE_ORDER.length - 1) } as React.CSSProperties}>
      <div className="pw-pace-head">
        <b>{labels[mode]}</b>
        <small>{effect}</small>
      </div>
      <input
        type="range"
        min={0}
        max={PACE_ORDER.length - 1}
        step={1}
        value={value}
        disabled={disabled}
        aria-label={t("Ritmo del piloto", "Driver pace")}
        aria-valuetext={labels[mode]}
        onChange={(event) => pick(Number(event.target.value), false)}
        onPointerUp={(event) => pick(Number((event.target as HTMLInputElement).value), true)}
      />
      <div className="pw-pace-stops">
        {PACE_ORDER.map((stop, index) => (
          <button key={stop} type="button" tabIndex={-1} disabled={disabled} aria-pressed={index === value} onClick={() => pick(index, true)}>{labels[stop]}</button>
        ))}
      </div>
    </div>
  );
}

/**
 * "Intentá pasarlo": everything the car has until the move is done, only within a second of the car ahead.
 * Further back the driver answers that he is too far.
 */
function AttackButton({ race, disabled }: { race: Race; disabled: boolean }) {
  const { t } = useLang();
  const car = race.player;
  const index = race.order.indexOf(car);
  const ahead = race.order[index - 1];
  const target = car.attack ? race.cars.find((other) => other.driver.id === car.attack!.target) : null;
  const gap = car.gapAhead;
  const close = race.flag === "green" && gap !== null && gap < 1 && !!ahead && !ahead.retired;
  return (
    <button
      type="button"
      className={`pw-attack${car.attack ? " is-armed" : close ? " is-ready" : ""}`}
      disabled={disabled || car.inPit || !race.lightsOut}
      aria-pressed={!!car.attack}
      onClick={() => race.command("attack")}
      title={t("Atajo: A", "Shortcut: A")}
    >
      <b>{car.attack && target ? t(`Atacando a ${target.driver.code}`, `Attacking ${target.driver.code}`) : t("Intentá pasarlo", "Go for the pass")}</b>
      <small>
        {car.attack
          ? t("Nafta ×1,55 · gomas ×1,35", "Fuel ×1.55 · tyres ×1.35")
          : close && ahead
            ? t(`${ahead.driver.code} a ${gap!.toFixed(1)} s · gasta mucha nafta`, `${ahead.driver.code} ${gap!.toFixed(1)} s ahead · burns a lot of fuel`)
            : t("Solo a menos de 1 s del de adelante", "Only within 1 s of the car ahead")}
      </small>
    </button>
  );
}

function SoundPanel({ sound, setSound }: { sound: SoundSettings; setSound: (patch: Partial<SoundSettings>) => void }) {
  const { t } = useLang();
  return (
    <div className="pw-popover" role="dialog" aria-label={t("Sonido", "Sound")}>
      <label className="pw-check"><input type="checkbox" checked={sound.on} onChange={(event) => setSound({ on: event.target.checked })} /> {t("Sonido", "Sound")}</label>
      <label className="pw-volume">
        <span>{t("Volumen", "Volume")}</span>
        <input type="range" min={0} max={1} step={0.05} value={sound.volume} disabled={!sound.on} onChange={(event) => setSound({ volume: Number(event.target.value) })} />
      </label>
      <label className="pw-check"><input type="checkbox" checked={sound.voice} disabled={!sound.on} onChange={(event) => setSound({ voice: event.target.checked })} /> {t("Voz del piloto en la radio", "Driver's voice on the radio")}</label>
    </div>
  );
}

function KeysPanel({ noPits, onClose }: { noPits: boolean; onClose: () => void }) {
  const { t } = useLang();
  const rows: [string, string][] = [
    [t("Espacio", "Space"), t("Pausa / seguir", "Pause / resume")],
    ["← →", t("Velocidad de la carrera", "Race speed")],
    ["↑ ↓", t("Ritmo: más push / más ahorro", "Pace: more push / more saving")],
    ["A", t("Intentá pasarlo", "Go for the pass")],
    ...(noPits ? [] : [["B", t("Box esta vuelta / cancelar", "Box this lap / cancel")], ["1–5", t("Goma para la parada (blando → lluvia)", "Tyre for the stop (soft → wet)")]] as [string, string][]),
    ["C", t("No cortes la curva", "Don't cut the corner")],
    ["R", t("Agrandar la radio", "Enlarge the radio")],
    ["V", t("Mapa / 3D", "Map / 3D")],
    ["M", t("Sonido sí / no", "Sound on / off")],
    ["?", t("Esta lista", "This list")]
  ];
  return (
    <div className="pw-popover pw-keys" role="dialog" aria-label={t("Atajos de teclado", "Keyboard shortcuts")}>
      <dl>
        {rows.map(([key, what]) => (
          <div key={key}><dt><kbd>{key}</kbd></dt><dd>{what}</dd></div>
        ))}
      </dl>
      <button type="button" className="pw-link" onClick={onClose}>{t("Cerrar", "Close")}</button>
    </div>
  );
}

const FROM: Record<RadioMessage["from"], [string, string]> = {
  driver: ["", ""], race: ["Dirección de carrera", "Race control"], strategy: ["Estrategia", "Strategy"], you: ["Vos", "You"], pit: ["Boxes", "Pit crew"]
};

type MobileTab = "car" | "radio" | "table";

function RadioTicker({ messages, onOpen }: { messages: RadioMessage[]; onOpen: () => void }) {
  const { lang, t } = useLang();
  const last = [...messages].reverse().find((message) => message.from !== "you");
  if (!last) return null;
  return (
    <button type="button" className={`pw-m-ticker pw-from-${last.from}${last.tone ? ` is-${last.tone}` : ""}`} onClick={onOpen}>
      <small>{t("V", "L")}{last.lap} · {last.from === "driver" ? t("Piloto", "Driver") : FROM[last.from][lang === "en" ? 1 : 0]}</small>
      <span>{last.text}</span>
    </button>
  );
}

function RadioFeed({ messages, big, onToggle }: { messages: RadioMessage[]; big: boolean; onToggle: () => void }) {
  const { lang, t } = useLang();
  const recent = messages.slice(big ? -80 : -30).reverse();
  return (
    <section className={`replay-panel pw-radio${big ? " is-big" : ""}`} aria-label="Radio" aria-live="polite">
      <div className="pw-radio-head">
        <h2>Radio</h2>
        <button type="button" className="pw-tool" aria-pressed={big} onClick={onToggle} title={big ? t("Achicar la radio (R)", "Shrink the radio (R)") : t("Agrandar la radio (R)", "Enlarge the radio (R)")} aria-label={big ? t("Achicar la radio", "Shrink the radio") : t("Agrandar la radio", "Enlarge the radio")}>
          {big ? <Minimize2Icon size={16} /> : <Maximize2Icon size={16} />}
        </button>
      </div>
      <ol>
        {recent.map((message) => (
          <li key={message.id} className={`pw-msg pw-from-${message.from}${message.tone ? ` is-${message.tone}` : ""}`}>
            <small>{t("V", "L")}{message.lap} · {message.from === "driver" ? t("Piloto", "Driver") : FROM[message.from][lang === "en" ? 1 : 0]}</small>
            <p>{message.text}</p>
            {message.wear ? (
              <div className="pw-wear" aria-label={t("Desgaste por rueda", "Wear per tyre")}>
                {message.wear.map((value, i) => <span key={i} className={value >= 80 ? "is-bad" : value >= 62 ? "is-warn" : undefined}>{value}%</span>)}
              </div>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

type View = { x: number; y: number; w: number; h: number };

function parseViewBox(viewBox: string): View {
  const [x, y, w, h] = viewBox.split(" ").map(Number);
  return { x, y, w, h };
}

const RADAR_LEVELS = [0.3, 0.55, 0.8, 1.01];

function TrackMap({ race }: { race: Race }) {
  const { t } = useLang();
  const geo = race.cfg.geo;
  const svgRef = useRef<SVGSVGElement>(null);
  const dots = useRef<(SVGGElement | null)[]>([]);
  const home = useRef<View>(parseViewBox(geo.viewBox));
  const view = useRef<View>(home.current);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const [follow, setFollow] = useState(false);
  const [radar, setRadar] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const arrivals = useMemo(() => rainArrivals(geo, race.cfg.weather, race.cfg.seed, race.lapScale), [geo, race]);
  const followRef = useRef(follow);
  followRef.current = follow;

  const apply = () => {
    const v = view.current;
    svgRef.current?.setAttribute("viewBox", `${v.x.toFixed(1)} ${v.y.toFixed(1)} ${v.w.toFixed(1)} ${v.h.toFixed(1)}`);
    setZoomed(Math.abs(v.w - home.current.w) > 1 || Math.abs(v.x - home.current.x) > 1 || Math.abs(v.y - home.current.y) > 1);
  };

  useEffect(() => {
    home.current = parseViewBox(geo.viewBox);
    view.current = home.current;
    apply();
  }, [geo]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      race.cars.forEach((car, i) => {
        const node = dots.current[i];
        if (!node) return;
        if (car.retired) { node.style.display = "none"; return; }
        const index = car.inPit || car.dist < 0 ? 0 : indexAtFraction(geo, car.dist - Math.floor(car.dist));
        node.setAttribute("transform", `translate(${geo.px[index].toFixed(1)} ${geo.py[index].toFixed(1)})`);
        node.style.opacity = car.inPit ? "0.35" : "1";
        if (car.player && followRef.current) {
          const v = view.current;
          view.current = { ...v, x: geo.px[index] - v.w / 2, y: geo.py[index] - v.h / 2 };
          svgRef.current?.setAttribute("viewBox", `${view.current.x.toFixed(1)} ${view.current.y.toFixed(1)} ${v.w.toFixed(1)} ${v.h.toFixed(1)}`);
        }
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [race, geo]);

  /** Client pixel to map coordinates, whatever the letterboxing. */
  const toMap = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return null;
    const point = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
    return { x: point.x, y: point.y };
  };

  const zoomAt = (factor: number, center?: { x: number; y: number } | null) => {
    const v = view.current;
    const max = radarView(geo).w * 1.05;
    const min = home.current.w / 8;
    const w = Math.min(max, Math.max(min, v.w * factor));
    const k = w / v.w;
    const c = center ?? { x: v.x + v.w / 2, y: v.y + v.h / 2 };
    view.current = { x: c.x - (c.x - v.x) * k, y: c.y - (c.y - v.y) * k, w, h: v.h * k };
    apply();
  };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomAt(Math.exp(event.deltaY * 0.0015), followRef.current ? null : toMap(event.clientX, event.clientY));
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const map = pointers.current;
    const prev = map.get(event.pointerId);
    if (!prev) return;
    const now = { x: event.clientX, y: event.clientY };
    if (map.size === 2) {
      const [other] = [...map.entries()].filter(([id]) => id !== event.pointerId).map(([, p]) => p);
      const before = Math.hypot(prev.x - other.x, prev.y - other.y);
      const after = Math.hypot(now.x - other.x, now.y - other.y);
      if (before > 0 && after > 0) zoomAt(before / after, toMap((now.x + other.x) / 2, (now.y + other.y) / 2));
    } else if (map.size === 1 && !followRef.current) {
      const a = toMap(prev.x, prev.y);
      const b = toMap(now.x, now.y);
      if (a && b) {
        view.current = { ...view.current, x: view.current.x - (b.x - a.x), y: view.current.y - (b.y - a.y) };
        apply();
      }
    }
    map.set(event.pointerId, now);
  };
  const onPointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    pointers.current.delete(event.pointerId);
  };

  const reset = () => {
    setFollow(false);
    view.current = radar ? radarView(geo) : home.current;
    apply();
  };
  const toggleRadar = () => {
    const next = !radar;
    setRadar(next);
    if (!follow) {
      view.current = next ? radarView(geo) : home.current;
      apply();
    }
  };
  const toggleFollow = () => {
    const next = !follow;
    setFollow(next);
    if (next && view.current.w > home.current.w * 0.6) {
      const v = view.current;
      const w = home.current.w * 0.4;
      view.current = { ...v, w, h: (v.h / v.w) * w };
    }
    if (!next) { view.current = radar ? radarView(geo) : home.current; apply(); }
  };

  const start = { x: geo.px[0], y: geo.py[0] };
  const nx = geo.py[3] - geo.py[0];
  const ny = -(geo.px[3] - geo.px[0]);
  const nl = Math.hypot(nx, ny) || 1;
  const ordered = [...race.cars].sort((a, b) => Number(a.player) - Number(b.player));
  const lap = race.firstRunning()?.dist ?? 0;
  const cells = radar ? radarCells(geo, race.radarAt(lap), race.cfg.seed, race.cfg.track.laps, lap, race.lapScale) : [];
  const zoom = view.current.w / home.current.w;
  const scale = Math.max(0.5, zoom);
  const wetChunks = wetSegments(geo, arrivals, race, lap);
  return (
    <div className="pw-map-wrap">
      <svg
        ref={svgRef}
        className={`pw-map${zoomed || follow ? " is-zoomed" : ""}`}
        viewBox={geo.viewBox}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={t("Mapa del circuito", "Track map")}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <defs>
          {RADAR_LEVELS.map((_, i) => (
            <radialGradient key={i} id={`pw-rain-${i}`}>
              <stop offset="0" className={`pw-rain-stop pw-rain-${i}`} stopOpacity={0.5} />
              <stop offset="1" className={`pw-rain-stop pw-rain-${i}`} stopOpacity={0} />
            </radialGradient>
          ))}
        </defs>
        {radar ? (
          <g className="pw-radar" aria-hidden="true">
            {cells.map((cell, i) => (
              <circle key={i} cx={cell.x} cy={cell.y} r={cell.r} fill={`url(#pw-rain-${RADAR_LEVELS.findIndex((level) => cell.level < level)})`} />
            ))}
          </g>
        ) : null}
        <path d={geo.path} className={`pw-map-track${race.flag === "sc" || race.flag === "vsc" ? " is-neutral" : ""}`} />
        {wetChunks.map((chunk, i) => <path key={i} d={chunk.d} className="pw-map-wet" style={{ opacity: chunk.opacity }} />)}
        <path d={geo.path} className={`pw-map-line${race.flag === "sc" || race.flag === "vsc" ? " is-neutral" : ""}`} />
        <line x1={start.x + (nx / nl) * 22} y1={start.y + (ny / nl) * 22} x2={start.x - (nx / nl) * 22} y2={start.y - (ny / nl) * 22} className="pw-map-start" />
        {geo.corners.map((corner) => {
          const i = corner.index;
          const a = geo.px[(i + 3) % geo.px.length] - geo.px[(i - 3 + geo.px.length) % geo.px.length];
          const b = geo.py[(i + 3) % geo.py.length] - geo.py[(i - 3 + geo.py.length) % geo.py.length];
          const len = Math.hypot(a, b) || 1;
          return <text key={corner.number} x={geo.px[i] + (b / len) * 40} y={geo.py[i] - (a / len) * 40 + 9} className="pw-map-corner">{corner.number}</text>;
        })}
        {ordered.map((car) => {
          const index = race.cars.indexOf(car);
          return (
            <g key={car.driver.id} ref={(node) => { dots.current[index] = node; }} className={car.player ? "pw-dot is-player" : "pw-dot"}>
              <circle r={(car.player ? 17 : 12) * Math.min(1, scale * 1.4)} fill={car.team.color} />
              {car.player || zoom < 0.65 ? <text x={24 * Math.min(1, scale * 1.4)} y={8} style={{ fontSize: `${26 * Math.min(1, scale * 1.4)}px` }}>{car.driver.code}</text> : null}
            </g>
          );
        })}
      </svg>
      <div className="pw-map-tools" role="toolbar" aria-label={t("Vista del mapa", "Map view")}>
        <button type="button" onClick={() => zoomAt(1 / 1.4)} aria-label={t("Acercar", "Zoom in")}>+</button>
        <button type="button" onClick={() => zoomAt(1.4)} aria-label={t("Alejar", "Zoom out")}>−</button>
        <button type="button" onClick={reset} disabled={!zoomed && !follow} aria-label={t("Ajustar", "Fit")}><span className="pw-wide">{t("Ajustar", "Fit")}</span><span className="pw-narrow" aria-hidden="true">⤢</span></button>
        <button type="button" aria-pressed={follow} onClick={toggleFollow}>{t("Seguir", "Follow")}</button>
        <button type="button" aria-pressed={radar} onClick={toggleRadar}>Radar</button>
      </div>
      {radar ? (
        <p className="pw-radar-legend">
          {cells.length ? <><i className="pw-rain-1" />{t("Débil", "Light")}<i className="pw-rain-2" />{t("Moderada", "Moderate")}<i className="pw-rain-3" />{t("Fuerte", "Heavy")}</> : t("Sin lluvia en el radar", "No rain on the radar")}
        </p>
      ) : null}
    </div>
  );
}

/** Short stretches of the outline painted by how wet they are. */
function wetSegments(geo: Race["cfg"]["geo"], arrivals: number[] | null, race: Race, lap: number) {
  if (!arrivals) return [];
  const n = geo.px.length;
  const STEP = 6;
  const out: { d: string; opacity: number }[] = [];
  for (let i = 0; i < n; i += STEP) {
    const mid = Math.min(n - 1, i + STEP / 2);
    const wet = pointWet(arrivals[mid], race.cfg.weather, lap, race.lapScale);
    if (wet < 0.03) continue;
    let d = "";
    for (let k = i; k <= i + STEP; k++) {
      const j = k % n;
      d += `${k === i ? "M" : "L"}${geo.px[j].toFixed(1)},${geo.py[j].toFixed(1)}`;
    }
    out.push({ d, opacity: Math.min(1, 0.25 + wet) });
  }
  return out;
}

/**
 * When your race is over (chequered flag, or out of it) the result goes big over the map or 3D view,
 * with a restart right there. Out early, the rest of the race can be run to the flag in one go.
 */
function RaceEnd({ race, onFinish, onRestart }: { race: Race; onFinish: () => void; onRestart?: () => void }) {
  const { t, lang } = useLang();
  const outAt = useRef<number | null>(null);
  const player = race.player;
  if (player.retired && outAt.current === null) outAt.current = performance.now();
  if (!player.retired) outAt.current = null;
  const crashed = !!player.retired && /accidente|crash/i.test(player.retired);
  const show = race.done || (!!player.retired && performance.now() - (outAt.current ?? 0) > (crashed ? 3500 : 1500));
  if (!show) return null;
  const running = race.order.filter((car) => !car.retired);
  const pos = player.retired ? null : running.indexOf(player) + 1;
  const moved = pos ? player.grid - pos : 0;
  const toFlag = () => {
    for (let guard = 0; !race.done && guard < 20000; guard++) race.step(0.5, 40);
    onFinish();
  };
  const reason = player.retired === disqualified(lang) ? "DSQ" : player.retired;
  return (
    <div className="pw-end" role="dialog" aria-label={t("Fin de carrera", "End of race")}>
      <p className={`pw-end-pos${pos ? "" : " is-out"}`}>{pos ? `P${pos}` : t("Abandono", "Retired")}</p>
      <p className="pw-end-line">
        {pos
          ? `${player.driver.name} · ${t("largó", "started")} P${player.grid}${moved > 0 ? t(`, ${moved} ganados`, `, ${moved} gained`) : moved < 0 ? t(`, ${-moved} perdidos`, `, ${-moved} lost`) : ""}`
          : `${player.driver.name} · ${reason}`}
      </p>
      {race.done ? (
        <ol className="pw-end-podium">
          {running.slice(0, 3).map((car) => <li key={car.driver.id} className={car.player ? "is-player" : undefined}><i style={{ background: car.team.color }} />{car.driver.name}</li>)}
        </ol>
      ) : null}
      <div className="pw-end-actions">
        {onRestart ? <button type="button" className="pw-button" onClick={onRestart}>{t("Reiniciar", "Restart")}</button> : null}
        <button type="button" className="pw-primary" onClick={race.done ? onFinish : toFlag}>{t("Ver resultado", "See result")}</button>
      </div>
    </div>
  );
}

function RaceBanner({ race }: { race: Race }) {
  const banner = race.banner;
  const [visible, setVisible] = useState<number | null>(null);
  useEffect(() => {
    if (!banner) return;
    setVisible(banner.id);
    const timer = window.setTimeout(() => setVisible((current) => (current === banner.id ? null : current)), 5000);
    return () => window.clearTimeout(timer);
  }, [banner?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!banner || visible !== banner.id) return null;
  return (
    <div className={`pw-banner is-${banner.kind}`} role="status">
      <small>{race.lang === "en" ? "Race control" : "Dirección de carrera"}</small>
      <b>{banner.text}</b>
    </div>
  );
}

function StartLights({ race }: { race: Race }) {
  const { t } = useLang();
  const lit = race.lights;
  return (
    <div className="pw-lights" role="img" aria-label={t(`Semáforo: ${lit} luces encendidas`, `Start lights: ${lit} on`)}>
      <div>{[0, 1, 2, 3, 4].map((i) => <i key={i} className={i < lit ? "is-on" : undefined} />)}</div>
      <small>{lit === 0 ? t("Grilla formada", "Grid formed") : t("Largada", "Start")}</small>
    </div>
  );
}

const QUESTION_TEXT: Record<Question, [string, string]> = {
  tyres: ["Gomas", "Tyres"],
  balance: ["Sensaciones del auto", "Car feel"],
  engine: ["Motor y nafta", "Engine and fuel"],
  weather: ["Clima", "Weather"],
  ahead: ["¿Podés pasarlo?", "Can you pass?"],
  behind: ["El de atrás", "Car behind"],
  life: ["¿Cuánto duran las gomas?", "Tyre life"],
  pitExit: ["¿Dónde salimos si paramos?", "Pit exit position"],
  radar: ["Radar", "Radar"]
};

function Questions({ race }: { race: Race }) {
  const { t, lang } = useLang();
  const car = race.player;
  const out = !!car.retired || car.finished || !race.lightsOut;
  const [asked, setAsked] = useState<Partial<Record<Question, number>>>({});
  const cooldown = race.cfg.track.baseLap * 0.4;
  const button = (question: Question) => {
    const last = asked[question];
    const waiting = last !== undefined && race.time - last < cooldown;
    return (
      <button key={question} type="button" disabled={out || waiting} onClick={() => {
        race.ask(question);
        setAsked({ ...asked, [question]: race.time });
      }}>{QUESTION_TEXT[question][lang === "en" ? 1 : 0]}</button>
    );
  };
  return (
    <section className="replay-panel pw-questions" aria-label={t("Preguntas por radio", "Radio questions")}>
      <h2>{t("Preguntar", "Ask")}</h2>
      <div className="pw-q-group">
        <small>{t("Al piloto", "Driver")}</small>
        <div>{DRIVER_QUESTIONS.map(button)}</div>
      </div>
      <div className="pw-q-group">
        <small>{t("A estrategia", "Strategy")}</small>
        <div>{STRATEGY_QUESTIONS.filter((q) => !(race.cfg.noPits && q === "pitExit")).map(button)}</div>
      </div>
    </section>
  );
}

function airLabel(car: Car, t: (es: string, en: string) => string) {
  if (car.retired || car.inPit || car.gapAhead === null) return "—";
  if (car.overtake) return `Overtake ${car.gapAhead.toFixed(1)}`;
  if (car.dirty > 0.05) return t(`Sucio ${car.gapAhead.toFixed(1)}`, `Dirty ${car.gapAhead.toFixed(1)}`);
  return t("Limpio", "Clean");
}

function tempClass(temp: number, compound: Compound) {
  const { lo, hi } = TYRES[compound];
  if (temp < lo - 4) return "is-cold";
  if (temp > hi + 4) return "is-hot";
  if (temp > hi) return "is-warm";
  return "is-ok";
}

function CarPanel({ race, car }: { race: Race; car: Car }) {
  const { t } = useLang();
  const geo = race.cfg.geo;
  const trace = race.trace;
  const frac = car.dist - Math.floor(car.dist);
  const index = car.inPit || car.dist < 0 ? 0 : indexAtFraction(geo, frac);
  const speedNow = car.inPit ? 80 : Math.round(trace.current[index] ?? geo.speed[index] * 0.9);
  const throttle = trace.throttle[index] ?? 0;
  const brake = trace.brake[index] ?? 0;
  const margin = race.fuelMargin(car);
  const burn = fuelPerLap(race.cfg.track);
  const lapsLeft = Math.max(0.1, race.cfg.track.laps - car.dist);
  const target = car.fuel / lapsLeft;
  const gaps = race.gaps(car);
  const index2 = race.order.indexOf(car);
  const ahead = race.order[index2 - 1];
  const behind = race.order[index2 + 1];
  const behindGaps = behind ? race.gaps(behind) : null;
  const recent = car.laps.slice(-5);
  const best = car.bestLap;
  const corners = [t("DI", "FL"), t("DD", "FR"), t("TI", "RL"), t("TD", "RR")];

  return (
    <section className="replay-panel pw-car" aria-label={t("Telemetría del auto", "Car telemetry")}>
      <header className="pw-car-head">
        <span className="tower-driver"><i style={{ background: car.team.color }} /><b>{car.driver.name}</b></span>
        <span className="pw-car-pos">P{index2 + 1}</span>
        {car.inPit ? <span className="pw-chip-text">{t("En boxes", "In the pits")}</span> : null}
        {car.retired ? <span className="pw-chip-text is-bad">{car.retired}</span> : null}
      </header>

      <div className="pw-readouts">
        <div><span>{t("Velocidad", "Speed")}</span><b>{speedNow}<small> km/h</small></b></div>
        <div><span>{t("Marcha", "Gear")}</span><b>{car.inPit ? "N" : gearFor(speedNow, geo.kind)}</b></div>
        <div className="pw-pedals">
          <span>{t("Acelerador", "Throttle")}</span><i><em className="dt-throttle" style={{ width: `${throttle}%` }} /></i>
          <span>{t("Freno", "Brake")}</span><i><em className="dt-brake" style={{ width: `${brake}%` }} /></i>
        </div>
      </div>

      <SpeedTrace race={race} index={index} />

      <div className="pw-car-grid">
        <div className="pw-tyres" aria-label={t("Temperatura de neumáticos", "Tyre temperatures")}>
          {car.temps.map((temp, i) => (
            <div key={i} className={`pw-tyre-cell ${tempClass(temp, car.compound)}`}>
              <small>{corners[i]}</small>
              <b>{Math.round(temp)}°</b>
            </div>
          ))}
          <div className="pw-tyre-center"><Tyre compound={car.compound} age={car.tyreAge} size="lg" /></div>
        </div>

        <dl className="pw-stats">
          <div><dt>{t("Nafta", "Fuel")}</dt><dd>{car.fuel.toFixed(1)} kg</dd></div>
          <div><dt>{t("Margen", "Margin")}</dt><dd className={margin < 0 ? "is-bad" : margin < 0.3 ? "is-warn" : "is-good"}>{margin >= 0 ? "+" : ""}{margin.toFixed(2)} {t("V", "L")}</dd></div>
          <div><dt>{t("Objetivo", "Target")}</dt><dd className={target < burn ? "is-warn" : undefined}>{target.toFixed(2)} kg/{t("V", "L")}</dd></div>
          <div><dt>{t("Motor", "Engine")}</dt><dd className={car.engine > 124 ? "is-bad" : car.engine > 119 ? "is-warn" : undefined}>{Math.round(car.engine)} °C</dd></div>
          <div><dt>{t("Adelante", "Ahead")}</dt><dd>{ahead && gaps.interval !== null ? `${ahead.driver.code} ${Math.max(0, gaps.interval).toFixed(1)}` : "—"}</dd></div>
          <div><dt>{t("Aire", "Air")}</dt><dd className={car.overtake ? "is-good" : car.dirty > 0.5 ? "is-warn" : undefined}>{airLabel(car, t)}</dd></div>
          <div><dt>{t("Atrás", "Behind")}</dt><dd>{behind && behindGaps?.interval != null && !behind.retired ? `${behind.driver.code} ${Math.max(0, behindGaps.interval).toFixed(1)}` : "—"}</dd></div>
        </dl>

        <ol className="pw-laps" aria-label={t("Últimas vueltas", "Recent laps")}>
          {recent.length ? recent.map((time, i) => {
            const number = car.laps.length - recent.length + i + 1;
            return (
              <li key={number} className={best && Math.abs(time - best) < 0.0005 ? "is-best" : undefined}>
                <small>{t("V", "L")}{number}</small><code>{formatLap(time)}</code>
                <span>{best && time !== best ? `+${(time - best).toFixed(3)}` : ""}</span>
              </li>
            );
          }) : <li className="pw-muted">{t("Sin vueltas todavía", "No laps yet")}</li>}
        </ol>
      </div>
    </section>
  );
}

function SpeedTrace({ race, index }: { race: Race; index: number }) {
  const { t } = useLang();
  const geo = race.cfg.geo;
  const n = geo.speed.length;
  const W = 600;
  const H = 120;
  const x = (i: number) => (i / (n - 1)) * W;
  const y = (v: number) => H - 6 - ((Math.min(345, v) - 50) / 300) * (H - 12);
  const line = (values: number[]) => {
    let d = "";
    let pen = false;
    for (let i = 0; i < n; i++) {
      const v = values[i];
      if (v === undefined || Number.isNaN(v)) { pen = false; continue; }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    }
    return d;
  };
  return (
    <div className="pw-trace">
      <svg viewBox={`0 0 ${W} ${H + 16}`} preserveAspectRatio="none" role="img" aria-label={t("Velocidad en la vuelta actual y la anterior", "Speed on this lap and the previous one")}>
        {[100, 200, 300].map((v) => <line key={v} x1={0} x2={W} y1={y(v)} y2={y(v)} className="pw-trace-grid" />)}
        {geo.corners.map((corner) => (
          <text key={corner.number} x={x(corner.index)} y={H + 14} className="pw-trace-corner">{corner.number}</text>
        ))}
        <path d={line(race.trace.previous)} className="pw-trace-prev" />
        <path d={line(race.trace.current)} className="pw-trace-now" />
        <line x1={x(index)} x2={x(index)} y1={0} y2={H} className="pw-trace-head" />
      </svg>
      <p className="pw-trace-legend"><i className="is-now" />{t("Vuelta actual", "This lap")}<i className="is-prev" />{t("Anterior", "Previous")}</p>
    </div>
  );
}

function Tower({ race }: { race: Race }) {
  const { t, lang } = useLang();
  const template = "26px minmax(62px, 1fr) 62px 62px 74px 52px 22px";
  return (
    <section className="replay-panel replay-tower pw-tower" aria-label={t("Clasificación", "Classification")}>
      <div className="tower-row tower-head" style={{ gridTemplateColumns: template }}>
        <span>P</span><span>{t("Piloto", "Driver")}</span><span>Int.</span><span>{t("Líder", "Leader")}</span><span className="pw-col-last">{t("Última", "Last")}</span><span className="tower-col-tyre">{t("Neum.", "Tyre")}</span><span title={t("Paradas", "Stops")}>{t("P", "S")}</span>
      </div>
      {race.order.map((car, i) => {
        const gaps = race.gaps(car);
        const status = car.retired ? (car.retired === disqualified(lang) ? "DSQ" : t("Abandono", "Out")) : car.inPit ? t("Boxes", "Pit") : null;
        const interval = gaps.lapsDown > 0 ? `+${gaps.lapsDown} ${t("V", "L")}` : gaps.interval === null ? (i === 0 ? t("Líder", "Leader") : "—") : `+${Math.max(0, gaps.interval).toFixed(1)}`;
        const leader = gaps.lapsDown > 0 ? `+${gaps.lapsDown} ${t("V", "L")}` : gaps.leader === null ? "—" : `+${Math.max(0, gaps.leader).toFixed(1)}`;
        return (
          <div key={car.driver.id} className={`tower-row${car.player ? " is-player" : car.team.id === race.player.team.id ? " is-mate" : ""}${car.retired ? " is-out" : ""}`} style={{ gridTemplateColumns: template }}>
            <b className="tower-pos">{car.retired ? "—" : i + 1}</b>
            <span className="tower-driver"><i style={{ background: car.team.color }} /><b>{car.driver.code}</b>{car.box && !car.inPit && car.player ? <small className="tower-pit">Box</small> : null}</span>
            <code>{status ?? interval}</code>
            <code>{status ? "" : leader}</code>
            <code className="pw-col-last">{formatLap(car.lastLap)}</code>
            <Tyre compound={car.compound} age={car.tyreAge} />
            <code>{car.stops}</code>
          </div>
        );
      })}
    </section>
  );
}
