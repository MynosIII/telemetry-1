import { getSharedRace } from "@/lib/pitwall/shared-store";

export const runtime = "nodejs";

/** The shared race as JSON, so the game can start the same weekend. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const race = await getSharedRace(id).catch(() => null);
  if (!race) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(race, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=31536000, immutable" } });
}
