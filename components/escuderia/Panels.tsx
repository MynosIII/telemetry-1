"use client";

import { useState } from "react";
import {
  AREAS, AREA_LABEL, EQUIPMENT, FACILITIES, MAX_LEVEL, SPOTS, equipmentCost, facility, nextCategory, setupAxes, type Area
} from "@/lib/escuderia/data";
import {
  acceptOffer, areaCap, areaRating, buildCost, canHireStaff, canSignDriver, carColors, carRating, cat, counterOffer, designLocked,
  designSlots, designers, driverRating, driverStandings, dropOffer, effective, engineerSetup, feedbackNoise, fireStaff, focusArea,
  hireStaff, level, liveryContract, materials, money, moveBlock, moveUp, negotiationPower, nextSeasonRound, objectiveLabel, potential, practiceRun,
  practiceRuns, promotionBlock, raceBlock, releaseCost, releaseDriver, reliabilityRating, qualifying, seasonPrize, setDesign, signDriver,
  sponsorById, sponsorTerms, spotsFor, staffOf, startSeason, teamStandings, trackFor, upgrade, upgradeBlock,
  type Driver, type Game, type Role, type Staff
} from "@/lib/escuderia/engine";
import { Car3D, type Livery } from "./Car3D";
import { BroadcastView, GridView, WallView } from "./RaceDay";
import { runRace } from "@/lib/escuderia/race";
import type { Entry } from "@/lib/escuderia/engine";
import type { Act } from "./Escuderia";
import { Swatches } from "./Escuderia";
import { Workshop } from "./Workshop";

const fmt = (value: number, digits = 1) => value.toLocaleString("es-AR", { maximumFractionDigits: digits, minimumFractionDigits: digits });
const signed = (value: number) => (value > 0 ? `+${money(value)}` : money(value));

