import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SeasonEmpty, SeasonShell, TeamName } from "@/components/season/SeasonShell";
import { getSeasonRecap, RECAP_SEASON, type SeasonRecap, type Tally } from "@/lib/season-recap";
import { raceSlug } from "@/lib/race-report";
import { driverFace } from "@/lib/driver-photos";
import { seasonTeam } from "@/lib/season-teams";
import "../../../season-recap.css";

export const revalidate = 3600;

type Lang = "es" | "en";
type Props = { params: Promise<{ lang: string; season: string }> };

const FIRST_SEASON = 2026;

function parseSeason(value: string) {
  const season = Number(value);
  return Number.isInteger(season) && season >= FIRST_SEASON && season <= RECAP_SEASON + 1 ? season : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, season: raw } = await params;
  const season = parseSeason(raw);
  if (!season) return {};
  const recap = await getSeasonRecap(season);
  const champion = recap.champion?.name;
  return lang === "en"
    ? {
      title: `${season} season review`,
      description: champion && recap.complete
        ? `${champion} is the ${season} Formula 1 champion. Every race, the numbers of the year, the records and what the Telemetry One Model made of it.`
        : `The ${season} Formula 1 season: champions, every race, records and the Telemetry One Model.`,
      alternates: { canonical: `/temporada/resumen/${season}` }
    }
    : {
      title: `Resumen de la temporada ${season}`,
      description: champion && recap.complete
        ? `${champion} es el campeón ${season} de Fórmula 1. Carrera por carrera, los números del año, los récords y lo que vio el Modelo Telemetry One.`
        : `La temporada ${season} de Fórmula 1: campeones, carrera por carrera, récords y el Modelo Telemetry One.`,
      alternates: { canonical: `/temporada/resumen/${season}` }
    };
}

