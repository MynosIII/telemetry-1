/**
 * Mercado Lento: the parts marketplace. Brands are parodies in the GTA manner: names and logos of our own
 * that make it obvious which real maker they poke fun at, without using their marks.
 */

import type { Area, CatId } from "./data";

export type Slot =
  | "chasis" | "motor" | "carburador" | "escape" | "gomas" | "frenos"
  | "caja" | "embrague" | "amortiguadores" | "alerones" | "electronica";
/** Parts are made for one class: a Formula 4 engine doesn't fit a Formula 3 car. */
export type PartKind = CatId;
export type Family = "kart" | "formula";

export const SLOT_LABEL: Record<Slot, string> = {
  chasis: "Chasis", motor: "Motor", carburador: "Carburador", escape: "Escape", gomas: "Neumáticos", frenos: "Frenos",
  caja: "Caja de cambios", embrague: "Embrague", amortiguadores: "Amortiguadores", alerones: "Alerones", electronica: "Electrónica"
};

export const SLOTS: Record<Family, Slot[]> = {
  kart: ["chasis", "motor", "carburador", "escape", "gomas", "frenos"],
  formula: ["motor", "caja", "embrague", "electronica", "frenos", "amortiguadores", "gomas", "alerones"]
};

export function familyOf(kind: PartKind): Family {
  return kind === "kart" ? "kart" : "formula";
}

/** Free photos from Wikimedia Commons, one per kind of part, with the credit their licence asks for. */
export const PHOTO_CREDITS: Record<string, { file: string; author: string; license: string; url: string }> = {
  "kart-chasis": { file: "MODIFIED GO KART FRAME.jpg", author: "Criveros0248", license: "CC BY-SA 3.0", url: "https://commons.wikimedia.org/wiki/File:MODIFIED_GO_KART_FRAME.jpg" },
  "kart-motor": { file: "Rotax FR 125 Senior Max Engine.jpg", author: "Alex France", license: "CC BY-SA 2.0", url: "https://commons.wikimedia.org/wiki/File:Rotax_FR_125_Senior_Max_Engine.jpg" },
  "kart-carburador": { file: "Carburador biz.JPG", author: "Carlitosfioravante", license: "Dominio público", url: "https://commons.wikimedia.org/wiki/File:Carburador_biz.JPG" },
  "kart-escape": { file: "Skutry vyfuk.jpg", author: "Hpridal", license: "Dominio público", url: "https://commons.wikimedia.org/wiki/File:Skutry_vyfuk.jpg" },
  "kart-gomas": { file: "Karting (13275400834).jpg", author: "photobeppus", license: "CC BY-SA 2.0", url: "https://commons.wikimedia.org/wiki/File:Karting_(13275400834).jpg" },
  "kart-frenos": { file: "Professional MotorSport World Expo 2024, Cologne (P1031223).jpg", author: "Matti Blume", license: "CC BY-SA 4.0", url: "https://commons.wikimedia.org/wiki/File:Professional_MotorSport_World_Expo_2024,_Cologne_(P1031223).jpg" },
  "formula-motor": { file: "Stock Car V8 light Brasil Chevrolet-ZF engine.jpg", author: "Morio", license: "CC BY-SA 3.0", url: "https://commons.wikimedia.org/wiki/File:Stock_Car_V8_light_Brasil_Chevrolet-ZF_engine.jpg" },
  "formula-caja": { file: "Toyota TS040 V8 Petrol Engine and Gearbox Assembly.jpg", author: "Nstpierre", license: "CC BY-SA 4.0", url: "https://commons.wikimedia.org/wiki/File:Toyota_TS040_V8_Petrol_Engine_and_Gearbox_Assembly.jpg" },
  "formula-embrague": { file: "Controle bdv 2cv.JPG", author: "Ruizo", license: "CC BY-SA 3.0", url: "https://commons.wikimedia.org/wiki/File:Controle_bdv_2cv.JPG" },
  "formula-frenos": { file: "Alcon, Professional MotorSport World Expo 2024, Cologne (P1031147).jpg", author: "Matti Blume", license: "CC BY-SA 4.0", url: "https://commons.wikimedia.org/wiki/File:Alcon,_Professional_MotorSport_World_Expo_2024,_Cologne_(P1031147).jpg" },
  "formula-amortiguadores": { file: "A.d.Tramontana Ride-Height System.jpg", author: "a.d.Tramontana", license: "CC BY-SA 3.0", url: "https://commons.wikimedia.org/wiki/File:A.d.Tramontana_Ride-Height_System.jpg" },
  "formula-gomas": { file: "Pirelli Tyre Sets at Formula 1 Exhibition, London 04.jpg", author: "Hullian111", license: "CC BY-SA 4.0", url: "https://commons.wikimedia.org/wiki/File:Pirelli_Tyre_Sets_at_Formula_1_Exhibition,_London_04.jpg" },
  "formula-alerones": { file: "Mercedes AMG F1 W09 EQ Power+ DRS Rear Wing at Formula 1 Exhibition, London.jpg", author: "Hullian111", license: "CC BY-SA 4.0", url: "https://commons.wikimedia.org/wiki/File:Mercedes_AMG_F1_W09_EQ_Power%2B_DRS_Rear_Wing_at_Formula_1_Exhibition,_London.jpg" },
  "formula-electronica": { file: "Motronic-Steuergerät.JPG", author: "Mib18", license: "CC BY-SA 3.0", url: "https://commons.wikimedia.org/wiki/File:Motronic-Steuerger%C3%A4t.JPG" }
};

