import "server-only";
import { createHash } from "node:crypto";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

/**
 * Shared games (an Escudería team, an El Predestinado career) live in the same Neon database as accounts, in one
 * table keyed by game. No login needed. PitWall races keep their own table (lib/pitwall/shared-store.ts).
 */
export type ShareGame = "escuderia" | "predestinado";

let ready: Promise<NeonQueryFunction<false, false>> | undefined;

export const SHARE_KEY = /^[A-Za-z0-9_-]{10}$/;

/** Without a database, `next dev` keeps shares in memory so the flow can be tried locally. */
// Route handlers and pages are separate bundles in dev, so the map hangs from globalThis to be the same one.
const store = globalThis as typeof globalThis & { __gameShares?: Map<string, unknown> };
const devMemory = !process.env.DATABASE_URL && process.env.NODE_ENV === "development" ? (store.__gameShares ??= new Map()) : null;

export function sharingEnabled() {
  return Boolean(process.env.DATABASE_URL) || devMemory !== null;
}

function db() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  ready ??= (async () => {
    const sql = neon(process.env.DATABASE_URL!);
    await sql`CREATE TABLE IF NOT EXISTS game_shares (
      game text NOT NULL, id text NOT NULL, data jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (game, id))`;
    return sql;
  })().catch((error) => { ready = undefined; throw error; });
  return ready;
}

/** The id comes from the content, so sharing the same moment twice gives the same link. */
export async function saveShare(game: ShareGame, data: unknown) {
  const json = JSON.stringify(data);
  const id = createHash("sha256").update(`${game}:${json}`).digest("base64url").slice(0, 10);
  if (devMemory) { devMemory.set(`${game}:${id}`, JSON.parse(json)); return id; }
  const sql = await db();
  await sql`INSERT INTO game_shares (game, id, data) VALUES (${game}, ${id}, ${json}::jsonb) ON CONFLICT DO NOTHING`;
  return id;
}

export async function getShare<T>(game: ShareGame, id: string, parse: (input: unknown) => T | null): Promise<T | null> {
  if (!SHARE_KEY.test(id) || !sharingEnabled()) return null;
  if (devMemory) { const data = devMemory.get(`${game}:${id}`); return data ? parse(data) : null; }
  const sql = await db();
  const rows = (await sql`SELECT data FROM game_shares WHERE game = ${game} AND id = ${id}`) as { data: unknown }[];
  return rows[0] ? parse(rows[0].data) : null;
}

/** Reads a POST body (capped), parses it and saves it. CORS headers are added by the caller when needed. */
export async function handleSharePost(game: ShareGame, request: Request, parse: (input: unknown) => unknown, headers: HeadersInit = {}) {
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers });
  if (!sharingEnabled()) return reply({ error: "sharing off" }, 503);
  const text = await request.text();
  if (text.length > 24000) return reply({ error: "too large" }, 413);
  let body: unknown;
  try { body = JSON.parse(text); } catch { return reply({ error: "bad json" }, 400); }
  const data = parse(body);
  if (!data) return reply({ error: "bad data" }, 400);
  try {
    return reply({ id: await saveShare(game, data) });
  } catch (error) {
    console.error(`${game} share`, error);
    return reply({ error: "db" }, 503);
  }
}
