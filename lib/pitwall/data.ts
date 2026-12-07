/**
 * PitWall field and calendar. Teams, drivers and ratings come from El Predestinado's 2026 Formula 1 seed
 * (MynosIII/Predestinato, world.js) so both games share the same grid.
 */

export type PitTeam = { id: string; name: string; perf: number; color: string };
export type PitDriver = { id: string; name: string; code: string; rating: number; team: string };

export const PIT_TEAMS: PitTeam[] = [
  { id: "mclaren", name: "McLaren", perf: 94, color: "#FF8000" },
  { id: "mercedes", name: "Mercedes", perf: 92, color: "#00A19C" },
  { id: "ferrari", name: "Ferrari", perf: 91, color: "#E8002D" },
  { id: "redbull", name: "Red Bull Racing", perf: 90, color: "#3671C6" },
  { id: "williams", name: "Williams", perf: 82, color: "#1868DB" },
  { id: "astonmartin", name: "Aston Martin", perf: 80, color: "#229971" },
  { id: "audi", name: "Audi", perf: 79, color: "#F50537" },
  { id: "racingbulls", name: "Racing Bulls", perf: 78, color: "#6692FF" },
  { id: "haas", name: "Haas F1 Team", perf: 76, color: "#B6BABD" },
  { id: "alpine", name: "Alpine", perf: 75, color: "#FF87BC" },
  { id: "cadillac", name: "Cadillac", perf: 72, color: "#C5A46D" }
];

const SEED: [string, number, string][] = [
  ["George Russell", 91, "mercedes"], ["Kimi Antonelli", 88, "mercedes"],
  ["Charles Leclerc", 92, "ferrari"], ["Lewis Hamilton", 90, "ferrari"],
  ["Lando Norris", 93, "mclaren"], ["Oscar Piastri", 92, "mclaren"],
  ["Max Verstappen", 95, "redbull"], ["Isack Hadjar", 84, "redbull"],
  ["Liam Lawson", 82, "racingbulls"], ["Arvid Lindblad", 81, "racingbulls"],
  ["Pierre Gasly", 84, "alpine"], ["Franco Colapinto", 81, "alpine"],
  ["Esteban Ocon", 83, "haas"], ["Oliver Bearman", 82, "haas"],
  ["Nico Hülkenberg", 82, "audi"], ["Gabriel Bortoleto", 83, "audi"],
  ["Carlos Sainz", 88, "williams"], ["Alexander Albon", 85, "williams"],
  ["Fernando Alonso", 89, "astonmartin"], ["Lance Stroll", 80, "astonmartin"],
  ["Sergio Pérez", 84, "cadillac"], ["Valtteri Bottas", 83, "cadillac"]
];

