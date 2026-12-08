import { parseSharedRace } from "@/lib/pitwall/shared";
import { saveSharedRace, sharingEnabled } from "@/lib/pitwall/shared-store";

export const runtime = "nodejs";

/** Saves a finished race and answers with its short id: the link is /juegos/pitwall/carrera/<id>. */
export async function POST(request: Request) {
  if (!sharingEnabled()) return Response.json({ error: "sharing off" }, { status: 503 });
  const text = await request.text();
  if (text.length > 8000) return Response.json({ error: "too large" }, { status: 413 });
  let body: unknown;
  try { body = JSON.parse(text); } catch { return Response.json({ error: "bad json" }, { status: 400 }); }
  const race = parseSharedRace(body);
  if (!race) return Response.json({ error: "bad race" }, { status: 400 });
  try {
    return Response.json({ id: await saveSharedRace(race) });
  } catch (error) {
    console.error("pitwall share", error);
    return Response.json({ error: "db" }, { status: 503 });
  }
}
