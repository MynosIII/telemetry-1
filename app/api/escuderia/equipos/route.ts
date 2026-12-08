import { parseSharedTeam } from "@/lib/escuderia/shared";
import { handleSharePost } from "@/lib/game-shares";

export const runtime = "nodejs";

/** Saves a snapshot of a team and answers with its short id: the link is /juegos/escuderia/equipo/<id>. */
export function POST(request: Request) {
  return handleSharePost("escuderia", request, parseSharedTeam);
}
