import { cache } from "react";
import { getJson, getSeasonData, destructorsChampionship, type Entry, type SeasonRace } from "./season-analysis";
import { getLiveModelSnapshot, type RaceFavorite } from "./live-model";
import { getRecordBook, type RecordTable } from "./records";
import { seasonTeam, seasonTeamId } from "./season-teams";
import recap2026 from "@/data/season-recap/2026.json";

/**
 * Season recap: champions, the numbers of the year, where they sit in the all-time record book and
 * what the Telemetry One Model made of it. Everything is computed from Jolpica results, nothing hand-typed,
 * so the same code closes every season.
 */

/** The season the home page recap points at, and from when it takes the place of the race blocks. */
export const RECAP_SEASON = 2026;
/** 15 December 2026, 00:00 in Buenos Aires. Before this the recap is a banner under the race block. */
export const RECAP_TAKEOVER_AT = Date.parse("2026-12-15T03:00:00Z");

type Json = Record<string, any>;
type Lang = "es" | "en";
export type Bilingual = Record<Lang, string>;

export type DriverRow = { position: number; driverId: string; name: string; team: string; points: number; wins: number };
export type ConstructorRow = { position: number; team: string; name: string; points: number; wins: number };
export type Tally = { id: string; name: string; team: string; value: number };

export type RaceRow = {
  round: number;
  name: string;
  englishName: string;
  date: string;
  winner: { driverId: string; name: string; team: string; grid: number | null } | null;
  pole: { driverId: string; name: string } | null;
  fastestLap: { driverId: string; name: string } | null;
};

export type SeasonRecap = {
  season: number;
  live: boolean;
  /** Every scheduled race has a result. */
  complete: boolean;
  scheduled: number;
  raced: number;
  lastRace: { name: string; englishName: string; date: string } | null;
  champion: {
    driverId: string;
    name: string;
    team: string;
    points: number;
    wins: number;
    poles: number;
    podiums: number;
    margin: number;
    runnerUp: string;
    runnerUpId: string;
    /** Titles including this one, from Jolpica's standings history. Null when that lookup failed. */
    titles: number | null;
    age: { years: number; days: number } | null;
    /** Round after which nobody could catch the champion. */
    decidedAt: { round: number; name: string; englishName: string; racesLeft: number } | null;
  } | null;
  constructorChampion: { team: string; name: string; points: number; wins: number; margin: number; runnerUp: string; titles: number | null } | null;
  drivers: DriverRow[];
  constructors: ConstructorRow[];
  races: RaceRow[];
  wins: Tally[];
  poles: Tally[];
  podiums: Tally[];
  teamWins: Tally[];
  gained: Tally[];
  retirements: Tally[];
  pointsFinishes: Tally[];
  destructor: { name: string; team: string; crashes: number } | null;
  winners: number;
  poleSitters: number;
  fromPoleWins: number;
  records: Bilingual[];
  model: {
    ready: boolean;
    throughSeason: number;
    ranking: { driverId: string; name: string; team: string; rating: number; change: number; races: number }[];
    risers: { driverId: string; name: string; team: string; rating: number; change: number }[];
    fallers: { driverId: string; name: string; team: string; rating: number; change: number }[];
    favorites: RaceFavorite[];
    favoriteWins: number;
    winnerInTopThree: number;
    upset: RaceFavorite | null;
  };
};

const fullName = (driver: Json) => `${driver?.givenName ?? ""} ${driver?.familyName ?? ""}`.trim();

function tally(entries: { id: string; name: string; team: string }[], limit = 10): Tally[] {
  const rows = new Map<string, Tally>();
  for (const entry of entries) {
    const row = rows.get(entry.id) ?? { ...entry, value: 0 };
    row.value += 1;
    row.team = entry.team;
    rows.set(entry.id, row);
  }
  return [...rows.values()].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name)).slice(0, limit);
}

/** Points scored per driver in a round, race plus sprint. */
function roundPoints(race: SeasonRace) {
  const points = new Map<string, number>();
  for (const entry of [...race.results, ...race.sprint]) points.set(entry.driverId, (points.get(entry.driverId) ?? 0) + entry.points);
  return points;
}

/** The most a driver could still add from a weekend: a win, plus a sprint win where there is one. */
const weekendMax = (sprint: boolean) => 25 + (sprint ? 8 : 0);

