import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GameLogo } from "@/components/GameLogo";
import { SharedRaceView } from "@/components/pitwall/SharedRaceView";
import { PIT_DRIVERS, trackById } from "@/lib/pitwall/data";
import { getSharedRace } from "@/lib/pitwall/shared-store";
import { pitwall } from "@/lib/games";
import "../../pitwall.css";

// A shared race never changes: each one renders on its first visit and stays cached.
export const revalidate = false;

export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ lang: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang: rawLang, id } = await params;
  const lang = rawLang === "en" ? "en" : "es";
  const race = await getSharedRace(id);
  if (!race) return { title: "PitWall" };
  const track = trackById(race.track);
  const driver = PIT_DRIVERS.find((d) => d.id === race.driver)!;
  const mine = race.rows.find((row) => row.id === race.driver)!;
  const where = lang === "en" ? track.en : track.es;
  const title = mine.pos
    ? lang === "en" ? `${driver.name}, P${mine.grid} → P${mine.pos} · ${where}` : `${driver.name}, de P${mine.grid} a P${mine.pos} · ${where}`
    : lang === "en" ? `${driver.name} · ${where}` : `${driver.name} · ${where}`;
  const description = lang === "en"
    ? "A PitWall race: grid, result and places gained. Run the same race and try to beat it."
    : "Una carrera de PitWall: largada, llegada y puestos ganados. Corré la misma carrera y tratá de superarla.";
  const image = `/api/pitwall/carreras/${id}/imagen${lang === "en" ? "?lang=en" : ""}`;
  return {
    title,
    description,
    alternates: { canonical: `/juegos/pitwall/carrera/${id}` },
    robots: { index: false },
    openGraph: { title, description, images: [{ url: image, width: 1200, height: 675 }] },
    twitter: { card: "summary_large_image", title, description, images: [image] }
  };
}

export default async function SharedRacePage({ params }: Props) {
  const { lang: rawLang, id } = await params;
  const lang = rawLang === "en" ? "en" : "es";
  const race = await getSharedRace(id);
  if (!race) notFound();
  return (
    <main className="pitwall-page">
      <div className="embed-header">
        <div className="embed-identity">
          <GameLogo src={pitwall.logo} />
          <div className="embed-title">
            <span>JUEGOS</span>
            <h1>{pitwall.title}</h1>
          </div>
        </div>
        <div className="embed-actions">
          <Link href="/juegos">← JUEGOS</Link>
        </div>
      </div>
      <SharedRaceView id={id} race={race} lang={lang} />
    </main>
  );
}
