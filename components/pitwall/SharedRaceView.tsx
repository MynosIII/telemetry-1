"use client";

import Link from "next/link";
import { PIT_DRIVERS, lapsFor, trackById } from "@/lib/pitwall/data";
import type { SharedRace } from "@/lib/pitwall/shared";
import { ResultTable, ShareRace, Verdict, pointsFor, resultSummary } from "./RaceResult";
import { LangContext, useLang } from "./ui";

/** A shared PitWall race, as its player saw it at the flag, with the way in to run it yourself. */
export function SharedRaceView({ id, race, lang }: { id: string; race: SharedRace; lang: "es" | "en" }) {
  return (
    <LangContext.Provider value={lang}>
      <View id={id} race={race} />
    </LangContext.Provider>
  );
}

function View({ id, race }: { id: string; race: SharedRace }) {
  const { t, lang } = useLang();
  const track = trackById(race.track);
  const title = lang === "en" ? track.en : track.es;
  const driver = PIT_DRIVERS.find((d) => d.id === race.driver)!;
  const rows = race.rows.map((row) => ({ ...row, points: pointsFor(row.pos) }));
  const mine = rows.find((row) => row.id === race.driver)!;
  const level = { easy: t("rivales fáciles", "easy rivals"), normal: t("rivales normales", "normal rivals"), hard: t("rivales difíciles", "hard rivals") }[race.difficulty];
  const text = mine.pos
    ? t(`PitWall · ${title}: P${mine.pos} con ${driver.name} (largó P${mine.grid}).`, `PitWall · ${title}: P${mine.pos} with ${driver.name} (started P${mine.grid}).`)
    : t(`PitWall · ${title}: abandono con ${driver.name}.`, `PitWall · ${title}: DNF with ${driver.name}.`);
  return (
    <div className="pitwall">
      <div className="pw-stage">
        <div className="pw-stage-head">
          <h2>{t("Resultado", "Result")} · {title}</h2>
          <p>{lapsFor(track, race.length)} {t("vueltas", "laps")} · {level}</p>
        </div>
        <Verdict mine={mine} driver={race.driver} summary={resultSummary(mine, race.driver, lang)} />
        <div className="pw-challenge">
          <p>{t(`Misma grilla, mismo clima y la misma suerte. ¿Lo hacés mejor con ${driver.name}?`, `Same grid, same weather, same luck. Can you do better with ${driver.name}?`)}</p>
          <Link className="pw-primary" href={`/juegos/pitwall?carrera=${id}`}>{t("Correr esta carrera", "Run this race")}</Link>
        </div>
        <ResultTable rows={rows} player={race.driver} />
        <ShareRace id={id} text={text} />
        <div className="pw-actions">
          <Link className="pw-button" href="/juegos/pitwall">{t("Jugar otra carrera", "Play another race")}</Link>
        </div>
      </div>
    </div>
  );
}
