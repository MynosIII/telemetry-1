import { ImageResponse } from "next/og";
import { BrandMark } from "@/components/BrandMark";
import { dailyPrompts, dayNumber, LAP, MAX_POINTS, parseShareCode, tierFor } from "@/lib/formularare/game";
import { rareData } from "@/lib/formularare/store";
import { SITE_URL } from "@/lib/site";

export const runtime = "nodejs";

const MUTED = "#8f8f93";
const TEXT = "#ececec";
const RED = "#e10600";

/**
 * A finished FormulaRare day as a picture: the six prompts with how far each answer moved the car, never the
 * answers themselves. 1200×675 for link previews; ?formato=ig gives 1080×1350 for an Instagram post.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const lang = url.searchParams.get("lang") === "en" ? "en" : "es";
  const portrait = url.searchParams.get("formato") === "ig";
  const result = parseShareCode(url.searchParams.get("c") ?? "");
  if (!result) return new Response("Resultado no válido", { status: 400 });
  const prompts = dailyPrompts(await rareData(), result.day);
  const host = new URL(SITE_URL).host;
  const width = portrait ? 1080 : 1200;
  const height = portrait ? 1350 : 675;
  const rowSize = portrait ? 28 : 21;
  const rowGap = portrait ? 34 : 14;
  const place = result.position ? (lang === "en" ? `P${result.position} of ${result.players}` : `P${result.position} de ${result.players}`) : "";

  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: "#0a0a0a", color: TEXT, padding: portrait ? "64px 60px 48px" : "42px 56px 30px", fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: portrait ? 52 : 40, fontWeight: 700 }}>FormulaRare Nº {dayNumber(result.day)}</div>
          <div style={{ display: "flex", fontSize: portrait ? 24 : 19, color: MUTED, marginTop: 6 }}>
            {lang === "en" ? "Six prompts · the rarer the driver, the further you go" : "Seis consignas · cuanto más raro el piloto, más lejos llegás"}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 20, fontWeight: 700 }}>
          <BrandMark height={34} />
          <div style={{ display: "flex" }}>TELEMETRY<span style={{ color: RED, marginLeft: 6 }}>ONE</span></div>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 18, marginTop: portrait ? 44 : 22 }}>
        <div style={{ display: "flex", fontSize: portrait ? 120 : 76, fontWeight: 700, lineHeight: 1 }}>{result.total}</div>
        <div style={{ display: "flex", fontSize: portrait ? 40 : 30, color: MUTED }}>/ {LAP}</div>
        {place ? <div style={{ display: "flex", fontSize: portrait ? 40 : 30, marginLeft: 20, fontWeight: 700 }}>{place}</div> : null}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: rowGap, marginTop: portrait ? 48 : 24, flex: 1 }}>
        {prompts.map((prompt, i) => {
          const points = result.points[i];
          const tier = tierFor(points);
          return (
            <div key={prompt.key} style={{ display: "flex", flexDirection: portrait ? "column" : "row", gap: portrait ? 10 : 18, alignItems: portrait ? "stretch" : "center" }}>
              <div style={{ display: "flex", width: portrait ? "100%" : 500, fontSize: rowSize, color: TEXT }}>{lang === "en" ? prompt.en : prompt.es}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 14, flex: 1 }}>
                <div style={{ display: "flex", flex: 1, height: portrait ? 16 : 12, background: "#1d1d1f" }}>
                  <div style={{ display: "flex", width: `${(points / MAX_POINTS) * 100}%`, height: "100%", background: tier?.color ?? "#333" }} />
                </div>
                <div style={{ display: "flex", width: portrait ? 170 : 130, fontSize: rowSize - 3, fontWeight: 700, color: tier?.color ?? MUTED }}>{tier ? (lang === "en" ? tier.en : tier.es) : (lang === "en" ? "Skipped" : "Pasó")}</div>
                <div style={{ display: "flex", width: 70, justifyContent: "flex-end", fontSize: rowSize, fontWeight: 700, color: points ? TEXT : MUTED }}>+{points}</div>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", fontSize: portrait ? 24 : 17, color: MUTED, marginTop: 12 }}>
        {lang === "en" ? "Play today's at" : "Jugá la de hoy en"} {host}/juegos/formularare
      </div>
    </div>,
    { width, height, headers: { "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable" } }
  );
}