export function photoKey(product: Product) {
  return `${familyOf(product.kind)}-${product.slot}`;
}

export function photoOf(product: Product) {
  return `/escuderia/parts/${familyOf(product.kind) === "kart" ? "kart" : "f"}-${product.slot}.jpg`;
}

/** How a brand's wordmark is drawn: colours, lettering and the badge around it. */
export type Logo = { bg: string; fg: string; accent: string; shape: "slant" | "oval" | "box" | "banner" | "shield"; italic?: boolean; caps?: boolean };

export type Brand = { id: string; name: string; logo: Logo; motto: string };

export const BRANDS: Brand[] = [
  { id: "luigi", name: "Luigi Kart", logo: { bg: "#0b0b0b", fg: "#ffffff", accent: "#1fa34a", shape: "slant", italic: true, caps: true }, motto: "El chasis que gana los domingos y los lunes lo vende tu vecino." },
  { id: "birrel", name: "Birrel", logo: { bg: "#c8102e", fg: "#ffffff", accent: "#f2c200", shape: "oval", italic: true }, motto: "Hecho en Italia, probado en el bar." },
  { id: "kosmico", name: "Kósmico", logo: { bg: "#0e2a6b", fg: "#ffffff", accent: "#ff7a00", shape: "box", caps: true }, motto: "Fuera de este mundo, dentro del presupuesto." },
  { id: "plaga", name: "Plaga Kart", logo: { bg: "#ffd400", fg: "#111111", accent: "#111111", shape: "shield", caps: true }, motto: "Se mete en todos lados." },
  { id: "ratax", name: "Ratax", logo: { bg: "#111111", fg: "#ffd400", accent: "#ffd400", shape: "box", caps: true }, motto: "Dos tiempos, un solo sonido: el del vecino quejándose." },
  { id: "yame", name: "YAME", logo: { bg: "#d50000", fg: "#ffffff", accent: "#ffffff", shape: "slant", caps: true, italic: true }, motto: "Arranca a la primera. A veces." },
  { id: "vaga", name: "Vaga", logo: { bg: "#ffde00", fg: "#0b0b0b", accent: "#0b0b0b", shape: "banner", caps: true }, motto: "Gomas que trabajan para que vos no tengas que hacerlo." },
  { id: "mojito", name: "Mojito", logo: { bg: "#111111", fg: "#ff5a00", accent: "#ffffff", shape: "oval", italic: true }, motto: "Agarre fresco, con hielo." },
  { id: "brembolo", name: "Brembolo", logo: { bg: "#c8102e", fg: "#ffffff", accent: "#c8102e", shape: "box", italic: true }, motto: "Para frenar el auto, no la billetera." },
  { id: "apraising", name: "AP Raising", logo: { bg: "#ffffff", fg: "#0b2a6b", accent: "#c8102e", shape: "oval", caps: true }, motto: "Frenamos tarde, cobramos temprano." },
  { id: "abartho", name: "Abartho", logo: { bg: "#c8102e", fg: "#ffffff", accent: "#ffd400", shape: "shield", caps: true }, motto: "El escorpión que pica en las rectas." },
  { id: "mecacromo", name: "Mecacromo", logo: { bg: "#0b0b0b", fg: "#d9d9d9", accent: "#00a3e0", shape: "slant", caps: true }, motto: "Motores con brillo de fábrica." },
  { id: "hondo", name: "Hondo", logo: { bg: "#ffffff", fg: "#c8102e", accent: "#c8102e", shape: "box", caps: true }, motto: "El poder de los sueños, con garantía extendida." },
  { id: "hewlong", name: "Hewlong", logo: { bg: "#0b0b0b", fg: "#ffffff", accent: "#ff5a00", shape: "banner", caps: true }, motto: "Cambios largos, como el nombre." },
  { id: "xtraque", name: "Xtraque", logo: { bg: "#1a1a1a", fg: "#ffffff", accent: "#e30613", shape: "slant", caps: true, italic: true }, motto: "Un cambio cada 30 milisegundos y un mail cada 10." },
  { id: "ohlinz", name: "Öhlinz", logo: { bg: "#ffd400", fg: "#0b3c8c", accent: "#0b3c8c", shape: "box", caps: true }, motto: "Amarillos, suecos y caros." },
  { id: "kona", name: "Kona", logo: { bg: "#e30613", fg: "#ffffff", accent: "#ffffff", shape: "oval", caps: true }, motto: "Rojos, holandeses y un poco menos caros." },
  { id: "pirello", name: "Pirello", logo: { bg: "#ffd400", fg: "#c8102e", accent: "#111111", shape: "banner", italic: true, caps: true }, motto: "La potencia no sirve de nada sin un buen calendario." },
  { id: "hancuc", name: "Hancuc", logo: { bg: "#ff6600", fg: "#ffffff", accent: "#ffffff", shape: "slant", caps: true }, motto: "Coreanas y con buena onda." },
  { id: "michelon", name: "Michelón", logo: { bg: "#0b2a6b", fg: "#ffd400", accent: "#ffffff", shape: "box", italic: true, caps: true }, motto: "Bien gorditas, como el muñeco." },
  { id: "lifante", name: "Lifante", logo: { bg: "#1d4ed8", fg: "#ffffff", accent: "#facc15", shape: "box", caps: true }, motto: "Barato, ruidoso y con olor a nuevo." },
  { id: "tiloton", name: "Tilotón", logo: { bg: "#3f3f46", fg: "#ffffff", accent: "#f97316", shape: "slant", italic: true }, motto: "Mezcla justa, precio justo." },
  { id: "dellhorto", name: "Dell'Horto", logo: { bg: "#0f172a", fg: "#e5e7eb", accent: "#dc2626", shape: "oval", italic: true }, motto: "Respira como un italiano en la playa." },
  { id: "walbrillo", name: "Walbrillo", logo: { bg: "#b91c1c", fg: "#ffffff", accent: "#ffffff", shape: "banner", caps: true }, motto: "Cada gota cuenta, sobre todo la que paga el sponsor." },
  { id: "pepe", name: "Escapes Pepe", logo: { bg: "#fef3c7", fg: "#7c2d12", accent: "#7c2d12", shape: "box" }, motto: "Taller familiar desde 1987. Soldamos lo que sea." },
  { id: "arrowz", name: "Arrowz", logo: { bg: "#111111", fg: "#ffffff", accent: "#22c55e", shape: "slant", caps: true, italic: true }, motto: "Directo al punto, como una flecha." },
  { id: "akrapito", name: "Akrapito", logo: { bg: "#111111", fg: "#e5e7eb", accent: "#9ca3af", shape: "shield", caps: true }, motto: "El escape esloveno que suena a gloria." },
  { id: "piedrapuente", name: "Piedrapuente", logo: { bg: "#111111", fg: "#ffffff", accent: "#e11d48", shape: "slant", caps: true, italic: true }, motto: "Japonesas, redondas y con nombre traducido." },
  { id: "toto", name: "Frenos Toto", logo: { bg: "#facc15", fg: "#111111", accent: "#111111", shape: "box", caps: true }, motto: "Frenan. Eso te lo garantizo yo." },
  { id: "sachito", name: "Sachito", logo: { bg: "#1e3a8a", fg: "#ffffff", accent: "#ffffff", shape: "oval", caps: true }, motto: "Alemán, prolijo y algo aburrido." },
  { id: "tilton", name: "Tiltón", logo: { bg: "#0b0b0b", fg: "#ef4444", accent: "#ef4444", shape: "banner", caps: true }, motto: "Patina menos que tu jefe." },
  { id: "bocha", name: "Bocha", logo: { bg: "#ffffff", fg: "#dc2626", accent: "#dc2626", shape: "box", caps: true }, motto: "Electrónica de toda la vida, con la luz del check engine de regalo." },
  { id: "morelli", name: "Magnético Morelli", logo: { bg: "#0b0b0b", fg: "#ffffff", accent: "#0ea5e9", shape: "slant", italic: true }, motto: "Chips con acento milanés." },
  { id: "cosvorto", name: "Cosvorto", logo: { bg: "#0b0b0b", fg: "#ffffff", accent: "#16a34a", shape: "box", caps: true }, motto: "El cerebro que ganó campeonatos antes de que nacieras." },
  { id: "halcon", name: "Halcón", logo: { bg: "#0f172a", fg: "#ffffff", accent: "#38bdf8", shape: "slant", caps: true }, motto: "Frena como un ave rapaz, cobra como una cara." },
  { id: "monroy", name: "Monroy", logo: { bg: "#facc15", fg: "#1e3a8a", accent: "#1e3a8a", shape: "banner", caps: true }, motto: "El amortiguador del taxi de tu tío, ahora en pista." },
  { id: "dallaro", name: "Dallaro", logo: { bg: "#0b0b0b", fg: "#ffffff", accent: "#e11d48", shape: "box", caps: true }, motto: "Hacemos los autos de todos, así que algo sabemos." },
  { id: "tatu", name: "Tatú", logo: { bg: "#15803d", fg: "#ffffff", accent: "#facc15", shape: "shield", caps: true }, motto: "Fibra de carbono con alma de mulita." },
  { id: "chiche", name: "Alerones Chiche", logo: { bg: "#f472b6", fg: "#111111", accent: "#111111", shape: "oval" }, motto: "Quedan lindos. Lo demás, a confirmar." },
  { id: "rulo", name: "Cajas Rulo", logo: { bg: "#78350f", fg: "#fde68a", accent: "#fde68a", shape: "box", caps: true }, motto: "Te la rearmamos en una tarde, con mate." }
];

