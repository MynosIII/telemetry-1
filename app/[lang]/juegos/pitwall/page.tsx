import type { Metadata } from "next";
import Link from "next/link";
import { GameLogo } from "@/components/GameLogo";
import { PitWall } from "@/components/pitwall/PitWall";
import { SiteHeader } from "@/components/SiteHeader";
import { pitwall } from "@/lib/games";
import "./pitwall.css";

export const metadata: Metadata = {
  title: "PitWall",
  description: "Sé el ingeniero de carrera: órdenes al piloto, telemetría, neumáticos, nafta y estrategia en carreras de 15 o 25 vueltas, o a distancia real."
};

export default function PitWallPage() {
  return (
    <main className="pitwall-page">
      <SiteHeader />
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
      <PitWall />
    </main>
  );
}
