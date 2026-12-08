import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GameLogo } from "@/components/GameLogo";
import { ShareTeam } from "@/components/escuderia/ShareTeam";
import { Career } from "@/components/escuderia/Visuals";
import { CATEGORIES } from "@/lib/escuderia/data";
import { money } from "@/lib/escuderia/engine";
import { parseSharedTeam, teamHeadline, teamTotals } from "@/lib/escuderia/shared";
import { getShare } from "@/lib/game-shares";
import { escuderia } from "@/lib/games";
import "../../../pitwall/pitwall.css";
import "../../escuderia.css";

// A shared team never changes: each one renders on its first visit and stays cached.
export const revalidate = false;

export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ lang: string; id: string }> };

const load = (id: string) => getShare("escuderia", id, parseSharedTeam).catch(() => null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const team = await load(id);
  if (!team) return { title: "Escudería" };
  const title = `${team.name} · ${teamHeadline(team)}`;
  const description = "Una escudería que arrancó en un garage de karting. Mirá hasta dónde llegó y armá la tuya.";
  const image = `/api/escuderia/equipos/${id}/imagen`;
  return {
    title,
    description,
    alternates: { canonical: `/juegos/escuderia/equipo/${id}` },
    robots: { index: false },
    openGraph: { title, description, images: [{ url: image, width: 1200, height: 675 }] },
    twitter: { card: "summary_large_image", title, description, images: [image] }
  };
}

export default async function SharedTeamPage({ params }: Props) {
  const { id } = await params;
  const team = await load(id);
  if (!team) notFound();
  const totals = teamTotals(team);
  const cat = CATEGORIES.find((c) => c.id === team.cat)!;
  const short = (catId: string) => CATEGORIES.find((c) => c.id === catId)!.short;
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
        <div className="embed-actions">
          <Link href="/juegos">← JUEGOS</Link>
        </div>
      </div>
      <div className="escuderia es-shared">
        <header className="es-bar">
          <div className="es-team">
            <i style={{ background: team.colors[0], borderColor: team.colors[1] }} />
            <div>
              <strong>{team.name}</strong>
              <span>{teamHeadline(team)}</span>
            </div>
          </div>
          <dl className="es-figures">
            <div><dt>Temporadas</dt><dd>{totals.seasons}</dd></div>
            <div><dt>Campeonatos</dt><dd>{totals.championships}</dd></div>
            <div><dt>Victorias</dt><dd>{totals.wins}</dd></div>
            {team.titles > 0 && <div><dt>Títulos de F1</dt><dd>{team.titles}</dd></div>}
            <div><dt>Categoría</dt><dd>{cat.short}</dd></div>
            <div><dt>Caja</dt><dd className={team.money < 0 ? "is-bad" : undefined}>{money(team.money)}</dd></div>
          </dl>
        </header>
        <section className="es-panel">
          <div className="pw-challenge">
            <p>
              {team.over
                ? `${team.name} no sobrevivió. ¿Llegás más lejos con la tuya?`
                : `Arrancó con un kart y un garage alquilado. ¿Llegás más rápido a la Fórmula 1?`}
            </p>
            <Link className="pw-primary" href="/juegos/escuderia">Armar mi escudería</Link>
          </div>
          {team.history.length > 0 ? (
            <>
              <h3 className="es-sub">Temporadas</h3>
              <Career history={team.history} />
              <table className="es-table es-shared-table">
                <thead><tr><th>Temporada</th><th>Categoría</th><th className="pw-num">Posición</th><th className="pw-num">Puntos</th><th className="pw-num">Victorias</th></tr></thead>
                <tbody>
                  {[...team.history].reverse().map((h) => (
                    <tr key={h.season}>
                      <td>{h.season}</td>
                      <td>{short(h.cat)}</td>
                      <td className="pw-num">{h.pos === 1 ? <b>Campeón</b> : `${h.pos}º`}</td>
                      <td className="pw-num">{h.points}</td>
                      <td className="pw-num">{h.wins}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <p className="pw-muted">Todavía corre su primera temporada.</p>
          )}
          {team.drivers.length > 0 && <p className="pw-muted">Pilotos: {team.drivers.join(" y ")}.</p>}
          <ShareTeam team={team} id={id} />
        </section>
      </div>
    </main>
  );
}
