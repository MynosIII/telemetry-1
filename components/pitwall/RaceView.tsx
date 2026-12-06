"use client";

import { useEffect, useRef, useState } from "react";
import { ALL_COMPOUNDS, TYRES, fuelPerLap, formatLap, type Compound, type Mode } from "@/lib/pitwall/model";
import { compoundName, disqualified, type Car, type Race, type RadioMessage } from "@/lib/pitwall/race";
import { gearFor, indexAtFraction } from "@/lib/pitwall/track";
import { SpeedControl, Tyre, compoundLabel, useLang } from "./ui";

export function RaceView({ race, title, onFinish }: { race: Race; title: string; onFinish: () => void }) {
  const { t } = useLang();
  const [speed, setSpeed] = useState(1);
  const [, setFrame] = useState(0);
  const [boxCompound, setBoxCompound] = useState<Compound>(() => race.player.plan[1]?.compound ?? "HARD");
  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastPaint = 0;
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (speedRef.current > 0) race.step(dt, speedRef.current);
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

  const lap = Math.min(race.cfg.track.laps, race.leaderLap + 1);
  const flagLabel: Record<string, string> = {
    green: t("Bandera verde", "Green flag"),
    sc: "Safety car",
    vsc: t("Safety car virtual", "Virtual safety car"),
    chequered: t("Bandera a cuadros", "Chequered flag")
  };
  const wetLabel = race.wet < 0.05 ? t("Seca", "Dry") : race.wet < 0.3 ? t("Húmeda", "Damp") : race.wet < 0.7 ? t("Mojada", "Wet") : t("Muy mojada", "Very wet");

  return (
    <div className="pw-race">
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
            <SpeedControl speed={speed} setSpeed={setSpeed} />
          )}
        </div>
      </div>

      <div className="pw-wall">
        <div className="pw-col-orders">
          <Orders race={race} boxCompound={boxCompound} setBoxCompound={setBoxCompound} />
          <RadioFeed messages={race.radio} />
        </div>
        <div className="pw-col-car">
          <section className="replay-panel pw-map-panel">
            <TrackMap race={race} />
          </section>
          <CarPanel race={race} car={player} />
        </div>
        <Tower race={race} />
      </div>
    </div>
  );
}

function Orders({ race, boxCompound, setBoxCompound }: { race: Race; boxCompound: Compound; setBoxCompound: (c: Compound) => void }) {
  const { t, lang } = useLang();
  const car = race.player;
  const out = !!car.retired || car.finished;
  const modes: [Mode, string][] = [
    ["push", "Push"],
    ["normal", t("Ritmo", "Standard")],
    ["conserve", t("Bajá el ritmo", "Slow down")],
    ["lac", "Lift & coast"]
  ];
  const warned = [...car.flags].filter((flag) => flag.startsWith("corner-")).map((flag) => Number(flag.slice(7)));
  const corner = warned[warned.length - 1];
  let planned = 0;
  for (let i = 0; i <= car.stops && i < car.plan.length - 1; i++) planned += car.plan[i].laps;
  const next = car.plan[car.stops + 1];
  return (
    <section className="replay-panel pw-orders" aria-label={t("Órdenes", "Orders")}>
      <div className="pw-modes" role="group" aria-label={t("Ritmo", "Pace")}>
        {modes.map(([mode, label]) => (
          <button key={mode} type="button" disabled={out} aria-pressed={car.mode === mode} className={`pw-mode pw-mode-${mode}`} onClick={() => race.command(mode)}>{label}</button>
        ))}
      </div>
      {corner ? (
        <button type="button" className="pw-careful" disabled={out || car.careful === corner} onClick={() => race.command("careful", corner)}>
          {car.careful === corner ? t(`Cuidando la curva ${corner}`, `Careful at turn ${corner}`) : t(`No cortes la curva ${corner}`, `Don't cut turn ${corner}`)}
        </button>
      ) : null}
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
      <p className="pw-plan">
        {next && car.dist < planned
          ? t(`Plan: parada en la V${planned} a ${compoundName(lang, next.compound)}`, `Plan: stop on L${planned} for ${compoundName(lang, next.compound)}`)
          : car.stops ? t(`${car.stops} ${car.stops === 1 ? "parada hecha" : "paradas hechas"}`, `${car.stops} ${car.stops === 1 ? "stop" : "stops"} done`) : t("Sin más paradas en el plan", "No more stops planned")}
        {car.strikes ? <span className={car.strikes >= 3 ? "is-bad" : "is-warn"}> · {t("Límites", "Limits")} {car.strikes}{car.penalty ? ` · +${car.penalty} s` : ""}</span> : null}
      </p>
    </section>
  );
}

const FROM: Record<RadioMessage["from"], [string, string]> = {
  driver: ["", ""], race: ["Dirección de carrera", "Race control"], strategy: ["Estrategia", "Strategy"], you: ["Vos", "You"], pit: ["Boxes", "Pit crew"]
};

function RadioFeed({ messages }: { messages: RadioMessage[] }) {
  const { lang, t } = useLang();
  const recent = messages.slice(-30).reverse();
  return (
    <section className="replay-panel pw-radio" aria-label="Radio" aria-live="polite">
      <h2>Radio</h2>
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

function TrackMap({ race }: { race: Race }) {
  const { t } = useLang();
  const geo = race.cfg.geo;
  const dots = useRef<(SVGGElement | null)[]>([]);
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
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [race, geo]);

  const start = { x: geo.px[0], y: geo.py[0] };
  const nx = geo.py[3] - geo.py[0];
  const ny = -(geo.px[3] - geo.px[0]);
  const nl = Math.hypot(nx, ny) || 1;
  const ordered = [...race.cars].sort((a, b) => Number(a.player) - Number(b.player));
  return (
    <svg className="pw-map" viewBox={geo.viewBox} role="img" aria-label={t("Mapa del circuito", "Track map")}>
      <path d={geo.path} className="pw-map-track" />
      <path d={geo.path} className="pw-map-line" />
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
            <circle r={car.player ? 17 : 12} fill={car.team.color} />
            {car.player ? <text x={24} y={8}>{car.driver.code}</text> : null}
          </g>
        );
      })}
    </svg>
  );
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
        <div><span>{t("Marcha", "Gear")}</span><b>{car.inPit ? "N" : gearFor(speedNow)}</b></div>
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
