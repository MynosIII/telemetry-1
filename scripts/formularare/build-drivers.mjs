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

const teams = [];
const engines = [];
const slot = (list, id, category) => {
  let i = list.findIndex(([x]) => x === id);
  if (i < 0) { i = list.length; list.push([id, names[`${category}:${id}`] ?? id]); }
  return i;
};

const drivers = [];
for (const file of (await readdir(dir)).filter((f) => f.endsWith(".json")).sort()) {
  const e = JSON.parse(await readFile(path.join(dir, file), "utf8"));
  const rel = (category) => e.relations.find((r) => r.category === category)?.items ?? [];
  // Only seasons with at least one start count for decades; a DNQ-only season does not make a 1990s driver.
  const decades = new Set(e.seasons.filter((s) => s.starts > 0 || s.entries > 0).map((s) => Math.floor(s.season / 10) * 10));
  const s = e.stats;
  const pop = popularity[e.id];
  // Fallback weight for drivers Wikipedia did not cover: a small number that still grows with a career.
  const fallback = 300 + s.starts * 20 + s.wins * 400 + e.titleSeasons.length * 5000;
  drivers.push({
    id: e.id,
    n: e.name,
    f: e.fullName && e.fullName !== e.name ? e.fullName : undefined,
    c: e.country,
    t: rel("constructors").map((x) => slot(teams, x.id, "constructors")),
    e: rel("engines").map((x) => slot(engines, x.id, "engines")),
    d: [...decades].sort(),
    y: [e.firstSeason, e.lastSeason],
    // starts, wins, poles, podiums, titles, points scored (0/1)
    s: [s.starts, s.wins, s.poles, s.podiums, e.titleSeasons.length, (e.officialPoints ?? 0) > 0 ? 1 : 0],
    w: Math.round(pop ?? fallback)
  });
}

const out = { generatedAt: new Date().toISOString().slice(0, 10), teams, engines, drivers };
await writeFile(path.join(root, "public/formularare/drivers.json"), JSON.stringify(out));
const covered = drivers.filter((d) => popularity[d.id] !== undefined).length;
console.log(`${drivers.length} drivers, ${teams.length} teams, ${engines.length} engines; popularity for ${covered}.`);
