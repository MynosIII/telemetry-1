/**
 * Escudería: static data. Categories, workshops, equipment, circuits, sponsors and name pools.
 * Money is in US dollars. Car areas are on one absolute 0–100 scale shared by every category, so a
 * car that dominates karting is an average Fórmula 4 car and so on up to Fórmula 1.
 */

export type CatId = "kart" | "f4" | "f3" | "f2" | "f1";
export type Area = "motor" | "chasis" | "aero" | "fiab";

export const AREAS: Area[] = ["motor", "chasis", "aero", "fiab"];
export const AREA_LABEL: Record<Area, string> = { motor: "Motor", chasis: "Chasis", aero: "Aerodinámica", fiab: "Fiabilidad" };

export type Category = {
  id: CatId;
  name: string;
  short: string;
  rounds: number;
  /** Cars per team. */
  cars: number;
  rivals: number;
  /** Lowest workshop tier that can build this car. */
  minTier: number;
  /** Absolute car level that is last and first on the grid. */
  carRange: [number, number];
  driverRange: [number, number];
  entry: number;
  sponsorScale: number;
  prizePerPoint: number;
  /** Championship prize for the team, by final position (1st, 2nd, 3rd, rest). */
  seasonPrize: [number, number, number, number];
  /** What a full season of a mid-field driver is worth: pay drivers bring up to this, stars cost several times it. */
  driverScale: number;
  staffScale: number;
  /** Building one car for one round, at mid quality with the middle material. */
  build: number;
  weights: Record<Area, number>;
  dnf: number;
  repGain: number;
};

export const CATEGORIES: Category[] = [
  {
    id: "kart", name: "Karting", short: "Karting", rounds: 6, cars: 1, rivals: 13, minTier: 1,
    carRange: [6, 30], driverRange: [30, 66], entry: 0, sponsorScale: 5000, prizePerPoint: 120,
    seasonPrize: [25000, 14000, 8000, 2000], driverScale: 45000, staffScale: 700, build: 700,
    weights: { motor: 0.45, chasis: 0.55, aero: 0, fiab: 0 }, dnf: 0.05, repGain: 0.7
  },
  {
    id: "f4", name: "Fórmula 4", short: "F4", rounds: 7, cars: 2, rivals: 9, minTier: 2,
    carRange: [22, 46], driverRange: [42, 72], entry: 25000, sponsorScale: 20000, prizePerPoint: 900,
    seasonPrize: [110000, 60000, 35000, 10000], driverScale: 160000, staffScale: 4500, build: 6000,
    weights: { motor: 0.35, chasis: 0.4, aero: 0.25, fiab: 0 }, dnf: 0.05, repGain: 0.8
  },
  {
    id: "f3", name: "Fórmula 3", short: "F3", rounds: 8, cars: 2, rivals: 9, minTier: 2,
    carRange: [36, 58], driverRange: [52, 80], entry: 220000, sponsorScale: 60000, prizePerPoint: 3500,
    seasonPrize: [450000, 250000, 140000, 40000], driverScale: 550000, staffScale: 16000, build: 22000,
    weights: { motor: 0.3, chasis: 0.35, aero: 0.35, fiab: 0 }, dnf: 0.055, repGain: 0.9
  },
  {
    id: "f2", name: "Fórmula 2", short: "F2", rounds: 9, cars: 2, rivals: 10, minTier: 3,
    carRange: [52, 76], driverRange: [62, 86], entry: 1000000, sponsorScale: 210000, prizePerPoint: 12000,
    seasonPrize: [1600000, 900000, 500000, 150000], driverScale: 1700000, staffScale: 55000, build: 80000,
    weights: { motor: 0.3, chasis: 0.3, aero: 0.4, fiab: 0 }, dnf: 0.06, repGain: 1
  },
  {
    id: "f1", name: "Fórmula 1", short: "F1", rounds: 12, cars: 2, rivals: 11, minTier: 4,
    carRange: [68, 100], driverRange: [74, 96], entry: 5000000, sponsorScale: 1600000, prizePerPoint: 40000,
    seasonPrize: [30000000, 20000000, 14000000, 5000000], driverScale: 9000000, staffScale: 260000, build: 800000,
    weights: { motor: 0.32, chasis: 0.28, aero: 0.4, fiab: 0 }, dnf: 0.06, repGain: 1.1
  }
];