function plain(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export const PIT_DRIVERS: PitDriver[] = SEED.map(([name, rating, team]) => {
  const surname = plain(name.split(" ").slice(-1)[0]);
  return { id: surname.toLowerCase(), name, code: surname.slice(0, 3).toUpperCase(), rating, team };
});

export function teamOf(id: string) {
  return PIT_TEAMS.find((team) => team.id === id)!;
}

export type PitTrack = {
  id: string;
  /** Key in public/maps/f1-circuits.json */
  geo: string;
  es: string;
  en: string;
  laps: number;
  /** Reference race lap in seconds, on a medium tyre with half a tank. */
  baseLap: number;
  /** Tyre wear multiplier. */
  abrasion: number;
  /** Pace advantage in seconds a car needs to pass. */
  overtake: number;
  pitLoss: number;
  trackTemp: number;
  rain: number;
  incidents: number;
  /** Which side of the car works hardest: [FL, FR, RL, RR]. */
  load: [number, number, number, number];
  /**
   * Laps the per-lap rates (wear, incidents, track limits, rubber, weather) were tuned for, divided by the
   * laps actually raced. 1 on the base calendar; above 1 in a shorter race, below 1 in the full distance.
   */
  lapScale?: number;
};

export type RaceLength = "short" | "medium" | "full";
export const RACE_LENGTHS: RaceLength[] = ["short", "medium", "full"];

/** Real race distance of each Grand Prix, in laps. */
const FULL_LAPS: Record<string, number> = {
  australia: 58, china: 56, japon: 53, bahrein: 57, arabia: 50, malasia: 56, miami: 57, canada: 70, monaco: 78, espana: 66,
  austria: 71, "gran-bretana": 52, belgica: 44, hungria: 70, "paises-bajos": 72, italia: 53, madrid: 57,
  azerbaiyan: 51, singapur: 62, "estados-unidos": 56, mexico: 71, brasil: 71, "las-vegas": 50, qatar: 57, "abu-dabi": 58
};

export function lapsFor(track: PitTrack, length: RaceLength) {
  return length === "short" ? 15 : length === "medium" ? 25 : FULL_LAPS[track.id] ?? track.laps * 3;
}

/**
 * The track as raced over `length`. Tyres, incidents and weather are rescaled so a stint, a shower or the
 * chance of a crash take the same share of the race whatever its length.
 */
export function withLength(track: PitTrack, length: RaceLength): PitTrack {
  const base = trackById(track.id);
  const laps = lapsFor(base, length);
  const lapScale = base.laps / laps;
  return { ...base, laps, abrasion: base.abrasion * lapScale, lapScale };
}

const LEFT: [number, number, number, number] = [1.06, 0.97, 1.02, 0.95];
const RIGHT: [number, number, number, number] = [0.97, 1.06, 0.95, 1.02];
const REAR: [number, number, number, number] = [0.96, 0.96, 1.05, 1.04];

/**
 * The 2026 calendar as raced, races shortened to about a third of their distance. Bahrain and Saudi Arabia
 * were cancelled; the Bahrain GP moved to Sepang in October.
 */
export const PIT_TRACKS: PitTrack[] = [
  { id: "australia", geo: "au-1953", es: "GP de Australia", en: "Australian GP", laps: 19, baseLap: 82, abrasion: 0.95, overtake: 0.7, pitLoss: 19, trackTemp: 34, rain: 0.2, incidents: 1.3, load: RIGHT },
  { id: "china", geo: "cn-2004", es: "GP de China", en: "Chinese GP", laps: 19, baseLap: 96, abrasion: 1.1, overtake: 0.45, pitLoss: 22, trackTemp: 30, rain: 0.2, incidents: 0.9, load: LEFT },
  { id: "japon", geo: "jp-1962", es: "GP de Japón", en: "Japanese GP", laps: 18, baseLap: 93, abrasion: 1.2, overtake: 0.9, pitLoss: 22, trackTemp: 30, rain: 0.25, incidents: 0.9, load: LEFT },
  { id: "miami", geo: "us-2022", es: "GP de Miami", en: "Miami GP", laps: 19, baseLap: 91, abrasion: 1.0, overtake: 0.55, pitLoss: 20, trackTemp: 45, rain: 0.3, incidents: 1.1, load: LEFT },
  { id: "canada", geo: "ca-1978", es: "GP de Canadá", en: "Canadian GP", laps: 23, baseLap: 76, abrasion: 0.85, overtake: 0.45, pitLoss: 19, trackTemp: 30, rain: 0.35, incidents: 1.5, load: REAR },
  { id: "monaco", geo: "mc-1929", es: "GP de Mónaco", en: "Monaco GP", laps: 26, baseLap: 75, abrasion: 0.6, overtake: 1.8, pitLoss: 20, trackTemp: 36, rain: 0.15, incidents: 1.4, load: RIGHT },
  { id: "espana", geo: "es-1991", es: "GP de Barcelona", en: "Barcelona GP", laps: 22, baseLap: 79, abrasion: 1.25, overtake: 0.75, pitLoss: 21, trackTemp: 40, rain: 0.1, incidents: 0.8, load: LEFT },
  { id: "austria", geo: "at-1969", es: "GP de Austria", en: "Austrian GP", laps: 24, baseLap: 68, abrasion: 1.0, overtake: 0.4, pitLoss: 20, trackTemp: 38, rain: 0.3, incidents: 0.9, load: RIGHT },
  { id: "gran-bretana", geo: "gb-1948", es: "GP de Gran Bretaña", en: "British GP", laps: 17, baseLap: 90, abrasion: 1.25, overtake: 0.5, pitLoss: 20, trackTemp: 30, rain: 0.4, incidents: 1.0, load: LEFT },
  { id: "belgica", geo: "be-1925", es: "GP de Bélgica", en: "Belgian GP", laps: 15, baseLap: 107, abrasion: 1.0, overtake: 0.35, pitLoss: 19, trackTemp: 26, rain: 0.45, incidents: 1.1, load: RIGHT },
  { id: "hungria", geo: "hu-1986", es: "GP de Hungría", en: "Hungarian GP", laps: 23, baseLap: 80, abrasion: 1.05, overtake: 1.1, pitLoss: 20, trackTemp: 44, rain: 0.2, incidents: 0.8, load: RIGHT },
  { id: "paises-bajos", geo: "nl-1948", es: "GP de los Países Bajos", en: "Dutch GP", laps: 24, baseLap: 74, abrasion: 1.1, overtake: 1.2, pitLoss: 21, trackTemp: 28, rain: 0.35, incidents: 1.1, load: LEFT },
  { id: "italia", geo: "it-1922", es: "GP de Italia", en: "Italian GP", laps: 18, baseLap: 84, abrasion: 0.85, overtake: 0.35, pitLoss: 23, trackTemp: 38, rain: 0.15, incidents: 1.0, load: REAR },
  { id: "madrid", geo: "es-2026", es: "GP de España", en: "Spanish GP", laps: 19, baseLap: 88, abrasion: 1.0, overtake: 0.6, pitLoss: 21, trackTemp: 40, rain: 0.1, incidents: 1.3, load: LEFT },
  { id: "azerbaiyan", geo: "az-2016", es: "GP de Azerbaiyán", en: "Azerbaijan GP", laps: 17, baseLap: 106, abrasion: 0.75, overtake: 0.35, pitLoss: 20, trackTemp: 36, rain: 0.05, incidents: 1.7, load: REAR },
  { id: "malasia", geo: "my-1999", es: "GP de Baréin en Malasia", en: "Bahrain GP in Malaysia", laps: 19, baseLap: 98, abrasion: 1.25, overtake: 0.4, pitLoss: 21, trackTemp: 50, rain: 0.55, incidents: 0.9, load: RIGHT },
  { id: "singapur", geo: "sg-2008", es: "GP de Singapur", en: "Singapore GP", laps: 21, baseLap: 96, abrasion: 1.0, overtake: 1.2, pitLoss: 28, trackTemp: 33, rain: 0.3, incidents: 1.8, load: REAR },
  { id: "estados-unidos", geo: "us-2012", es: "GP de Estados Unidos", en: "United States GP", laps: 19, baseLap: 97, abrasion: 1.1, overtake: 0.45, pitLoss: 21, trackTemp: 36, rain: 0.15, incidents: 1.0, load: LEFT },
  { id: "mexico", geo: "mx-1962", es: "GP de la Ciudad de México", en: "Mexico City GP", laps: 24, baseLap: 79, abrasion: 0.9, overtake: 0.55, pitLoss: 22, trackTemp: 40, rain: 0.1, incidents: 1.0, load: RIGHT },
  { id: "brasil", geo: "br-1940", es: "GP de San Pablo", en: "São Paulo GP", laps: 24, baseLap: 72, abrasion: 1.05, overtake: 0.45, pitLoss: 21, trackTemp: 38, rain: 0.5, incidents: 1.4, load: LEFT },
  { id: "las-vegas", geo: "us-2023", es: "GP de Las Vegas", en: "Las Vegas GP", laps: 17, baseLap: 95, abrasion: 0.8, overtake: 0.35, pitLoss: 21, trackTemp: 16, rain: 0, incidents: 1.2, load: REAR },
  { id: "qatar", geo: "qa-2004", es: "GP de Qatar", en: "Qatar GP", laps: 19, baseLap: 83, abrasion: 1.35, overtake: 0.6, pitLoss: 26, trackTemp: 32, rain: 0, incidents: 0.9, load: LEFT },
  { id: "abu-dabi", geo: "ae-2009", es: "GP de Abu Dabi", en: "Abu Dhabi GP", laps: 19, baseLap: 86, abrasion: 0.9, overtake: 0.5, pitLoss: 21, trackTemp: 30, rain: 0, incidents: 0.9, load: LEFT }
];

export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

/** Rounds dropped from the calendar, kept only so a championship saved before the change still loads. */
const DROPPED: PitTrack[] = [
  { id: "bahrein", geo: "bh-2002", es: "GP de Baréin", en: "Bahrain GP", laps: 19, baseLap: 96, abrasion: 1.3, overtake: 0.35, pitLoss: 23, trackTemp: 38, rain: 0, incidents: 0.8, load: REAR },
  { id: "arabia", geo: "sa-2021", es: "GP de Arabia Saudita", en: "Saudi Arabian GP", laps: 17, baseLap: 92, abrasion: 0.8, overtake: 0.5, pitLoss: 20, trackTemp: 32, rain: 0, incidents: 1.6, load: REAR },
];

export function trackById(id: string) {
  return PIT_TRACKS.find((track) => track.id === id) ?? DROPPED.find((track) => track.id === id) ?? PIT_TRACKS[0];
}

/** Races of a championship of `count` rounds, spread over the calendar in order. */
export function championshipCalendar(count: number) {
  if (count >= PIT_TRACKS.length) return PIT_TRACKS.map((track) => track.id);
  const step = PIT_TRACKS.length / count;
  return Array.from({ length: count }, (_, i) => PIT_TRACKS[Math.floor(i * step + step / 2)].id);
}
