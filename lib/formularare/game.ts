/**
 * FormulaRare: six daily prompts ("un piloto de Austria"). The rarer the driver a player names, the further the car
 * moves round the lap (1 to 25 per answer, 150 in all). Pure logic shared by the page, the API and the share image.
 */

export type Lang = "es" | "en";

/** One driver as stored in public/formularare/drivers.json. */
export type RareDriver = {
  id: string;
  n: string;
  f?: string;
  c: string;
  t: number[];
  e: number[];
  d: number[];
  y: [number, number];
  /** starts, wins, poles, podiums, titles, scored points (0/1) */
  s: [number, number, number, number, number, number];
  /** Popularity weight. Never shown. */
  w: number;
};

export type RareData = { generatedAt: string; teams: [string, string][]; engines: [string, string][]; drivers: RareDriver[] };

export type Prompt = { key: string; es: string; en: string; test: (d: RareDriver, data: RareData) => boolean };

export const ROUNDS = 6;
export const MAX_POINTS = 25;
export const LAP = ROUNDS * MAX_POINTS;
/** Day 1 of the game, in Argentina's calendar. */
const EPOCH = Date.UTC(2026, 11, 8);
const TZ = "America/Argentina/Buenos_Aires";

/** Today's puzzle date in Argentina (YYYY-MM-DD): the game changes at midnight there. */
export function todayKey(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function dayNumber(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 86_400_000) + 1;
}

export function isDayKey(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && dayNumber(value) >= 1;
}

/** Milliseconds until the next puzzle (midnight in Argentina, UTC−3, no daylight saving). */
export function msToNext(now = new Date()) {
  const local = now.getTime() - 3 * 3_600_000;
  return 86_400_000 - (((local % 86_400_000) + 86_400_000) % 86_400_000);
}

// ---------------------------------------------------------------- seeded randomness

export function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(list: T[], random: () => number) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ---------------------------------------------------------------- prompts

/** Countries as the archive names them, with the phrase after "un piloto". */
const COUNTRIES: Record<string, [string, string]> = {
  Argentina: ["de Argentina", "from Argentina"], Australia: ["de Australia", "from Australia"], Austria: ["de Austria", "from Austria"],
  Belgium: ["de Bélgica", "from Belgium"], Brazil: ["de Brasil", "from Brazil"], Canada: ["de Canadá", "from Canada"],
  Finland: ["de Finlandia", "from Finland"], France: ["de Francia", "from France"], Germany: ["de Alemania", "from Germany"],
  Italy: ["de Italia", "from Italy"], Japan: ["de Japón", "from Japan"], Mexico: ["de México", "from Mexico"],
  Netherlands: ["de los Países Bajos", "from the Netherlands"], "New Zealand": ["de Nueva Zelanda", "from New Zealand"],
  "South Africa": ["de Sudáfrica", "from South Africa"], Spain: ["de España", "from Spain"], Sweden: ["de Suecia", "from Sweden"],
  Switzerland: ["de Suiza", "from Switzerland"], "United Kingdom": ["del Reino Unido", "from the United Kingdom"],
  "United States of America": ["de Estados Unidos", "from the United States"], Denmark: ["de Dinamarca", "from Denmark"],
  Ireland: ["de Irlanda", "from Ireland"], Uruguay: ["de Uruguay", "from Uruguay"], Portugal: ["de Portugal", "from Portugal"],
  Russia: ["de Rusia", "from Russia"], Monaco: ["de Mónaco", "from Monaco"]
};

/** Teams worth a prompt (well known, five drivers or more); some names span two archive ids. */
const TEAMS: [string, string[]][] = [
  ["Ferrari", ["ferrari"]], ["McLaren", ["mclaren"]], ["Williams", ["williams"]], ["Lotus", ["lotus", "lotus-f1"]], ["Brabham", ["brabham"]],
  ["Tyrrell", ["tyrrell"]], ["Minardi", ["minardi"]], ["Jordan", ["jordan"]], ["Sauber", ["sauber"]], ["Arrows", ["arrows"]],
  ["Ligier", ["ligier"]], ["Renault", ["renault"]], ["Benetton", ["benetton"]], ["Red Bull", ["red-bull"]], ["Toro Rosso", ["toro-rosso"]],
  ["Mercedes", ["mercedes"]], ["March", ["march"]], ["BRM", ["brm"]], ["Cooper", ["cooper"]], ["Maserati", ["maserati"]],
  ["Alfa Romeo", ["alfa-romeo"]], ["Shadow", ["shadow"]], ["Surtees", ["surtees"]], ["Lola", ["lola"]], ["Ensign", ["ensign"]],
  ["Osella", ["osella"]], ["Hesketh", ["hesketh"]], ["Haas", ["haas"]], ["Toyota", ["toyota"]], ["Toleman", ["toleman"]],
  ["Prost", ["prost"]], ["Jaguar", ["jaguar"]], ["Force India", ["force-india"]], ["BAR", ["bar"]], ["Caterham", ["caterham"]],
  ["Matra", ["matra"]], ["AlphaTauri", ["alphatauri"]], ["Aston Martin", ["aston-martin"]], ["HRT", ["hrt"]], ["Marussia", ["marussia"]],
  ["Vanwall", ["vanwall"]], ["Footwork", ["footwork"]], ["Zakspeed", ["zakspeed"]], ["Simtek", ["simtek"]]
];

