// Builds public/models/<id>/ for every available model in lib/models.json from the lab's dataset files,
// so driver, constructor and car fichas can switch models without loading the 6 MB lab payloads.
// Run after any dataset changes: node scripts/build-model-summaries.mjs
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const registry = JSON.parse(await readFile(path.join(root, "lib/models.json"), "utf8"));
const siteCars = new Set((await readdir(path.join(root, "public/history/cars"))).map(file => file.replace(/\.json$/, "")));
const round1 = value => value === null || value === undefined || Number.isNaN(value) ? null : Math.round(value * 10) / 10;

for (const model of registry.models.filter(m => m.status === "available")) {
  const source = path.join(root, "public/laboratorio-historico/data/datasets", `${model.id}.json`);
  const data = JSON.parse(await readFile(source, "utf8"));
  const out = path.join(root, "public/models", model.id);
  await rm(out, { recursive: true, force: true });
  await mkdir(path.join(out, "drivers"), { recursive: true });
  await mkdir(path.join(out, "cars"), { recursive: true });

  const greatness = [...(data.rankings?.drivers ?? [])].filter(r => r.greatnessScore !== null).sort((a, b) => b.greatnessScore - a.greatnessScore);
  const greatnessById = new Map(greatness.map((r, i) => [r.id, { ...r, position: i + 1 }]));
  const rankingById = new Map((data.rankings?.drivers ?? []).map(r => [r.id, r]));

  const drivers = {};
  for (const [id, d] of Object.entries(data.drivers)) {
    const ranking = rankingById.get(id);
    const great = greatnessById.get(id);
    drivers[id] = {
      name: d.name, rank: d.rank ?? null, careerRating: round1(d.careerRating), currentRating: round1(d.currentRating),
      sustainedPrime: round1(d.sustainedPrime), peakRating: round1(d.peakRating ?? ranking?.peak),
      peakSeason: ranking?.peakSeason ?? null, peakEvent: ranking?.peakEvent ?? null,
      greatness: great?.greatnessScore ?? null, greatnessRank: great?.position ?? null, races: d.races ?? 0,
      expectedWins: d.expectedWins ?? null, observedWins: d.wins ?? null, winsAboveExpected: d.winsAboveExpected ?? null
    };
    const points = d.points.filter(p => typeof p[1] === "number").map(p => [p[2], p[3], round1(p[1])]);
    await writeFile(path.join(out, "drivers", `${id}.json`), JSON.stringify({ id, points }));
  }
  await writeFile(path.join(out, "drivers.json"), JSON.stringify(drivers));

  // Only chassis the archive identifies get a file: those are the ones with a car page.
  const cars = Object.values(data.cars ?? {}).filter(c => siteCars.has(c.id)).sort((a, b) => b.dominanceScore - a.dominanceScore);
  const allCars = Object.values(data.cars ?? {}).sort((a, b) => b.dominanceScore - a.dominanceScore);
  const rankOf = new Map(allCars.map((c, i) => [c.id, i + 1]));
  for (const c of cars) {
    await writeFile(path.join(out, "cars", `${c.id}.json`), JSON.stringify({
      id: c.id, name: c.name, dominance: round1(c.dominanceScore), dominanceRank: rankOf.get(c.id), of: allCars.length,
      peak: c.peak, peakSeason: c.peakSeason ?? null, peakEvent: c.peakEvent ?? null, averageStrength: c.averageStrength, events: c.events,
      points: c.points.map(p => [p[2], p[3], p[1]])
    }));
  }

  const meta = { id: model.id, firstSeason: data.meta.firstSeason, lastSeason: data.meta.lastSeason, drivers: Object.keys(drivers).length, cars: cars.length, events: data.meta.events };
  await writeFile(path.join(out, "meta.json"), JSON.stringify(meta));
  console.log(`${model.id}: ${meta.drivers} drivers, ${meta.cars} cars, ${meta.firstSeason}–${meta.lastSeason}`);
}
