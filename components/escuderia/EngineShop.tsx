"use client";

import { useMemo } from "react";
import { designLocked, designers, engineControls, engineOf, engineReport, level, resetEngine, setEngine, type Game } from "@/lib/escuderia/engine";
import {
  CAM_SKILL, DEFAULT_ENGINE, ENGINE_RULES, SPEC_LIMITS, engineMultiplier, engineReliability, harmonicLobe,
  type EngineControl, type EngineCurve
} from "@/lib/escuderia/powertrain";
import type { Act } from "./Escuderia";

const nf = (value: number, digits = 0) => value.toLocaleString("es-AR", { maximumFractionDigits: digits, minimumFractionDigits: digits });

const CONTROL: Record<EngineControl, { label: string; unit: string; step: number; digits?: number; low: string; high: string }> = {
  bore: { label: "Diámetro", unit: "mm", step: 0.5, digits: 1, low: "más torque abajo", high: "válvulas más grandes" },
  stroke: { label: "Carrera", unit: "mm", step: 0.5, digits: 1, low: "gira más alto", high: "más cilindrada" },
  compression: { label: "Compresión", unit: ":1", step: 0.1, digits: 1, low: "segura", high: "más rendimiento, detona" },
  redline: { label: "Corte de vueltas", unit: "rpm", step: 100, low: "dura más", high: "más potencia arriba" },
  duration: { label: "Duración de leva", unit: "°", step: 1, low: "motor lleno abajo", high: "potencia arriba" },
  lift: { label: "Alzada", unit: "mm", step: 0.1, digits: 1, low: "resortes tranquilos", high: "respira más" },
  advance: { label: "Avance de encendido", unit: "°", step: 0.5, digits: 1, low: "seguro", high: "más torque, detona" },
  boost: { label: "Presión del turbo", unit: "bar", step: 0.05, digits: 2, low: "atmosférico", high: "más potencia, más calor" }
};

