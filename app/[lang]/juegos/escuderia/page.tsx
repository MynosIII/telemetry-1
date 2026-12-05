import type { Metadata } from "next";
import Link from "next/link";
import { GameLogo } from "@/components/GameLogo";
import { Escuderia } from "@/components/escuderia/Escuderia";
import { SiteHeader } from "@/components/SiteHeader";
import { escuderia } from "@/lib/games";
import "./escuderia.css";

export const metadata: Metadata = {
  title: "Escudería",
  description: "Llevá un equipo del karting a la Fórmula 1: taller, ingenieros, pilotos, sponsors y plata, fecha por fecha."
};

export default function EscuderiaPage() {
  return (
    <main className="escuderia-page">
      <SiteHeader />
      <div className="embed-header">
        <div className="embed-identity">
          <GameLogo src={escuderia.logo} />
          <div className="embed-title">
            <span>JUEGOS</span>
            <h1>{escuderia.title}</h1>
          </div>
        </div>
        <div className="embed-actions">
          <Link href="/juegos">← JUEGOS</Link>
        </div>
      </div>
      <Escuderia />
    </main>
  );
}