export function brandById(id: string) {
  return BRANDS.find((brand) => brand.id === id)!;
}

export type Product = {
  id: string;
  kind: PartKind;
  slot: Slot;
  brand: string;
  name: string;
  /** Points added to areas of the car while installed and in good shape. */
  gives: Partial<Record<Area, number>>;
  /** Price in units of the class's build cost per round. */
  price: number;
  stars: number;
  sold: number;
  /** Condition it comes in, 0–100. New parts come at 100. */
  cond: number;
  used?: boolean;
  tag?: string;
};

type Tier = 0 | 1 | 2;
type SlotSpec = {
  /** Budget, mid-range and top brand. */
  brands: [string, string, string];
  /** What the top part gives. Cheaper ones give less. */
  gives: Partial<Record<Area, number>>;
  /** Top part's price, in build-cost units. */
  price: number;
  /** Product name per tier and class. */
  name: (tier: Tier, kind: PartKind) => string;
  /** A used top part is on sale too. */
  used?: boolean;
};

const CLASS_TAG: Record<CatId, string> = { kart: "", f4: "F4", f3: "F3", f2: "F2", f1: "F1" };
const ENGINE: Record<CatId, string> = { kart: "", f4: "2.0 de cuatro cilindros", f3: "3.4 V6", f2: "3.4 V6 turbo", f1: "1.6 V6 turbo híbrido" };

