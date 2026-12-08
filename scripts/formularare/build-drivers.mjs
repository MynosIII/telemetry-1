// Builds public/formularare/drivers.json, the driver list FormulaRare validates answers against.
// Inputs: the archive (public/history/drivers/*.json, index.json) and data/formularare/popularity.json,
// a popularity weight per driver collected from Wikipedia pageviews (English and Spanish, last 12 months)
// and Wikidata sitelinks. Run: node scripts/formularare/build-drivers.mjs
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const dir = path.join(root, "public/history/drivers");
const index = JSON.parse(await readFile(path.join(root, "public/history/index.json"), "utf8"));
const names = Object.fromEntries(index.entities.filter((e) => e.category === "constructors" || e.category === "engines").map((e) => [`${e.category}:${e.id}`, e.name]));

let popularity = {};
try {
  popularity = JSON.parse(await readFile(path.join(root, "data/formularare/popularity.json"), "utf8")).drivers;
} catch {
  console.warn("No popularity.json yet: weights fall back to career stats.");
}

// Seasons the archive does not have yet (data/formularare/seasons/<year>.json, made by season-overlay.mjs).
const seasonsDir = path.join(root, "data/formularare/seasons");
const overlays = [];
try {
  for (const f of (await readdir(seasonsDir)).filter((f) => f.endsWith(".json")).sort()) {
    overlays.push(JSON.parse(await readFile(path.join(seasonsDir, f), "utf8")));
  }
} catch {}
for (const o of overlays) {
  for (const [id, name] of Object.entries(o.names?.constructors ?? {})) names[`constructors:${id}`] ??= name;
  for (const [id, name] of Object.entries(o.names?.engines ?? {})) names[`engines:${id}`] ??= name;
}

const teams = [];
const engines = [];
const slot = (list, id, category) => {
  let i = list.findIndex(([x]) => x === id);
  if (i < 0) { i = list.length; list.push([id, names[`${category}:${id}`] ?? id]); }
  return i;
};

// Archive drivers, plus drivers who only appear in a newer season.
const entities = [];
for (const file of (await readdir(dir)).filter((f) => f.endsWith(".json")).sort()) {
  entities.push(JSON.parse(await readFile(path.join(dir, file), "utf8")));
}
for (const o of overlays) {
  for (const [id, d] of Object.entries(o.newDrivers ?? {})) {
    if (entities.some((e) => e.id === id)) continue;
    entities.push({ id, name: d.name, fullName: d.fullName, country: d.country, firstSeason: o.season, lastSeason: o.season - 1, relations: [], seasons: [], titleSeasons: [], officialPoints: 0, stats: { starts: 0, wins: 0, poles: 0, podiums: 0 } });
  }
}

const drivers = [];
for (const e of entities) {
  const rel = (category) => e.relations.find((r) => r.category === category)?.items ?? [];
  // Only seasons with at least one start count for decades; a DNQ-only season does not make a 1990s driver.
  const decades = new Set(e.seasons.filter((s) => s.starts > 0 || s.entries > 0).map((s) => Math.floor(s.season / 10) * 10));
  const s = { ...e.stats };
  let titles = e.titleSeasons.length;
  let scored = (e.officialPoints ?? 0) > 0;
  const teamIds = rel("constructors").map((x) => x.id);
  const engineIds = rel("engines").map((x) => x.id);
  let [first, last] = [e.firstSeason, e.lastSeason];
  for (const o of overlays) {
    const x = o.drivers[e.id];
    if (!x || last >= o.season) continue;
    s.starts += x.starts; s.wins += x.wins; s.poles += x.poles; s.podiums += x.podiums;
    if (x.champion) titles++;
    if (x.points > 0) scored = true;
    for (const t of x.teams) if (!teamIds.includes(t)) teamIds.push(t);
    for (const g of x.engines) if (!engineIds.includes(g)) engineIds.push(g);
    decades.add(Math.floor(o.season / 10) * 10);
    first = Math.min(first, o.season);
    last = o.season;
  }
  const pop = popularity[e.id];
  // Fallback weight for drivers Wikipedia did not cover: a small number that still grows with a career.
  const fallback = 300 + s.starts * 20 + s.wins * 400 + titles * 5000;
  drivers.push({
    id: e.id,
    n: e.name,
    f: e.fullName && e.fullName !== e.name ? e.fullName : undefined,
    c: e.country,
    t: teamIds.map((id) => slot(teams, id, "constructors")),
    e: engineIds.map((id) => slot(engines, id, "engines")),
    d: [...decades].sort(),
    y: [first, last],
    // starts, wins, poles, podiums, titles, points scored (0/1)
    s: [s.starts, s.wins, s.poles, s.podiums, titles, scored ? 1 : 0],
    w: Math.round(pop ?? fallback)
  });
}

const out = { generatedAt: new Date().toISOString().slice(0, 10), teams, engines, drivers };
await writeFile(path.join(root, "public/formularare/drivers.json"), JSON.stringify(out));
const covered = drivers.filter((d) => popularity[d.id] !== undefined).length;
console.log(`${drivers.length} drivers, ${teams.length} teams, ${engines.length} engines; popularity for ${covered}.`);