export function EngineShop({ game, act }: { game: Game; act: Act }) {
  const spec = engineOf(game);
  const report = engineReport(game);
  const rules = ENGINE_RULES[game.cat];
  const controls = engineControls(game);
  const locked = designLocked(game);
  const lead = designers(game)[0];
  const dyno = level(game, "dino") > 0;
  const stock = useMemo(() => engineReport({ ...game, engine: undefined }), [game.cat]); // eslint-disable-line react-hooks/exhaustive-deps
  const mult = engineMultiplier(report);
  const fiab = engineReliability(game.cat, report);
  const range = (key: EngineControl): readonly [number, number] =>
    key === "bore" ? rules.bore : key === "stroke" ? rules.stroke : key === "boost" ? [1, rules.maxBoost] : key === "redline" ? [SPEC_LIMITS.redline[0], Math.min(SPEC_LIMITS.redline[1], rules.maxRedline + 1000)] : SPEC_LIMITS[key];
  const shown: EngineControl[] = ["bore", "stroke", "compression", "redline", "duration", "lift", "advance", ...(rules.maxBoost > 1 ? ["boost" as const] : [])];
  const changed = !!game.engine;
  const regulation = report.warnings.filter((w) => w.includes("reglamento"));
  const health = report.warnings.filter((w) => !w.includes("reglamento"));

  return (
    <section className="es-panel es-engine">
      <header className="es-panel-head">
        <h2>Motor</h2>
        <p>{rules.layout} · hasta {nf(rules.maxCc)} cc · corte a {nf(rules.maxRedline)} rpm{rules.maxBoost > 1 ? ` · turbo hasta ${nf(rules.maxBoost, 1)} bar` : ""}{rules.hybrid ? ` · ${rules.hybrid} hp eléctricos` : ""}</p>
      </header>

      {!lead ? (
        <p className="es-block">Sin un ingeniero de diseño corrés el motor de catálogo de la categoría. Contratá uno en Equipo para tocar diámetro, carrera, compresión y corte; con uno de {CAM_SKILL} o más también la leva, el encendido{rules.maxBoost > 1 ? " y el turbo" : ""}.</p>
      ) : locked ? (
        <p className="pw-muted">El motor se homologó con la primera fecha. Se vuelve a abrir en la pretemporada.</p>
      ) : lead.skill < CAM_SKILL ? (
        <p className="pw-muted">{lead.name} maneja el bloque. Para la leva, el encendido{rules.maxBoost > 1 ? " y el turbo" : ""} hace falta un ingeniero de diseño de {CAM_SKILL} o más.</p>
      ) : null}

      <div className="es-engine-grid">
        <div className="es-engine-controls">
          {shown.map((key) => {
            const meta = CONTROL[key];
            const [lo, hi] = range(key);
            const enabled = controls.includes(key) && !locked;
            return (
              <label key={key} className={`es-slider${enabled ? "" : " is-off"}`}>
                <span>{meta.label}<b>{nf(spec[key], meta.digits ?? 0)} {meta.unit}</b></span>
                <input type="range" min={lo} max={hi} step={meta.step} value={spec[key]} disabled={!enabled}
                  onChange={(e) => act((g) => setEngine(g, { [key]: Number(e.target.value) }))} />
                <small><em>{meta.low}</em><em>{meta.high}</em></small>
              </label>
            );
          })}
          {changed && !locked && lead ? (
            <button type="button" className="pw-button" onClick={() => act((g) => resetEngine(g))}>Volver al motor de catálogo</button>
          ) : null}
        </div>

        <div className="es-engine-out">
          <DynoChart curve={report.curve} stock={stock.curve} redline={spec.redline} exact={dyno} />
          {!dyno && <p className="pw-muted">Sin dinamómetro en el taller la curva es una estimación y no se ve si el motor detona.</p>}
          <dl className="es-specs">
            <div><dt>Cilindrada</dt><dd>{nf(report.cc)} cc</dd></div>
            <div><dt>Potencia máxima</dt><dd>{dyno ? nf(report.peakHp) : `~${nf(Math.round(report.peakHp / 10) * 10)}`} hp a {nf(report.peakHpRpm)} rpm</dd></div>
            <div><dt>Torque máximo</dt><dd>{dyno ? nf(report.peakTorque) : `~${nf(Math.round(report.peakTorque / 5) * 5)}`} Nm a {nf(report.peakTorqueRpm)} rpm</dd></div>
            <div><dt>Rango útil</dt><dd>{nf(report.band[0])} a {nf(report.band[1])} rpm</dd></div>
            <div><dt>Velocidad del pistón</dt><dd>{nf(report.pistonSpeed, 1)} m/s</dd></div>
            {dyno && <div><dt>Detonación</dt><dd className={report.knock > 1 ? "is-bad" : report.knock > 0.85 ? "is-warn" : "is-good"}>{report.knock > 1 ? "detona" : report.knock > 0.85 ? "al límite" : "limpio"}</dd></div>}
            <div><dt>Motor del auto</dt><dd className={mult >= 1.005 ? "is-good" : mult <= 0.995 ? "is-bad" : undefined}>{mult >= 1 ? "+" : "−"}{nf(Math.abs(mult - 1) * 100, 1)} %</dd></div>
            {(dyno || fiab > -0.5) && <div><dt>Fiabilidad</dt><dd className={fiab < -0.5 ? "is-bad" : fiab > 0.5 ? "is-good" : undefined}>{fiab >= 0 ? "+" : "−"}{nf(Math.abs(fiab))}</dd></div>}
          </dl>
          {[...regulation, ...(dyno ? health : [])].map((w) => <p key={w} className="es-block">{w}</p>)}
          <CamLobe duration={spec.duration} lift={spec.lift} stock={DEFAULT_ENGINE[game.cat]} />
        </div>
      </div>
    </section>
  );
}

