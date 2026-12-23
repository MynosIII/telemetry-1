export type Game = {
  slug: string;
  number: string;
  label: string;
  title: string;
  copy: string;
  meta: string;
  accent: "red" | "yellow" | "blue" | "green";
  logo: string;
  source: string;
  /** Built into this site instead of embedded from another app. */
  internal?: boolean;
};

/** The games. El Predestinado, PitWall, Volante and Scuderia have their own featured blocks; the grid lists the quizzes. */
export const games: Game[] = [
  {
    slug: "pitwall",
    number: "00",
    label: "ESTRATEGIA",
    title: "PitWall",
    copy: "Sé el ingeniero: órdenes por radio, telemetría, gomas, nafta y boxes en carreras de tres minutos.",
    meta: "CASUAL · PRO · CAMPEONATO",
    accent: "red",
    logo: "/games/logos/pitwall.svg",
    source: "",
    internal: true
  },
  {
    slug: "volante",
    number: "00",
    label: "MANEJO",
    title: "Volante",
    copy: "Manejá vos: carreras cortas contra la parrilla o vueltas rápidas contra tu fantasma, con teclado o en el celular.",
    meta: "CARRERA · VUELTA RÁPIDA · CELULAR",
    accent: "red",
    logo: "/games/logos/volante.svg",
    source: "",
    internal: true
  },
  {
    slug: "escuderia",
    number: "01",
    label: "GESTIÓN",
    title: "Scuderia",
    copy: "Del garage de karting a la Fórmula 1: taller, ingenieros, pilotos y sponsors, fecha por fecha.",
    meta: "POR TURNOS · TALLER · SPONSORS",
    accent: "green",
    logo: "/games/logos/escuderia.svg",
    source: "",
    internal: true
  },
  {
    slug: "formularare",
    number: "02",
    label: "DIARIO",
    title: "FormulaRare",
    copy: "Seis consignas por día. Nombrá al piloto que nadie más nombra y avanzá más en la vuelta.",
    meta: "UNA VEZ POR DÍA · COMPARTIR",
    accent: "yellow",
    logo: "/games/logos/formularare.svg",
    source: "",
    internal: true
  },
  {
    slug: "piloto",
    number: "03",
    label: "IDENTIDAD",
    title: "¿Quién es el piloto?",
    copy: "Descubrí al piloto con pistas de su carrera y estadísticas.",
    meta: "HISTORIA F1 · PISTAS POR INTENTO",
    accent: "red",
    logo: "/games/logos/piloto.svg",
    source: "https://f1-telemetry-games.vercel.app/f1-driver-guess/"
  },
  {
    slug: "circuito",
    number: "04",
    label: "GEOMETRÍA",
    title: "Adiviná el circuito",
    copy: "Reconocé trazados de todas las épocas por su silueta y sus curvas.",
    meta: "SILUETAS · TRES MODOS",
    accent: "yellow",
    logo: "/games/logos/circuito.svg",
    source: "https://f1-telemetry-games.vercel.app/f1-circuit-guesser/"
  },
  {
    slug: "higher-lower",
    number: "05",
    label: "ESTADÍSTICAS",
    title: "Higher or Lower",
    copy: "Elegí qué piloto tiene más victorias. Una racha, cero margen de error.",
    meta: "DUELO · RÉCORD PERSONAL",
    accent: "blue",
    logo: "/games/logos/higher-lower.svg",
    source: "https://f1-telemetry-games.vercel.app/f1_higher_lower/"
  },
  {
    slug: "bingo",
    number: "06",
    label: "DESAFÍO",
    title: "F1 Bingo",
    copy: "Completá la grilla con pilotos que cumplan cada condición histórica.",
    meta: "LÓGICA · ARCHIVO COMPLETO",
    accent: "green",
    logo: "/games/logos/bingo.svg",
    source: "https://f1-telemetry-games.vercel.app/f1-bingo/"
  }
];

export const pitwall = games.find((game) => game.slug === "pitwall")!;
export const volante = games.find((game) => game.slug === "volante")!;
export const escuderia = games.find((game) => game.slug === "escuderia")!;
export const formularare = games.find((game) => game.slug === "formularare")!;

export const predestinato = {
  slug: "predestinato",
  title: "El Predestinado",
  logo: "/games/logos/predestinato.svg",
  source: "https://predestinato.vercel.app/"
};