function Meter({ value, cap, label }: { value: number; cap?: number; label: string }) {
  return (
    <div className="es-meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)} aria-label={label}>
      {cap !== undefined && <i className="es-meter-cap" style={{ width: `${Math.max(0, Math.min(100, cap))}%` }} />}
      <i className="es-meter-fill" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

/* ---------------- Fecha ---------------- */

export function RaceTab({ game, act }: { game: Game; act: Act }) {
  const [stage, setStage] = useState<{ step: "grid" | "tv" | "wall"; grid: Entry[]; key: string } | null>(null);
  const key = `${game.season}-${game.round}`;
  if (game.phase === "summary") return <SeasonSummary game={game} act={act} />;
  if (stage && stage.key === key) {
    const back = () => setStage(null);
    if (stage.step === "tv") return <div className="es-race"><BroadcastView game={game} grid={stage.grid} act={act} onDone={back} /></div>;
    if (stage.step === "wall") return <WallView game={game} grid={stage.grid} act={act} onDone={back} />;
    return (
      <div className="es-race">
        <GridView
          game={game}
          grid={stage.grid}
          onWatch={() => setStage({ ...stage, step: "tv" })}
          onSim={() => { act((g) => runRace(g)); back(); }}
          onWall={trackFor(game).pit && cat(game).id !== "kart" && cat(game).id !== "f4" ? () => setStage({ ...stage, step: "wall" }) : null}
        />
      </div>
    );
  }
  const c = cat(game);
  const track = trackFor(game);
  const axes = setupAxes(game.cat);
  const engineer = staffOf(game, "pista");
  const runsLeft = practiceRuns(game) - game.runs.length;
  const block = raceBlock(game);
  const bestLap = game.runs.length ? Math.min(...game.runs.map((r) => r.lap)) : null;

  return (
    <div className="es-race">
      <section className="es-panel">
        <header className="es-panel-head">
          <h2>{track.name}</h2>
          <p>Fecha {game.round + 1} de {c.rounds} · {track.twist >= 7 ? "trabada, mucha curva lenta" : track.twist <= 3 ? "rápida, de rectas largas" : "mixta"} · {track.bumps >= 7 ? "piso muy irregular" : track.bumps <= 3 ? "piso liso" : "algunos baches"}</p>
        </header>
        <div className="es-setup">
          {axes.map((axis, i) => (
            <label key={axis.name} className="es-slider">
              <span>{axis.name} <b>{fmt(game.setup[i])}</b></span>
              <input type="range" min={0} max={10} step={0.5} value={game.setup[i]} onChange={(e) => act((g) => { g.setup[i] = Number(e.target.value); })} />
              <small><em>{axis.low}</em><em>{axis.high}</em></small>
            </label>
          ))}
        </div>
        <div className="es-actions es-actions-left">
          <button className="pw-button" type="button" disabled={runsLeft <= 0 || !game.drivers.length} onClick={() => act(practiceRun)}>
            Tanda de prueba ({runsLeft})
          </button>
          {engineer && <button className="pw-button" type="button" onClick={() => act(engineerSetup)}>Que lo ajuste {engineer.name.split(" ")[0]}</button>}
        </div>
        {game.runs.length > 0 && (
          <table className="es-runs">
            <thead><tr><th>Tanda</th><th>{axes[0].name}</th><th>{axes[1].name}</th><th>Vuelta</th></tr></thead>
            <tbody>
              {game.runs.map((run, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td>{fmt(run.setup[0])} · <span className="es-note">{run.notes[0]}</span></td>
                  <td>{fmt(run.setup[1])} · <span className="es-note">{run.notes[1]}</span></td>
                  <td className={run.lap === bestLap ? "is-good" : undefined}><code>{lapText(run.lap)}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="pw-muted">
          {game.drivers.length ? `Lo que dice ${game.drivers[0].name.split(" ")[0]} después de cada tanda ${feedbackNoise(game) > 1 ? "es orientativo: con mejor mesa de alineación o un ingeniero de pista se entiende mejor" : "es bastante confiable"}.` : "Sin piloto no hay tandas."}
        </p>
        <div className="es-actions">
          {block && <span className="es-block">{block}</span>}
          <button className="pw-primary" type="button" disabled={!!block} onClick={() => setStage({ step: "grid", grid: qualifying(game), key })}>Ir a la clasificación</button>
        </div>
      </section>
      <section className="es-panel">
        {game.last ? <Report game={game} /> : <Preview game={game} />}
      </section>
      <Standings game={game} />
    </div>
  );
}

function lapText(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return m ? `${m}:${s.toFixed(3).padStart(6, "0")}` : s.toFixed(3);
}

function Preview({ game }: { game: Game }) {
  const c = cat(game);
  const fieldBest = [...game.rivals].sort((a, b) => b.car - a.car);
  const you = carRating(game);
  const ahead = fieldBest.filter((r) => r.car > you).length;
  return (
    <>
      <header className="es-panel-head"><h2>La grilla</h2></header>
      <p className="es-lede">
        {c.rivals + 1} equipos. Por auto, {ahead === 0 ? "sos el más rápido de la categoría" : `tenés ${ahead} ${ahead === 1 ? "equipo" : "equipos"} por delante`}.
        {" "}Puntúan los diez primeros: 25, 18, 15, 12, 10, 8, 6, 4, 2 y 1.
      </p>
      <ol className="es-grid">
        {[{ id: "you", name: game.name, color: carColors(game)[0], car: you, you: true }, ...game.rivals.map((r) => ({ ...r, you: false }))]
          .sort((a, b) => b.car - a.car)
          .map((team) => (
            <li key={team.id} className={team.you ? "is-you" : undefined}>
              <i style={{ background: team.color }} />
              <span>{team.name}</span>
              <Meter value={team.car} label={`Auto de ${team.name}`} />
            </li>
          ))}
      </ol>
    </>
  );
}

function Report({ game }: { game: Game }) {
  const report = game.last!;
  const total = report.lines.reduce((sum, [, v]) => sum + v, 0);
  const shown = report.rows.filter((row, i) => i < 10 || row.you);
  return (
    <>
      <header className="es-panel-head">
        <h2>{report.track}</h2>
        <p>Resultado de la fecha {report.round}</p>
      </header>
      <ul className="es-notes">{report.notes.map((note) => <li key={note}>{note}</li>)}</ul>
      <table className="es-table">
        <thead><tr><th>Pos</th><th>Piloto</th><th>Equipo</th><th>Larg.</th><th>Pts</th></tr></thead>
        <tbody>
          {shown.map((row) => (
            <tr key={row.name} className={row.you ? "is-you" : undefined}>
              <td>{row.pos ?? "Ab."}</td>
              <td><i className="es-chip" style={{ background: row.color }} />{row.name}</td>
              <td>{row.team}</td>
              <td>{row.grid}</td>
              <td>{row.points || ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="es-table es-money">
        <tbody>
          {report.lines.map(([label, value], i) => <tr key={i}><td>{label}</td><td className={value < 0 ? "is-bad" : "is-good"}>{signed(value)}</td></tr>)}
          <tr className="es-total"><td>Saldo de la fecha</td><td className={total < 0 ? "is-bad" : "is-good"}>{signed(total)}</td></tr>
        </tbody>
      </table>
    </>
  );
}

function Standings({ game }: { game: Game }) {
  const teams = teamStandings(game);
  const drivers = driverStandings(game).slice(0, 12);
  return (
    <section className="es-panel es-standings">
      <div>
        <h3>Equipos</h3>
        <table className="es-table">
          <tbody>
            {teams.map((t, i) => (
              <tr key={t.id} className={t.you ? "is-you" : undefined}><td>{i + 1}</td><td><i className="es-chip" style={{ background: t.color }} />{t.name}</td><td>{t.points}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {cat(game).cars > 1 && (
        <div>
          <h3>Pilotos</h3>
          <table className="es-table">
            <tbody>
              {drivers.map((d, i) => (
                <tr key={d.id} className={d.you ? "is-you" : undefined}><td>{i + 1}</td><td><i className="es-chip" style={{ background: d.color }} />{d.name}</td><td>{d.points}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function SeasonSummary({ game, act }: { game: Game; act: Act }) {
  const c = cat(game);
  const teams = teamStandings(game);
  const pos = teams.findIndex((t) => t.you) + 1;
  const next = nextCategory(game.cat);
  const block = promotionBlock(game);
  const last = game.history[game.history.length - 1];
  const stay = nextSeasonRound(game, false);
  const up = next ? nextSeasonRound(game, true) : null;
  return (
    <div className="es-race">
      <section className="es-panel">
        <header className="es-panel-head">
          <h2>{pos === 1 ? `Campeones de ${c.name}` : `${pos}º en ${c.name}`}</h2>
          <p>Temporada {game.season} · {last.points} puntos · {last.wins} {last.wins === 1 ? "victoria" : "victorias"} · premio {money(seasonPrize(game, pos))}</p>
        </header>
        {pos === 1 && game.cat === "f1" && <p className="es-lede">Campeones del mundo de constructores. Del garage de barrio a la cima.</p>}
        <p className="es-lede">
          Los pilotos renuevan solos con el sueldo o el aporte del año nuevo: si alguno pide de más, liberarlo antes de la primera fecha no cuesta nada. Los ingenieros siguen. Los sponsors que terminan contrato se van, y si subís de categoría se van todos.
        </p>
        <table className="es-table es-money">
          <thead><tr><th>Cada fecha, sin premios ni bonos</th><th>{c.short}</th>{next && <th>{next.short}</th>}</tr></thead>
          <tbody>
            {([["Sponsors que siguen", "sponsors"], ["Pilotos", "drivers"], ["Ingenieros", "staff"], ["Construcción", "build"], ["Alquiler", "rent"], ["Neto", "net"]] as const).map(([label, key]) => (
              <tr key={key} className={key === "net" ? "es-total" : undefined}>
                <td>{label}</td>
                {[stay, up].filter((p) => p !== null).map((p, i) => {
                  const value = key === "staff" || key === "build" || key === "rent" ? -p![key] : p![key];
                  return <td key={i} className={value < 0 ? "is-bad" : value > 0 ? "is-good" : undefined}>{signed(value)}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="es-actions es-actions-left">
          <button className="pw-button" type="button" onClick={() => act((g) => startSeason(g, false))}>Otra temporada en {c.name}</button>
          {next && (
            <button className="pw-primary" type="button" disabled={!!block} onClick={() => act((g) => startSeason(g, true))}>
              Subir a {next.name} · {money(next.entry)}
            </button>
          )}
        </div>
        {next && block && <p className="pw-muted">{block}.</p>}
      </section>
      <Standings game={game} />
    </div>
  );
}

/* ---------------- Taller ---------------- */

export function WorkshopTab({ game, act, goCar }: { game: Game; act: Act; goCar: () => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  const here = facility(game.tier);
  const next = FACILITIES[game.tier];
  const item = EQUIPMENT.find((e) => e.id === selected);
  const lvl = item ? level(game, item.id) : 0;
  const block = item ? upgradeBlock(game, item.id) : null;
  const moving = moveBlock(game);
  return (
    <div className="es-workshop-wrap">
      <section className="es-panel es-shop">
        <header className="es-panel-head">
          <h2>{here.name}</h2>
          <p>{here.blurb} Alquiler {money(here.rent)} por fecha.</p>
        </header>
        <Workshop
          tier={game.tier}
          levels={game.equipment}
          selected={selected}
          onSelect={setSelected}
          carKind={game.cat === "kart" ? "kart" : "formula"}
          colors={carColors(game)}
          onCar={goCar}
        />
      </section>
      <aside className="es-panel es-side">
        {item ? (
          <>
            <header className="es-panel-head">
              <h2>{item.name}</h2>
              <p>{item.blurb}</p>
            </header>
            <dl className="es-specs">
              <div><dt>Nivel</dt><dd>{lvl} de {MAX_LEVEL}</dd></div>
              {Object.entries(item.gives).map(([area, per]) => (
                <div key={area}><dt>{AREA_LABEL[area as Area]}</dt><dd>+{per} de techo por nivel</dd></div>
              ))}
              {item.special === "sim" && <div><dt>Tandas</dt><dd>+1 cada dos niveles</dd></div>}
              {item.special === "setup" && <div><dt>Lectura</dt><dd>Comentarios del piloto más precisos</dd></div>}
            </dl>
            <div className="es-actions es-actions-left">
              {lvl < MAX_LEVEL && item.tier <= game.tier && (
                <button className="pw-primary" type="button" disabled={!!block} onClick={() => act((g) => upgrade(g, item.id))}>
                  {lvl ? "Mejorar" : "Comprar"} · {money(equipmentCost(item, lvl + 1))}
                </button>
              )}
              {block && <span className="es-block">{block}</span>}
            </div>
          </>
        ) : (
          <>
            <header className="es-panel-head"><h2>Equipamiento</h2><p>Tocá una máquina o un lugar vacío.</p></header>
          </>
        )}
        <ul className="es-list">
          {EQUIPMENT.filter((e) => e.tier <= game.tier).map((e) => (
            <li key={e.id}>
              <button type="button" aria-pressed={selected === e.id} onClick={() => setSelected(e.id)}>
                <span>{e.name}</span>
                <b>{level(game, e.id) ? `Nivel ${level(game, e.id)}` : "—"}</b>
              </button>
            </li>
          ))}
        </ul>
        {next && (
          <div className="es-move">
            <h3>Mudarse a {next.name.toLowerCase()}</h3>
            <p>{next.blurb}</p>
            <dl className="es-specs">
              <div><dt>Costo</dt><dd>{money(next.cost)}</dd></div>
              <div><dt>Alquiler</dt><dd>{money(next.rent)} por fecha</dd></div>
              <div><dt>Techo técnico</dt><dd>{next.cap} (hoy {here.cap})</dd></div>
              <div><dt>Habilita</dt><dd>{EQUIPMENT.filter((e) => e.tier === next.tier).map((e) => e.name.toLowerCase()).join(", ")}</dd></div>
            </dl>
            <div className="es-actions es-actions-left">
              <button className="pw-button" type="button" disabled={!!moving} onClick={() => act(moveUp)}>Mudarse · {money(next.cost)}</button>
              {moving && <span className="es-block">{moving}</span>}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

/* ---------------- Auto ---------------- */

function liveryOf(game: Game): Livery {
  const marks: Livery["marks"] = {};
  for (const contract of game.contracts) {
    const sponsor = sponsorById(contract.sponsorId);
    marks[contract.spot] = { mark: sponsor.mark, colors: sponsor.colors };
  }
  return { colors: carColors(game), marks };
}

export function CarTab({ game, act }: { game: Game; act: Act }) {
  const c = cat(game);
  const locked = designLocked(game);
  const eff = effective(game);
  const livery = liveryContract(game);
  const team = designers(game);
  const focus = focusArea(game);
  const options = materials(game);
  const cap = areaCap(game);
  const stuck = AREAS.filter((area) => (area !== "fiab" ? c.weights[area] > 0 : true) && potential(game, area) <= game.car[area] + 0.05 && potential(game, area) < cap - 0.5);
  const setColor = (i: number) => (color: string) => act((g) => { g.colors[i] = color; });
  return (
    <div className="es-car">
      <section className="es-panel es-car-view">
        <Car3D kind={game.cat === "kart" ? "kart" : "formula"} livery={liveryOf(game)} label={`Auto de ${game.name}`} />
        <p className="pw-muted">Arrastrá para girarlo.</p>
        <div className="es-livery">
          {livery ? (
            <p className="es-lede">{sponsorById(livery.sponsorId).name} paga por estos colores mientras dure el contrato.</p>
          ) : (
            <>
              <Swatches label="Principal" value={game.colors[0]} onChange={setColor(0)} />
              <Swatches label="Secundario" value={game.colors[1]} onChange={setColor(1)} />
            </>
          )}
          <Swatches label="Detalles" value={game.colors[2]} onChange={setColor(2)} />
        </div>
      </section>
      <section className="es-panel">
        <header className="es-panel-head">
          <h2>Rendimiento</h2>
          <p>Frente a la {c.name}: el último de la grilla es 0, el mejor ronda 100. La marca clara es el techo que permiten el taller y los ingenieros.</p>
        </header>
        <div className="es-areas">
          <div className="es-area es-area-total"><span>Auto completo</span><Meter value={carRating(game)} label="Auto completo" /><b>{Math.round(carRating(game))}</b></div>
          {AREAS.filter((a) => a !== "aero" || c.weights.aero > 0).map((area) => (
            <div key={area} className="es-area">
              <span>{AREA_LABEL[area]}{focus === area ? " · en desarrollo" : ""}</span>
              <Meter value={area === "fiab" ? reliabilityRating(game) : areaRating(game, area, eff[area])} cap={areaRating(game, area, potential(game, area))} label={AREA_LABEL[area]} />
              <b>{Math.round(area === "fiab" ? reliabilityRating(game) : areaRating(game, area, eff[area]))}</b>
            </div>
          ))}
        </div>
        {stuck.length > 0 && (
          <p className="es-block">
            {stuck.map((area) => AREA_LABEL[area]).join(", ")}: el techo quedó por debajo del auto, así que no avanza{stuck.length > 1 ? "n" : ""}. Hacen falta mejores equipos en el taller o un ingeniero de diseño.
          </p>
        )}
        {potential(game, "chasis") >= cap - 0.5 && cap < c.carRange[1] + 4 && (
          <p className="pw-muted">El {facility(game.tier).name.toLowerCase()} ya no da para más: para seguir hay que mudarse.</p>
        )}
        <h3 className="es-sub">Qué se desarrolla entre fechas</h3>
        <div className="es-choice" role="group" aria-label="Prioridad de desarrollo">
          {AREAS.filter((a) => a !== "aero" || c.weights.aero > 0).map((area) => (
            <button key={area} type="button" aria-pressed={game.focus === area} onClick={() => act((g) => { g.focus = area; })}>{AREA_LABEL[area]}</button>
          ))}
          <button type="button" aria-pressed={game.focus === "auto"} disabled={!team.length} onClick={() => act((g) => { g.focus = "auto"; })}>
            {team.length ? `Que decida ${team[0].name.split(" ")[0]}` : "Que decida el ingeniero de diseño"}
          </button>
        </div>
        <h3 className="es-sub">Proyecto de la temporada {game.season}</h3>
        {locked && <p className="pw-muted">El proyecto se congeló con la primera fecha. Se vuelve a abrir en la pretemporada.</p>}
        <fieldset className="es-design" disabled={locked}>
          <label className="es-slider">
            <span>Motor</span>
            <input type="range" min={0} max={10} step={1} value={game.design.power} onChange={(e) => act((g) => setDesign(g, { power: Number(e.target.value) }))} />
            <small><em>durable</em><em>potente</em></small>
          </label>
          {c.weights.aero > 0 && (
            <label className="es-slider">
              <span>Concepto aerodinámico</span>
              <input type="range" min={0} max={10} step={1} value={game.design.concept} onChange={(e) => act((g) => setDesign(g, { concept: Number(e.target.value) }))} />
              <small><em>pistas rápidas</em><em>pistas lentas</em></small>
            </label>
          )}
          <label className="es-slider">
            <span>Calidad de fabricación</span>
            <input type="range" min={0} max={10} step={1} value={game.design.quality} onChange={(e) => act((g) => setDesign(g, { quality: Number(e.target.value) }))} />
            <small><em>económica</em><em>de primera</em></small>
          </label>
          <div className="es-choice" role="group" aria-label="Material del chasis">
            {options.map((m, i) => (
              <button key={m.name} type="button" aria-pressed={game.design.material === i} disabled={m.tier > game.tier} onClick={() => act((g) => setDesign(g, { material: i }))}>
                {m.name}{m.tier > game.tier ? ` · ${facility(m.tier).name.toLowerCase()}` : ""}
              </button>
            ))}
          </div>
        </fieldset>
        <dl className="es-specs">
          <div><dt>Construcción por fecha</dt><dd>{money(buildCost(game))}</dd></div>
          <div><dt>Fiabilidad</dt><dd>{Math.round(reliabilityRating(game))}</dd></div>
        </dl>
      </section>
    </div>
  );
}

/* ---------------- Equipo ---------------- */

const ROLE_LABEL: Record<Role, string> = { pista: "Ingeniero de pista", diseno: "Ingeniero de diseño", mecanico: "Jefe de mecánicos" };
const ROLE_HELP: Record<Role, string> = {
  pista: "Hace la puesta a punto y traduce lo que dice el piloto.",
  diseno: "Sube el techo del auto, acelera el desarrollo y puede decidir qué mejorar.",
  mecanico: "Menos roturas y algo más de ritmo en carrera."
};

function driverTerms(game: Game, d: Driver) {
  if (!d.money) return "Corre gratis";
  return d.money > 0 ? `Pone ${money(d.money)} por temporada` : `Cobra ${money(-d.money)} por temporada`;
}

export function TeamTab({ game, act }: { game: Game; act: Act }) {
  const c = cat(game);
  return (
    <div className="es-team-grid">
      <section className="es-panel">
        <header className="es-panel-head">
          <h2>Pilotos</h2>
          <p>{c.cars === 1 ? "En karting corre uno." : "Dos autos, dos pilotos."} Los que pagan por correr sostienen la caja; los buenos cobran. Talento medido contra la {c.name}.</p>
        </header>
        {game.drivers.map((d) => (
          <div key={d.id} className="es-person is-hired">
            <div>
              <strong>{d.name}</strong>
              <span>{d.age} años · {driverTerms(game, d)}</span>
            </div>
            <div className="es-person-stats">
              <span>Talento</span><Meter value={driverRating(game, d)} label="Talento" />
              <span>Constancia</span><Meter value={d.cons} label="Constancia" />
            </div>
            <button className="pw-link" type="button" onClick={() => act((g) => releaseDriver(g, d.id))}>
              Liberar{releaseCost(game, d) ? ` · ${money(releaseCost(game, d))}` : ""}
            </button>
          </div>
        ))}
        <h3 className="es-sub">Disponibles</h3>
        {[...game.marketDrivers].sort((a, b) => b.skill - a.skill).map((d) => {
          const block = canSignDriver(game, d);
          return (
            <div key={d.id} className="es-person">
              <div>
                <strong>{d.name}</strong>
                <span>{d.age} años · {driverTerms(game, d)}</span>
              </div>
              <div className="es-person-stats">
                <span>Talento</span><Meter value={driverRating(game, d)} label="Talento" />
                <span>Constancia</span><Meter value={d.cons} label="Constancia" />
              </div>
              <button className="pw-button" type="button" disabled={!!block} title={block ?? undefined} onClick={() => act((g) => signDriver(g, d.id))}>
                {block && block.startsWith("Pide") ? block : "Contratar"}
              </button>
            </div>
          );
        })}
      </section>
      <section className="es-panel">
        <header className="es-panel-head">
          <h2>Ingenieros</h2>
          <p>Cobran por fecha. Despedir a alguien cuesta dos sueldos. Escritorios de diseño en esta sede: {designSlots(game)}.</p>
        </header>
        {(["pista", "diseno", "mecanico"] as Role[]).map((role) => {
          const mine = game.staff.filter((s) => s.role === role);
          const market = game.marketStaff.filter((s) => s.role === role).sort((a, b) => b.skill - a.skill);
          return (
            <div key={role} className="es-role">
              <h3 className="es-sub">{ROLE_LABEL[role]}</h3>
              <p className="pw-muted">{ROLE_HELP[role]}</p>
              {mine.map((s) => <StaffRow key={s.id} staff={s} hired act={act} game={game} />)}
              {market.map((s) => <StaffRow key={s.id} staff={s} act={act} game={game} />)}
            </div>
          );
        })}
      </section>
    </div>
  );
}

function StaffRow({ staff, hired, act, game }: { staff: Staff; hired?: boolean; act: Act; game: Game }) {
  const block = hired ? null : canHireStaff(game, staff);
  return (
    <div className={`es-person${hired ? " is-hired" : ""}`}>
      <div>
        <strong>{staff.name}</strong>
        <span>{money(staff.wage)} por fecha</span>
      </div>
      <div className="es-person-stats">
        <span>Nivel</span><Meter value={staff.skill} label="Nivel" />
      </div>
      {hired ? (
        <button className="pw-link" type="button" onClick={() => act((g) => fireStaff(g, staff.id))}>Despedir · {money(staff.wage * 2)}</button>
      ) : (
        <button className="pw-button" type="button" disabled={!!block} title={block ?? undefined} onClick={() => act((g) => hireStaff(g, staff.id))}>
          {block && block.startsWith("Pide") ? block : "Contratar"}
        </button>
      )}
    </div>
  );
}

/* ---------------- Sponsors ---------------- */

export function SponsorTab({ game, act }: { game: Game; act: Act }) {
  const [open, setOpen] = useState<string | null>(null);
  const spots = spotsFor(game);
  return (
    <div className="es-sponsors">
      <section className="es-panel">
        <header className="es-panel-head">
          <h2>En el auto</h2>
          <p>Poder de negociación: {negotiationPower(game).toLowerCase()}. Crece con la reputación.</p>
        </header>
        <table className="es-table">
          <thead><tr><th>Lugar</th><th>Marca</th><th>Fijo por fecha</th><th>Bono</th><th>Temporadas</th></tr></thead>
          <tbody>
            {spots.map((spot) => {
              const contract = game.contracts.find((k) => k.spot === spot.id);
              const sponsor = contract ? sponsorById(contract.sponsorId) : null;
              return (
                <tr key={spot.id}>
                  <td>{spot.name}</td>
                  <td>{sponsor ? <><i className="es-chip" style={{ background: sponsor.colors[0] }} />{sponsor.name}{contract!.livery ? " · sus colores" : ""}</> : <span className="pw-muted">Libre</span>}</td>
                  <td>{contract ? money(contract.perRound) : ""}</td>
                  <td>{contract ? `${money(contract.bonus)} · ${objectiveLabel(contract.objective).toLowerCase()}` : ""}</td>
                  <td>{contract ? contract.seasonsLeft : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <section className="es-panel">
        <header className="es-panel-head">
          <h2>Ofertas</h2>
          <p>{game.offers.length ? "Aceptá como vienen o negociá. Tres intentos como mucho, y cada pedido exagerado les gasta la paciencia." : "No hay ofertas ahora. Aparecen en la pretemporada y, a veces, después de una fecha."}</p>
        </header>
        {game.sponsorNote && <p className="es-lede">{game.sponsorNote}</p>}
        {game.offers.map((offer) => (
          <OfferCard key={offer.id} game={game} offerId={offer.id} act={act} open={open === offer.id} onToggle={() => setOpen(open === offer.id ? null : offer.id)} />
        ))}
      </section>
    </div>
  );
}

function OfferCard({ game, offerId, act, open, onToggle }: { game: Game; offerId: string; act: Act; open: boolean; onToggle: () => void }) {
  const offer = game.offers.find((o) => o.id === offerId)!;
  const sponsor = sponsorById(offer.sponsorId);
  const original = sponsorTerms(game, offer);
  const [security, setSecurity] = useState(original.security);
  const [duration, setDuration] = useState(original.duration);
  const [colors, setColors] = useState(offer.wantsLivery);
  const draft = sponsorTerms(game, { ...offer, wantsLivery: colors }, security, duration);
  const spot = SPOTS.find((s) => s.id === offer.spot)!;
  const taken = game.contracts.some((k) => k.spot === offer.spot);
  const maxDur = security >= 70 ? 2 : 3;
  return (
    <article className="es-offer">
      <header>
        <i className="es-mark" style={{ background: sponsor.colors[0], color: sponsor.colors[1] }}>{sponsor.mark}</i>
        <div>
          <strong>{sponsor.name}</strong>
          <span>{sponsor.market} · {spot.name.toLowerCase()}{offer.wantsLivery ? " · quiere el auto con sus colores" : ""}</span>
        </div>
      </header>
      <dl className="es-specs es-terms">
        <div><dt>Fijo por fecha</dt><dd>{money(original.perRound)}</dd></div>
        <div><dt>Bono</dt><dd>{money(original.bonus)}</dd></div>
        <div><dt>Si logra</dt><dd>{objectiveLabel(original.objective)}</dd></div>
        <div><dt>Duración</dt><dd>{original.duration} {original.duration === 1 ? "temporada" : "temporadas"}</dd></div>
      </dl>
      <div className="es-actions es-actions-left">
        <button className="pw-primary" type="button" disabled={taken} onClick={() => act((g) => acceptOffer(g, offer.id))}>Aceptar</button>
        <button className="pw-button" type="button" disabled={taken} onClick={onToggle}>{open ? "Cerrar" : "Negociar"}</button>
        <button className="pw-link" type="button" onClick={() => act((g) => dropOffer(g, offer.id))}>Rechazar</button>
        {taken && <span className="es-block">Ese lugar ya tiene sponsor</span>}
      </div>
      {open && !taken && (
        <div className="es-negotiate">
          <label className="es-slider">
            <span>Reparto <b>{security}% fijo</b></span>
            <input type="range" min={30} max={80} step={1} value={security} onChange={(e) => { const v = Number(e.target.value); setSecurity(v); if (duration > (v >= 70 ? 2 : 3)) setDuration(v >= 70 ? 2 : 3); }} />
            <small><em>más bono</em><em>más fijo</em></small>
          </label>
          <label className="es-slider">
            <span>Duración <b>{duration} {duration === 1 ? "temporada" : "temporadas"}</b></span>
            <input type="range" min={1} max={maxDur} step={1} value={duration} onChange={(e) => setDuration(Number(e.target.value))} />
          </label>
          {offer.spot === "principal" && !game.contracts.some((k) => k.livery) && (
            <label className="es-check">
              <input type="checkbox" checked={colors} onChange={(e) => setColors(e.target.checked)} />
              <span>El auto lleva sus colores (pagan 35% más)</span>
            </label>
          )}
          <dl className="es-specs es-terms">
            <div><dt>Fijo por fecha</dt><dd>{money(draft.perRound)}</dd></div>
            <div><dt>Bono</dt><dd>{money(draft.bonus)}</dd></div>
            <div><dt>Si logra</dt><dd>{objectiveLabel(draft.objective)} · {Math.round(draft.chance * 100)}% por fecha</dd></div>
            <div><dt>Valor esperado por temporada</dt><dd>{money(draft.value)} <span className="pw-muted">(original {money(original.value)})</span></dd></div>
          </dl>
          <div className="es-patience">
            <span>Intentos {offer.attempts} de 3 · paciencia</span>
            <Meter value={offer.patience} label="Paciencia" />
          </div>
          <div className="es-actions es-actions-left">
            <button className="pw-primary" type="button" onClick={() => act((g) => { counterOffer(g, offer.id, security, duration, colors); })}>Enviar contraoferta</button>
          </div>
        </div>
      )}
    </article>
  );
}

/* ---------------- Finanzas ---------------- */

export function FinanceTab({ game, onReset }: { game: Game; onReset: () => void }) {
  const c = cat(game);
  const sponsors = game.contracts.reduce((sum, k) => sum + k.perRound, 0);
  const drivers = game.drivers.reduce((sum, d) => sum + Math.round(d.money / c.rounds), 0);
  const staff = game.staff.reduce((sum, s) => sum + s.wage, 0);
  const fixed: [string, number][] = [
    ["Sponsors (fijo)", sponsors],
    ["Pilotos", drivers],
    ["Ingenieros", -staff],
    ["Construcción y repuestos", -buildCost(game)],
    ["Alquiler", -facility(game.tier).rent]
  ];
  const net = fixed.reduce((sum, [, v]) => sum + v, 0);
  return (
    <div className="es-finance">
      <section className="es-panel">
        <header className="es-panel-head">
          <h2>Cada fecha, sin contar premios ni bonos</h2>
        </header>
        <table className="es-table es-money">
          <tbody>
            {fixed.map(([label, value]) => <tr key={label}><td>{label}</td><td className={value < 0 ? "is-bad" : "is-good"}>{signed(value)}</td></tr>)}
            <tr className="es-total"><td>Neto</td><td className={net < 0 ? "is-bad" : "is-good"}>{signed(net)}</td></tr>
          </tbody>
        </table>
        {game.history.length > 0 && (
          <>
            <h3 className="es-sub">Temporadas</h3>
            <table className="es-table">
              <thead><tr><th>Año</th><th>Categoría</th><th>Pos</th><th>Pts</th><th>Victorias</th></tr></thead>
              <tbody>
                {[...game.history].reverse().map((h) => (
                  <tr key={h.season}><td>{h.season}</td><td>{h.cat === "kart" ? "Karting" : h.cat.toUpperCase()}</td><td>{h.pos}º</td><td>{h.points}</td><td>{h.wins}</td></tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        <div className="es-actions es-actions-left"><button className="pw-link" type="button" onClick={onReset}>Borrar la escudería</button></div>
      </section>
      <section className="es-panel">
        <header className="es-panel-head"><h2>Movimientos</h2></header>
        {game.ledger.length === 0 && <p className="pw-muted">Todavía no se corrió ninguna fecha.</p>}
        {game.ledger.map((entry, i) => {
          const total = entry.lines.reduce((sum, [, v]) => sum + v, 0);
          return (
            <details key={i} className="es-ledger" open={i === 0}>
              <summary><span>{entry.label}</span><b className={total < 0 ? "is-bad" : "is-good"}>{signed(total)}</b></summary>
              <table className="es-table es-money">
                <tbody>{entry.lines.map(([label, value], j) => <tr key={j}><td>{label}</td><td className={value < 0 ? "is-bad" : "is-good"}>{signed(value)}</td></tr>)}</tbody>
              </table>
            </details>
          );
        })}
      </section>
    </div>
  );
}