export function category(id: CatId) {
  return CATEGORIES.find((cat) => cat.id === id)!;
}

export function nextCategory(id: CatId): Category | null {
  const index = CATEGORIES.findIndex((cat) => cat.id === id);
  return CATEGORIES[index + 1] ?? null;
}

export type Facility = {
  tier: number;
  name: string;
  blurb: string;
  cost: number;
  rent: number;
  /** Highest value any car area can reach in this building. */
  cap: number;
  /** Floor size in tiles. */
  size: [number, number];
  designSlots: number;
};

export const FACILITIES: Facility[] = [
  { tier: 1, name: "Garage de barrio", blurb: "Una persiana, un banco y el kart arriba de dos caballetes.", cost: 0, rent: 300, cap: 30, size: [7, 6], designSlots: 1 },
  { tier: 2, name: "Taller profesional", blurb: "Nave alquilada con piso pintado, compresor central y lugar para dos autos de fórmula.", cost: 60000, rent: 4000, cap: 55, size: [9, 7], designSlots: 1 },
  { tier: 3, name: "Centro técnico", blurb: "Edificio propio con oficina de diseño, laboratorio y túnel de viento a escala.", cost: 1200000, rent: 30000, cap: 78, size: [11, 8], designSlots: 2 },
  { tier: 4, name: "Fábrica", blurb: "Campus de Fórmula 1: producción de compuestos, banco de potencia y simulación a escala real.", cost: 10000000, rent: 300000, cap: 100, size: [13, 9], designSlots: 3 }
];

export function facility(tier: number) {
  return FACILITIES[tier - 1];
}

export type Equipment = {
  id: string;
  name: string;
  tier: number;
  blurb: string;
  /** Points added to each area's ceiling per level. */
  gives: Partial<Record<Area, number>>;
  /** Extra practice runs, setup feedback quality, driver training. */
  special?: "setup" | "sim";
  base: number;
  /** Footprint in tiles. */
  w: number;
  d: number;
};

export const MAX_LEVEL = 5;

export const EQUIPMENT: Equipment[] = [
  { id: "banco", name: "Banco de trabajo", tier: 1, blurb: "Donde se corta, se suelda y se arma el chasis.", gives: { chasis: 6 }, base: 1800, w: 2, d: 1 },
  { id: "herramientas", name: "Carro de herramientas", tier: 1, blurb: "Llaves, torquímetros y repuestos ordenados. Menos cosas que se aflojan en carrera.", gives: { fiab: 7 }, base: 1500, w: 1, d: 1 },
  { id: "dino", name: "Dinamómetro", tier: 1, blurb: "Rodillos para medir y ajustar el motor antes de cada fecha.", gives: { motor: 6 }, base: 2200, w: 2, d: 2 },
  { id: "mesa", name: "Mesa de alineación", tier: 1, blurb: "Placas niveladas para medir convergencia, caída y alturas. Mejora la lectura de cada tanda.", gives: { chasis: 3 }, special: "setup", base: 1600, w: 2, d: 2 },
  { id: "simulador", name: "Simulador", tier: 2, blurb: "Butaca, pantallas y modelo del auto. Más tandas de prueba y pilotos que mejoran más rápido.", gives: {}, special: "sim", base: 18000, w: 2, d: 2 },
  { id: "fatiga", name: "Banco de fatiga", tier: 2, blurb: "Somete piezas a miles de ciclos antes de que lo haga la pista.", gives: { fiab: 7, motor: 2 }, base: 15000, w: 2, d: 1 },
  { id: "compuestos", name: "Sala de compuestos", tier: 2, blurb: "Moldes, mantas de carbono y una estufa para curarlas. Alerones y piezas livianas propias.", gives: { aero: 7, chasis: 3 }, base: 21000, w: 2, d: 2 },
  { id: "tunel", name: "Túnel de viento", tier: 3, blurb: "Maqueta a escala sobre cinta rodante. La aerodinámica deja de ser intuición.", gives: { aero: 8 }, base: 240000, w: 4, d: 2 },
  { id: "motores", name: "Banco de motores", tier: 3, blurb: "Celda insonorizada para desarrollar el motor y su durabilidad.", gives: { motor: 8, fiab: 3 }, base: 210000, w: 2, d: 2 },
  { id: "cfd", name: "Supercomputadora", tier: 4, blurb: "Racks de cálculo para mecánica de fluidos. Cientos de variantes por noche.", gives: { aero: 9 }, base: 2400000, w: 3, d: 1 },
  { id: "autoclave", name: "Autoclave", tier: 4, blurb: "Horno a presión para monocascos de carbono más rígidos y livianos.", gives: { chasis: 9, fiab: 2 }, base: 2100000, w: 3, d: 2 },
  { id: "potencia", name: "Celda de potencia", tier: 4, blurb: "Unidad de potencia completa funcionando en banco, con recuperación de energía.", gives: { motor: 9, fiab: 2 }, base: 2100000, w: 2, d: 2 }
];

