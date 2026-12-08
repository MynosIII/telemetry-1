// Turns a raw Jolpica season dump into data/formularare/seasons/<year>.json, the season FormulaRare adds on top
// of the archive (which ends in 2025) when build-drivers.mjs runs.
// Run: node scripts/formularare/season-overlay.mjs path/to/jolpica-2026.json
// The dump is the one kept in MynosIII/F1-Telemetry-Games data/jolpica-<year>.json (results, qualifying, sprint,
// drivers, driverStandings), fetched with the TelemetryOne User-Agent from the user's PC.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const dump = JSON.parse(await readFile(process.argv[2], "utf8"));
const season = Number(dump.races[0].season);

// Jolpica constructor id -> archive constructor id, and the engine each team used that season.
const TEAM = {
  2026: {
    mercedes: ["mercedes", "mercedes"], mclaren: ["mclaren", "mercedes"], williams: ["williams", "mercedes"], alpine: ["alpine", "mercedes"],
    ferrari: ["ferrari", "ferrari"], haas: ["haas", "ferrari"], cadillac: ["cadillac", "ferrari"],
    red_bull: ["red-bull", "red-bull-ford"], rb: ["racing-bulls", "red-bull-ford"],
    aston_martin: ["aston-martin", "honda"], audi: ["audi", "audi"]
  }
}[season];
if (!TEAM) throw new Error(`No team map for ${season}: add one to season-overlay.mjs`);
const NAMES = { constructors: { audi: "Audi", cadillac: "Cadillac" }, engines: { "red-bull-ford": "Red Bull Ford", audi: "Audi" } };
const COUNTRY = { British: "United Kingdom", Japanese: "Japan", Brazilian: "Brazil", Swedish: "Sweden" };

const notStarted = (status) => /did not start|withdrew|not classified as starter/i.test(status ?? "");
const drivers = {};
const add = (id) => (drivers[id] ??= { starts: 0, wins: 0, poles: 0, podiums: 0, points: 0, champion: false, teams: [], engines: [] });
const info = Object.fromEntries(dump.drivers.map((d) => [d.driverId, d]));

for (const race of dump.races) {
  for (const r of race.Results) {
    const d = add(r.Driver.driverId);
    info[r.Driver.driverId] ??= r.Driver;
    const [team, engine] = TEAM[r.Constructor.constructorId] ?? (() => { throw new Error(`Unknown team ${r.Constructor.constructorId}`); })();
    if (!d.teams.includes(team)) d.teams.push(team);
    if (!d.engines.includes(engine)) d.engines.push(engine);
    if (!notStarted(r.status)) d.starts++;
    const pos = Number(r.position);
    if (pos === 1) d.wins++;
    if (pos <= 3) d.podiums++;
    d.points += Number(r.points) || 0;
  }
}
for (const q of dump.qualifying ?? []) for (const r of q.QualifyingResults ?? []) if (r.position === "1") add(r.Driver.driverId).poles++;
for (const s of dump.sprints ?? []) for (const r of s.SprintResults ?? []) add(r.Driver.driverId).points += Number(r.points) || 0;
drivers[dump.driverStandings[0].DriverStandings[0].Driver.driverId].champion = true;

// Drivers the archive does not know yet get a name and country.
const newDrivers = {};
for (const id of Object.keys(drivers)) {
  try {
    await readFile(path.join(root, "public/history/drivers", `${id}.json`));
  } catch {
    const d = info[id];
    newDrivers[id] = { name: `${d.givenName} ${d.familyName}`, country: COUNTRY[d.nationality] ?? d.nationality };
  }
}

await mkdir(path.join(root, "data/formularare/seasons"), { recursive: true });
const out = path.join(root, "data/formularare/seasons", `${season}.json`);
await writeFile(out, JSON.stringify({ season, names: NAMES, newDrivers, drivers }, null, 1) + "\n");
console.log(`${season}: ${Object.keys(drivers).length} drivers (${Object.keys(newDrivers).join(", ") || "none"} new) → ${path.relative(root, out)}`);
