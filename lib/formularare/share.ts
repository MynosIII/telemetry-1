import { dayNumber, LAP, type Lang } from "./game";

/** One square per answer, by how far it moved the car. Answers stay hidden so the link doesn't spoil the day. */
export function squares(points: number[]) {
  return points.map((p) => (p === 0 ? "⬛" : p <= 6 ? "⬜" : p <= 12 ? "🟨" : p <= 19 ? "🟧" : "🟥")).join("");
}

export function shareText(day: string, points: number[], total: number, position: number | null, players: number | null, lang: Lang) {
  const place = position && players ? (lang === "en" ? ` · P${position} of ${players}` : ` · P${position} de ${players}`) : "";
  return `FormulaRare Nº ${dayNumber(day)} · ${total}/${LAP}${place}\n${squares(points)}`;
}
