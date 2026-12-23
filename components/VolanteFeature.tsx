import Link from "next/link";
import { GameLogo } from "./GameLogo";
import { volante } from "@/lib/games";

/** Featured block for Volante (the driving game) on /juegos, under PitWall. */
export function VolanteFeature() {
  return (
    <section className="predestinato volante-feature" id="volante" aria-labelledby="volante-title">
      <div className="predestinato-copy">
        <GameLogo src={volante.logo} className="predestinato-logo" />
        <h2 id="volante-title">VOLANTE</h2>
        <p className="predestinato-lede">
          Esta vez manejás vos. Elegís piloto y circuito del calendario 2026, largás con el semáforo y
          tenés que frenar a tiempo, aguantar el auto en las curvas y pasar a la parrilla.
        </p>
        <ul>
          <li><span>01</span> Carrera: 3, 5 o 10 vueltas contra once rivales</li>
          <li><span>02</span> Vuelta rápida: contra tu récord y su fantasma</li>
          <li><span>03</span> Teclado, botones en pantalla o inclinando el celular</li>
        </ul>
        <Link className="button volante-button" href="/juegos/volante">SUBIRSE AL AUTO <span>→</span></Link>
      </div>
      <div className="predestinato-panel volante-panel" aria-hidden="true">
        <div className="career-header"><span>GP DE JAPÓN · VUELTA 2/3</span><b>P4</b></div>
        <div className="volante-panel-body">
          <div className="volante-mini-speed"><b>287</b><small>KM/H</small><i>7</i></div>
          <div className="volante-mini-times">
            <code>1:31.482</code>
            <code className="is-good">−0.214</code>
            <small>MEJOR 1:31.696</small>
          </div>
        </div>
        <div className="career-cards volante-radio">
          <div><span>BOX</span><b>ÚLTIMA VUELTA.</b></div>
          <div><span>COL</span><b>¡ADENTRO! ¡LO PASÉ!</b></div>
          <div><span>GAP</span><b>+0,8 A NORRIS</b></div>
        </div>
      </div>
    </section>
  );
}