const SPECS: Record<Family, Partial<Record<Slot, SlotSpec>>> = {
  kart: {
    chasis: { brands: ["plaga", "kosmico", "luigi"], gives: { chasis: 2.6 }, price: 8, used: true,
      name: (t) => ["Chasis Plaga Dragón", "Chasis Kósmico Mercurio", "Chasis Luigi Kart Racer 401"][t] },
    motor: { brands: ["lifante", "yame", "ratax"], gives: { motor: 2.2 }, price: 6.5, used: true,
      name: (t) => ["Motor Lifante 125 de dos tiempos", "Motor YAME X30", "Motor Ratax Max Evo"][t] },
    carburador: { brands: ["tiloton", "dellhorto", "walbrillo"], gives: { motor: 0.8, fiab: 0.5 }, price: 2.5,
      name: (t) => ["Carburador Tilotón de membrana", "Carburador Dell'Horto VHSH 30", "Carburador Walbrillo de competición"][t] },
    escape: { brands: ["pepe", "arrowz", "akrapito"], gives: { motor: 0.9 }, price: 2.5,
      name: (t) => ["Escape Pepe soldado a mano", "Cámara de expansión Arrowz", "Escape Akrapito de titanio"][t] },
    gomas: { brands: ["piedrapuente", "mojito", "vaga"], gives: { chasis: 1.4 }, price: 2.6,
      name: (t) => ["Juego de gomas Piedrapuente YKB", "Juego de gomas Mojito D5", "Juego de gomas Vaga XH"][t] },
    frenos: { brands: ["toto", "apraising", "brembolo"], gives: { chasis: 0.7, fiab: 1.5 }, price: 2.2,
      name: (t) => ["Frenos Toto de disco", "Pinza AP Raising para karting", "Kit de frenos Brembolo"][t] }
  },
  formula: {
    motor: { brands: ["hondo", "abartho", "mecacromo"], gives: { motor: 2.6 }, price: 9, used: true,
      name: (t, k) => `${["Kit de potencia Hondo", "Preparación Abartho Scorpione", "Culata y pistones Mecacromo"][t]} para ${ENGINE[k]}` },
    caja: { brands: ["rulo", "hewlong", "xtraque"], gives: { motor: 1.2, fiab: 0.6 }, price: 6,
      name: (t, k) => `${["Caja reacondicionada Rulo", "Caja secuencial Hewlong", "Caja Xtraque de cambio rápido"][t]} ${CLASS_TAG[k]}` },
    embrague: { brands: ["sachito", "tilton", "apraising"], gives: { motor: 0.6, fiab: 0.8 }, price: 3,
      name: (t, k) => `${["Embrague Sachito de dos discos", "Embrague Tiltón de carbono", "Embrague AP Raising de tres discos"][t]} ${CLASS_TAG[k]}` },
    electronica: { brands: ["bocha", "morelli", "cosvorto"], gives: { motor: 0.9, fiab: 0.8 }, price: 4,
      name: (t, k) => `${["Centralita Bocha", "Centralita Magnético Morelli", "Electrónica Cosvorto con telemetría"][t]} ${CLASS_TAG[k]}` },
    frenos: { brands: ["halcon", "apraising", "brembolo"], gives: { chasis: 1.8, fiab: 0.6 }, price: 6,
      name: (t, k) => `${["Pinzas Halcón", "Pinzas AP Raising", "Discos de carbono Brembolo"][t]} ${CLASS_TAG[k]}` },
    amortiguadores: { brands: ["monroy", "kona", "ohlinz"], gives: { chasis: 1.8, aero: 0.5 }, price: 7, used: true,
      name: (t, k) => `${["Amortiguadores Monroy", "Amortiguadores Kona", "Amortiguadores Öhlinz TTX"][t]} ${CLASS_TAG[k]}` },
    gomas: { brands: ["hancuc", "michelon", "pirello"], gives: { chasis: 2 }, price: 4,
      name: (t, k) => `${["Gomas Hancuc Ventus", "Gomas Michelón Pilot", "Gomas Pirello P Cero"][t]} ${CLASS_TAG[k]}` },
    alerones: { brands: ["chiche", "tatu", "dallaro"], gives: { aero: 2.2 }, price: 7,
      name: (t, k) => `${["Alerones Chiche", "Paquete aerodinámico Tatú", "Alerones Dallaro de fábrica"][t]} ${CLASS_TAG[k]}` }
  }
};

