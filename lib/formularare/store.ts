import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { dailyPrompts, LAP, ROUNDS, type Counts, type RareData } from "./game";

let data: Promise<RareData> | undefined;

/** The driver list the page also downloads, read from disk on the server. */
export function rareData() {
  data ??= readFile(path.join(process.cwd(), "public/formularare/drivers.json"), "utf8").then((text) => JSON.parse(text) as RareData);
  return data;
}

/**
 * FormulaRare answers live in the same Neon database as accounts, no login needed: one row per player, day and
 * prompt, and one row per finished run with its total. Counts blend into the scoring as they grow.
 */
let ready: Promise<NeonQueryFunction<false, false>> | undefined;

export function storeEnabled() {
  return Boolean(process.env.DATABASE_URL);
}

function db() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  ready ??= (async () => {
    const sql = neon(process.env.DATABASE_URL!);
    await sql`CREATE TABLE IF NOT EXISTS formularare_picks (
      day date NOT NULL, player text NOT NULL, prompt smallint NOT NULL, driver text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (day, player, prompt))`;
    await sql`CREATE TABLE IF NOT EXISTS formularare_runs (
      day date NOT NULL, player text NOT NULL, total smallint NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (day, player))`;
    return sql;
  })().catch((error) => { ready = undefined; throw error; });
  return ready;
}

export type DayStats = { counts: Counts[]; totals: number[] };

export async function dayStats(day: string): Promise<DayStats> {
  const counts: Counts[] = Array.from({ length: ROUNDS }, () => ({}));
  if (!storeEnabled()) return { counts, totals: [] };
  const sql = await db();
  const picks = (await sql`SELECT prompt, driver, count(*)::int AS n FROM formularare_picks WHERE day = ${day} GROUP BY prompt, driver`) as { prompt: number; driver: string; n: number }[];
  for (const row of picks) if (counts[row.prompt]) counts[row.prompt][row.driver] = row.n;
  const runs = (await sql`SELECT total FROM formularare_runs WHERE day = ${day} ORDER BY created_at DESC LIMIT 2000`) as { total: number }[];
  return { counts, totals: runs.map((row) => row.total) };
}

/** Saves one answer if the driver is valid for that prompt of that day. A player can answer each prompt once. */
export async function savePick(day: string, player: string, prompt: number, driver: string) {
  const all = await rareData();
  const asked = dailyPrompts(all, day)[prompt];
  const found = all.drivers.find((d) => d.id === driver);
  if (!asked || !found || !asked.test(found, all)) return false;
  const sql = await db();
  await sql`INSERT INTO formularare_picks (day, player, prompt, driver) VALUES (${day}, ${player}, ${prompt}, ${driver}) ON CONFLICT DO NOTHING`;
  return true;
}

export async function saveRun(day: string, player: string, total: number) {
  if (!Number.isInteger(total) || total < 0 || total > LAP) return false;
  const sql = await db();
  await sql`INSERT INTO formularare_runs (day, player, total) VALUES (${day}, ${player}, ${total}) ON CONFLICT DO NOTHING`;
  return true;
}