export function equipmentCost(item: Equipment, level: number) {
  return Math.round((item.base * Math.pow(1.75, level - 1)) / 100) * 100;
}

/** Where each item sits in each building, by tier. Coordinates in tiles from the back corner. */
export const LAYOUT: Record<number, Record<string, [number, number]>> = {
  1: { banco: [0.2, 0.2], herramientas: [3, 0.2], dino: [0.2, 3.6], mesa: [4.6, 3.6] },
  2: { banco: [0.2, 0.2], herramientas: [2.6, 0.2], dino: [0.2, 2.4], mesa: [6.6, 4.6], simulador: [4, 0.2], fatiga: [6.6, 0.2], compuestos: [0.2, 4.8] },
  3: { banco: [0.2, 0.2], herramientas: [2.6, 0.2], dino: [0.2, 2.4], mesa: [8.6, 5.9], simulador: [3.8, 0.2], fatiga: [6.2, 0.2], compuestos: [0.2, 5.6], tunel: [6.8, 1.6], motores: [8.8, 3.8] },
  4: { banco: [0.2, 0.2], herramientas: [2.6, 0.2], dino: [0.2, 2.4], mesa: [8.4, 6.8], simulador: [3.8, 0.2], fatiga: [6.2, 0.2], compuestos: [0.2, 6.6], tunel: [8.6, 2.6], motores: [10.8, 5], cfd: [0.2, 4.6], autoclave: [3, 6.8], potencia: [8.6, 0.2] }
};

/** Where the car stands in each building. */
export const CAR_SPOT: Record<number, [number, number]> = { 1: [2.4, 1.8], 2: [3, 2.6], 3: [3.2, 3], 4: [4, 3.2] };

export type Track = {
  name: string; /** 0 all straights, 10 all corners */ twist: number; /** 0 smooth, 10 bumpy */ bumps: number;
  /** PitWall circuit id (Grand Prix circuits). */
  pit?: string;
  /** Kartódromos and Argentine autódromos: key in public/maps/escuderia-circuits.json or f1-circuits.json. */
  geo?: string;
};

