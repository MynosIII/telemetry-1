import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/account/auth";
import { accountsEnabled, saveFavoriteModel } from "@/lib/account/db";
import { isAvailableModel } from "@/lib/models";

/** Saves the model the person starred in Ranking: it becomes their default on every device. */
export async function PUT(request: NextRequest) {
  if (!accountsEnabled()) return NextResponse.json({ error: "disabled" }, { status: 404 });
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let body: { model?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "invalid" }, { status: 400 }); }
  if (!isAvailableModel(body.model)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  await saveFavoriteModel(userId, body.model);
  return NextResponse.json({ ok: true });
}
