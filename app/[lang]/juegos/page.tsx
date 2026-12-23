import type { Metadata } from "next";
import { EscuderiaFeature } from "@/components/EscuderiaFeature";
import { GameGrid } from "@/components/GameGrid";
import { PitWallFeature } from "@/components/PitWallFeature";
import { PredestinatoFeature } from "@/components/PredestinatoFeature";
import { VolanteFeature } from "@/components/VolanteFeature";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "Juegos",
  description: "El Predestinado, PitWall, Volante, Scuderia y los quizzes de Fórmula 1 de Telemetry One."
};

export default function GamesPage() {
  return (
    <main id="top" className="inner-page games-page">
      <SiteHeader />
      <h1 className="sr-only">Juegos de Fórmula 1</h1>
      <PredestinatoFeature />
      <PitWallFeature />
      <VolanteFeature />
      <EscuderiaFeature />
      <section className="section section-dark" id="juegos" aria-labelledby="games-title">
        <div className="section-heading heading-dark">
          <div>
            <h2 id="games-title">QUIZZES</h2>
          </div>
        </div>
        <GameGrid />
      </section>
      <SiteFooter />
    </main>
  );
}
