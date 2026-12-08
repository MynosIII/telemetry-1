import Link from "next/link";
import { GameLogo } from "./GameLogo";
import { escuderia } from "@/lib/games";

/** A sample climb: class of each season (1 kart … 5 F1) and where the team finished. */
const LADDER: [string, number, number][] = [
  ["KART", 1, 4], ["KART", 1, 1], ["F4", 2, 6], ["F4", 2, 2], ["F3", 3, 5], ["F3", 3, 1], ["F2", 4, 3], ["F2", 4, 1], ["F1", 5, 8], ["F1", 5, 4]
];

/** Featured block for Scuderia (the team game) on /juegos and the home, under PitWall. */
export function EscuderiaFeature() {
  return (
    <section className="predestinato escuderia-feature" id="escuderia" aria-labelledby="escuderia-title">
      <div className="predestinato-copy">
        <GameLogo src={escuderia.logo} className="predestinato-logo" />
        <h2 id="escuderia-title">SCUDERIA</h2>
        <p className="predestinato-lede">
          Arrancás con un kart, un garage alquilado y poca plata. Contratás pilotos e ingenieros, negociás
          con sponsors, mejorás el taller y diseñás el motor, fecha por fecha, hasta llegar a la Fórmula 1.
        </p>
        <ul>
          <li><span>01</span> Karting, F4, F3, F2 y F1</li>
          <li><span>02</span> Taller, motor, árbol de desarrollo y academia</li>
          <li><span>03</span> Carreras que corrés desde el muro</li>
        </ul>
        <Link className="button escuderia-button" href="/juegos/escuderia">ABRIR EL GARAGE <span>→</span></Link>
      </div>
      <div className="predestinato-panel escuderia-panel" aria-hidden="true">
        <div className="career-header"><span>TEMPORADAS 1 A 10</span><b>F1</b></div>
        <ol className="escuderia-mini-ladder">
          {LADDER.map(([cat, level, pos], i) => (
            <li key={i}>
              <i className={`is-${cat.toLowerCase()}${pos === 1 ? " is-champ" : ""}`} style={{ height: `${level * 20}%` }}><b>{pos}º</b></i>
              <span>{i === 0 || LADDER[i - 1][0] !== cat ? cat : ""}</span>
            </li>
          ))}
        </ol>
        <div className="career-cards escuderia-cards">
          <div><span>CAJA</span><b>$ 4,2 M</b></div>
          <div><span>SEDE</span><b>FÁBRICA</b></div>
          <div><span>SPONSORS</span><b>3 FIRMADOS</b></div>
        </div>
      </div>
    </section>
  );
}
