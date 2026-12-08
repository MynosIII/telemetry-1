"use client";

import { useEffect, useState } from "react";
import { LIVERY_COLORS, category } from "@/lib/escuderia/data";
import { SAVE_KEY, cat, money, newGame, type Game } from "@/lib/escuderia/engine";
import { GameTutorial, TutorialButton } from "@/components/games/GameTutorial";
import { ESCUDERIA_TUTORIAL } from "@/components/games/tutorials";
import { CarTab, FinanceTab, RaceTab, SponsorTab, TeamTab, WorkshopTab } from "./Panels";
import { ShopTab } from "./Shop";
import { SeasonStrip, TabIcon } from "./Visuals";
import { ShareTeam } from "./ShareTeam";

type Tab = "fecha" | "taller" | "auto" | "tienda" | "equipo" | "sponsors" | "finanzas";
const TABS: [Tab, string][] = [["fecha", "Fecha"], ["taller", "Taller"], ["auto", "Auto"], ["tienda", "Tienda"], ["equipo", "Equipo"], ["sponsors", "Sponsors"], ["finanzas", "Finanzas"]];

export type Act = (fn: (draft: Game) => void) => void;

function load(): Game | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    const data = raw ? (JSON.parse(raw) as Game) : null;
    return data?.v === 1 ? data : null;
  } catch {
    return null;
  }
}

function save(game: Game | null) {
  try {
    if (game) localStorage.setItem(SAVE_KEY, JSON.stringify(game));
    else localStorage.removeItem(SAVE_KEY);
  } catch {
    // Private mode: the team won't survive a reload.
  }
}

export function Escuderia() {
  const [game, setGame] = useState<Game | null>(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>("fecha");

  useEffect(() => {
    setGame(load());
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) save(game);
  }, [game, ready]);

  const act: Act = (fn) => setGame((prev) => {
    if (!prev) return prev;
    const next = structuredClone(prev);
    fn(next);
    return next;
  });

  const tutorial = <GameTutorial id="escuderia" name="Escudería" steps={ESCUDERIA_TUTORIAL} />;
  if (!ready) return <div className="escuderia" />;
  if (!game) return <div className="escuderia">{tutorial}<NewTeam onStart={(g) => { setGame(g); setTab("equipo"); }} /></div>;
  if (game.phase === "over") return <div className="escuderia">{tutorial}<Bankrupt game={game} onReset={() => setGame(null)} /></div>;

  const c = cat(game);
  return (
    <div className="escuderia">
      {tutorial}
      <header className="es-bar">
        <div className="es-team">
          <i style={{ background: game.colors[0], borderColor: game.colors[1] }} />
          <div>
            <strong>{game.name}</strong>
            <span>{c.name} · temporada {game.season} · {game.phase === "summary" ? "temporada cerrada" : `fecha ${game.round + 1} de ${c.rounds}`}</span>
          </div>
        </div>
        <dl className="es-figures">
          <div><dt>Caja</dt><dd className={game.money < 0 ? "is-bad" : undefined}>{money(game.money)}</dd></div>
          <div><dt>Reputación</dt><dd>{Math.round(game.rep)}</dd></div>
          {game.titles > 0 && <div><dt>Títulos</dt><dd>{game.titles}</dd></div>}
        </dl>
        <TutorialButton id="escuderia" className="tut-open es-bar-help" />
      </header>
      <SeasonStrip game={game} />
      {game.debt > 0 && <p className="es-alert">La caja está en rojo. Si sigue así después de la próxima fecha, el equipo quiebra.</p>}
      <nav className="es-tabs" role="tablist" aria-label="Secciones">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => { setTab(id); window.scrollTo({ top: 0 }); }}>
            <TabIcon id={id} />
            <span>{label}</span>
            {id === "sponsors" && game.offers.length > 0 && <small>{game.offers.length}</small>}
          </button>
        ))}
        <TutorialButton id="escuderia" className="tut-open es-tabs-help" />
      </nav>
      <div className="es-body">
        {tab === "fecha" && <RaceTab game={game} act={act} />}
        {tab === "taller" && <WorkshopTab game={game} act={act} goCar={() => setTab("auto")} />}
        {tab === "auto" && <CarTab game={game} act={act} />}
        {tab === "tienda" && <ShopTab game={game} act={act} />}
        {tab === "equipo" && <TeamTab game={game} act={act} />}
        {tab === "sponsors" && <SponsorTab game={game} act={act} />}
        {tab === "finanzas" && <FinanceTab game={game} onReset={() => { if (window.confirm("¿Borrar la escudería y empezar de cero?")) setGame(null); }} />}
      </div>
    </div>
  );
}

