/**
 * Mercado Lento: the parts marketplace. Brands are parodies in the GTA manner: names and logos of our own
 * that make it obvious which real maker they poke fun at, without using their marks.
 */

import type { Area } from "./data";

export type Slot = "chasis" | "motor" | "gomas" | "caja" | "frenos" | "amortiguadores";
export type PartKind = "kart" | "formula";

export const SLOT_LABEL: Record<Slot, string> = {
  chasis: "Chasis", motor: "Motor", gomas: "Neumáticos", caja: "Caja de cambios", frenos: "Frenos", amortiguadores: "Amortiguadores"
};

export const SLOTS: Record<PartKind, Slot[]> = {
  kart: ["chasis", "motor", "gomas", "frenos"],
  formula: ["motor", "caja", "frenos", "amortiguadores", "gomas"]
};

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
  { id: "michelon", name: "Michelón", logo: { bg: "#0b2a6b", fg: "#ffd400", accent: "#ffffff", shape: "box", italic: true, caps: true }, motto: "Bien gorditas, como el muñeco." }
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
  /** Points added to areas of the car while installed. */
  gives: Partial<Record<Area, number>>;
  /** Price in units of the class's build cost per round. */
  price: number;
  stars: number;
  sold: number;
  used?: boolean;
  tag?: string;
};

export const PRODUCTS: Product[] = [
  // Karting
  { id: "k-ch-plaga", kind: "kart", slot: "chasis", brand: "plaga", name: "Chasis Plaga Dragón", gives: { chasis: 1 }, price: 1.5, stars: 4.1, sold: 812 },
  { id: "k-ch-kosmico", kind: "kart", slot: "chasis", brand: "kosmico", name: "Chasis Kósmico Mercurio", gives: { chasis: 2 }, price: 4, stars: 4.5, sold: 1290 },
  { id: "k-ch-luigi", kind: "kart", slot: "chasis", brand: "luigi", name: "Chasis Luigi Kart Racer 401", gives: { chasis: 3.5 }, price: 8, stars: 4.8, sold: 3405, tag: "Más vendido" },
  { id: "k-ch-luigi-u", kind: "kart", slot: "chasis", brand: "luigi", name: "Chasis Luigi Kart Racer 401 (usado, con detalles)", gives: { chasis: 3.5, fiab: -3 }, price: 3.6, stars: 3.7, sold: 96, used: true },
  { id: "k-ch-birrel", kind: "kart", slot: "chasis", brand: "birrel", name: "Chasis Birrel RY30", gives: { chasis: 3, fiab: 1.5 }, price: 7.5, stars: 4.7, sold: 1520 },
  { id: "k-mo-yame", kind: "kart", slot: "motor", brand: "yame", name: "Motor YAME X30", gives: { motor: 2.5, fiab: -1 }, price: 5, stars: 4.4, sold: 2210 },
  { id: "k-mo-ratax", kind: "kart", slot: "motor", brand: "ratax", name: "Motor Ratax Max Evo", gives: { motor: 2, fiab: 2 }, price: 6, stars: 4.6, sold: 2875, tag: "Envío gratis" },
  { id: "k-mo-ratax-u", kind: "kart", slot: "motor", brand: "ratax", name: "Motor Ratax Max (usado, sin papeles)", gives: { motor: 2, fiab: -2 }, price: 2.4, stars: 3.5, sold: 140, used: true },
  { id: "k-go-mojito", kind: "kart", slot: "gomas", brand: "mojito", name: "Juego de gomas Mojito D5", gives: { chasis: 1 }, price: 1.2, stars: 4.3, sold: 5120 },
  { id: "k-go-vaga", kind: "kart", slot: "gomas", brand: "vaga", name: "Juego de gomas Vaga XH", gives: { chasis: 1.8 }, price: 2.6, stars: 4.6, sold: 3980, tag: "Más vendido" },
  { id: "k-fr-brembolo", kind: "kart", slot: "frenos", brand: "brembolo", name: "Kit de frenos Brembolo", gives: { chasis: 0.8, fiab: 2 }, price: 2.2, stars: 4.7, sold: 1660 },

  // Fórmulas
  { id: "f-mo-hondo", kind: "formula", slot: "motor", brand: "hondo", name: "Kit de potencia Hondo", gives: { motor: 1.2, fiab: 2 }, price: 3, stars: 4.5, sold: 640 },
  { id: "f-mo-abartho", kind: "formula", slot: "motor", brand: "abartho", name: "Preparación Abartho Scorpione", gives: { motor: 2.5, fiab: -1 }, price: 6, stars: 4.4, sold: 410 },
  { id: "f-mo-mecacromo", kind: "formula", slot: "motor", brand: "mecacromo", name: "Culata y pistones Mecacromo", gives: { motor: 3.5 }, price: 10, stars: 4.8, sold: 230, tag: "Envío gratis" },
  { id: "f-ca-hewlong", kind: "formula", slot: "caja", brand: "hewlong", name: "Caja secuencial Hewlong", gives: { motor: 1, fiab: 1.5 }, price: 4, stars: 4.6, sold: 380 },
  { id: "f-ca-xtraque", kind: "formula", slot: "caja", brand: "xtraque", name: "Caja Xtraque con cambio rápido", gives: { motor: 2, fiab: 0.5 }, price: 7, stars: 4.7, sold: 205 },
  { id: "f-fr-apraising", kind: "formula", slot: "frenos", brand: "apraising", name: "Pinzas AP Raising", gives: { chasis: 1, fiab: 1 }, price: 3, stars: 4.5, sold: 520 },
  { id: "f-fr-brembolo", kind: "formula", slot: "frenos", brand: "brembolo", name: "Discos de carbono Brembolo", gives: { chasis: 2, fiab: 1 }, price: 6.5, stars: 4.9, sold: 610, tag: "Más vendido" },
  { id: "f-am-kona", kind: "formula", slot: "amortiguadores", brand: "kona", name: "Amortiguadores Kona", gives: { chasis: 1.2, aero: 0.5 }, price: 3.5, stars: 4.4, sold: 330 },
  { id: "f-am-ohlinz", kind: "formula", slot: "amortiguadores", brand: "ohlinz", name: "Amortiguadores Öhlinz TTX", gives: { chasis: 2, aero: 1 }, price: 7.5, stars: 4.8, sold: 290 },
  { id: "f-am-ohlinz-u", kind: "formula", slot: "amortiguadores", brand: "ohlinz", name: "Amortiguadores Öhlinz TTX (usados, pierden un poco)", gives: { chasis: 2, aero: 1, fiab: -2.5 }, price: 3.2, stars: 3.6, sold: 44, used: true },
  { id: "f-go-hancuc", kind: "formula", slot: "gomas", brand: "hancuc", name: "Gomas Hancuc Ventus", gives: { chasis: 0.8 }, price: 1.5, stars: 4.3, sold: 980 },
  { id: "f-go-michelon", kind: "formula", slot: "gomas", brand: "michelon", name: "Gomas Michelón Pilot", gives: { chasis: 1.4 }, price: 2.8, stars: 4.6, sold: 760 },
  { id: "f-go-pirello", kind: "formula", slot: "gomas", brand: "pirello", name: "Gomas Pirello P Cero", gives: { chasis: 2 }, price: 4.2, stars: 4.5, sold: 1490, tag: "Más vendido" }
];

export function productById(id: string) {
  return PRODUCTS.find((product) => product.id === id);
}
