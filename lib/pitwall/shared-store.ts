import "server-only";
import { createHash } from "node:crypto";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { SHARE_ID, parseSharedRace, type SharedRace } from "./shared";

/** Shared PitWall races live in the same Neon database as accounts, in their own table. No login needed. */
let ready: Promise<NeonQueryFunction<false, false>> | undefined;

export function sharingEnabled() {
  return Boolean(process.env.DATABASE_URL);
}

function db() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  ready ??= (async () => {
    const sql = neon(process.env.DATABASE_URL!);
    await sql`CREATE TABLE IF NOT EXISTS pitwall_races (
      id text PRIMARY KEY, data jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`;
    return sql;
  })().catch((error) => { ready = undefined; throw error; });
  return ready;
}

/** The id comes from the race itself, so sharing the same race twice gives the same link. */
export async function saveSharedRace(race: SharedRace) {
  const json = JSON.stringify(race);
  const id = createHash("sha256").update(json).digest("base64url").slice(0, 10);
  const sql = await db();
  await sql`INSERT INTO pitwall_races (id, data) VALUES (${id}, ${json}::jsonb) ON CONFLICT (id) DO NOTHING`;
  return id;
}

export async function getSharedRace(id: string): Promise<SharedRace | null> {
  if (!SHARE_ID.test(id) || !sharingEnabled()) return null;
  const sql = await db();
  const rows = (await sql`SELECT data FROM pitwall_races WHERE id = ${id}`) as { data: unknown }[];
  return rows[0] ? parseSharedRace(rows[0].data) : null;
}
