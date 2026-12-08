import { dayNumber, LAP, tierFor, type Lang } from "./game";

/** One square per answer, coloured by its rarity tier. Answers stay hidden so the link doesn't spoil the day. */
export function squares(points: number[]) {
  return points.map((p) => tierFor(p)?.square ?? "⬛").join("");
}

export function shareText(day: string, points: number[], total: number, position: number | null, players: number | null, lang: Lang) {
  const place = position && players ? (lang === "en" ? ` · P${position} of ${players}` : ` · P${position} de ${players}`) : "";
  return `FormulaRare Nº ${dayNumber(day)} · ${total}/${LAP}${place}\n${squares(points)}`;
}