function DynoChart({ curve, stock, redline, exact }: { curve: EngineCurve; stock: EngineCurve; redline: number; exact: boolean }) {
  const W = 520;
  const H = 220;
  const pad = { l: 40, r: 44, t: 12, b: 26 };
  const maxRpm = Math.max(redline, stock[stock.length - 1]?.rpm ?? 0);
  const maxHp = Math.max(...curve.map((p) => p.hp), ...stock.map((p) => p.hp)) * 1.08 || 1;
  const maxTq = Math.max(...curve.map((p) => p.torque), ...stock.map((p) => p.torque)) * 1.08 || 1;
  const x = (rpm: number) => pad.l + ((rpm - 1500) / (maxRpm - 1500)) * (W - pad.l - pad.r);
  const yHp = (hp: number) => H - pad.b - (hp / maxHp) * (H - pad.t - pad.b);
  const yTq = (tq: number) => H - pad.b - (tq / maxTq) * (H - pad.t - pad.b);
  const line = (points: EngineCurve, y: (p: EngineCurve[number]) => number) => points.map((p, i) => `${i ? "L" : "M"}${x(p.rpm).toFixed(1)},${y(p).toFixed(1)}`).join("");
  const ticks = [];
  for (let rpm = 2000; rpm <= maxRpm; rpm += maxRpm > 9000 ? 2000 : 1000) ticks.push(rpm);
  return (
    <figure className="es-dyno">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Curva de potencia y torque">
        {ticks.map((rpm) => (
          <g key={rpm}>
            <line x1={x(rpm)} x2={x(rpm)} y1={pad.t} y2={H - pad.b} className="es-dyno-grid" />
            <text x={x(rpm)} y={H - 8} textAnchor="middle">{rpm / 1000}k</text>
          </g>
        ))}
        <text x={pad.l + 4} y={pad.t + 10}>{Math.round(maxHp)} hp</text>
        <text x={W - pad.r - 4} y={pad.t + 10} textAnchor="end">{Math.round(maxTq)} Nm</text>
        <path d={line(stock, (p) => yHp(p.hp))} className="es-dyno-stock" />
        <path d={line(curve, (p) => yTq(p.torque))} className={`es-dyno-tq${exact ? "" : " is-estimate"}`} />
        <path d={line(curve, (p) => yHp(p.hp))} className={`es-dyno-hp${exact ? "" : " is-estimate"}`} />
      </svg>
      <figcaption><i className="is-hp" />Potencia (hp)<i className="is-tq" />Torque (Nm)<i className="is-stock" />Motor de catálogo</figcaption>
    </figure>
  );
}

/** The cam lobe from engine-sim's harmonic profile, against the stock one. */
function CamLobe({ duration, lift, stock }: { duration: number; lift: number; stock: { duration: number; lift: number } }) {
  const W = 260;
  const H = 90;
  const draw = (d: number, l: number) => {
    const { fn, extents } = harmonicLobe(d, l);
    const pts: string[] = [];
    for (let i = 0; i <= 60; i++) {
      const a = -extents + (i / 60) * 2 * extents;
      // Cam angle to crank degrees (×2), centred on the lobe.
      const deg = (a * 180) / Math.PI * 2;
      pts.push(`${i ? "L" : "M"}${(W / 2 + deg * 0.62).toFixed(1)},${(H - 10 - fn.sampleTriangle(a) * 5).toFixed(1)}`);
    }
    return pts.join("");
  };
  return (
    <figure className="es-cam">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Perfil de la leva">
        <line x1={0} x2={W} y1={H - 10} y2={H - 10} className="es-dyno-grid" />
        <path d={draw(stock.duration, stock.lift)} className="es-dyno-stock" />
        <path d={draw(duration, lift)} className="es-dyno-hp" />
      </svg>
      <figcaption>Leva: {duration}° de duración, {lift.toLocaleString("es-AR", { maximumFractionDigits: 1 })} mm de alzada</figcaption>
    </figure>
  );
}