const ENGINES: [string, string[]][] = [
  ["Ford", ["ford", "cosworth", "red-bull-ford"]], ["Ferrari", ["ferrari", "petronas"]], ["Honda", ["honda", "mugen-honda", "honda-rbpt"]], ["Renault", ["renault", "supertec"]],
  ["Mercedes", ["mercedes", "ilmor"]], ["BMW", ["bmw"]], ["Coventry Climax", ["climax"]], ["BRM", ["brm"]], ["Hart", ["hart"]], ["Judd", ["judd"]],
  ["Porsche", ["porsche"]], ["Lamborghini", ["lamborghini"]], ["Toyota", ["toyota"]], ["Yamaha", ["yamaha"]], ["Peugeot", ["peugeot"]],
  ["Repco", ["repco"]], ["Alfa Romeo", ["alfa-romeo"]], ["Maserati", ["maserati"]]
];

const DECADES = [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];

const LETTERS = "ABCDEFGHIJKLMNOPRSTVWZ".split("");

const PARTICLES = new Set(["de", "da", "di", "del", "della", "van", "von", "der", "la", "le", "dos", "du", "d"]);

/** Plain lowercase words: accents and punctuation gone ("Räikkönen" → "raikkonen"). */
export function normalize(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ø/gi, "o").replace(/ß/g, "ss").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim();
}

/** Surname without particles or suffixes: "Andrea de Cesaris" → "cesaris", "Nelson Piquet Jr." → "piquet". */
export function surname(name: string) {
  const words = normalize(name).split(" ").filter((w) => !["jr", "sr", "ii", "iii"].includes(w));
  return words[words.length - 1] ?? "";
}

function initials(d: RareDriver) {
  const words = normalize(d.n).split(" ").filter((w) => !["jr", "sr"].includes(w));
  const set = new Set<string>([surname(d.n)[0]]);
  // "de Cesaris" counts for D as well as C.
  const firstParticle = words.findIndex((w, i) => i > 0 && PARTICLES.has(w));
  if (firstParticle > 0) set.add(words[firstParticle][0]);
  return set;
}

function teamIds(data: RareData, ids: string[]) {
  return new Set(ids.map((id) => data.teams.findIndex(([x]) => x === id)).filter((i) => i >= 0));
}

function engineIds(data: RareData, ids: string[]) {
  return new Set(ids.map((id) => data.engines.findIndex(([x]) => x === id)).filter((i) => i >= 0));
}

type Family = { name: string; prompts: Prompt[] };

/** Every prompt the game can ask, grouped so one day never asks two of the same kind. */
/**
 * From this game number on, prompts have one condition each and need at least BROAD_MIN valid drivers (user, Nº 2:
 * "Un piloto suizo" or "Un piloto de Toro Rosso", never both). Earlier days keep their original prompts so saved
 * answers, counts and share links still match.
 */
const BROAD_FROM = 3;
const BROAD_MIN = 12;