export const TRACKS: Record<CatId, Track[]> = {
  kart: [
    { name: "Kartódromo Luis Rubén Di Palma", twist: 7, bumps: 4, geo: "kart-dipalma" },
    { name: "Kartódromo de Mar del Plata", twist: 7, bumps: 5, geo: "kart-mardelplata" },
    { name: "Kartódromo de Payahuaico", twist: 7, bumps: 6, geo: "kart-payahuaico" },
    { name: "Kartódromo El Viejo", twist: 9, bumps: 3, geo: "kart-elviejo" },
    { name: "Complejo de Velocidad de Albardón", twist: 3, bumps: 2, geo: "kart-albardon" },
    { name: "Kartódromo de 9 de Julio", twist: 6, bumps: 4, geo: "kart-9dejulio" }
  ],
  f4: [
    { name: "Autódromo de Buenos Aires", twist: 6, bumps: 6, geo: "ar-1952" },
    { name: "Termas de Río Hondo", twist: 4, bumps: 3, geo: "f4-termas" },
    { name: "Autódromo Oscar Cabalén", twist: 5, bumps: 5, geo: "f4-cabalen" },
    { name: "Autódromo de Rafaela", twist: 2, bumps: 6, geo: "f4-rafaela" },
    { name: "Autódromo de Rosario", twist: 7, bumps: 7, geo: "f4-rosario" },
    { name: "Autódromo de Concordia", twist: 6, bumps: 4, geo: "f4-concordia" },
    { name: "Autódromo de Paraná", twist: 7, bumps: 6, geo: "f4-parana" }
  ],
  f3: [
    { name: "Monza", twist: 1, bumps: 3, pit: "italia" },
    { name: "Spa-Francorchamps", twist: 4, bumps: 4, pit: "belgica" },
    { name: "Hungaroring", twist: 9, bumps: 3, pit: "hungria" },
    { name: "Silverstone", twist: 5, bumps: 5, pit: "gran-bretana" },
    { name: "Barcelona", twist: 6, bumps: 2, pit: "espana" },
    { name: "Red Bull Ring", twist: 3, bumps: 4, pit: "austria" },
    { name: "Melbourne", twist: 6, bumps: 5, pit: "australia" },
    { name: "Zandvoort", twist: 8, bumps: 5, pit: "paises-bajos" }
  ],
  f2: [
    { name: "Lusail", twist: 4, bumps: 2, pit: "qatar" },
    { name: "Spa-Francorchamps", twist: 4, bumps: 4, pit: "belgica" },
    { name: "Melbourne", twist: 6, bumps: 5, pit: "australia" },
    { name: "Mónaco", twist: 10, bumps: 9, pit: "monaco" },
    { name: "Bakú", twist: 3, bumps: 6, pit: "azerbaiyan" },
    { name: "Silverstone", twist: 5, bumps: 5, pit: "gran-bretana" },
    { name: "Hungaroring", twist: 9, bumps: 3, pit: "hungria" },
    { name: "Monza", twist: 1, bumps: 3, pit: "italia" },
    { name: "Abu Dabi", twist: 5, bumps: 1, pit: "abu-dabi" }
  ],
  f1: [
    { name: "GP de Australia", twist: 6, bumps: 5, pit: "australia" },
    { name: "GP de Japón", twist: 7, bumps: 3, pit: "japon" },
    { name: "GP de Qatar", twist: 4, bumps: 2, pit: "qatar" },
    { name: "GP de Miami", twist: 5, bumps: 6, pit: "miami" },
    { name: "GP de Mónaco", twist: 10, bumps: 9, pit: "monaco" },
    { name: "GP de Canadá", twist: 3, bumps: 7, pit: "canada" },
    { name: "GP de Gran Bretaña", twist: 5, bumps: 5, pit: "gran-bretana" },
    { name: "GP de Bélgica", twist: 4, bumps: 4, pit: "belgica" },
    { name: "GP de Hungría", twist: 9, bumps: 3, pit: "hungria" },
    { name: "GP de Italia", twist: 1, bumps: 3, pit: "italia" },
    { name: "GP de Singapur", twist: 9, bumps: 8, pit: "singapur" },
    { name: "GP de San Pablo", twist: 6, bumps: 8, pit: "brasil" }
  ]
};

/** The two setup dials. Karts have no wings, so they tune gearing and tyre pressure instead. */
export function setupAxes(cat: CatId): [{ name: string; low: string; high: string }, { name: string; low: string; high: string }] {
  if (cat === "kart") {
    return [
      { name: "Relación", low: "larga", high: "corta" },
      { name: "Presión de gomas", low: "baja", high: "alta" }
    ];
  }
  return [
    { name: "Alerones", low: "poca carga", high: "mucha carga" },
    { name: "Suspensión", low: "blanda", high: "dura" }
  ];
}

/** Chassis materials, by category. Lighter is quicker, costs more to build and breaks more. */
export const MATERIALS: Record<CatId, { name: string; tier: number }[]> = {
  kart: [{ name: "Acero", tier: 1 }, { name: "Cromo-molibdeno", tier: 1 }, { name: "Cromo-molibdeno liviano", tier: 2 }],
  f4: [{ name: "Acero tubular", tier: 2 }, { name: "Aluminio", tier: 2 }, { name: "Fibra de carbono", tier: 2 }],
  f3: [{ name: "Aluminio", tier: 2 }, { name: "Carbono y aluminio", tier: 2 }, { name: "Fibra de carbono", tier: 3 }],
  f2: [{ name: "Carbono estándar", tier: 3 }, { name: "Carbono intermedio", tier: 3 }, { name: "Carbono de alto módulo", tier: 4 }],
  f1: [{ name: "Carbono estándar", tier: 4 }, { name: "Carbono de alto módulo", tier: 4 }, { name: "Carbono ultraliviano", tier: 4 }]
};

