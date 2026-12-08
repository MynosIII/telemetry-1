import { isDayKey, todayKey } from "@/lib/formularare/game";
import { dayStats, savePick, saveRun, storeEnabled } from "@/lib/formularare/store";

export const runtime = "nodejs";

const PLAYER = /^[a-z0-9]{12,32}$/;

/** Today's (or a past day's) answer counts per prompt and the totals of finished runs. */
export async function GET(request: Request) {
  const day = new URL(request.url).searchParams.get("dia") ?? todayKey();
  if (!isDayKey(day)) return Response.json({ error: "bad day" }, { status: 400 });
  try {
    return Response.json(await dayStats(day), { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" } });
  } catch (error) {
    console.error("formularare stats", error);
    return Response.json({ counts: [], totals: [] });
  }
}

/** One answer ({dia, jugador, consigna, piloto}) or a finished run ({dia, jugador, total}). Only today and yesterday. */
export async function POST(request: Request) {
  if (!storeEnabled()) return Response.json({ ok: false }, { status: 503 });
  const text = await request.text();
  if (text.length > 1000) return Response.json({ error: "too large" }, { status: 413 });
  let body: Record<string, unknown>;
  try { body = JSON.parse(text); } catch { return Response.json({ error: "bad json" }, { status: 400 }); }
  const { dia, jugador, consigna, piloto, total } = body;
  const today = todayKey();
  const yesterday = todayKey(new Date(Date.now() - 86_400_000));
  if (!isDayKey(dia) || (dia !== today && dia !== yesterday) || typeof jugador !== "string" || !PLAYER.test(jugador)) {
    return Response.json({ error: "bad request" }, { status: 400 });
  }
  try {
    if (typeof total === "number") return Response.json({ ok: await saveRun(dia, jugador, total) });
    if (typeof consigna === "number" && typeof piloto === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(piloto)) {
      return Response.json({ ok: await savePick(dia, jugador, consigna, piloto) });
    }
    return Response.json({ error: "bad request" }, { status: 400 });
  } catch (error) {
    console.error("formularare save", error);
    return Response.json({ ok: false }, { status: 503 });
  }
}
