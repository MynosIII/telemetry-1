"use client";

import { ShareButtons } from "@/components/games/ShareButtons";
import type { Game } from "@/lib/escuderia/engine";
import { teamFromGame, teamHeadline, type SharedTeam } from "@/lib/escuderia/shared";

export const teamShareText = (team: SharedTeam) => `${team.name}: ${teamHeadline(team).toLowerCase()}. Mi escudería en Telemetry One.`;

/** Shares the team as it stands now: its own link, a picture of the climb, and the 4:5 version for Instagram. */
export function ShareTeam({ game, team, id }: { game?: Game; team?: SharedTeam; id?: string }) {
  const snapshot = team ?? teamFromGame(game!);
  return (
    <ShareButtons
      payload={snapshot}
      id={id}
      endpoint="/api/escuderia/equipos"
      pageBase="/juegos/escuderia/equipo"
      fallback="/juegos/escuderia"
      text={teamShareText(snapshot)}
      label="Compartir la escudería"
      file="escuderia"
    />
  );
}
