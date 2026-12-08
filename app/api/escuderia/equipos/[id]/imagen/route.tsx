import { ImageResponse } from "next/og";
import { BrandMark } from "@/components/BrandMark";
import { CATEGORIES } from "@/lib/escuderia/data";
import { CAT_LEVEL, parseSharedTeam, teamHeadline, teamTotals } from "@/lib/escuderia/shared";
import { getShare } from "@/lib/game-shares";
import { SITE_URL } from "@/lib/site";

export const runtime = "nodejs";

const MUTED = "#8f8f93";
const TEXT = "#ececec";
const GOLD = "#ffd12e";
const SHADE: Record<string, string> = { kart: "#2c2c2e", f4: "#3c3c3f", f3: "#58585c", f2: "#86868b", f1: "#e10600" };

/**
 * A shared team as a picture: livery, name, totals and the climb season by season (bar height = class, number on
 * top = final position). 1200×675 for link previews; ?formato=ig gives 1080×1350 for an Instagram post.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const portrait = new URL(request.url).searchParams.get("formato") === "ig";
  const team = await getShare("escuderia", id, parseSharedTeam).catch(() => null);
  if (!team) return new Response("Escudería no encontrada", { status: 404 });

  const totals = teamTotals(team);
  const cat = CATEGORIES.find((c) => c.id === team.cat)!;
  const host = new URL(SITE_URL).host;
  const width = portrait ? 1080 : 1200;
  const height = portrait ? 1350 : 675;
  const seasons = team.history.slice(portrait ? -24 : -30);
  const chartHeight = portrait ? 620 : 250;
  const figures: [string, string][] = [
    ["Temporadas", String(totals.seasons)],
    ["Campeonatos", String(totals.championships)],
    ["Victorias", String(totals.wins)],
    ...(team.titles > 0 ? [["Títulos de F1", String(team.titles)] as [string, string]] : []),
    ["Categoría", cat.short],
    ["Reputación", String(team.rep)]
  ];

  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: "#0a0a0a", color: TEXT, padding: portrait ? "56px 56px 44px" : "40px 52px 30px", fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <div style={{ display: "flex", flexDirection: "column", width: portrait ? 26 : 22, height: portrait ? 96 : 82 }}>
            <div style={{ display: "flex", flex: 3, background: team.colors[0] }} />
            <div style={{ display: "flex", flex: 2, background: team.colors[1] }} />
            <div style={{ display: "flex", flex: 1, background: team.colors[2] }} />
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: portrait ? 56 : 46, fontWeight: 700 }}>{team.name}</div>
            <div style={{ display: "flex", fontSize: portrait ? 26 : 22, color: team.over ? "#ff6b5e" : MUTED, marginTop: 4 }}>Escudería · {teamHeadline(team)}</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 20, fontWeight: 700 }}>
          <BrandMark height={34} />
          <div style={{ display: "flex" }}>TELEMETRY<span style={{ color: "#e10600", marginLeft: 6 }}>ONE</span></div>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: portrait ? "18px 44px" : 44, marginTop: portrait ? 40 : 28 }}>
        {figures.map(([label, value]) => (
          <div key={label} style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: portrait ? 20 : 16, color: MUTED }}>{label}</div>
            <div style={{ display: "flex", fontSize: portrait ? 46 : 38, fontWeight: 700, marginTop: 2 }}>{value}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", flex: 1, alignItems: "flex-end", gap: portrait ? 8 : 6, marginTop: portrait ? 36 : 22, paddingBottom: 4, borderBottom: "1px solid #333" }}>
        {seasons.length === 0 ? (
          <div style={{ display: "flex", alignSelf: "center", fontSize: 24, color: MUTED }}>Primera temporada en curso</div>
        ) : seasons.map((h, i) => {
          const first = i === 0 || seasons[i - 1].cat !== h.cat;
          return (
            <div key={h.season} style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: 1, maxWidth: portrait ? 80 : 90 }}>
              <div style={{ display: "flex", fontSize: portrait ? 18 : 14, color: first ? TEXT : "transparent", marginBottom: 4 }}>{CATEGORIES.find((c) => c.id === h.cat)!.short}</div>
              <div style={{ display: "flex", justifyContent: "center", width: "100%", height: Math.round(chartHeight * CAT_LEVEL[h.cat] / 5), background: SHADE[h.cat], borderTop: h.pos === 1 ? `4px solid ${GOLD}` : "4px solid transparent", paddingTop: 4 }}>
                <div style={{ display: "flex", fontSize: portrait ? 20 : 16, fontWeight: 700, color: h.pos === 1 ? GOLD : "#fff" }}>{h.pos}º</div>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ display: "flex", flexDirection: portrait ? "column" : "row", gap: 6, justifyContent: "space-between", fontSize: portrait ? 22 : 17, color: MUTED, marginTop: 12 }}>
        <div style={{ display: "flex" }}>{seasons.length ? `Temporada ${seasons[0].season} a ${seasons.at(-1)!.season} · altura = categoría, número = posición final` : " "}</div>
        <div style={{ display: "flex" }}>{host}/juegos/escuderia</div>
      </div>
    </div>,
    { width, height, headers: { "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable" } }
  );
}
