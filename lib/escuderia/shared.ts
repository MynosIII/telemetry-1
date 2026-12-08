import { CATEGORIES, type CatId } from "./data";
import type { Game, SeasonLog } from "./engine";

/**
 * An Escudería team as its owner shared it: name, livery and every closed season, so the link shows how far the
 * team climbed. It is a snapshot: the game keeps going in the owner's browser.
 */
export type SharedTeam = {
  v: 1;
  name: string;
  colors: [string, string, string];
  /** Where the team is now. */
  season: number;
  cat: CatId;
  /** true when the season in course is over and waiting for the next one. */
  closed: boolean;
  /** true when the team went bankrupt. */
  over: boolean;
  rep: number;
  money: number;
  /** World constructors' titles. */
  titles: number;
  drivers: string[];
  history: SeasonLog[];
};

const CAT_IDS = new Set<CatId>(CATEGORIES.map((c) => c.id));
const COLOR = /^#[0-9a-f]{6}$/i;
const int = (value: unknown, min: number, max: number) => typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
const clean = (value: string, max: number) => value.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);

export function teamFromGame(game: Game): SharedTeam {
  return {
    v: 1,
    name: clean(game.name, 28) || "Mi escudería",
    colors: game.colors,
    season: game.season,
    cat: game.cat,
    closed: game.phase === "summary",
    over: game.phase === "over",
    rep: Math.round(game.rep),
    money: Math.round(game.money),
    titles: game.titles,
    drivers: game.drivers.slice(0, 2).map((d) => clean(d.name, 40)),
    history: game.history.slice(-80).map((h) => ({ season: h.season, cat: h.cat, pos: h.pos, points: Math.round(h.points), wins: h.wins }))
  };
}

/** Checks a team posted by a browser; returns a clean copy, or null when anything is off. */
export function parseSharedTeam(input: unknown): SharedTeam | null {
  if (!input || typeof input !== "object") return null;
  const team = input as Record<string, unknown>;
  if (typeof team.name !== "string" || !clean(team.name, 28)) return null;
  if (!Array.isArray(team.colors) || team.colors.length !== 3 || !team.colors.every((c) => typeof c === "string" && COLOR.test(c))) return null;
  if (!int(team.season, 1, 500) || !CAT_IDS.has(team.cat as CatId)) return null;
  if (!int(team.rep, 0, 100) || !int(team.money, -1e12, 1e13) || !int(team.titles, 0, 500)) return null;
  if (!Array.isArray(team.drivers) || team.drivers.length > 2 || !team.drivers.every((d) => typeof d === "string" && d.length <= 60)) return null;
  if (!Array.isArray(team.history) || team.history.length > 80) return null;
  const history: SeasonLog[] = [];
  for (const raw of team.history) {
    if (!raw || typeof raw !== "object") return null;
    const h = raw as Record<string, unknown>;
    if (!int(h.season, 1, 500) || !CAT_IDS.has(h.cat as CatId) || !int(h.pos, 1, 40) || !int(h.points, 0, 100000) || !int(h.wins, 0, 40)) return null;
    history.push({ season: h.season as number, cat: h.cat as CatId, pos: h.pos as number, points: h.points as number, wins: h.wins as number });
  }
  return {
    v: 1, name: clean(team.name, 28), colors: team.colors as [string, string, string], season: team.season as number, cat: team.cat as CatId,
    closed: team.closed === true, over: team.over === true, rep: team.rep as number, money: team.money as number, titles: team.titles as number,
    drivers: (team.drivers as string[]).map((d) => clean(d, 40)).filter(Boolean), history
  };
}

/** Totals over every closed season. */
export function teamTotals(team: SharedTeam) {
  const crowns = team.history.filter((h) => h.pos === 1);
  return {
    seasons: team.history.length,
    wins: team.history.reduce((sum, h) => sum + h.wins, 0),
    championships: crowns.length,
    best: CATEGORIES.slice().reverse().find((c) => team.history.some((h) => h.cat === c.id)) ?? null,
    firstF1: team.history.find((h) => h.cat === "f1")?.season ?? null
  };
}

/** One line on where the team stands, for titles and the picture. */
export function teamHeadline(team: SharedTeam) {
  const cat = CATEGORIES.find((c) => c.id === team.cat)!;
  const totals = teamTotals(team);
  if (team.over) return `Quebró en la temporada ${team.season}, en ${cat.name}`;
  if (team.titles > 0) return `${team.titles} ${team.titles === 1 ? "título mundial" : "títulos mundiales"} de constructores`;
  if (team.cat === "f1") return `En la Fórmula 1 desde la temporada ${totals.firstF1 ?? team.season}`;
  const last = team.history.at(-1);
  if (last && last.pos === 1 && last.cat === team.cat) return `Campeones de ${cat.name} en la temporada ${last.season}`;
  return `Temporada ${team.season} en ${cat.name}`;
}

export const CAT_LEVEL: Record<CatId, number> = { kart: 1, f4: 2, f3: 3, f2: 4, f1: 5 };