const num = (value: number, lang: Lang, digits = 0) => value.toLocaleString(lang === "en" ? "en-GB" : "es-AR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const signed = (value: number, lang: Lang) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${num(Math.abs(value), lang)}`;
const lastName = (name: string) => name.replace(/ Jr\.$/, "").split(" ").at(-1) ?? name;

function ordinalTitle(count: number, lang: Lang) {
  if (lang === "en") {
    if (count === 1) return "First title";
    const tail = count % 100 >= 11 && count % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[count % 10] ?? "th";
    return `${count}${tail} title`;
  }
  return count === 1 ? "Primer título" : `${count}.º título`;
}

function TallyTable({ title, rows, lang, unit, team = false }: { title: string; rows: Tally[]; lang: Lang; unit?: (value: number) => string; team?: boolean }) {
  if (!rows.length) return null;
  return (
    <div className="recap-tally">
      <h3>{title}</h3>
      <ol>
        {rows.slice(0, 5).map((row) => (
          <li key={row.id}>
            {team ? <TeamName id={row.team}>{row.name}</TeamName> : <Link href={`/pilotos/${row.id}`} prefetch={false}>{row.name}</Link>}
            <b>{unit ? unit(row.value) : num(row.value, lang)}</b>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Champions({ recap, lang }: { recap: SeasonRecap; lang: Lang }) {
  const en = lang === "en";
  const c = recap.champion;
  const k = recap.constructorChampion;
  if (!c) return null;
  const face = driverFace(c.driverId);
  const decided = c.decidedAt;
  return (
    <section className="recap-champions" aria-label={en ? "Champions" : "Campeones"}>
      <article className="recap-champion">
        {face ? <img src={face} alt="" width={120} height={120} loading="eager" /> : null}
        <div>
          <h2>
            <small>{recap.complete ? (en ? "Drivers' champion" : "Campeón de pilotos") : (en ? "Championship leader" : "Líder del campeonato")}</small>
            <Link href={`/pilotos/${c.driverId}`}>{c.name}</Link>
          </h2>
          <p className="recap-champion-team"><TeamName id={c.team} />{c.titles ? <span> · {ordinalTitle(c.titles, lang)}</span> : null}</p>
          <p>
            {en
              ? <>{num(c.points, lang)} points, {c.wins} wins, {c.poles} poles and {c.podiums} podiums. {num(c.margin, lang)} points clear of <Link href={`/pilotos/${c.runnerUpId}`}>{c.runnerUp}</Link>.</>
              : <>{num(c.points, lang)} puntos, {c.wins} victorias, {c.poles} poles y {c.podiums} podios. Le sacó {num(c.margin, lang)} puntos a <Link href={`/pilotos/${c.runnerUpId}`}>{c.runnerUp}</Link>.</>}
            {decided ? (en
              ? decided.racesLeft ? <> Out of reach after {decided.englishName.replace(/ Grand Prix\b/, "")}, with {decided.racesLeft} {decided.racesLeft === 1 ? "race" : "races"} to go.</> : <> Settled at the final race, {decided.englishName.replace(/ Grand Prix\b/, "")}.</>
              : decided.racesLeft ? <> Fue campeón matemático en {decided.name}, con {decided.racesLeft} {decided.racesLeft === 1 ? "carrera" : "carreras"} por delante.</> : <> Se definió en la última carrera, en {decided.name}.</>) : null}
          </p>
        </div>
      </article>
      {k ? (
        <article className="recap-champion recap-champion-team-block">
          <div>
            <h2>
              <small>{recap.complete ? (en ? "Constructors' champion" : "Campeón de constructores") : (en ? "Leading constructor" : "Constructor líder")}</small>
              <TeamName id={k.team}>{k.name}</TeamName>
            </h2>
            {k.titles ? <p className="recap-champion-team">{ordinalTitle(k.titles, lang)}</p> : null}
            <p>
              {en
                ? <>{num(k.points, lang)} points and {k.wins} wins, {num(k.margin, lang)} points ahead of {k.runnerUp}.</>
                : <>{num(k.points, lang)} puntos y {k.wins} victorias, {num(k.margin, lang)} puntos por delante de {k.runnerUp}.</>}
            </p>
          </div>
        </article>
      ) : null}
    </section>
  );
}

export default async function SeasonRecapPage({ params }: Props) {
  const { lang: rawLang, season: raw } = await params;
  const lang: Lang = rawLang === "en" ? "en" : "es";
  const en = lang === "en";
  const season = parseSeason(raw);
  if (!season) notFound();
  const recap = await getSeasonRecap(season);
  const model = recap.model;
  const favoriteByRound = new Map(model.favorites.map((race) => [race.round, race]));
  // Jolpica names the 2026 replacement race "Bahrain Grand Prix in Malaysia" and the dictionary has no
  // entry (its report slug depends on that), so only the label is tidied here.
  const raceName = (race: { name: string; englishName: string }) => en
    ? race.englishName.replace(/ Grand Prix\b/, "")
    : race.name.replace(/^Bahrain Grand Prix in /, "Baréin en ");
  const roundName = (round: number, fallback: string) => {
    const race = recap.races.find((row) => row.round === round);
    return race ? raceName(race) : fallback;
  };
  const subtitle = recap.raced
    ? en
      ? `${recap.raced} ${recap.raced === 1 ? "race" : "races"}${recap.complete ? "" : ` of ${recap.scheduled} so far`}, ${recap.winners} different winners and ${recap.poleSitters} different pole sitters.`
      : `${recap.raced} ${recap.raced === 1 ? "carrera" : "carreras"}${recap.complete ? "" : ` de ${recap.scheduled} por ahora`}, ${recap.winners} ganadores distintos y ${recap.poleSitters} poleman distintos.`
    : undefined;

  return (
    <SeasonShell
      lang={lang}
      title={en ? `${season} season review` : `Temporada ${season}`}
      subtitle={subtitle}
      method={en ? <>
        <p>Results, qualifying, sprints and standings from <a href="https://jolpi.ca" target="_blank" rel="noreferrer">Jolpica</a>. Pole means fastest in qualifying. Places gained adds grid minus finish for every classified finish. The title is settled once the runner-up could no longer catch the champion even winning every remaining race and sprint.</p>
        <p>Records compare this season with the all-time tables in Estadísticas (1950–{recap.model.throughSeason}); a line only appears when the number would make one of those tables.</p>
        <p>The Telemetry One Model starts every driver at their historical rating (closed in {recap.model.throughSeason}) and updates it race by race. The favourite for each race is the one the model would have shown before qualifying: rating, recent driver and team form and the driver&apos;s history at that kind of track. Rookies start at 1500.</p>
      </> : <>
        <p>Resultados, clasificaciones, sprints y campeonatos de <a href="https://jolpi.ca" target="_blank" rel="noreferrer">Jolpica</a>. Pole es el más rápido de la clasificación. Posiciones ganadas suma largada menos llegada en cada carrera terminada. El título se da por definido cuando el segundo ya no podía alcanzar al campeón ni ganando todas las carreras y sprints que quedaban.</p>
        <p>Los récords comparan la temporada con las tablas históricas de Estadísticas (1950–{recap.model.throughSeason}); una línea aparece solo si el número entra en alguna de esas tablas.</p>
        <p>El Modelo Telemetry One arranca a cada piloto con su ELO histórico (cerrado en {recap.model.throughSeason}) y lo actualiza carrera a carrera. El favorito de cada carrera es el que el modelo habría mostrado antes de la clasificación: ELO, forma reciente del piloto y del equipo y su historial en ese tipo de circuito. Los debutantes arrancan en 1500.</p>
      </>}
    >
      {!recap.live ? <SeasonEmpty>{en ? "We could not read the season results. Try again in a few minutes." : "No pudimos leer los resultados de la temporada. Probá de nuevo en unos minutos."}</SeasonEmpty> : null}

      {recap.live ? <>
        <Champions recap={recap} lang={lang} />

        {recap.records.length ? (
          <section className="season-section">
            <h2>{en ? "In the record book" : "En el libro de récords"}</h2>
            <ul className="recap-records">{recap.records.map((line) => <li key={line.es}>{line[lang]}</li>)}</ul>
          </section>
        ) : null}

        <section className="season-section recap-standings">
          <div>
            <h2>{en ? "Drivers" : "Pilotos"}</h2>
            <div className="season-scroll">
              <table className="season-table">
                <thead><tr><th className="num">#</th><th>{en ? "Driver" : "Piloto"}</th><th>{en ? "Team" : "Equipo"}</th><th className="num">{en ? "Wins" : "Victorias"}</th><th className="num">{en ? "Points" : "Puntos"}</th></tr></thead>
                <tbody>
                  {recap.drivers.map((row) => (
                    <tr key={row.driverId}>
                      <td className="num">{row.position}</td>
                      <td><Link href={`/pilotos/${row.driverId}`} prefetch={false}>{row.name}</Link></td>
                      <td><TeamName id={row.team} /></td>
                      <td className="num">{row.wins || <span className="muted">—</span>}</td>
                      <td className="num">{num(row.points, lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <h2>{en ? "Constructors" : "Constructores"}</h2>
            <div className="season-scroll">
              <table className="season-table">
                <thead><tr><th className="num">#</th><th>{en ? "Team" : "Equipo"}</th><th className="num">{en ? "Wins" : "Victorias"}</th><th className="num">{en ? "Points" : "Puntos"}</th></tr></thead>
                <tbody>
                  {recap.constructors.map((row) => (
                    <tr key={row.team}>
                      <td className="num">{row.position}</td>
                      <td><TeamName id={row.team}>{row.name}</TeamName></td>
                      <td className="num">{row.wins || <span className="muted">—</span>}</td>
                      <td className="num">{num(row.points, lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="season-section">
          <h2>{en ? "Race by race" : "Carrera por carrera"}</h2>
          <p className="season-lead">
            {en
              ? `The pole sitter won ${recap.fromPoleWins} of ${recap.raced}. The model's pre-qualifying favourite won ${model.favoriteWins}.`
              : `El poleman ganó ${recap.fromPoleWins} de ${recap.raced}. El favorito del modelo antes de la clasificación ganó ${model.favoriteWins}.`}
          </p>
          <div className="season-scroll">
            <table className="season-table recap-races">
              <thead><tr><th className="num">#</th><th>{en ? "Grand Prix" : "Gran Premio"}</th><th>{en ? "Winner" : "Ganador"}</th><th className="num">{en ? "From" : "Largó"}</th><th>Pole</th><th>{en ? "Fastest lap" : "Vuelta rápida"}</th><th>{en ? "Model favourite" : "Favorito del modelo"}</th></tr></thead>
              <tbody>
                {recap.races.map((race) => {
                  const favorite = favoriteByRound.get(race.round);
                  return (
                    <tr key={race.round}>
                      <td className="num">{race.round}</td>
                      <td><Link href={`/informe/${raceSlug(race.name, recap.season)}`} prefetch={false}>{raceName(race)}</Link></td>
                      <td>{race.winner ? <span className="season-team"><i style={{ background: seasonTeam(race.winner.team).color }} aria-hidden="true" /><Link href={`/pilotos/${race.winner.driverId}`} prefetch={false}>{race.winner.name}</Link></span> : "—"}</td>
                      <td className="num">{race.winner?.grid ? `P${race.winner.grid}` : race.winner ? (en ? "Pit lane" : "Boxes") : "—"}</td>
                      <td>{race.pole ? lastName(race.pole.name) : <span className="muted">—</span>}</td>
                      <td>{race.fastestLap ? lastName(race.fastestLap.name) : <span className="muted">—</span>}</td>
                      <td>{favorite ? <>{lastName(favorite.favorite)} <small>{num(favorite.favoriteProbability, lang)} %</small>{favorite.winnerModelRank === 1 ? <span className="recap-hit" title={en ? "Won" : "Ganó"}> ✓</span> : null}</> : <span className="muted">—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="season-section">
          <h2>{en ? "The numbers" : "Los números"}</h2>
          <div className="recap-tallies">
            <TallyTable title={en ? "Wins" : "Victorias"} rows={recap.wins} lang={lang} />
            <TallyTable title="Poles" rows={recap.poles} lang={lang} />
            <TallyTable title={en ? "Podiums" : "Podios"} rows={recap.podiums} lang={lang} />
            <TallyTable title={en ? "Wins by team" : "Victorias por equipo"} rows={recap.teamWins} lang={lang} team />
            <TallyTable title={en ? "Places gained" : "Posiciones ganadas"} rows={recap.gained} lang={lang} unit={(value) => signed(value, lang)} />
            <TallyTable title={en ? "Retirements" : "Abandonos"} rows={recap.retirements} lang={lang} />
          </div>
          {recap.destructor ? (
            <p className="season-source">
              {en
                ? <>Most cars lost to crashes and damage: {seasonTeam(recap.destructor.team).name}, {recap.destructor.crashes}. <Link href="/temporada/constructores">Destructors&apos; championship →</Link></>
                : <>Más autos perdidos por choques y daños: {seasonTeam(recap.destructor.team).name}, {recap.destructor.crashes}. <Link href="/temporada/constructores">Campeonato de destructores →</Link></>}
            </p>
          ) : null}
        </section>

        {model.ready && model.ranking.length ? (
          <section className="season-section recap-model">
            <h2>{en ? "The Telemetry One Model" : "El Modelo Telemetry One"}</h2>
            <p className="season-lead">
              {en
                ? <>Who left the season with the highest rating, and who moved most from where {recap.model.throughSeason} left them. The race winner was among the model&apos;s top three in {model.winnerInTopThree} of {model.favorites.length} races.</>
                : <>Quién cierra el año con el ELO más alto y quién más se movió desde donde lo dejó {recap.model.throughSeason}. El ganador estuvo entre los tres favoritos del modelo en {model.winnerInTopThree} de {model.favorites.length} carreras.</>}
            </p>
            <div className="recap-model-grid">
              <div className="season-scroll">
                <table className="season-table">
                  <thead><tr><th className="num">#</th><th>{en ? "Driver" : "Piloto"}</th><th className="num">ELO</th><th className="num">{en ? "Change" : "Cambio"}</th></tr></thead>
                  <tbody>
                    {model.ranking.map((row, index) => (
                      <tr key={row.driverId}>
                        <td className="num">{index + 1}</td>
                        <td><span className="season-team"><i style={{ background: seasonTeam(row.team).color }} aria-hidden="true" /><Link href={`/pilotos/${row.driverId}`} prefetch={false}>{row.name}</Link></span></td>
                        <td className="num">{num(row.rating, lang)}</td>
                        <td className={`num ${row.change >= 0 ? "recap-up" : "recap-down"}`}>{signed(row.change, lang)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="recap-model-notes">
                <h3>{en ? "Biggest climb" : "Los que más subieron"}</h3>
                <ol>{model.risers.map((row) => <li key={row.driverId}><Link href={`/pilotos/${row.driverId}`} prefetch={false}>{row.name}</Link><b className="recap-up">{signed(row.change, lang)}</b></li>)}</ol>
                <h3>{en ? "Biggest drop" : "Los que más bajaron"}</h3>
                <ol>{model.fallers.map((row) => <li key={row.driverId}><Link href={`/pilotos/${row.driverId}`} prefetch={false}>{row.name}</Link><b className="recap-down">{signed(row.change, lang)}</b></li>)}</ol>
                {model.upset ? (
                  <p>
                    {en
                      ? <>Least expected win: {model.upset.winner} in {roundName(model.upset.round, model.upset.name)}, {num(model.upset.winnerProbability, lang, 1)} % for the model before qualifying (favourite: {model.upset.favorite}).</>
                      : <>Victoria menos esperada: {model.upset.winner} en {roundName(model.upset.round, model.upset.name)}, con {num(model.upset.winnerProbability, lang, 1)} % para el modelo antes de la clasificación (el favorito era {model.upset.favorite}).</>}
                  </p>
                ) : null}
                <p><Link href="/ranking">{en ? "Historical ranking →" : "Ranking histórico →"}</Link></p>
              </div>
            </div>
          </section>
        ) : null}

        <nav className="recap-more" aria-label={en ? "More about the season" : "Más de la temporada"}>
          <Link href="/temporada/duelos">{en ? "Teammate duels" : "Duelos entre compañeros"}</Link>
          <Link href="/temporada/ritmo">{en ? "Pace" : "Ritmo"}</Link>
          <Link href="/temporada/consistencia">{en ? "Consistency" : "Consistencia"}</Link>
          <Link href="/temporada/boxes">{en ? "Pit stops" : "Boxes"}</Link>
          <Link href="/temporada/motores">{en ? "Power units" : "Motores"}</Link>
        </nav>
      </> : null}
    </SeasonShell>
  );
}
