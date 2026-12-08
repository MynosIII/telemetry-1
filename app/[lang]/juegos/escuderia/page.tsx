import type { Metadata } from "next";
import { GameNav } from "@/components/GameNav";
import { GameLogo } from "@/components/GameLogo";
import { Escuderia } from "@/components/escuderia/Escuderia";
import { escuderia } from "@/lib/games";
import "../pitwall/pitwall.css";
import "./escuderia.css";

export const metadata: Metadata = {
  title: "Scuderia",
  description: "Llevá un equipo del karting a la Fórmula 1: taller, ingenieros, pilotos, sponsors y plata, fecha por fecha."
};

export default function EscuderiaPage() {
  return (
    <main className="escuderia-page">
      <div className="embed-header">
        <div className="embed-identity">
          <GameLogo src={escuderia.logo} />
          <div className="embed-title">
            <span>JUEGOS</span>
            <h1>{escuderia.title}</h1>
          </div>
        </div>
        <GameNav />
      </div>
      <Escuderia />
    </main>
  );
}
