import Link from "next/link";
import { escuderia, games, pitwall } from "@/lib/games";
import { GameLogo } from "./GameLogo";

/** Game cards. On /juegos only the quizzes (the big games have their own blocks); on the home Escudería joins them. */
export function GameGrid({ quizzes = false }: { quizzes?: boolean }) {
  return (
    <div className="game-grid">
      {games.filter((game) => (quizzes ? game !== pitwall && game !== escuderia : game !== pitwall)).map((game, index) => (
        <Link className={`game-card game-${game.accent}`} href={`/juegos/${game.slug}`} key={game.slug}>
          <div className="game-topline"><span>{String(index + 1).padStart(2, "0")}</span><b>{game.label}</b></div>
          <div className="game-glyph game-logo-frame" aria-hidden="true"><GameLogo src={game.logo} /></div>
          <h3>{game.title}</h3>
          <p>{game.copy}</p>
          <div className="game-footer"><span>{game.meta}</span><b>JUGAR →</b></div>
        </Link>
      ))}
    </div>
  );
}
