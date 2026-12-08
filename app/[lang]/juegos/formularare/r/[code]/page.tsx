import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GameLogo } from "@/components/GameLogo";
import { dailyPrompts, dayNumber, LAP, MAX_POINTS, parseShareCode, tierFor, todayKey } from "@/lib/formularare/game";
import { squares } from "@/lib/formularare/share";
import { rareData } from "@/lib/formularare/store";
import { formularare } from "@/lib/games";
import "../../formularare.css";

// A shared result never changes: each one renders on its first visit and stays cached.
export const revalidate = false;

export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ lang: string; code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, code } = await params;
  const result = parseShareCode(code);
  if (!result) return { title: "FormulaRare" };
  const en = lang === "en";
  const place = result.position ? (en ? ` · P${result.position} of ${result.players}` : ` · P${result.position} de ${result.players}`) : "";
  const title = `FormulaRare Nº ${dayNumber(result.day)} · ${result.total}/${LAP}${place}`;
  const description = en
    ? "Six prompts, one Formula 1 driver each: the rarer the answer, the further round the lap. Can you go further?"
    : "Seis consignas, un piloto de Fórmula 1 para cada una: cuanto más raro, más lejos en la vuelta. ¿Llegás más lejos?";
  const image = `/api/formularare/imagen?c=${encodeURIComponent(code)}${en ? "&lang=en" : ""}`;
  return {
    title,
    description,
    alternates: { canonical: `/juegos/formularare/r/${code}` },
    robots: { index: false },
    openGraph: { title, description, images: [{ url: image, width: 1200, height: 675 }] },
    twitter: { card: "summary_large_image", title, description, images: [image] }
  };
}

export default async function SharedResultPage({ params }: Props) {
  const { lang, code } = await params;
  const result = parseShareCode(code);
  if (!result) notFound();
  const en = lang === "en";
  const prompts = dailyPrompts(await rareData(), result.day);
  const isToday = result.day === todayKey();
  return (
    <main className="fr-page">
      <div className="embed-header">
        <div className="embed-identity">
          <GameLogo src={formularare.logo} />
          <div className="embed-title">
            <span>{en ? "GAMES · DAILY" : "JUEGOS · DIARIO"}</span>
            <h1>{formularare.title}</h1>
          </div>
        </div>
        <div className="embed-actions">
          <Link href="/juegos">{en ? "← GAMES" : "← JUEGOS"}</Link>
        </div>
      </div>
      <div className="fr">
        <header className="fr-head">
          <div>
            <h2>FormulaRare <span>Nº {dayNumber(result.day)}</span></h2>
            <p className="fr-muted">{squares(result.points)}</p>
          </div>
          <div className="fr-score">
            <b>{result.total}</b><span>/ {LAP}</span>
            {result.position ? <small>{en ? `P${result.position} of ${result.players}` : `P${result.position} de ${result.players}`}</small> : null}
          </div>
        </header>
        <ol className="fr-list is-shared">
          {prompts.map((prompt, i) => (
            <li key={prompt.key} style={{ "--tier": tierFor(result.points[i])?.color ?? "#444" } as React.CSSProperties}>
              <span className="fr-list-prompt">{en ? prompt.en : prompt.es}</span>
              {(() => { const tier = tierFor(result.points[i]); return tier
                ? <span className="fr-tier">{en ? tier.en : tier.es}</span>
                : <span className="fr-tier is-none">{en ? "Skipped" : "Pasó"}</span>; })()}
              <span className="fr-bar" aria-hidden="true"><i style={{ width: `${(result.points[i] / MAX_POINTS) * 100}%` }} /></span>
              <code>+{result.points[i]}</code>
            </li>
          ))}
        </ol>
        <p className="fr-rules">
          {en
            ? "Each day, six prompts. Name a Formula 1 driver who fits each one: the fewer other players name them, the further you go."
            : "Cada día, seis consignas. Nombrá un piloto de Fórmula 1 para cada una: cuanto menos lo nombre el resto, más avanzás."}
        </p>
        <Link className="fr-primary" href="/juegos/formularare">
          {isToday ? (en ? "Play today's" : "Jugar la de hoy") : (en ? "Play today's prompts" : "Jugar las consignas de hoy")}
        </Link>
      </div>
    </main>
  );
}
