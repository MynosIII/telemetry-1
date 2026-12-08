import "server-only";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

/*
 * Daily challenge of the quick quizzes (F1-Telemetry-Games, iframed in /juegos): everyone plays the same puzzle each
 * day (Argentina's calendar) and this keeps one score per player and day, so the game can show the day's record and
 * where the player finished. The first score a player sends for a day is the one that counts.
 */
export const QUIZZES = {
  piloto: { max: 500, lowerIsBetter: true },
  circuito: { max: 10, lowerIsBetter: false },
  "higher-lower": { max: 5000, lowerIsBetter: false },
  bingo: { max: 9, lowerIsBetter: false }
} as const;

export type QuizSlug = keyof typeof QUIZZES;
export const isQuiz = (value: unknown): value is QuizSlug => typeof value === "string" && Object.hasOwn(QUIZZES, value);

let ready: Promise<NeonQueryFunction<false, false>> | undefined;

export const quizStoreEnabled = () => Boolean(process.env.DATABASE_URL);

function db() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  ready ??= (async () => {
    const sql = neon(process.env.DATABASE_URL!);
    await sql`CREATE TABLE IF NOT EXISTS quiz_daily_scores (
      game text NOT NULL, day date NOT NULL, player text NOT NULL, score integer NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (game, day, player))`;
    return sql;
  })().catch((error) => { ready = undefined; throw error; });
  return ready;
}

export type DailyBoard = { best: number | null; players: number; rank: number | null };

/** The day's best score, how many played, and (with a score) the place that score earns. */
export async function dailyBoard(game: QuizSlug, day: string, score?: number): Promise<DailyBoard> {
  if (!quizStoreEnabled()) return { best: score ?? null, players: score === undefined ? 0 : 1, rank: score === undefined ? null : 1 };
  const sql = await db();
  const low = QUIZZES[game].lowerIsBetter;
  const [row] = (await sql`SELECT count(*)::int AS players, min(score)::int AS low, max(score)::int AS high FROM quiz_daily_scores WHERE game = ${game} AND day = ${day}`) as { players: number; low: number | null; high: number | null }[];
  const best = low ? row.low : row.high;
  if (score === undefined) return { best, players: row.players, rank: null };
  const [ahead] = (low
    ? await sql`SELECT count(*)::int AS n FROM quiz_daily_scores WHERE game = ${game} AND day = ${day} AND score < ${score}`
    : await sql`SELECT count(*)::int AS n FROM quiz_daily_scores WHERE game = ${game} AND day = ${day} AND score > ${score}`) as { n: number }[];
  return { best, players: row.players, rank: ahead.n + 1 };
}

/** Saves a player's score for the day (first one wins) and returns the board with that player's place. */
export async function saveDailyScore(game: QuizSlug, day: string, player: string, score: number) {
  const sql = await db();
  await sql`INSERT INTO quiz_daily_scores (game, day, player, score) VALUES (${game}, ${day}, ${player}, ${score}) ON CONFLICT DO NOTHING`;
  const [saved] = (await sql`SELECT score FROM quiz_daily_scores WHERE game = ${game} AND day = ${day} AND player = ${player}`) as { score: number }[];
  return dailyBoard(game, day, saved?.score ?? score);
}