function Swatches({ label, value, onChange }: { label: string; value: string; onChange: (c: string) => void }) {
  return (
    <fieldset className="es-swatches">
      <legend>{label}</legend>
      {LIVERY_COLORS.map((color) => (
        <button key={color} type="button" style={{ background: color }} aria-label={color} aria-pressed={value === color} onClick={() => onChange(color)} />
      ))}
    </fieldset>
  );
}

export { Swatches };

function NewTeam({ onStart }: { onStart: (game: Game) => void }) {
  const [name, setName] = useState("");
  const [colors, setColors] = useState<[string, string, string]>(["#1868db", "#f4f4f4", "#ffd12e"]);
  const set = (i: number) => (color: string) => setColors((prev) => prev.map((c, j) => (j === i ? color : c)) as [string, string, string]);
  return (
    <section className="es-new">
      <h2>Tu escudería</h2>
      <p>
        Arrancás con un kart, un garage alquilado y {money(25000)}. Contratás pilotos que te pagan por correr, mejorás el taller
        con lo que entra y, si los números cierran, te mudás a un lugar donde se pueda construir un auto de fórmula. La meta es la Fórmula 1.
      </p>
      <label className="es-field">
        <span>Nombre</span>
        <input value={name} maxLength={28} placeholder="Mi escudería" onChange={(e) => setName(e.target.value)} />
      </label>
      <Swatches label="Color principal" value={colors[0]} onChange={set(0)} />
      <Swatches label="Color secundario" value={colors[1]} onChange={set(1)} />
      <Swatches label="Detalles" value={colors[2]} onChange={set(2)} />
      <div className="es-actions">
        <button className="pw-primary" type="button" onClick={() => onStart(newGame(name, colors))}>Abrir el garage</button>
      </div>
      <TutorialButton id="escuderia" />
      <details className="es-help">
        <summary>Cómo se juega</summary>
        <ul>
          <li>Cada turno es una fecha: ajustás el auto con tandas de prueba y corrés. Después cobrás y pagás.</li>
          <li>Los equipos del taller suben el techo de cada área del auto; los ingenieros de diseño lo desarrollan más rápido y eligen solos qué mejorar.</li>
          <li>El ingeniero de pista puede hacer la puesta a punto por vos. Cuanto mejor es, más cerca la deja.</li>
          <li>Cada sede tiene un límite: un garage no alcanza para una Fórmula 4. Mudarse es caro, pero sin eso no se sube de categoría.</li>
          <li>Los sponsors negocian: más fijo y menos bono, o al revés. Si pedís de más, se cansan y se van.</li>
          <li>Si la caja queda en rojo dos fechas seguidas, el equipo quiebra.</li>
        </ul>
      </details>
    </section>
  );
}

function Bankrupt({ game, onReset }: { game: Game; onReset: () => void }) {
  return (
    <section className="es-new">
      <h2>Quiebra</h2>
      <p>
        {game.name} cerró sus puertas en la temporada {game.season} de {category(game.cat).name}, con {money(game.money)} en la caja.
        {game.history.length > 0 && ` Corrió ${game.history.length} ${game.history.length === 1 ? "temporada completa" : "temporadas completas"}.`}
      </p>
      <div className="es-actions"><button className="pw-primary" type="button" onClick={onReset}>Empezar otra escudería</button></div>
      <ShareTeam game={game} />
    </section>
  );
}
