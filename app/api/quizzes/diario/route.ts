import { isDayKey, todayKey } from "@/lib/formularare/game";
import { dailyBoard, isQuiz, QUIZZES, quizStoreEnabled, saveDailyScore } from "@/lib/quiz-daily";

export const runtime = "nodejs";

// The quizzes run on f1-telemetry-games.vercel.app inside an iframe, so they call this from another origin.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400"
};

const PLAYER = /^[a-z0-9]{12,32}$/;

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

/** ?juego=piloto&dia=YYYY-MM-DD → { best, players, rank: null } */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const game = params.get("juego");
  const day = params.get("dia") ?? todayKey();
  if (!isQuiz(game) || !isDayKey(day)) return Response.json({ error: "bad request" }, { status: 400, headers: CORS });
  try {
    return Response.json(await dailyBoard(game, day), { headers: { ...CORS, "Cache-Control": "public, s-maxage=20, stale-while-revalidate=60" } });
  } catch (error) {
    console.error("quiz daily board", error);
    return Response.json({ best: null, players: 0, rank: null }, { headers: CORS });
  }
}

/** { juego, dia, jugador, puntaje } → { best, players, rank }. Only today and yesterday (Argentina). */
export async function POST(request: Request) {
  if (!quizStoreEnabled()) return Response.json({ ok: false }, { status: 503, headers: CORS });
  const text = await request.text();
  if (text.length > 500) return Response.json({ error: "too large" }, { status: 413, headers: CORS });
  let body: Record<string, unknown>;
  try { body = JSON.parse(text); } catch { return Response.json({ error: "bad json" }, { status: 400, headers: CORS }); }
  const { juego, dia, jugador, puntaje } = body;
  const today = todayKey();
  const yesterday = todayKey(new Date(Date.now() - 86_400_000));
  if (!isQuiz(juego) || !isDayKey(dia) || (dia !== today && dia !== yesterday) || typeof jugador !== "string" || !PLAYER.test(jugador)
    || typeof puntaje !== "number" || !Number.isInteger(puntaje) || puntaje < 0 || puntaje > QUIZZES[juego].max) {
    return Response.json({ error: "bad request" }, { status: 400, headers: CORS });
  }
  try {
    return Response.json(await saveDailyScore(juego, dia, jugador, puntaje), { headers: CORS });
  } catch (error) {
    console.error("quiz daily save", error);
    return Response.json({ ok: false }, { status: 503, headers: CORS });
  }
}
