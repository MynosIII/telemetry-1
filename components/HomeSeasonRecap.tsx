import Link from "next/link";
import { driverFace } from "@/lib/driver-photos";
import type { SeasonRecap } from "@/lib/season-recap";

type Lang = "es" | "en";
const num = (value: number, lang: Lang) => value.toLocaleString(lang === "en" ? "en-GB" : "es-AR", { maximumFractionDigits: 0 });
const signed = (value: number, lang: Lang) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${num(Math.abs(value), lang)}`;

/** A single line under the race block, while the last Grand Prix still leads the home page. */
export function HomeSeasonRecapBanner({ recap, lang }: { recap: SeasonRecap; lang: Lang }) {
  const en = lang === "en";
  return (
    <Link className="home-recap-banner" href={`/temporada/resumen/${recap.season}`}>
      <strong>{en ? `The ${recap.season} season, in review` : `La temporada ${recap.season}, en un resumen`}</strong>
      <span>{en
        ? `${recap.champion?.name} champion. Every race, the numbers, the records and the Telemetry One Model.`
        : `${recap.champion?.name} campeón. Carrera por carrera, los números, los récords y el Modelo Telemetry One.`}</span>
      <b>{en ? "Read the review →" : "Ver el resumen →"}</b>
    </Link>
  );
}

/** The recap in place of the race blocks, between the end of the season and the next one. */
export function HomeSeasonRecap({ recap, lang }: { recap: SeasonRecap; lang: Lang }) {
  const en = lang === "en";
  const c = recap.champion;
  const k = recap.constructorChampion;
  if (!c) return null;
  const href = `/temporada/resumen/${recap.season}`;
  const face = driverFace(c.driverId);
  return (
    <section className="home-recap" aria-labelledby="home-recap-title">
      <header>
        <h2 id="home-recap-title"><Link href={href}>{en ? `${recap.season}: ${c.name}, champion` : `${recap.season}: ${c.name}, campeón`}</Link></h2>
        <p>{en
          ? `${recap.raced} races, ${recap.winners} different winners and ${recap.poleSitters} different pole sitters.`
          : `${recap.raced} carreras, ${recap.winners} ganadores distintos y ${recap.poleSitters} poleman distintos.`}</p>
      </header>
      <div className="home-recap-body">
        {face ? <img src={face} alt="" width={140} height={140} loading="lazy" /> : null}
        <div>
          <p>{en
            ? `${num(c.points, lang)} points, ${c.wins} wins and ${c.podiums} podiums, ${num(c.margin, lang)} clear of ${c.runnerUp}.`
            : `${num(c.points, lang)} puntos, ${c.wins} victorias y ${c.podiums} podios, ${num(c.margin, lang)} por delante de ${c.runnerUp}.`}</p>
          {k ? <p>{en
            ? `${k.name} take the constructors' title with ${num(k.points, lang)} points.`
            : `${k.name} se queda con el de constructores, con ${num(k.points, lang)} puntos.`}</p> : null}
          {recap.records.slice(0, 2).map((line) => <p key={line.es}>{line[lang]}</p>)}
          <Link className="home-recap-link" href={href}>{en ? "Full season review →" : "Resumen completo →"}</Link>
        </div>
        {recap.model.ranking.length ? (
          <div>
            <h3>{en ? "Telemetry One Model rating at the end of the year" : "ELO del Modelo Telemetry One al cierre del año"}</h3>
            <ol>
              {recap.model.ranking.slice(0, 5).map((row) => (
                <li key={row.driverId}>
                  <Link href={`/pilotos/${row.driverId}`} prefetch={false}>{row.name}</Link>
                  <span>{num(row.rating, lang)} <b className={row.change >= 0 ? "is-up" : "is-down"}>{signed(row.change, lang)}</b></span>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </div>
    </section>
  );
}
