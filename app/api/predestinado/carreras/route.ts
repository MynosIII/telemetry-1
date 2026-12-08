import { handleSharePost } from "@/lib/game-shares";
import { parseSharedCareer } from "@/lib/predestinato/shared";

export const runtime = "nodejs";

// El Predestinado runs on its own domain (and inside an iframe here), so it posts across origins.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400"
};

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

/** Saves a career and answers with its short id: the link is /juegos/predestinato/carrera/<id>. */
export function POST(request: Request) {
  return handleSharePost("predestinado", request, parseSharedCareer, CORS);
}
