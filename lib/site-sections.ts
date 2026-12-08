import { games } from "@/lib/games";

/** `en`: label on the English copy of the site (game titles stay as they are). */
export type SubLink = { href: string; label: string; en?: string };
export type SiteSection = {
  href: string;
  label: string;
  /** Path prefixes that belong to this section. */
  match: string[];
  /** Shown as a second bar only while you are inside the section. */
  links?: SubLink[];
  /** Not listed in the main menu (En vivo has its own header button). */
  hidden?: boolean;
};

export const siteSections: SiteSection[] = [
  { href: "/", label: "Inicio", match: ["/"] },
  { href: "/noticias", label: "Noticias", match: ["/noticias"] },
  { href: "/articulos", label: "Artículos", match: ["/articulos"] },
  {
    href: "/temporada",
    label: "Temporada",
    match: ["/temporada", "/calendario", "/carreras", "/circuitos", "/informe"],
    links: [
      { href: "/temporada", label: "Clasificación", en: "Standings" },
      { href: "/temporada/resumen/2026", label: "Resumen 2026", en: "2026 review" },
      { href: "/temporada/constructores", label: "Constructores", en: "Constructors" },
      { href: "/temporada/duelos", label: "Duelos", en: "Head to head" },
      { href: "/temporada/ritmo", label: "Ritmo", en: "Pace" },
      { href: "/temporada/consistencia", label: "Consistencia", en: "Consistency" },
      { href: "/temporada/boxes", label: "Boxes", en: "Pit stops" },
      { href: "/temporada/desarrollo", label: "Evoluciones", en: "Upgrades" },
      { href: "/temporada/motores", label: "Motores", en: "Engines" },
      { href: "/temporada/adn", label: "ADN de pistas", en: "Track DNA" },
      { href: "/temporada#modelo-2026", label: "Pronóstico", en: "Forecast" },
      { href: "/temporada#resultados", label: "Resultados", en: "Results" },
      { href: "/informe", label: "Última carrera", en: "Latest race" },
      { href: "/calendario", label: "Calendario", en: "Calendar" }
    ]
  },
  {
    href: "/ranking",
    label: "Ranking",
    match: ["/ranking"],
    links: [
      { href: "/ranking", label: "Modelo v7.6", en: "Model v7.6" },
      { href: "/ranking/fan-index", label: "Fan Index" },
      { href: "/ranking/encuesta", label: "Encuesta", en: "Poll" }
    ]
  },
  {
    href: "/historia",
    label: "Estadísticas",
    match: ["/historia", "/pilotos"],
    links: [
      { href: "/historia?categoria=seasons#archivo", label: "Temporadas", en: "Seasons" },
      { href: "/historia?categoria=grands-prix#archivo", label: "Grandes Premios", en: "Grands Prix" },
      { href: "/historia?categoria=drivers#archivo", label: "Pilotos", en: "Drivers" },
      { href: "/historia?categoria=constructors#archivo", label: "Constructores", en: "Constructors" },
      { href: "/historia?categoria=engines#archivo", label: "Motores", en: "Engines" },
      { href: "/historia?categoria=tyres#archivo", label: "Neumáticos", en: "Tyres" },
      { href: "/historia?categoria=nations#archivo", label: "Naciones", en: "Nations" },
      { href: "/historia?categoria=circuits#archivo", label: "Circuitos", en: "Circuits" },
      { href: "/historia/autos", label: "Autos", en: "Cars" },
      { href: "/historia/records", label: "Récords", en: "Records" },
      { href: "/historia/comparar", label: "Comparar", en: "Compare" }
    ]
  },
  {
    href: "/juegos",
    label: "Juegos",
    match: ["/juegos"],
    links: [
      { href: "/juegos/predestinato", label: "El Predestinado" },
      ...games.map((game) => ({ href: `/juegos/${game.slug}`, label: game.title }))
    ]
  },
  {
    href: "/en-vivo",
    label: "En vivo",
    match: ["/en-vivo"],
    hidden: true,
    links: [
      { href: "/en-vivo", label: "En directo", en: "Live" },
      { href: "/en-vivo/clima", label: "Clima", en: "Weather" },
      { href: "/en-vivo/repeticion", label: "Repetición", en: "Replay" },
      { href: "/en-vivo/telemetria", label: "Telemetría", en: "Telemetry" }
    ]
  }
];

const startsWith = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

export function sectionFor(pathname: string) {
  return siteSections.find((section) => section.match.some((prefix) => startsWith(pathname, prefix)));
}

/** Estadísticas sub-links map to archive categories, which also show up as path segments (/historia/constructors/ferrari). */
const categoryForPath: Record<string, string> = { "/pilotos": "drivers", "/historia/neumaticos": "tyres", "/historia/carreras": "seasons" };

/** Pages reached from a sub-link that live outside its path: a race or circuit of this season is opened from the calendar. */
const subLinkForPath: Record<string, string> = { "/carreras": "/calendario", "/circuitos": "/calendario" };

export function activeSubLink(section: SiteSection, pathname: string, categoria: string | null, hash: string) {
  const links = section.links ?? [];
  const exact = links.find((link) => link.href === `${pathname}${hash}`);
  if (exact) return exact.href;
  const alias = Object.entries(subLinkForPath).find(([prefix]) => startsWith(pathname, prefix))?.[1];
  if (alias && links.some((link) => link.href === alias)) return alias;
  const category = categoria
    ?? (pathname === "/historia" ? "drivers" : undefined)
    ?? Object.entries(categoryForPath).find(([prefix]) => startsWith(pathname, prefix))?.[1]
    ?? pathname.match(/^\/historia\/([a-z-]+)\//)?.[1];
  if (category) {
    const byCategory = links.find((link) => link.href.includes(`categoria=${category}#`));
    if (byCategory) return byCategory.href;
  }
  // Longest matching path wins (/historia/autos/x → Autos).
  return links
    .filter((link) => !link.href.includes("?") && !link.href.includes("#") && startsWith(pathname, link.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}