function ageAt(birth: string | undefined, date: string | undefined) {
  if (!birth || !date) return null;
  const born = new Date(`${birth}T00:00:00Z`);
  const at = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(born.getTime()) || Number.isNaN(at.getTime())) return null;
  let years = at.getUTCFullYear() - born.getUTCFullYear();
  const birthday = (year: number) => Date.UTC(year, born.getUTCMonth(), born.getUTCDate());
  if (at.getTime() < birthday(at.getUTCFullYear())) years -= 1;
  const lastBirthday = birthday(born.getUTCFullYear() + years);
  return { years, days: Math.round((at.getTime() - lastBirthday) / 86_400_000) };
}

async function titleCount(path: string): Promise<number | null> {
  try {
    const body = await getJson(path);
    return Number(body.MRData?.total ?? 0) || null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------------
// The record book: where this season's numbers would sit among the all-time tables

const parseNumber = (value: string) => Number(value.replace(/[^\d,.-]/g, "").replace(",", "."));
const parseAgeDays = (value: string) => {
  const [years, days] = value.match(/\d+/g)?.map(Number) ?? [];
  return years === undefined ? NaN : years * 365.25 + (days ?? 0);
};

type Placement = { rank: number; tied: boolean; leader: boolean } | null;

/** Rank a new value against a record table (best first). Null when it would not make the table. */
function placeIn(table: RecordTable | undefined, value: number, parse: (value: string) => number, higherIsBetter = true): Placement {
  if (!table?.rows.length || !Number.isFinite(value)) return null;
  const values = table.rows.map((row) => parse(row.value)).filter(Number.isFinite);
  const better = values.filter((other) => higherIsBetter ? other > value : other < value).length;
  const tied = values.some((other) => Math.abs(other - value) < 1e-9);
  const worst = higherIsBetter ? Math.min(...values) : Math.max(...values);
  const makesIt = higherIsBetter ? value >= worst : value <= worst;
  if (!makesIt) return null;
  return { rank: better + 1, tied, leader: better === 0 };
}

const ordinalEs = (rank: number) => `${rank}.ª`;
const ordinalEn = (rank: number) => {
  const tail = rank % 100 >= 11 && rank % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[rank % 10] ?? "th";
  return `${rank}${tail}`;
};

type RecordLine = Bilingual & { rank: number };

function recordLine(place: Placement, subject: Bilingual, what: Bilingual, superlative: Bilingual): RecordLine | null {
  if (!place) return null;
  if (place.leader) {
    return place.tied
      ? { rank: 1.5, es: `${subject.es}: igualan el récord de ${what.es}.`, en: `${subject.en}: equals the record for ${what.en}.` }
      : { rank: 1, es: `${subject.es}: nuevo récord de ${what.es}.`, en: `${subject.en}: a new record for ${what.en}.` };
  }
  return {
    rank: place.rank,
    es: `${subject.es}: la ${ordinalEs(place.rank)} ${superlative.es}${place.tied ? " (empatada)" : ""}.`,
    en: `${subject.en}: the ${ordinalEn(place.rank)} ${superlative.en}${place.tied ? " (tied)" : ""}.`
  };
}

// ---------------------------------------------------------------------------------------------

/**
 * Closed seasons are frozen in data/season-recap/<year>.json, so the page and the home block never
 * depend on a burst of Jolpica calls (the home page lost the banner to that on 2026-12-07).
 * Regenerate a file by dumping buildSeasonRecap(year) with JOLPICA_BASE_URL pointing at real data.
 */
const frozen: Record<number, SeasonRecap> = { 2026: recap2026 as SeasonRecap };

export const getSeasonRecap = cache(async (season: number = RECAP_SEASON): Promise<SeasonRecap> => frozen[season] ?? buildSeasonRecap(season));

export const buildSeasonRecap = cache(async (season: number = RECAP_SEASON): Promise<SeasonRecap> => {
  const year = String(season);
  const [data, scheduleRaw, driverRaw, constructorRaw, snapshot, book] = await Promise.all([
    getSeasonData(year),
    getJson(`/${year}.json?limit=100`).catch(() => null),
    getJson(`/${year}/driverStandings.json?limit=100`).catch(() => null),
    getJson(`/${year}/constructorStandings.json?limit=100`).catch(() => null),
    getLiveModelSnapshot(year),
    getRecordBook().catch(() => null)
  ]);

  const schedule: Json[] = scheduleRaw?.MRData?.RaceTable?.Races ?? [];
  const races = data.races.filter((race) => race.results.length);
  const scheduled = schedule.length || races.length;
  const complete = scheduled > 0 && races.length >= scheduled;
  const lastRace = races.at(-1) ?? null;

  const driverStandings: Json[] = driverRaw?.MRData?.StandingsTable?.StandingsLists?.[0]?.DriverStandings ?? [];
  const constructorStandings: Json[] = constructorRaw?.MRData?.StandingsTable?.StandingsLists?.[0]?.ConstructorStandings ?? [];
  const drivers: DriverRow[] = driverStandings.map((row) => ({
    position: Number(row.position) || 0,
    driverId: row.Driver?.driverId ?? "",
    name: fullName(row.Driver),
    team: seasonTeamId(row.Constructors?.at(-1)?.constructorId ?? ""),
    points: Number(row.points) || 0,
    wins: Number(row.wins) || 0
  }));
  const constructors: ConstructorRow[] = constructorStandings.map((row) => {
    const team = seasonTeamId(row.Constructor?.constructorId ?? row.Constructor?.name ?? "");
    return { position: Number(row.position) || 0, team, name: seasonTeam(team).name, points: Number(row.points) || 0, wins: Number(row.wins) || 0 };
  });

  const ref = (entry: Entry) => ({ id: entry.driverId, name: entry.name, team: entry.team });
  const raceRows: RaceRow[] = races.map((race) => {
    const winner = race.results.find((entry) => entry.position === 1);
    const pole = race.qualifying.find((entry) => entry.position === 1);
    const poleEntry = pole ? race.results.find((entry) => entry.driverId === pole.driverId) : undefined;
    const fastest = race.results.find((entry) => entry.fastestLap);
    return {
      round: race.round,
      name: race.name,
      englishName: race.englishName,
      date: race.date,
      winner: winner ? { driverId: winner.driverId, name: winner.name, team: winner.team, grid: winner.grid } : null,
      pole: pole ? { driverId: pole.driverId, name: poleEntry?.name ?? pole.driverId } : null,
      fastestLap: fastest ? { driverId: fastest.driverId, name: fastest.name } : null
    };
  });

  const allEntries = races.flatMap((race) => race.results);
  const wins = tally(races.flatMap((race) => race.results.filter((entry) => entry.position === 1).map(ref)));
  const podiums = tally(allEntries.filter((entry) => entry.classified && entry.position && entry.position <= 3).map(ref));
  const poles = tally(races.flatMap((race) => {
    const pole = race.qualifying.find((entry) => entry.position === 1);
    const entry = pole ? race.results.find((row) => row.driverId === pole.driverId) : undefined;
    return entry ? [ref(entry)] : [];
  }));
  const teamWins = tally(races.flatMap((race) => race.results.filter((entry) => entry.position === 1).map((entry) => ({ id: entry.team, name: seasonTeam(entry.team).name, team: entry.team }))));
  const retirements = tally(allEntries.filter((entry) => !entry.classified).map(ref), 5);
  const pointsFinishes = tally(allEntries.filter((entry) => entry.points > 0).map(ref), 5);
  const gainedRows = new Map<string, Tally>();
  for (const entry of allEntries) {
    if (!entry.classified || !entry.position || !entry.grid) continue;
    const row = gainedRows.get(entry.driverId) ?? { ...ref(entry), value: 0 };
    row.value += entry.grid - entry.position;
    row.team = entry.team;
    gainedRows.set(entry.driverId, row);
  }
  const gained = [...gainedRows.values()].sort((a, b) => b.value - a.value).slice(0, 5);
  const destructorRow = destructorsChampionship(data)[0];

  // When the title was settled: after each round, could the runner-up still reach the leader?
  let decidedAt: NonNullable<SeasonRecap["champion"]>["decidedAt"] = null;
  let clinchingDate: string | undefined;
  const championId = drivers[0]?.driverId;
  if (championId && complete && schedule.length) {
    const totals = new Map<string, number>();
    for (const race of races) {
      for (const [id, points] of roundPoints(race)) totals.set(id, (totals.get(id) ?? 0) + points);
      const remaining = schedule.filter((raw) => Number(raw.round) > race.round);
      const available = remaining.reduce((sum, raw) => sum + weekendMax(Boolean(raw.Sprint)), 0);
      const leader = totals.get(championId) ?? 0;
      const chaser = Math.max(0, ...[...totals.entries()].filter(([id]) => id !== championId).map(([, points]) => points));
      if (leader > chaser + available) {
        decidedAt = { round: race.round, name: race.name, englishName: race.englishName, racesLeft: remaining.length };
        clinchingDate = race.date;
        break;
      }
    }
  }

  const champStanding = driverStandings[0];
  const championTally = (list: Tally[]) => list.find((row) => row.id === championId)?.value ?? 0;
  const [driverTitles, teamTitles] = complete
    ? await Promise.all([
      championId ? titleCount(`/drivers/${championId}/driverStandings/1.json?limit=100`) : Promise.resolve(null),
      constructorStandings[0]?.Constructor?.constructorId ? titleCount(`/constructors/${constructorStandings[0].Constructor.constructorId}/constructorStandings/1.json?limit=100`) : Promise.resolve(null)
    ])
    : [null, null];

  const champion: SeasonRecap["champion"] = champStanding && drivers[1] ? {
    driverId: drivers[0].driverId,
    name: drivers[0].name,
    team: drivers[0].team,
    points: drivers[0].points,
    wins: drivers[0].wins,
    poles: championTally(poles),
    podiums: championTally(podiums),
    margin: drivers[0].points - drivers[1].points,
    runnerUp: drivers[1].name,
    runnerUpId: drivers[1].driverId,
    titles: driverTitles,
    age: ageAt(champStanding.Driver?.dateOfBirth, clinchingDate),
    decidedAt
  } : null;
  const constructorChampion: SeasonRecap["constructorChampion"] = constructors[0] && constructors[1] ? {
    team: constructors[0].team,
    name: constructors[0].name,
    points: constructors[0].points,
    wins: constructors[0].wins,
    margin: constructors[0].points - constructors[1].points,
    runnerUp: constructors[1].name,
    titles: teamTitles
  } : null;

  // ---- Record book
  const records: RecordLine[] = [];
  const tables = new Map((book?.scopes.todas ?? []).flatMap((section) => section.records).map((table) => [table.id, table]));
  if (complete && champion) {
    const first = champion.name;
    const push = (line: RecordLine | null) => { if (line) records.push(line); };
    push(recordLine(placeIn(tables.get("victorias-temporada"), champion.wins, parseNumber),
      { es: `${champion.wins} victorias de ${first}`, en: `${first}'s ${champion.wins} wins` },
      { es: "victorias en una temporada", en: "wins in a season" },
      { es: "mayor cantidad de victorias en una temporada", en: "most wins in a season" }));
    const winShare = (champion.wins / races.length) * 100;
    push(recordLine(placeIn(tables.get("victorias-temporada-pct"), winShare, parseNumber),
      { es: `${first} ganó el ${winShare.toFixed(1).replace(".", ",")} % de las carreras`, en: `${first} won ${winShare.toFixed(1)}% of the races` },
      { es: "porcentaje de victorias en una temporada", en: "win rate in a season" },
      { es: "mejor proporción de victorias en una temporada", en: "best win rate in a season" }));
    const topPoles = poles[0];
    if (topPoles) push(recordLine(placeIn(tables.get("poles-temporada"), topPoles.value, parseNumber),
      { es: `${topPoles.value} poles de ${topPoles.name}`, en: `${topPoles.name}'s ${topPoles.value} poles` },
      { es: "poles en una temporada", en: "poles in a season" },
      { es: "mayor cantidad de poles en una temporada", en: "most poles in a season" }));
    const topPodiums = podiums[0];
    if (topPodiums) push(recordLine(placeIn(tables.get("podios-temporada"), topPodiums.value, parseNumber),
      { es: `${topPodiums.value} podios de ${topPodiums.name}`, en: `${topPodiums.name}'s ${topPodiums.value} podiums` },
      { es: "podios en una temporada", en: "podiums in a season" },
      { es: "mayor cantidad de podios en una temporada", en: "most podiums in a season" }));
    const topTeam = teamWins[0];
    if (topTeam) push(recordLine(placeIn(tables.get("constructores-victorias-temporada"), topTeam.value, parseNumber),
      { es: `${topTeam.value} victorias de ${topTeam.name}`, en: `${topTeam.name}'s ${topTeam.value} wins` },
      { es: "victorias de un constructor en una temporada", en: "constructor wins in a season" },
      { es: "mayor cantidad de victorias de un constructor en una temporada", en: "most constructor wins in a season" }));
    if (champion.age) {
      const days = champion.age.years * 365.25 + champion.age.days;
      const age = { es: `${champion.age.years} años y ${champion.age.days} días`, en: `${champion.age.years} years and ${champion.age.days} days` };
      push(recordLine(placeIn(tables.get("joven-campeon"), days, parseAgeDays, false),
        { es: `${first} es campeón con ${age.es}`, en: `${first} is champion aged ${age.en}` },
        { es: "campeón más joven", en: "youngest champion" },
        { es: "edad más temprana para ser campeón", en: "youngest age to become champion" }));
      push(recordLine(placeIn(tables.get("veterano-campeon"), days, parseAgeDays, true),
        { es: `${first} es campeón con ${age.es}`, en: `${first} is champion aged ${age.en}` },
        { es: "campeón más veterano", en: "oldest champion" },
        { es: "edad más avanzada para ser campeón", en: "oldest age to become champion" }));
    }
    const winnerCount = new Set(raceRows.map((race) => race.winner?.driverId).filter(Boolean)).size;
    push(recordLine(placeIn(tables.get("temporadas-ganadores"), winnerCount, parseNumber),
      { es: `${winnerCount} ganadores distintos`, en: `${winnerCount} different winners` },
      { es: "ganadores distintos en una temporada", en: "different winners in a season" },
      { es: "temporada con más ganadores distintos", en: "season with the most different winners" }));
    push(recordLine(placeIn(tables.get("temporadas-ajustadas"), champion.margin, parseNumber, false),
      { es: `${champion.margin} puntos entre ${first} y ${champion.runnerUp}`, en: `${champion.margin} points between ${first} and ${champion.runnerUp}` },
      { es: "campeonato más ajustado", en: "closest championship" },
      { es: "definición más ajustada", en: "closest title fight" }));
    const dominance = (champion.margin / champion.points) * 100;
    push(recordLine(placeIn(tables.get("temporadas-dominantes"), dominance, parseNumber),
      { es: `La ventaja de ${first} (${dominance.toFixed(1).replace(".", ",")} % de sus puntos)`, en: `${first}'s margin (${dominance.toFixed(1)}% of their points)` },
      { es: "dominio de un campeón", en: "a champion's dominance" },
      { es: "mayor ventaja relativa de un campeón", en: "largest relative winning margin" }));
  }

  // ---- v7.6 model
  const ready = snapshot.status === "ready";
  const raced = new Set(allEntries.map((entry) => entry.driverId));
  const updates = snapshot.driverUpdates.filter((row) => raced.has(row.driverId) && row.races >= 3)
    .map((row) => ({ driverId: row.driverId, name: row.name, team: seasonTeamId(row.team), rating: row.liveRating, change: row.change, races: row.races }));
  const byChange = [...updates].sort((a, b) => b.change - a.change);
  const favorites = snapshot.raceFavorites;
  const upset = [...favorites].sort((a, b) => a.winnerProbability - b.winnerProbability)[0] ?? null;

  return {
    season: data.season,
    live: data.live && drivers.length > 0,
    complete,
    scheduled,
    raced: races.length,
    lastRace: lastRace ? { name: lastRace.name, englishName: lastRace.englishName, date: lastRace.date } : null,
    champion,
    constructorChampion,
    drivers,
    constructors,
    races: raceRows,
    wins,
    poles,
    podiums,
    teamWins,
    gained,
    retirements,
    pointsFinishes,
    destructor: destructorRow?.crashes ? { name: destructorRow.name, team: destructorRow.team, crashes: destructorRow.crashes } : null,
    winners: new Set(raceRows.map((race) => race.winner?.driverId).filter(Boolean)).size,
    poleSitters: new Set(raceRows.map((race) => race.pole?.driverId).filter(Boolean)).size,
    fromPoleWins: raceRows.filter((race) => race.winner && race.pole && race.winner.driverId === race.pole.driverId).length,
    // New records first, then the highest placings.
    records: records.sort((a, b) => a.rank - b.rank).map(({ es, en }) => ({ es, en })),
    model: {
      ready,
      // The replay starts from the ratings before this season, even once the release contains it.
      throughSeason: Math.min(snapshot.historicalBase.throughSeason, season - 1),
      ranking: updates.slice(0, 10),
      risers: byChange.slice(0, 3),
      fallers: byChange.slice(-3).reverse(),
      favorites,
      favoriteWins: favorites.filter((race) => race.winnerModelRank === 1).length,
      winnerInTopThree: favorites.filter((race) => race.winnerModelRank <= 3).length,
      upset
    }
  };
});
