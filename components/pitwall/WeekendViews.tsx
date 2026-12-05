"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PIT_DRIVERS, teamOf, type PitTrack } from "@/lib/pitwall/data";
import { DRY, RACE_FUEL, TYRES, estimatePlan, fuelPerLap, formatLap, planIsLegal, type Compound, type Stint, type TyreTruth } from "@/lib/pitwall/model";
import type { Weather } from "@/lib/pitwall/race";
import { Qualifying, believedTruth, longRun, suggestedPlan } from "@/lib/pitwall/weekend";
import { SpeedControl, Tyre, compoundLabel, secondsToClock, useLang } from "./ui";

type Known = Partial<Record<Compound, number>>;

/** Free practice: two long runs to measure how the compounds wear on this track. */
export function Practice({ track, truth, driver, random, known, setKnown, onDone }: {
  track: PitTrack; truth: TyreTruth; driver: string; random: () => number; known: Known; setKnown: (k: Known) => void; onDone: () => void;
}) {
  const { t, lang } = useLang();
  const [runs, setRuns] = useState<Partial<Record<Compound, ReturnType<typeof longRun>>>>({});
  const [running, setRunning] = useState<{ compound: Compound; shown: number } | null>(null);
  const used = Object.keys(runs).length + (running ? 1 : 0);

  useEffect(() => {
    if (!running) return;
    const run = runs[running.compound];
    if (!run) return;
    if (running.shown >= run.laps.length) {
      setKnown({ ...known, [running.compound]: truth[running.compound] });
      setRunning(null);
      return;
    }
    const id = setTimeout(() => setRunning({ ...running, shown: running.shown + 1 }), 550);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  const start = (compound: Compound) => {
    if (running || used >= 2 || runs[compound]) return;
    setRuns({ ...runs, [compound]: longRun(track, truth, compound, driver, random) });
    setRunning({ compound, shown: 0 });
  };

  return (
    <div className="pw-stage">
      <div className="pw-stage-head">
        <h2>{t("Libres", "Practice")}</h2>
        <p>{t("Hay tiempo para dos tandas largas. Medí cómo se gasta cada compuesto antes de armar la estrategia.", "There is time for two long runs. Measure how each compound wears before you build the strategy.")}</p>
      </div>
      <div className="pw-practice">
        {DRY.map((compound) => {
          const run = runs[compound];
          const shown = running?.compound === compound ? running.shown : run ? run.laps.length : 0;
          const finished = run && shown >= run.laps.length;
          return (
            <section key={compound} className="replay-panel pw-run">
              <header>
                <Tyre compound={compound} size="lg" />
                <h3>{compoundLabel(compound, lang)}</h3>
                {!run && used < 2 ? (
                  <button type="button" className="pw-button" disabled={!!running || used >= 2} onClick={() => start(compound)}>{t("Tanda larga", "Long run")}</button>
                ) : null}
              </header>
              {run ? (
                <ol className="pw-laps">
                  {run.laps.slice(0, shown).map((time, i) => <li key={i}><small>{t("V", "L")}{i + 1}</small><code>{formatLap(time)}</code><span>{i ? `${time - run.laps[0] >= 0 ? "+" : ""}${(time - run.laps[0]).toFixed(3)}` : ""}</span></li>)}
                </ol>
              ) : <p className="pw-muted">{used >= 2 ? t("Sin tiempo para esta tanda.", "No time left for this run.") : t("Sin datos de este fin de semana.", "No data from this weekend.")}</p>}
              {finished ? (
                <p className="pw-run-read">{t(`Desgaste ${(run.wearPerLap * 100).toFixed(1)}% por vuelta. Rinde unas ${run.life} vueltas antes de caerse.`, `Wear ${(run.wearPerLap * 100).toFixed(1)}% per lap. Good for about ${run.life} laps before it drops off.`)}</p>
              ) : null}
            </section>
          );
        })}
      </div>
      <div className="pw-actions">
        <button type="button" className="pw-primary" disabled={!!running} onClick={onDone}>{t("Ir a la clasificación", "Go to qualifying")}</button>
      </div>
    </div>
  );
}

export function QualifyingView({ track, driver, random, onDone }: { track: PitTrack; driver: string; random: () => number; onDone: (grid: string[]) => void }) {
  const { t, lang } = useLang();
  const quali = useMemo(() => new Qualifying(track, driver, random, lang), [track, driver, random, lang]);
  const [speed, setSpeed] = useState(1);
  const [, setFrame] = useState(0);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (speedRef.current > 0 && !quali.done) quali.step(dt * 48 * speedRef.current);
      setFrame((n) => (n + 1) % 1e6);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [quali]);

  const me = quali.entries.find((entry) => entry.id === driver)!;
  const myRun = quali.onTrack.get(driver);
  const standing = [...quali.standing(), ...quali.eliminated[1].map((id) => quali.entries.find((e) => e.id === id)!), ...quali.eliminated[0].map((id) => quali.entries.find((e) => e.id === id)!)];
  const cut = quali.segment === 0 ? 16 : quali.segment === 1 ? 10 : 99;
  const best = quali.standing()[0]?.best ?? null;
  const phase = myRun ? (quali.clock > myRun.start - Qualifying.LAP / 2 ? t("Vuelta de salida", "Out lap") : t("Vuelta rápida", "Flying lap")) : null;

  return (
    <div className="pw-stage">
      <div className="pw-stage-head">
        <h2>{quali.done ? t("Clasificación terminada", "Qualifying over") : `Q${quali.segment + 1}`}</h2>
        <p>{t("Dos juegos de blandos por tanda. Más tarde hay más goma en la pista, y también más tráfico.", "Two sets of softs per part. Later there is more rubber on track, and more traffic too.")}</p>
      </div>
      <div className="pw-quali">
        <section className="replay-panel pw-quali-control">
          <div className="pw-clock"><b>{secondsToClock(quali.clock)}</b>{quali.clock <= 0 && !quali.done ? <small>{t("Bandera a cuadros", "Chequered flag")}</small> : null}</div>
          {quali.done ? (
            <button type="button" className="pw-primary" onClick={() => onDone(quali.grid())}>{t("Armar la estrategia", "Plan the strategy")}</button>
          ) : me.out ? (
            <p className="pw-muted">{t("Quedamos afuera. El resto de la sesión corre sola.", "We are out. The rest of the session runs on its own.")}</p>
          ) : (
            <>
              <div className="pw-quali-buttons">
                <button type="button" className="pw-button" disabled={!!myRun || quali.playerRuns >= 2 || quali.clock <= 0} onClick={() => quali.sendOut(false)}>{t("Salir: vuelta limpia", "Go: clean lap")}</button>
                <button type="button" className="pw-button pw-button-risk" disabled={!!myRun || quali.playerRuns >= 2 || quali.clock <= 0} onClick={() => quali.sendOut(true)}>{t("Salir: al límite", "Go: on the limit")}</button>
              </div>
              <p className="pw-muted">{phase ?? t(`Juegos de gomas: ${2 - quali.playerRuns}`, `Tyre sets left: ${2 - quali.playerRuns}`)}</p>
            </>
          )}
          <SpeedControl speed={speed} setSpeed={setSpeed} options={[1, 4]} />
          <ol className="pw-quali-log">
            {[...quali.log].reverse().slice(0, 6).map((entry) => <li key={entry.id} className={entry.tone ? `is-${entry.tone}` : undefined}>{entry.text}</li>)}
          </ol>
        </section>
        <section className="replay-panel replay-tower pw-tower">
          {standing.map((entry, i) => {
            const d = PIT_DRIVERS.find((x) => x.id === entry.id)!;
            const onTrack = quali.onTrack.has(entry.id);
            return (
              <div key={entry.id} className={`tower-row${entry.id === driver ? " is-player" : ""}${entry.out ? " is-out" : ""}${i === cut - 1 ? " pw-cut" : ""}`} style={{ gridTemplateColumns: "26px minmax(0,1fr) 80px 70px" }}>
                <b className="tower-pos">{i + 1}</b>
                <span className="tower-driver"><i style={{ background: teamOf(d.team).color }} /><b>{d.code}</b>{onTrack ? <small className="tower-pit">{t("En pista", "On track")}</small> : null}</span>
                <code>{entry.best ? formatLap(entry.best) : "—"}</code>
                <code>{entry.best && best && entry.best !== best && !entry.out ? `+${(entry.best - best).toFixed(3)}` : ""}</code>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}

function stintsTotal(plan: Stint[]) {
  return plan.reduce((sum, stint) => sum + stint.laps, 0);
}

function formatRaceTime(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h ? `${h}:` : ""}${String(m).padStart(h ? 2 : 1, "0")}:${s.toFixed(1).padStart(4, "0")}`;
}

/** Strategy planner: stints, fuel load and what the team knows about the tyres. */
export function StrategyView({ track, known, weather, gridPos, onStart, editable, measured, children }: {
  track: PitTrack; known: Known; weather: Weather; gridPos: number; editable: boolean; measured: boolean;
  onStart: (plan: Stint[], fuel: number) => void; children?: React.ReactNode;
}) {
  const { t, lang } = useLang();
  const believed = useMemo(() => believedTruth(known), [known]);
  const suggestion = useMemo(() => suggestedPlan(track, believed), [track, believed]);
  const [plan, setPlan] = useState<Stint[]>(suggestion);
  const need = RACE_FUEL;
  const [fuel, setFuel] = useState(need + 1);
  const total = stintsTotal(plan);
  const legal = planIsLegal(plan) && total === track.laps;
  const estimate = estimatePlan(track, believed, plan, fuel);
  const reference = estimatePlan(track, believed, suggestion, need + 1);

  const setStint = (index: number, patch: Partial<Stint>) => {
    const next = plan.map((stint, i) => (i === index ? { ...stint, ...patch } : stint));
    // Keep the race distance: the last stint absorbs changes.
    const others = next.slice(0, -1).reduce((sum, s) => sum + s.laps, 0);
    if (index < next.length - 1) next[next.length - 1] = { ...next[next.length - 1], laps: Math.max(1, track.laps - others) };
    setPlan(next);
  };
  const addStop = () => {
    if (plan.length >= 4) return;
    const last = plan[plan.length - 1];
    const half = Math.max(1, Math.floor(last.laps / 2));
    setPlan([...plan.slice(0, -1), { ...last, laps: last.laps - half }, { compound: last.compound === "HARD" ? "MEDIUM" : "HARD", laps: half }]);
  };
  const removeStop = () => {
    if (plan.length <= 1) return;
    const last = plan[plan.length - 1];
    const prev = plan[plan.length - 2];
    setPlan([...plan.slice(0, -2), { ...prev, laps: prev.laps + last.laps }]);
  };

  let lap = 0;
  return (
    <div className="pw-stage">
      <div className="pw-stage-head">
        <h2>{editable ? t("Estrategia", "Strategy") : t("Estrategia del equipo", "Team strategy")}</h2>
        <p>{t(`Largás P${gridPos}. ${track.laps} vueltas.`, `You start P${gridPos}. ${track.laps} laps.`)} {weather.forecast >= 0.2 ? t(`Pronóstico: ${Math.round(weather.forecast * 100)}% de lluvia.`, `Forecast: ${Math.round(weather.forecast * 100)}% chance of rain.`) : t("Pronóstico seco.", "Dry forecast.")}</p>
      </div>
      {children}
      <div className="pw-strategy">
        <section className="replay-panel pw-plan-editor">
          <h2>{t("Plan de carrera", "Race plan")}</h2>
          <div className="pw-stint-bar" aria-hidden="true">
            {plan.map((stint, i) => <span key={i} style={{ flexGrow: stint.laps, background: TYRES_COLOR[stint.compound] }} />)}
          </div>
          <ol className="pw-stints">
            {plan.map((stint, i) => {
              const from = lap + 1;
              lap += stint.laps;
              return (
                <li key={i}>
                  <span className="pw-stint-range">{t("V", "L")}{from}–{lap}</span>
                  {!editable ? <span className="pw-stint-fixed"><Tyre compound={stint.compound} /> {compoundLabel(stint.compound, lang)}</span> : <div className="pw-box-tyres" role="radiogroup" aria-label={t(`Neumático del stint ${i + 1}`, `Stint ${i + 1} tyre`)}>
                    {DRY.map((compound) => (
                      <button key={compound} type="button" role="radio" aria-checked={stint.compound === compound} disabled={!editable} onClick={() => setStint(i, { compound })}>
                        <Tyre compound={compound} />
                      </button>
                    ))}
                  </div>}
                  {i < plan.length - 1 && editable ? (
                    <div className="pw-stepper">
                      <button type="button" disabled={!editable || stint.laps <= 1} onClick={() => setStint(i, { laps: stint.laps - 1 })} aria-label={t("Una vuelta menos", "One lap less")}>−</button>
                      <span>{stint.laps} {t("v.", "laps")}</span>
                      <button type="button" disabled={!editable || plan[plan.length - 1].laps <= 1} onClick={() => setStint(i, { laps: stint.laps + 1 })} aria-label={t("Una vuelta más", "One lap more")}>+</button>
                    </div>
                  ) : <span className="pw-stepper"><span>{stint.laps} {t("v.", "laps")}</span></span>}
                </li>
              );
            })}
          </ol>
          {editable ? (
            <div className="pw-plan-tools">
              <button type="button" className="pw-button" disabled={plan.length >= 4} onClick={addStop}>{t("Sumar parada", "Add stop")}</button>
              <button type="button" className="pw-button" disabled={plan.length <= 1} onClick={removeStop}>{t("Sacar parada", "Remove stop")}</button>
              <button type="button" className="pw-button" onClick={() => setPlan(suggestion)}>{t("Plan sugerido", "Suggested plan")}</button>
            </div>
          ) : null}
          {editable ? (
            <label className="pw-fuel">
              <span>{t("Carga de nafta", "Fuel load")}: <b>{fuel.toFixed(1)} kg</b> <small>({fuel - need >= 0 ? "+" : ""}{(fuel - need).toFixed(1)} kg {t("sobre lo justo", "over the minimum")})</small></span>
              <input type="range" min={need - 4} max={need + 4} step={0.5} value={fuel} onChange={(event) => setFuel(Number(event.target.value))} />
            </label>
          ) : null}
          <p className={legal ? "pw-estimate" : "pw-estimate is-bad"}>
            {!legal
              ? t("Hay que usar al menos dos compuestos secos.", "You must use at least two dry compounds.")
              : <>{t("Tiempo estimado", "Estimated time")} <b>{formatRaceTime(estimate)}</b> {editable ? <small>({estimate - reference >= 0 ? "+" : ""}{(estimate - reference).toFixed(1)} s {t("contra el sugerido", "vs suggested")})</small> : null}</>}
          </p>
          <button type="button" className="pw-primary" disabled={!legal} onClick={() => onStart(plan, editable ? fuel : need + 1)}>{t("A la grilla", "To the grid")}</button>
        </section>
        <section className="replay-panel pw-tyre-book">
          <h2>{t("Neumáticos en esta pista", "Tyres at this track")}</h2>
          <table>
            <thead><tr><th>{t("Compuesto", "Compound")}</th><th>{t("Ritmo", "Pace")}</th><th>{t("Desgaste", "Wear")}</th><th>{t("Vida", "Life")}</th></tr></thead>
            <tbody>
              {DRY.map((compound) => {
                const rate = TYRES[compound].wear * track.abrasion * believed[compound];
                const measured = known[compound] !== undefined;
                return (
                  <tr key={compound}>
                    <td><Tyre compound={compound} /> {compoundLabel(compound, lang)}</td>
                    <td>{TYRES[compound].pace ? `+${TYRES[compound].pace.toFixed(2)} s` : t("referencia", "reference")}</td>
                    <td>{measured ? "" : "≈ "}{(rate * 100).toFixed(1)}%/{t("v", "lap")}</td>
                    <td>{measured ? "" : "≈ "}{Math.floor(0.72 / rate)} {t("v.", "laps")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="pw-muted">{!measured ? t("Datos del equipo para esta pista.", "Team data for this track.") : Object.keys(known).length
            ? t("Los valores sin ≈ salen de las tandas largas de libres.", "Values without ≈ come from the practice long runs.")
            : t("Sin tandas largas, los valores son una estimación previa: pueden variar de verdad en la carrera.", "Without long runs these are prior estimates: the real wear can differ.")}</p>
          <p className="pw-muted">{t(`Cada kilo de nafta cuesta ${(0.03).toFixed(2)} s por vuelta. Lo justo para la carrera son ${need} kg (${fuelPerLap(track).toFixed(2)} kg por vuelta).`, `Each kilo of fuel costs 0.03 s per lap. The race needs ${need} kg (${fuelPerLap(track).toFixed(2)} kg per lap).`)}</p>
        </section>
      </div>
    </div>
  );
}

const TYRES_COLOR: Record<Compound, string> = { SOFT: "#e8002d", MEDIUM: "#ffd12e", HARD: "#ececec", INTERMEDIATE: "#43b02a", WET: "#2f7fd0" };

export function GridPreview({ grid, player }: { grid: string[]; player: string }) {
  const { t } = useLang();
  return (
    <ol className="pw-grid" aria-label={t("Parrilla", "Grid")}>
      {grid.map((id, i) => {
        const d = PIT_DRIVERS.find((x) => x.id === id)!;
        return (
          <li key={id} className={id === player ? "is-player" : undefined}>
            <b>{i + 1}</b><i style={{ background: teamOf(d.team).color }} /><span>{d.code}</span>
          </li>
        );
      })}
    </ol>
  );
}