const TIER_GIVES = [0.4, 0.7, 1];
const TIER_PRICE = [0.3, 0.6, 1];

/** Same numbers every time for the same product, so ratings don't jump around between visits. */
function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

function scaled(gives: Partial<Record<Area, number>>, k: number) {
  return Object.fromEntries(Object.entries(gives).map(([area, v]) => [area, Math.round(v! * k * 10) / 10])) as Partial<Record<Area, number>>;
}

function build(): Product[] {
  const out: Product[] = [];
  const kinds: PartKind[] = ["kart", "f4", "f3", "f2", "f1"];
  for (const kind of kinds) {
    const family = familyOf(kind);
    for (const slot of SLOTS[family]) {
      const spec = SPECS[family][slot]!;
      ([0, 1, 2] as Tier[]).forEach((tier) => {
        const id = `${kind}-${slot}-${tier}`;
        const r = hash(id);
        out.push({
          id, kind, slot, brand: spec.brands[tier], name: spec.name(tier, kind).trim(),
          gives: scaled(spec.gives, TIER_GIVES[tier]), price: Math.round(spec.price * TIER_PRICE[tier] * 10) / 10,
          stars: Math.round((3.9 + tier * 0.3 + r * 0.3) * 10) / 10, sold: Math.round((tier === 1 ? 2200 : 900) * (0.4 + r) * (kind === "kart" ? 2 : 1)),
          cond: 100, tag: tier === 1 && r > 0.5 ? "Más vendido" : tier === 2 && r > 0.6 ? "Envío gratis" : undefined
        });
      });
      if (spec.used) {
        const id = `${kind}-${slot}-u`;
        out.push({
          id, kind, slot, brand: spec.brands[2], name: `${spec.name(2, kind).trim()} (usado, con detalles)`,
          gives: spec.gives, price: Math.round(spec.price * 0.4 * 10) / 10, stars: 3.6, sold: Math.round(40 + hash(id) * 150),
          cond: 45, used: true
        });
      }
    }
  }
  return out;
}

export const PRODUCTS: Product[] = build();

export function productById(id: string) {
  return PRODUCTS.find((product) => product.id === id);
}
