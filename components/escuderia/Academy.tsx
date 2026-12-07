"use client";

import {
  cat, closeProgram, hirePrincipal, money, openProgram, principalWage, programBlock, programClasses, programDrivers, programOpenCost,
  programRunCost, promoteYouth, promoteYouthBlock, releaseYouth, signYouth, signYouthBlock, youthClass, youthFee, type Game
} from "@/lib/escuderia/engine";
import { category } from "@/lib/escuderia/data";
import type { Act } from "./Escuderia";

const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);

/** Teams in lower classes with their principals, and the academy of kids racing in them. */
export function AcademyPanel({ game, act }: { game: Game; act: Act }) {
  const classes = programClasses(game);
  const programs = game.programs ?? [];
  const academy = game.academy ?? [];
  if (!classes.length) {
    return (
      <section className="es-panel es-academy">
        <header className="es-panel-head">
          <h2>Equipos aparte y academia</h2>
          <p>Cuando subas de karting vas a poder seguir corriendo en las categorías de abajo con un jefe de equipo a cargo, y formar pilotos propios.</p>
        </header>
      </section>
    );
  }
  return (
    <section className="es-panel es-academy">
      <header className="es-panel-head">
        <h2>Equipos aparte y academia</h2>
        <p>Equipos en categorías menores, cada uno con su jefe de equipo. Corren solos cada fecha, dejan plata si les va bien y hacen crecer a los chicos de la academia.</p>
      </header>

      <div className="es-programs">
        {classes.map((catId) => {
          const c = category(catId);
          const program = programs.find((p) => p.cat === catId);
          if (!program) {
            const block = programBlock(game, catId);
            return (
              <div key={catId} className="es-program is-closed">
                <h3>{c.name}</h3>
                <p className="pw-muted">Abrir el equipo: {money(programOpenCost(catId))}. Después, unos {money(programRunCost({ cat: catId, principal: null, points: 0, last: null }))} por fecha más el jefe de equipo.</p>
                <button type="button" className={block ? "pw-button" : "pw-primary"} disabled={!!block} onClick={() => act((g) => openProgram(g, catId))}>{block ?? `Abrir equipo de ${c.short}`}</button>
              </div>
            );
          }
          const kids = programDrivers(game, program);
          return (
            <div key={catId} className="es-program">
              <h3>{c.name}</h3>
              <dl className="es-specs">
                <div><dt>Jefe de equipo</dt><dd>{program.principal ? `${program.principal.name} · ${program.principal.skill}` : "sin jefe"}</dd></div>
                <div><dt>Pilotos</dt><dd>{kids.length ? kids.map((k) => k.name).join(", ") : "ninguno de la academia"}</dd></div>
                <div><dt>Puntos en la temporada</dt><dd>{program.points}</dd></div>
                <div><dt>Costo por fecha</dt><dd>{money(programRunCost(program))}</dd></div>
                {program.last && <div><dt>Última fecha</dt><dd className={program.last.money >= 0 ? "is-good" : "is-bad"}>{program.last.pos ? `${program.last.pos}º` : "abandono"} · {program.last.money >= 0 ? "+" : "−"}{money(Math.abs(program.last.money))}</dd></div>}
              </dl>
              {!program.principal && <p className="es-block">Sin jefe de equipo el auto anda lejos y los chicos aprenden poco.</p>}
              <div className="es-principals">
                {(game.marketPrincipals ?? []).map((p) => (
                  <button key={p.id} type="button" className="pw-button" onClick={() => act((g) => hirePrincipal(g, catId, p.id))}>
                    {program.principal ? "Cambiar por" : "Contratar a"} {p.name} · {p.skill} · {money(principalWage(catId, p.skill))}/fecha
                  </button>
                ))}
              </div>
              <button type="button" className="es-link" onClick={() => act((g) => closeProgram(g, catId))}>Cerrar el equipo</button>
            </div>
          );
        })}
      </div>

      <h3 className="es-sub">Academia ({academy.length} de 4)</h3>
      {academy.length ? (
        <ul className="es-kids">
          {academy.map((kid) => {
            const where = youthClass(game, kid);
            const up = promoteYouthBlock(game, kid);
            return (
              <li key={kid.id} className="es-person is-hired">
                <div>
                  <strong>{kid.name}</strong>
                  <small>{kid.age} años · nivel {Math.round(kid.skill)} · potencial {stars(kid.stars)} · {where ? `${programDrivers(game, game.programs!.find((p) => p.cat === where)!).some((k) => k.id === kid.id) ? `corre en ${category(where).short}` : "entrena, sin butaca"}` : "entrena, sin equipo"}</small>
                </div>
                <div className="es-actions">
                  <button type="button" className={up ? "pw-button" : "pw-primary"} disabled={!!up} title={up ?? undefined} onClick={() => act((g) => promoteYouth(g, kid.id))}>Subir a {cat(game).short}</button>
                  <button type="button" className="es-link" onClick={() => act((g) => releaseYouth(g, kid.id))}>Liberar</button>
                </div>
                {up && <em className="es-why">{up}</em>}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="pw-muted">Todavía no hay chicos en la academia.</p>
      )}

      <h3 className="es-sub">Lo que encontraron los ojeadores</h3>
      {game.scouts?.length ? (
        <ul className="es-kids">
          {game.scouts.map((kid) => {
            const block = signYouthBlock(game, kid);
            return (
              <li key={kid.id} className="es-person">
                <div>
                  <strong>{kid.name}</strong>
                  <small>{kid.age} años · nivel {Math.round(kid.skill)} · potencial {stars(kid.stars)}</small>
                </div>
                <button type="button" className={block ? "pw-button" : "pw-primary"} disabled={!!block} title={block ?? undefined} onClick={() => act((g) => signYouth(g, kid.id))}>
                  {`Fichar · ${money(youthFee(game, kid))}`}
                </button>
                {block && <em className="es-why">{block}</em>}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="pw-muted">Los ojeadores traen chicos nuevos en cada pretemporada.</p>
      )}
      <p className="pw-muted">El potencial es lo que creen los ojeadores: con un jefe de equipo mejor, se equivocan menos.</p>
    </section>
  );
}
