import { ImageResponse } from "next/og";
import { BrandMark } from "@/components/BrandMark";
import { PIT_DRIVERS, lapsFor, teamOf, trackById } from "@/lib/pitwall/data";
import { placesGained, type SharedRow } from "@/lib/pitwall/shared";
import { getSharedRace } from "@/lib/pitwall/shared-store";
import { SITE_URL } from "@/lib/site";

export const runtime = "nodejs";

const GREEN = "#5fd47a";
const RED = "#ff6b5e";
const MUTED = "#8f8f93";
const TEXT = "#ececec";

function delta(row: SharedRow) {
  const moved = placesGained(row);
  if (moved === null) return { text: "", color: MUTED };
  if (moved > 0) return { text: `+${moved}`, color: GREEN };
  if (moved < 0) return { text: `−${-moved}`, color: RED };
  return { text: "=", color: MUTED };
}

function Row({ row, player, height, size, lang }: { row: SharedRow; player: boolean; height: number; size: number; lang: "es" | "en" }) {
  const driver = PIT_DRIVERS.find((d) => d.id === row.id)!;
  const team = teamOf(driver.team);
  const d = delta(row);
  return (
    <div style={{ display: "flex", alignItems: "center", height, fontSize: size, borderBottom: "1px solid #1f1f1f", background: player ? "#1c1c1e" : "transparent", paddingRight: 10 }}>
      <div style={{ display: "flex", width: 62, justifyContent: "flex-end", paddingRight: 14, fontWeight: 700, color: row.pos ? TEXT : MUTED }}>{row.pos ?? (lang === "en" ? "DNF" : "Ab.")}</div>
      <div style={{ display: "flex", width: 5, height: Math.round(height * 0.56), background: team.color, marginRight: 12 }} />
      <div style={{ display: "flex", flex: 1, color: TEXT, fontWeight: player ? 700 : 400 }}>{driver.name}</div>
      <div style={{ display: "flex", width: 74, justifyContent: "flex-end", color: MUTED }}>P{row.grid}</div>
      <div style={{ display: "flex", width: 66, justifyContent: "flex-end", color: d.color, fontWeight: 700 }}>{d.text}</div>
    </div>
  );
}

function Labels({ size, lang }: { size: number; lang: "es" | "en" }) {
  return (
    <div style={{ display: "flex", fontSize: size, color: MUTED, paddingBottom: 6, borderBottom: "1px solid #333", paddingRight: 10 }}>
      <div style={{ display: "flex", width: 62, justifyContent: "flex-end", paddingRight: 14 }}>P</div>
      <div style={{ display: "flex", flex: 1, paddingLeft: 17 }}>{lang === "en" ? "Driver" : "Piloto"}</div>
      <div style={{ display: "flex", width: 74, justifyContent: "flex-end" }}>{lang === "en" ? "Grid" : "Largó"}</div>
      <div style={{ display: "flex", width: 66, justifyContent: "flex-end" }}>+/−</div>
    </div>
  );
}

/**
 * The shared race as a picture: the whole classification with each car's grid slot beside it and the places it
 * gained. 1200×675 for link previews (X, WhatsApp); ?formato=ig gives 1080×1350 for an Instagram post.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(request.url);
  const lang = url.searchParams.get("lang") === "en" ? "en" : "es";
  const portrait = url.searchParams.get("formato") === "ig";
  const race = await getSharedRace(id).catch(() => null);
  if (!race) return new Response("Carrera no encontrada", { status: 404 });

  const track = trackById(race.track);
  const me = race.rows.find((row) => row.id === race.driver)!;
  const driver = PIT_DRIVERS.find((d) => d.id === race.driver)!;
  const moved = placesGained(me);
  const headline = me.pos
    ? lang === "en"
      ? `${driver.name}: P${me.grid} → P${me.pos}${moved ? `, ${moved > 0 ? "gained" : "lost"} ${Math.abs(moved)}` : ""}`
      : `${driver.name}: largó P${me.grid} y terminó P${me.pos}${moved ? `, ${Math.abs(moved)} ${Math.abs(moved) === 1 ? "puesto" : "puestos"} ${moved > 0 ? "ganados" : "perdidos"}` : ""}`
    : lang === "en" ? `${driver.name}: started P${me.grid}, did not finish` : `${driver.name}: largó P${me.grid} y abandonó`;
  const host = new URL(SITE_URL).host;
  const width = portrait ? 1080 : 1200;
  const height = portrait ? 1350 : 675;
  const columns = portrait ? [race.rows] : [race.rows.slice(0, Math.ceil(race.rows.length / 2)), race.rows.slice(Math.ceil(race.rows.length / 2))];
  const rowHeight = portrait ? Math.min(46, Math.floor(1000 / race.rows.length)) : Math.min(40, Math.floor(385 / columns[0].length));
  const rowSize = portrait ? 26 : 21;

  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: "#0a0a0a", color: TEXT, padding: portrait ? "56px 56px 44px" : "40px 52px 30px", fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: portrait ? 46 : 38, fontWeight: 700 }}>{lang === "en" ? track.en : track.es}</div>
          <div style={{ display: "flex", fontSize: portrait ? 24 : 20, color: MUTED, marginTop: 4 }}>
            PitWall · {lang === "en" ? "race engineer" : "ingeniero de carrera"} · {lapsFor(track, race.length)} {lang === "en" ? "laps" : "vueltas"}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 20, fontWeight: 700 }}>
          <BrandMark height={34} />
          <div style={{ display: "flex" }}>TELEMETRY<span style={{ color: "#e10600", marginLeft: 6 }}>ONE</span></div>
        </div>
      </div>
      <div style={{ display: "flex", fontSize: portrait ? 30 : 26, marginTop: portrait ? 26 : 18, color: moved && moved > 0 ? GREEN : moved && moved < 0 ? RED : TEXT, fontWeight: 700 }}>{headline}</div>
      <div style={{ display: "flex", gap: 40, marginTop: portrait ? 28 : 20, flex: 1 }}>
        {columns.map((rows, index) => (
          <div key={index} style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <Labels size={portrait ? 20 : 16} lang={lang} />
            {rows.map((row) => <Row key={row.id} row={row} player={row.id === race.driver} height={rowHeight} size={rowSize} lang={lang} />)}
          </div>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: portrait ? 22 : 17, color: MUTED, marginTop: 12 }}>
        <div style={{ display: "flex" }}>{lang === "en" ? "Run this race at" : "Corré esta carrera en"} {host}/juegos/pitwall</div>
      </div>
    </div>,
    { width, height, headers: { "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable" } }
  );
}