export function promptFamilies(data: RareData, legacy = false): Family[] {
  const country: Prompt[] = Object.entries(COUNTRIES).map(([c, [es, en]]) => ({
    key: `pais:${c}`, es: `Un piloto ${es}`, en: `A driver ${en}`, test: (d) => d.c === c
  }));
  const team: Prompt[] = TEAMS.map(([name, ids]) => {
    let set: Set<number> | null = null;
    return { key: `equipo:${ids[0]}`, es: `Un piloto que corrió para ${name}`, en: `A driver who raced for ${name}`, test: (d, all) => { set ??= teamIds(all, ids); return d.t.some((t) => set!.has(t)); } };
  });
  const engine: Prompt[] = ENGINES.map(([name, ids]) => {
    let set: Set<number> | null = null;
    return { key: `motor:${ids[0]}`, es: `Un piloto que corrió con motor ${name}`, en: `A driver who raced with ${name} power`, test: (d, all) => { set ??= engineIds(all, ids); return d.e.some((e) => set!.has(e)); } };
  });
  const decade: Prompt[] = DECADES.map((y) => ({
    key: `decada:${y}`, es: y < 2000 ? `Un piloto que corrió en los años ${String(y).slice(2)}` : `Un piloto que corrió en la década de ${y}`, en: `A driver who raced in the ${y}s`, test: (d) => d.d.includes(y)
  }));
  const letter: Prompt[] = LETTERS.map((l) => ({
    key: `letra:${l}`, es: `Un piloto cuyo apellido empiece con ${l}`, en: `A driver whose surname starts with ${l}`, test: (d) => initials(d).has(l.toLowerCase())
  }));
  const career: Prompt[] = [
    { key: "carrera:ganador", es: "Un piloto que ganó al menos un Gran Premio", en: "A driver who won at least one Grand Prix", test: (d) => d.s[1] > 0 },
    { key: "carrera:pole", es: "Un piloto que hizo al menos una pole", en: "A driver who took at least one pole", test: (d) => d.s[2] > 0 },
    { key: "carrera:podio-sin-ganar", es: "Un piloto que subió al podio pero nunca ganó", en: "A driver who reached the podium but never won", test: (d) => d.s[3] > 0 && d.s[1] === 0 },
    { key: "carrera:campeon", es: "Un campeón del mundo", en: "A world champion", test: (d) => d.s[4] > 0 },
    { key: "carrera:una", es: "Un piloto que largó un solo Gran Premio", en: "A driver who started just one Grand Prix", test: (d) => d.s[0] === 1 },
    { key: "carrera:cien", es: "Un piloto con más de 150 Grandes Premios largados", en: "A driver with more than 150 Grand Prix starts", test: (d) => d.s[0] > 150 },
    { key: "carrera:sin-puntos", es: "Un piloto que largó y nunca sumó un punto", en: "A driver who started races but never scored a point", test: (d) => d.s[0] > 0 && d.s[5] === 0 },
    { key: "carrera:ganador-sin-titulo", es: "Un ganador de Grandes Premios que nunca fue campeón", en: "A Grand Prix winner who was never champion", test: (d) => d.s[1] > 0 && d.s[4] === 0 }
  ];
  // Country + team pairs with enough answers ("un piloto italiano de Ferrari"). Only on the first days.
  const combo: Prompt[] = [];
  if (legacy) for (const [c, [es, en]] of Object.entries(COUNTRIES)) {
    for (const [name, ids] of TEAMS) {
      const set = teamIds(data, ids);
      const test = (d: RareDriver) => d.c === c && d.t.some((t) => set.has(t));
      if (data.drivers.filter(test).length >= 5) combo.push({ key: `combo:${c}:${ids[0]}`, es: `Un piloto ${es} que corrió para ${name}`, en: `A driver ${en} who raced for ${name}`, test });
    }
  }
  const families: Family[] = [
    { name: "pais", prompts: country }, { name: "equipo", prompts: team }, { name: "motor", prompts: engine },
    { name: "decada", prompts: decade }, { name: "letra", prompts: letter }, { name: "carrera", prompts: career },
    ...(legacy ? [{ name: "combo", prompts: combo }] : [])
  ];
  // A prompt needs room for rare answers.
  const min = legacy ? 6 : BROAD_MIN;
  for (const family of families) family.prompts = family.prompts.filter((p) => data.drivers.filter((d) => p.test(d, data)).length >= min);
  return families;
}

/**
 * The day's six prompts, the same for everyone. Each family walks its own shuffled list, so a prompt only comes
 * back after the rest of its family has been asked. (On the first days a seventh family sat out a different day each time.)
 */
export function dailyPrompts(data: RareData, day: string): Prompt[] {
  const n = dayNumber(day);
  const families = promptFamilies(data, n < BROAD_FROM);
  const order = shuffled(families, rng(hash(`orden:${n}`)));
  return order.slice(0, ROUNDS).map((family) => {
    const list = shuffled(family.prompts, rng(hash(`familia:${family.name}`)));
    // Step 1 walks the whole list before repeating; the first days used 7, which cycles early when the list length is a multiple of 7.
    return list[((n < BROAD_FROM ? n * 7 : n) + hash(family.name)) % list.length];
  });
}

