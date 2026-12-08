import { ImageResponse } from "next/og";
import { BrandMark } from "@/components/BrandMark";
import { getShare } from "@/lib/game-shares";
import { careerHeadline, careerStints, parseSharedCareer } from "@/lib/predestinato/shared";
import { SITE_URL } from "@/lib/site";

export const runtime = "nodejs";

const MUTED = "#8f8f93";
const TEXT = "#ececec";
const GOLD = "#ffd12e";

function years(from: number, to: number) {
  return from === to ? String(from) : `${from}–${String(to).slice(-2)}`;
}

/**
 * A shared El Predestinado career as a picture: the driver, the totals and the career stretch by stretch (team,
 * championship, best finish, titles). 1200×675 for link previews; ?formato=ig gives 1080×1350 for Instagram.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(request.url);
  const lang = url.searchParams.get("lang") === "en" ? "en" : "es";
  const t = (es: string, en: string) => (lang === "en" ? en : es);
  const portrait = url.searchParams.get("formato") === "ig";
  const career = await getShare("predestinado", id, parseSharedCareer).catch(() => null);
  if (!career) return new Response("Carrera no encontrada", { status: 404 });

  const host = new URL(SITE_URL).host;
  const width = portrait ? 1080 : 1200;
  const height = portrait ? 1350 : 675;
  const all = careerStints(career);
  const max = portrait ? 14 : 7;
  const stints = all.slice(-max);
  const rowSize = portrait ? 24 : 20;
  const figures: [string, number][] = [
    [t("Temporadas", "Seasons"), career.totals.seasons],
    [t("Carreras", "Races"), career.totals.races],
    [t("Victorias", "Wins"), career.totals.wins],
    [t("Podios", "Podiums"), career.totals.podiums],
    [t("Títulos", "Titles"), career.totals.titles]
  ];
  const ident = [career.code, career.number ? `#${career.number}` : "", career.country].filter(Boolean).join(" · ");

  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: "#0a0a0a", color: TEXT, padding: portrait ? "56px 56px 44px" : "40px 52px 30px", fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: portrait ? 58 : 48, fontWeight: 700, textTransform: "uppercase" }}>{career.name}</div>
          <div style={{ display: "flex", fontSize: portrait ? 26 : 22, color: MUTED, marginTop: 4 }}>
            {[ident, careerHeadline(career, lang), `${t("media", "rating")} ${career.rating}`].filter(Boolean).join(" · ")}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 20, fontWeight: 700 }}>
          <BrandMark height={34} />
          <div style={{ display: "flex" }}>TELEMETRY<span style={{ color: "#e10600", marginLeft: 6 }}>ONE</span></div>
        </div>
      </div>

      <div style={{ display: "flex", gap: portrait ? 40 : 48, marginTop: portrait ? 40 : 26 }}>
        {figures.map(([label, value]) => (
          <div key={label} style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: portrait ? 20 : 16, color: MUTED }}>{label}</div>
            <div style={{ display: "flex", fontSize: portrait ? 50 : 40, fontWeight: 700, marginTop: 2, color: label === t("Títulos", "Titles") && value > 0 ? GOLD : TEXT }}>{value}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", flexDirection: "column", flex: 1, marginTop: portrait ? 40 : 24 }}>
        <div style={{ display: "flex", fontSize: portrait ? 18 : 15, color: MUTED, paddingBottom: 6, borderBottom: "1px solid #333" }}>
          <div style={{ display: "flex", width: portrait ? 120 : 110 }}>{t("Años", "Years")}</div>
          <div style={{ display: "flex", flex: 1 }}>{t("Equipo y campeonato", "Team and championship")}</div>
          <div style={{ display: "flex", width: 110, justifyContent: "flex-end" }}>{t("Mejor", "Best")}</div>
          <div style={{ display: "flex", width: 120, justifyContent: "flex-end" }}>{t("Victorias", "Wins")}</div>
        </div>
        {all.length > stints.length && (
          <div style={{ display: "flex", fontSize: rowSize - 4, color: MUTED, padding: "8px 0", borderBottom: "1px solid #1f1f1f" }}>
            {t(`${all.length - stints.length} etapas anteriores desde ${all[0].from}`, `${all.length - stints.length} earlier stretches since ${all[0].from}`)}
          </div>
        )}
        {stints.length === 0 && <div style={{ display: "flex", fontSize: rowSize, color: MUTED, paddingTop: 14 }}>{t("Primera temporada en curso", "First season under way")}</div>}
        {stints.map((s) => (
          <div key={`${s.from}-${s.team}`} style={{ display: "flex", alignItems: "center", fontSize: rowSize, padding: portrait ? "11px 0" : "7px 0", borderBottom: "1px solid #1f1f1f" }}>
            <div style={{ display: "flex", width: portrait ? 120 : 110, color: MUTED }}>{years(s.from, s.to)}</div>
            <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
              <span style={{ fontWeight: 700 }}>{s.team}</span>
              <span style={{ color: MUTED, marginLeft: 12 }}>{s.championship}</span>
            </div>
            <div style={{ display: "flex", width: 110, justifyContent: "flex-end", fontWeight: 700, color: s.titles ? GOLD : TEXT }}>
              {s.titles ? (s.titles > 1 ? t(`${s.titles} títulos`, `${s.titles} titles`) : t("Campeón", "Champion")) : `P${s.best}`}
            </div>
            <div style={{ display: "flex", width: 120, justifyContent: "flex-end" }}>{s.wins}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end", fontSize: portrait ? 22 : 17, color: MUTED, marginTop: 12 }}>
        <div style={{ display: "flex" }}>{t("El Predestinado · jugalo en", "El Predestinado · play it at")} {host}/juegos/predestinato</div>
      </div>
    </div>,
    { width, height, headers: { "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable", "Access-Control-Allow-Origin": "*" } }
  );
}
