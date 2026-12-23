import Link from "next/link";
import { escuderia, games, pitwall, volante } from "@/lib/games";
import { GameLogo } from "./GameLogo";

/** The quizzes: every game without its own featured block (El Predestinado, PitWall, Volante, Scuderia). */
export function GameGrid() {
  return (
    <div className="game-grid">
      {games.filter((game) => game !== pitwall && game !== escuderia && game !== volante).map((game, index) => (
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
