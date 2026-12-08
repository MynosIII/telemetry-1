import type { Metadata } from "next";
import Link from "next/link";
import { GameLogo } from "@/components/GameLogo";
import { FormulaRare } from "@/components/formularare/FormulaRare";
import { formularare } from "@/lib/games";
import "./formularare.css";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  return {
    title: "FormulaRare",
    description: lang === "en"
      ? "Six daily prompts. Name the Formula 1 driver nobody else thinks of and go further round the lap."
      : "Seis consignas por día. Nombrá al piloto de Fórmula 1 que nadie más nombra y avanzá más en la vuelta."
  };
}

export default async function FormulaRarePage({ params }: Props) {
  const { lang } = await params;
  return (
    <main className="fr-page">
      <div className="embed-header">
        <div className="embed-identity">
          <GameLogo src={formularare.logo} />
          <div className="embed-title">
            <span>{lang === "en" ? "GAMES · DAILY" : "JUEGOS · DIARIO"}</span>
            <h1>{formularare.title}</h1>
          </div>
        </div>
        <div className="embed-actions">
          <Link href="/juegos">{lang === "en" ? "← GAMES" : "← JUEGOS"}</Link>
        </div>
      </div>
      <FormulaRare lang={lang === "en" ? "en" : "es"} />
    </main>
  );
}
