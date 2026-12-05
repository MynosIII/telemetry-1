import Link from "next/link";
import { GameLogo } from "./GameLogo";
import { pitwall } from "@/lib/games";

const TOWER = [
  { pos: 3, code: "LEC", color: "#E8002D", gap: "+2.4", tyre: "M", age: 11, color2: "#ffd12e" },
  { pos: 4, code: "COL", color: "#FF87BC", gap: "+0.8", tyre: "H", age: 4, color2: "#ececec", you: true },
  { pos: 5, code: "RUS", color: "#00A19C", gap: "+0.6", tyre: "M", age: 12, color2: "#ffd12e" },
  { pos: 6, code: "SAI", color: "#1868DB", gap: "+1.9", tyre: "S", age: 2, color2: "#e8002d" }
];

const TEMPS: [string, number, string][] = [["DI", 104, "ok"], ["DD", 113, "hot"], ["TI", 101, "ok"], ["TD", 108, "warm"]];

/** Featured block for PitWall on /juegos, next to El Predestinado. */
export function PitWallFeature() {
  return (
    <section className="predestinato pitwall-feature" id="pitwall" aria-labelledby="pitwall-title">
      <div className="predestinato-copy">
        <GameLogo src={pitwall.logo} className="predestinato-logo" />
        <h2 id="pitwall-title">PITWALL</h2>
        <p className="predestinato-lede">
          Sos el ingeniero de carrera. Mirás la telemetría, leés las gomas y la nafta, y decidís por radio
          cuándo empujar, cuándo cuidar y cuándo entrar a boxes. Carreras de tres minutos.
        </p>
        <ul>
          <li><span>01</span> Casual: una carrera con la estrategia armada</li>
          <li><span>02</span> Pro: libres, clasificación y tu estrategia</li>
          <li><span>03</span> Campeonato: 5, 10 o 24 fechas</li>
        </ul>
        <Link className="button pitwall-button" href="/juegos/pitwall">ENTRAR AL MURO <span>→</span></Link>
      </div>
      <div className="predestinato-panel pitwall-panel" aria-hidden="true">
        <div className="career-header"><span>GP DE SAN PABLO · VUELTA 14/24</span><b>SAFETY CAR</b></div>
        <div className="pitwall-panel-body">
          <ol className="pitwall-mini-tower">
            {TOWER.map((row) => (
              <li key={row.code} className={row.you ? "is-you" : undefined}>
                <b>{row.pos}</b>
                <i style={{ background: row.color }} />
                <span>{row.code}</span>
                <code>{row.gap}</code>
                <em style={{ borderColor: row.color2, color: row.color2 }}>{row.tyre}</em>
                <small>{row.age}</small>
              </li>
            ))}
          </ol>
          <div className="pitwall-mini-tyres">
            {TEMPS.map(([label, temp, state]) => (
              <div key={label} className={`is-${state}`}><small>{label}</small><b>{temp}°</b></div>
            ))}
          </div>
        </div>
        <div className="career-cards pitwall-radio">
          <div><span>VOS</span><b>BOX, BOX. DUROS.</b></div>
          <div><span>PILOTO</span><b>COPIADO, ENTRO.</b></div>
          <div><span>NAFTA</span><b>+0,31 VUELTAS</b></div>
        </div>
      </div>
    </section>
  );
}
