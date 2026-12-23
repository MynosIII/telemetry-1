import type { Metadata } from "next";
import { GameNav } from "@/components/GameNav";
import { GameLogo } from "@/components/GameLogo";
import { Volante } from "@/components/volante/Volante";
import { volante } from "@/lib/games";
import "../pitwall/pitwall.css";
import "./volante.css";

export const metadata: Metadata = {
  title: "Volante",
  description: "Manejá un Fórmula 1 en los circuitos de 2026: carreras contra la parrilla o vueltas rápidas contra tu fantasma. Se juega con teclado o en el celular."
};

export default function VolantePage() {
  return (
    <main className="pitwall-page volante-page">
      <div className="embed-header">
        <div className="embed-identity">
          <GameLogo src={volante.logo} />
          <div className="embed-title">
            <span>JUEGOS</span>
            <h1>{volante.title}</h1>
          </div>
        </div>
        <GameNav />
      </div>
      <Volante />
    </main>
  );
}