// ---------------------------------------------------------------- answers

/** Short names fans use. Keys are normalized. */
const NICKNAMES: Record<string, string[]> = {
  checo: ["perez"], schumi: ["michael_schumacher"], lole: ["reutemann"], nano: ["alonso"], "el nano": ["alonso"], "el chueco": ["fangio"],
  chueco: ["fangio"], "el lole": ["reutemann"], kimi: ["raikkonen", "antonelli"], max: ["max_verstappen"], "mad max": ["max_verstappen"],
  seb: ["vettel"], nico: ["rosberg", "hulkenberg"], hulk: ["hulkenberg"], "danny ric": ["ricciardo"], jv: ["villeneuve"],
  kubi: ["kubica"], fisico: ["fisichella"], "il leone": ["mansell"], "el profesor": ["prost"], "le professeur": ["prost"],
  nelsinho: ["piquet_jr"], franco: ["colapinto"], "jos the boss": ["verstappen"], "flying finn": ["hakkinen"], "il gobbo": ["farina"]
};

export type Match = { kind: "ok"; driver: RareDriver } | { kind: "invalid"; driver: RareDriver } | { kind: "unknown" };

function distance(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
      last = tmp;
    }
  }
  return prev[b.length];
}

const tolerance = (word: string) => (word.length >= 8 ? 2 : word.length >= 5 ? 1 : 0);

function namesOf(d: RareDriver) {
  const full = normalize(d.n);
  const words = full.split(" ");
  const last = surname(d.n);
  // "de Cesaris", "van der Garde", "Piquet Jr" and the bare surname all count.
  const tails = words.map((_, i) => words.slice(i).join(" ")).filter((x) => x.length > 2);
  return new Set([full, last, ...tails, ...(d.f ? [normalize(d.f)] : [])]);
}

/** Finds which driver a typed answer means, then checks it against the prompt. */
export function matchAnswer(input: string, data: RareData, valid: (d: RareDriver) => boolean): Match {
  const q = normalize(input);
  if (q.length < 2) return { kind: "unknown" };
  let found = data.drivers.filter((d) => namesOf(d).has(q));
  if (NICKNAMES[q]) found = [...found, ...data.drivers.filter((d) => NICKNAMES[q].includes(d.id) && !found.includes(d))];
  if (!found.length) {
    // Typos: the closest full name or surname within one or two letters.
    let best = 3;
    for (const d of data.drivers) {
      for (const name of namesOf(d)) {
        const dist = distance(q, name);
        if (dist > tolerance(name)) continue;
        if (dist < best) { best = dist; found = [d]; } else if (dist === best && !found.includes(d)) found.push(d);
      }
    }
  }
  if (!found.length) return { kind: "unknown" };
  // A bare surname means the famous one ("Senna" is Ayrton): the rarer namesake needs the full name.
  const exact = found.filter((d) => normalize(d.n) === q || (d.f && normalize(d.f) === q));
  const pool = exact.length ? exact : found;
  const ok = pool.filter(valid).sort((a, b) => b.w - a.w);
  if (ok.length) return { kind: "ok", driver: ok[0] };
  return { kind: "invalid", driver: pool.sort((a, b) => b.w - a.w)[0] };
}

// ---------------------------------------------------------------- scoring

/** Real answers per prompt: driver id → times named. */
export type Counts = Record<string, number>;

/** Weight of the popularity prior, in "answers": real counts take over once a prompt has a few dozen of them. */
const PRIOR = 40;

/** How likely each valid driver is to be named for a prompt. */
export function shares(valid: RareDriver[], counts: Counts = {}) {
  const total = valid.reduce((sum, d) => sum + d.w, 0) || 1;
  const answered = valid.reduce((sum, d) => sum + (counts[d.id] ?? 0), 0);
  return new Map(valid.map((d) => [d.id, ((counts[d.id] ?? 0) + PRIOR * (d.w / total)) / (answered + PRIOR)]));
}

/** 1 for the answer everybody gives, up to 25 for one nobody thinks of. */
export function pointsFor(id: string, share: Map<string, number>) {
  const top = Math.max(...share.values());
  const mine = share.get(id);
  if (!mine) return 0;
  return Math.max(1, Math.min(MAX_POINTS, Math.round(1 + 3.3 * Math.log(top / mine))));
}