/** Sponsors. Colours drive the livery when a sponsor buys the car's colours. */
export type SponsorTier = "local" | "regional" | "national" | "global";
export type Sponsor = { id: string; name: string; mark: string; market: string; tier: SponsorTier; colors: [string, string]; style: "safe" | "bonus" | "mixed" };

export const SPONSORS: Sponsor[] = [
  { id: "ferreteria", name: "Ferretería Don Aldo", mark: "DON ALDO", market: "Ferretería", tier: "local", colors: ["#d7261e", "#f2f2f2"], style: "safe" },
  { id: "panaderia", name: "Panadería La Curva", mark: "LA CURVA", market: "Panadería", tier: "local", colors: ["#e9b44c", "#3b2412"], style: "safe" },
  { id: "gomeria", name: "Gomería Ríos", mark: "RÍOS", market: "Neumáticos", tier: "local", colors: ["#1b1b1b", "#f6c400"], style: "mixed" },
  { id: "grafica", name: "Gráfica Pole", mark: "POLE", market: "Imprenta", tier: "local", colors: ["#2b59c3", "#ffffff"], style: "bonus" },
  { id: "carniceria", name: "Carnicería El Tano", mark: "EL TANO", market: "Alimentos", tier: "local", colors: ["#8c1c13", "#f4e9d8"], style: "safe" },
  { id: "lubricantes", name: "Lubricantes Pampa", mark: "PAMPA", market: "Lubricantes", tier: "regional", colors: ["#0b6e4f", "#f2c14e"], style: "mixed" },
  { id: "yerba", name: "Yerba Cimarrón", mark: "CIMARRÓN", market: "Bebidas", tier: "regional", colors: ["#2f6d2f", "#f0e6c8"], style: "safe" },
  { id: "volt", name: "Volt Rush", mark: "VOLT", market: "Bebida energética", tier: "regional", colors: ["#c6ff00", "#141414"], style: "bonus" },
  { id: "logistica", name: "Ruta 9 Logística", mark: "RUTA 9", market: "Transporte", tier: "regional", colors: ["#f26b1d", "#1e2a3a"], style: "mixed" },
  { id: "seguros", name: "Unión Seguros", mark: "UNIÓN", market: "Seguros", tier: "regional", colors: ["#1d3f8f", "#e6e6e6"], style: "safe" },
  { id: "nexa", name: "Nexa Systems", mark: "NEXA", market: "Software", tier: "national", colors: ["#6c2bd9", "#e8e8ff"], style: "mixed" },
  { id: "banco", name: "Banco Delta", mark: "DELTA", market: "Banca", tier: "national", colors: ["#003b5c", "#00b2a9"], style: "safe" },
  { id: "hoteles", name: "Atlas Hotels", mark: "ATLAS", market: "Hotelería", tier: "national", colors: ["#7a1f3d", "#d8b46a"], style: "mixed" },
  { id: "telco", name: "Andes Telecom", mark: "ANDES", market: "Telecomunicaciones", tier: "national", colors: ["#e4002b", "#1a1a1a"], style: "bonus" },
  { id: "quanta", name: "Quanta Cloud", mark: "QUANTA", market: "Nube y datos", tier: "global", colors: ["#0a0a23", "#38bdf8"], style: "mixed" },
  { id: "stratos", name: "Stratos Pay", mark: "STRATOS", market: "Pagos", tier: "global", colors: ["#111111", "#ff3d7f"], style: "bonus" },
  { id: "helix", name: "Helix Chronographs", mark: "HELIX", market: "Relojería", tier: "global", colors: ["#0f3d2e", "#c9a227"], style: "safe" },
  { id: "halo", name: "Halo Aviation", mark: "HALO", market: "Aviación", tier: "global", colors: ["#f5f5f5", "#0d1b2a"], style: "safe" },
  { id: "kinetic", name: "Kinetic Energy", mark: "KINETIC", market: "Energía", tier: "global", colors: ["#ffcc00", "#00205b"], style: "bonus" }
];

