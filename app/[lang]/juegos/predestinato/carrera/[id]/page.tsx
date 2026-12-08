import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GameLogo } from "@/components/GameLogo";
import { ShareButtons } from "@/components/games/ShareButtons";
import { getShare } from "@/lib/game-shares";
import { predestinato } from "@/lib/games";
import { careerHeadline, parseSharedCareer } from "@/lib/predestinato/shared";
import "../../../pitwall/pitwall.css";
import "../predestinado.css";

// A shared career never changes: each one renders on its first visit and stays cached.
export const revalidate = false;

export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ lang: string; id: string }> };

const load = (id: string) => getShare("predestinado", id, parseSharedCareer).catch(() => null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang: rawLang, id } = await params;
  const lang = rawLang === "en" ? "en" : "es";
  const career = await load(id);
  if (!career) return { title: predestinato.title };
  const title = `${career.name} · ${careerHeadline(career, lang)}`;
  const description = lang === "en"
    ? `${career.totals.titles} titles and ${career.totals.wins} wins in El Predestinado. Build your own career from karting.`
    : `${career.totals.titles} títulos y ${career.totals.wins} victorias en El Predestinado. Armá tu propia carrera desde el karting.`;
  const image = `/api/predestinado/carreras/${id}/imagen${lang === "en" ? "?lang=en" : ""}`;
  return {
    title,
    description,
    alternates: { canonical: `/juegos/predestinato/carrera/${id}` },
    robots: { index: false },
    openGraph: { title, description, images: [{ url: image, width: 1200, height: 675 }] },
    twitter: { card: "summary_large_image", title, description, images: [image] }
  };
}

export default async function SharedCareerPage({ params }: Props) {
  const { lang: rawLang, id } = await params;
  const lang = rawLang === "en" ? "en" : "es";
  const t = (es: string, en: string) => (lang === "en" ? en : es);
  const career = await load(id);
  if (!career) notFound();
  const ident = [career.code, career.number ? `#${career.number}` : "", career.country].filter(Boolean).join(" · ");
  const figures: [string, number][] = [
    [t("Temporadas", "Seasons"), career.totals.seasons],
    [t("Carreras", "Races"), career.totals.races],
    [t("Victorias", "Wins"), career.totals.wins],
    [t("Podios", "Podiums"), career.totals.podiums],
    [t("Títulos", "Titles"), career.totals.titles]
  ];
  const text = lang === "en"
    ? `${career.name} in El Predestinado: ${career.totals.titles} titles, ${career.totals.wins} wins.`
    : `${career.name} en El Predestinado: ${career.totals.titles} títulos, ${career.totals.wins} victorias.`;
  return (
    <main className="pitwall-page">
      <div className="embed-header">
        <div className="embed-identity">
          <GameLogo src={predestinato.logo} />
          <div className="embed-title">
            <span>{t("JUEGOS · MODO CARRERA", "GAMES · CAREER MODE")}</span>
            <h1>{predestinato.title}</h1>
          </div>
        </div>
        <div className="embed-actions">
          <Link href="/juegos">← {t("JUEGOS", "GAMES")}</Link>
        </div>
      </div>
      <div className="pd-shared">
        <header className="pd-head">
          <h2>{career.name}</h2>
          <p>{[ident, careerHeadline(career, lang), `${t("media", "rating")} ${career.rating}`].filter(Boolean).join(" · ")}</p>
        </header>
        <dl className="pd-figures">
          {figures.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        <div className="pw-challenge">
          <p>{t("Arrancó a los 8 años en un kart. ¿Llegás más lejos?", "Started in a kart at 8. Can you go further?")}</p>
          <Link className="pw-primary" href="/juegos/predestinato">{t("Empezar mi carrera", "Start my career")}</Link>
        </div>
        {career.history.length > 0 ? (
          <div className="pd-table-wrap">
            <table className="pd-table">
              <thead>
                <tr>
                  <th>{t("Año", "Year")}</th><th className="pd-hide-sm">{t("Edad", "Age")}</th><th>{t("Equipo", "Team")}</th><th className="pd-hide-sm">{t("Campeonato", "Championship")}</th>
                  <th className="pw-num">Pos.</th><th className="pw-num">{t("Vic.", "Wins")}</th><th className="pw-num pd-hide-sm">{t("Podios", "Podiums")}</th><th className="pw-num pd-hide-sm">{t("Puntos", "Points")}</th>
                </tr>
              </thead>
              <tbody>
                {[...career.history].reverse().map((s) => (
                  <tr key={s.year} className={s.titles ? "is-title" : undefined}>
                    <td>{s.year}</td>
                    <td className="pd-hide-sm">{s.age}</td>
                    <td><b>{s.team}</b></td>
                    <td className="pd-hide-sm">{s.championship}</td>
                    <td className="pw-num">{s.titles ? t("Campeón", "Champion") : `P${s.pos}`}</td>
                    <td className="pw-num">{s.wins}</td>
                    <td className="pw-num pd-hide-sm">{s.podiums}</td>
                    <td className="pw-num pd-hide-sm">{s.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="pd-muted">{t("Todavía corre su primera temporada.", "Still in the first season.")}</p>
        )}
        <ShareButtons
          id={id}
          endpoint="/api/predestinado/carreras"
          pageBase="/juegos/predestinato/carrera"
          imageQuery={lang === "en" ? "lang=en" : ""}
          fallback="/juegos/predestinato"
          text={text}
          label={t("Compartir esta carrera", "Share this career")}
          file="predestinado"
          lang={lang}
        />
      </div>
    </main>
  );
}
