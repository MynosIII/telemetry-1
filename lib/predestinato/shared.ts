/**
 * A career from El Predestinado (a separate static game, MynosIII/Predestinato) that its player shared. The game
 * posts it here because it has no server of its own; the link and its picture live on this site.
 */
export type CareerSeason = {
  year: number;
  age: number;
  team: string;
  championship: string;
  pos: number;
  races: number;
  wins: number;
  podiums: number;
  points: number;
  /** 1 when the season ended with the title. */
  titles: number;
};

export type SharedCareer = {
  v: 1;
  name: string;
  code: string;
  number: number;
  country: string;
  rating: number;
  age: number;
  /** active: still racing; retired: hung up the helmet; broke: ran out of money for a seat. */
  status: "active" | "retired" | "broke";
  capital: number;
  totals: { seasons: number; races: number; wins: number; podiums: number; titles: number };
  history: CareerSeason[];
};

const STATUS = new Set(["active", "retired", "broke"]);
const int = (value: unknown, min: number, max: number) => typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
const clean = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "";

export function parseSharedCareer(input: unknown): SharedCareer | null {
  if (!input || typeof input !== "object") return null;
  const c = input as Record<string, unknown>;
  const name = clean(c.name, 40);
  if (!name) return null;
  if (!int(c.number, 0, 999) || !int(c.rating, 0, 100) || !int(c.age, 5, 99) || !STATUS.has(c.status as string)) return null;
  if (typeof c.capital !== "number" || !Number.isFinite(c.capital) || Math.abs(c.capital) > 1e13) return null;
  const t = c.totals as Record<string, unknown> | null;
  if (!t || typeof t !== "object") return null;
  if (!int(t.seasons, 0, 100) || !int(t.races, 0, 5000) || !int(t.wins, 0, 5000) || !int(t.podiums, 0, 5000) || !int(t.titles, 0, 100)) return null;
  if (!Array.isArray(c.history) || c.history.length > 100) return null;
  const history: CareerSeason[] = [];
  for (const raw of c.history) {
    if (!raw || typeof raw !== "object") return null;
    const s = raw as Record<string, unknown>;
    if (!int(s.year, 1900, 2200) || !int(s.age, 5, 99) || !int(s.pos, 1, 200) || !int(s.races, 0, 100)) return null;
    if (!int(s.wins, 0, 100) || !int(s.podiums, 0, 100) || !int(s.points, 0, 100000) || !int(s.titles, 0, 5)) return null;
    const team = clean(s.team, 60);
    if (!team) return null;
    history.push({ year: s.year as number, age: s.age as number, team, championship: clean(s.championship, 70), pos: s.pos as number, races: s.races as number, wins: s.wins as number, podiums: s.podiums as number, points: s.points as number, titles: s.titles as number });
  }
  return {
    v: 1, name, code: clean(c.code, 4).toUpperCase(), number: c.number as number, country: clean(c.country, 30),
    rating: c.rating as number, age: c.age as number, status: c.status as SharedCareer["status"], capital: Math.round(c.capital),
    totals: { seasons: t.seasons as number, races: t.races as number, wins: t.wins as number, podiums: t.podiums as number, titles: t.titles as number },
    history
  };
}

/** Consecutive seasons with the same team in the same championship, as one stretch of the career. */
export type Stint = { from: number; to: number; team: string; championship: string; best: number; wins: number; titles: number; seasons: number };

export function careerStints(career: SharedCareer): Stint[] {
  const stints: Stint[] = [];
  for (const s of career.history) {
    const last = stints.at(-1);
    if (last && last.team === s.team && last.championship === s.championship && s.year <= last.to + 1) {
      last.to = s.year; last.best = Math.min(last.best, s.pos); last.wins += s.wins; last.titles += s.titles; last.seasons += 1;
    } else {
      stints.push({ from: s.year, to: s.year, team: s.team, championship: s.championship, best: s.pos, wins: s.wins, titles: s.titles, seasons: 1 });
    }
  }
  return stints;
}

export function careerHeadline(career: SharedCareer, lang: "es" | "en") {
  const en = lang === "en";
  if (career.status === "retired") return en ? `Retired at ${career.age}` : `Se retiró a los ${career.age} años`;
  if (career.status === "broke") return en ? `Ran out of money at ${career.age}` : `Se quedó sin plata a los ${career.age} años`;
  return en ? `Still racing · ${career.age} years old` : `En actividad · ${career.age} años`;
}

export const PREDESTINATO_ORIGINS = ["https://predestinato.vercel.app"];