export const SPONSOR_TIER_FOR: Record<CatId, SponsorTier[]> = {
  kart: ["local"],
  f4: ["local", "regional"],
  f3: ["regional", "national"],
  f2: ["national", "global"],
  f1: ["national", "global"]
};

export type Spot = "principal" | "ponton" | "morro" | "aleron";
export const SPOTS: { id: Spot; name: string; share: number }[] = [
  { id: "principal", name: "Principal", share: 1 },
  { id: "ponton", name: "Pontones", share: 0.5 },
  { id: "morro", name: "Morro", share: 0.35 },
  { id: "aleron", name: "Alerón trasero", share: 0.4 }
];

export type Objective = "finish" | "points" | "top5" | "podium" | "win";
export const OBJECTIVES: Record<Objective, string> = {
  finish: "Ver la bandera a cuadros",
  points: "Sumar puntos",
  top5: "Terminar entre los cinco primeros",
  podium: "Subir al podio",
  win: "Ganar la carrera"
};

export const LIVERY_COLORS = [
  "#e10600", "#ff8000", "#ffd12e", "#2e9e4f", "#00a19c", "#1868db", "#1d2f6f", "#6c2bd9",
  "#ff87bc", "#f4f4f4", "#9aa0a6", "#2a2a2a", "#0b0b0b", "#7a1f3d", "#c9a227", "#5b3a1e"
];

export const FIRST_NAMES = [
  "Tomás", "Mateo", "Lucas", "Bruno", "Joaquín", "Thiago", "Valentino", "Felipe", "Santino", "Facundo", "Nicolás", "Ignacio",
  "Matías", "Agustín", "Lautaro", "Franco", "Benjamín", "Julián", "Emilio", "Gael", "Luca", "Marco", "Pietro", "Lorenzo",
  "Oliver", "Harry", "Noah", "Jack", "Theo", "Elias", "Jonas", "Finn", "Leon", "Hugo", "Arthur", "Louis", "Victor", "Rafael",
  "Kaito", "Ren", "Daniel", "Pedro", "Diego", "Alejandro", "Andrés", "Sofía", "Valentina", "Camila", "Martina", "Lucía", "Emma", "Mia"
];

export const LAST_NAMES = [
  "Ferraro", "Quiroga", "Benítez", "Aguirre", "Sosa", "Molina", "Rossi", "Bianchi", "Costa", "Ortiz", "Navarro", "Paz",
  "Herrera", "Domínguez", "Ibarra", "Vidal", "Castro", "Ledesma", "Romero", "Acosta", "Moretti", "Conti", "Galli",
  "Walker", "Hughes", "Fletcher", "Brandt", "Keller", "Novak", "Lindqvist", "Moreau", "Laurent", "Dubois", "Varga",
  "Silva", "Teixeira", "Almeida", "Tanaka", "Sato", "Kovač", "Jansen", "De Vries", "Okafor", "Reyes", "Montes", "Salas"
];

export const RIVAL_TEAMS: Record<CatId, string[]> = {
  kart: ["Pampa Karting", "Del Sur Competición", "Ribera Kart", "Cóndor Racing", "Lago Karting", "Vértice Kart", "Halcón Racing", "Delta Competición", "Sierra Kart", "Austral Racing", "Nova Karting", "Quinta Kart", "Ruta 3 Racing"],
  f4: ["Pampa Motorsport", "Cóndor Racing", "Austral Competición", "Vértice Motorsport", "Delta Racing", "Sierra Competición", "Andes Racing", "Halcón Motorsport", "Ribera Team"],
  f3: ["Kestrel GP", "Volta Racing", "Brennero Motorsport", "Lindqvist Racing", "Saint-Rémy Compétition", "Hartwell GP", "Corsa Nord", "Altamira Racing", "Ferrand Racing"],
  f2: ["Kestrel GP", "Volta Racing", "Brennero Motorsport", "Hartwell GP", "Oakridge Racing", "Valdemar Motorsport", "Corsa Nord", "Altamira Racing", "Ferrand Racing", "Saint-Rémy Compétition"],
  f1: []
};

export const TEAM_COLORS = ["#d64545", "#e8862a", "#d9b92b", "#3f9e5a", "#2b9c9c", "#3a6fd8", "#6a4fd1", "#c24f9a", "#8a8f98", "#b5651d", "#4e7d3a", "#9c2f2f", "#356c9c"];