/** How rare an answer was, by how far it moved the car. Same five steps in the game, the share text and the image. */
export type Tier = { key: "normal" | "raro" | "legendario" | "mitico" | "imposible"; es: string; en: string; color: string; square: string };

export const TIERS: Tier[] = [
  { key: "normal", es: "Normal", en: "Common", color: "#b4b4b4", square: "⬜" },
  { key: "raro", es: "Raro", en: "Rare", color: "#3b8cff", square: "🟦" },
  { key: "legendario", es: "Legendario", en: "Legendary", color: "#f2b705", square: "🟨" },
  { key: "mitico", es: "Mítico", en: "Mythic", color: "#b45cff", square: "🟪" },
  { key: "imposible", es: "Imposible", en: "Impossible", color: "#ff2d2d", square: "🟥" }
];

/** Tier for an answer worth `points` (0 = skipped, no tier). */
export function tierFor(points: number): Tier | null {
  if (points <= 0) return null;
  if (points <= 4) return TIERS[0];
  if (points <= 10) return TIERS[1];
  if (points <= 16) return TIERS[2];
  if (points <= 22) return TIERS[3];
  return TIERS[4];
}

export const tierName = (tier: Tier, lang: Lang) => (lang === "en" ? tier.en : tier.es);

// ---------------------------------------------------------------- the field

/**
 * The rest of the day's field: final distances of other players. Real totals come from the database; the field is
 * filled up with players who play the way people play this: each one remembers some of the valid drivers (famous
 * ones far more often, how deep depends on the player) and usually names the rarest one they remember. Seeded by
 * the day so everyone sees the same field. Nothing marks which is which.
 */
export function fieldFor(day: string, data: RareData, prompts: Prompt[], counts: Counts[], realTotals: number[]) {
  const random = rng(hash(`campo:${day}`));
  const extra = Math.max(18, 64 - realTotals.length);
  const lists = prompts.map((p, i) => {
    const valid = data.drivers.filter((d) => p.test(d, data));
    const share = shares(valid, counts[i]);
    const top = Math.max(...share.values());
    return valid.map((d) => ({ id: d.id, rel: share.get(d.id)! / top, points: pointsFor(d.id, share) }));
  });
  const totals = [...realTotals];
  for (let k = 0; k < extra; k++) {
    const depth = 0.25 + random() * random() * KNOWLEDGE;
    let total = 0;
    for (const list of lists) {
      if (random() < 0.04) continue;
      const known = list.filter((d) => random() < Math.min(1, Math.pow(d.rel, 1 - depth) * RECALL));
      if (!known.length) continue;
      known.sort((a, b) => b.points - a.points);
      // Most of the time the rarest name that comes to mind; sometimes a safer one.
      const pick = random() < 0.65 ? known[0] : known[Math.floor(random() * known.length)];
      total += pick.points;
    }
    totals.push(total);
  }
  return totals.map((t) => Math.min(LAP, t)).sort((a, b) => b - a);
}

/** Field tuning: how deep the best players' memory goes and how many names come to mind. */
const KNOWLEDGE = 0.7;
const RECALL = 0.35;

/**
 * Share code: day, the six scores and the finishing place, e.g. "2026-12-08_3-7-25-12-4-9_5-64".
 * No dots: the proxy treats a last path segment with a dot as a static file.
 */
export function shareCode(day: string, points: number[], position: number, players: number) {
  return `${day}_${points.join("-")}_${position}-${players}`;
}

export type SharedResult = { day: string; points: number[]; total: number; position: number | null; players: number | null };

export function parseShareCode(code: string): SharedResult | null {
  const [day, list, place] = decodeURIComponent(code).split("_");
  if (!isDayKey(day) || !list) return null;
  const points = list.split("-").map(Number);
  if (points.length !== ROUNDS || points.some((p) => !Number.isInteger(p) || p < 0 || p > MAX_POINTS)) return null;
  const [position, players] = (place ?? "").split("-").map(Number);
  const ok = Number.isInteger(position) && Number.isInteger(players) && position >= 1 && players >= position && players < 100_000;
  return { day, points, total: points.reduce((a, b) => a + b, 0), position: ok ? position : null, players: ok ? players : null };
}

/** Six prompts from six different families, at random: the practice game after the daily one. */
export function randomPrompts(data: RareData, seed: number): Prompt[] {
  const random = rng(seed);
  return shuffled(promptFamilies(data), random).slice(0, ROUNDS).map((family) => family.prompts[Math.floor(random() * family.prompts.length)]);
}
