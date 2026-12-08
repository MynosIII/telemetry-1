"use client";

import { useRef, useState } from "react";
import { PIT_DRIVERS, POINTS, teamOf } from "@/lib/pitwall/data";
import { formatLap, type Compound } from "@/lib/pitwall/model";
import { disqualified } from "@/lib/pitwall/race";
import type { SharedRace } from "@/lib/pitwall/shared";
import { FlagIcon, MedalIcon, ThumbsDownIcon, TrophyIcon } from "./icons";
import { Tyre, useLang } from "./ui";

/** One car in the final classification. pos is null for a car that did not finish. */
export type ResultRow = { id: string; pos: number | null; gap: number; lapsDown: number; retired: string | null; stints: Compound[]; points: number; grid: number; best: number | null };

export function pointsFor(pos: number | null) {
  return pos && pos <= 10 ? POINTS[pos - 1] : 0;
}

/** Drivers without a face photo in /drivers/faces. */
const NO_FACE = new Set(["lindblad"]);
/** Archive ids that differ from the game's: "verstappen" in the archive is Jos, Max is "max_verstappen". */
const FACE_FILE: Record<string, string> = { verstappen: "max_verstappen" };

export function DriverFace({ id, size = 48 }: { id: string; size?: number }) {
  const driver = PIT_DRIVERS.find((x) => x.id === id)!;
  const team = teamOf(driver.team);
  const style = { width: size, height: size, "--team": team.color } as React.CSSProperties;
  if (NO_FACE.has(id)) return <span className="pw-face is-empty" style={style} aria-hidden="true">{driver.code}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="pw-face" style={style} src={`/drivers/faces/${FACE_FILE[id] ?? id}.webp`} alt="" width={size} height={size} loading="lazy" />;
}


/**
 * How the race went for the player's car, in one line the pit wall would say on the radio:
 * a win, a podium or a big climb is celebrated; a crash, a disqualification or a big drop is owned.
 */
export function Verdict({ mine, driver, summary }: { mine: Pick<ResultRow, "pos" | "grid" | "retired" | "points">; driver: string; summary: string }) {
  const { t, lang } = useLang();
  const moved = mine.pos ? mine.grid - mine.pos : 0;
  type Tone = "win" | "podium" | "good" | "plain" | "bad";
  let tone: Tone = "plain";
  let title = t("Carrera hecha", "Job done");
  if (mine.pos === 1) { tone = "win"; title = t("¡Ganamos! ¡Qué carrera!", "We won! What a race!"); }
  else if (mine.pos && mine.pos <= 3) { tone = "podium"; title = t(`¡Podio! P${mine.pos}`, `Podium! P${mine.pos}`); }
  else if (mine.pos && (moved >= 5 || (moved >= 3 && mine.pos <= 10))) { tone = "good"; title = t(`Carrerón: ${moved} puestos ganados`, `Great drive: ${moved} places gained`); }
  else if (!mine.pos) { tone = "bad"; title = mine.retired === disqualified(lang) ? t("Descalificados. Dolió.", "Disqualified. That hurts.") : t("Carrera para el olvido", "One to forget"); }
  else if (moved <= -4) { tone = "bad"; title = t(`Día difícil: ${-moved} puestos perdidos`, `Tough day: ${-moved} places lost`); }
  else if (mine.points) { tone = "plain"; title = t("En los puntos", "In the points"); }
  const icon = tone === "win" ? <TrophyIcon size={30} /> : tone === "podium" || tone === "good" ? <MedalIcon size={30} /> : tone === "bad" ? <ThumbsDownIcon size={30} /> : <FlagIcon size={30} />;
  const quote: Record<Tone, [string, string]> = {
    win: ["Gracias, equipo. La estrategia fue perfecta.", "Thank you, guys. The strategy was perfect."],
    podium: ["¡Podio! Buen trabajo desde el muro.", "Podium! Great job from the pit wall."],
    good: ["Qué remontada. Bien leída la carrera.", "What a comeback. Well read race."],
    plain: ["Gracias, equipo. Seguimos sumando.", "Thanks, guys. We keep learning."],
    bad: ["Hoy no salió. Lo revisamos y volvemos.", "Not our day. We'll review it and come back."]
  };
  return (
    <section className={`pw-verdict is-${tone}`} aria-live="polite">
      <DriverFace id={driver} size={88} />
      <div>
        <h3>{icon}<span>{title}</span></h3>
        <p className="pw-verdict-quote">“{quote[tone][lang === "en" ? 1 : 0]}”</p>
        <p>{summary}</p>
      </div>
    </section>
  );
}

/** The player's line under the verdict: where they started, where they finished, places gained or lost. */
export function resultSummary(mine: Pick<ResultRow, "pos" | "grid" | "retired" | "points">, driverId: string, lang: "es" | "en") {
  const t = (es: string, en: string) => (lang === "en" ? en : es);
  const name = PIT_DRIVERS.find((x) => x.id === driverId)!.name;
  const moved = mine.pos ? mine.grid - mine.pos : 0;
  const line = mine.pos
    ? t(`${name}: largó P${mine.grid} y terminó P${mine.pos}${moved > 0 ? `, ${moved} ${moved === 1 ? "puesto" : "puestos"} ganados` : moved < 0 ? `, ${-moved} ${moved === -1 ? "puesto" : "puestos"} perdidos` : ""}.`,
        `${name}: started P${mine.grid} and finished P${mine.pos}${moved > 0 ? `, gained ${moved}` : moved < 0 ? `, lost ${-moved}` : ""}.`)
    : mine.retired === disqualified(lang)
      ? t(`${name} fue descalificado: terminó sin usar dos compuestos de seco.`, `${name} was disqualified: finished without using two dry compounds.`)
      : t(`${name} no terminó (${mine.retired?.toLowerCase()}).`, `${name} did not finish (${mine.retired?.toLowerCase()}).`);
  return `${line}${mine.points ? t(` ${mine.points} puntos.`, ` ${mine.points} points.`) : ""}`;
}

/** Final classification with each car's grid slot and the places it gained beside it. */
export function ResultTable({ rows, player }: { rows: ResultRow[]; player: string }) {
  const { t } = useLang();
  return (
    <section className="replay-panel pw-results">
      <table>
        <thead>
          <tr>
            <th>P</th><th>{t("Piloto", "Driver")}</th><th className="pw-hide-sm">{t("Equipo", "Team")}</th>
            <th className="pw-num">{t("Largó", "Grid")}</th><th className="pw-num">+/−</th>
            <th>{t("Diferencia", "Gap")}</th><th className="pw-hide-sm">{t("Neumáticos", "Tyres")}</th><th className="pw-hide-sm">{t("Mejor vuelta", "Best lap")}</th><th className="pw-num">{t("Pts", "Pts")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const driver = PIT_DRIVERS.find((x) => x.id === row.id)!;
            const team = teamOf(driver.team);
            const moved = row.pos ? row.grid - row.pos : null;
            return (
              <tr key={row.id} className={row.id === player ? "is-player" : undefined}>
                <td>{row.pos ?? "—"}</td>
                <td><span className="tower-driver"><i style={{ background: team.color }} /><b>{driver.name}</b></span></td>
                <td className="pw-hide-sm">{team.name}</td>
                <td className="pw-num pw-dim">P{row.grid}</td>
                <td className={`pw-num pw-moved${moved && moved > 0 ? " is-good" : moved && moved < 0 ? " is-bad" : ""}`}>{moved === null ? "" : moved > 0 ? `+${moved}` : moved < 0 ? `−${-moved}` : "="}</td>
                <td><code>{row.retired ? row.retired : row.pos === 1 ? t("Ganador", "Winner") : row.lapsDown ? `+${row.lapsDown} ${row.lapsDown === 1 ? t("vuelta", "lap") : t("vueltas", "laps")}` : `+${row.gap.toFixed(3)}`}</code></td>
                <td className="pw-hide-sm"><span className="pw-stint-chips">{row.stints.map((c, i) => <Tyre key={i} compound={c} />)}</span></td>
                <td className="pw-hide-sm"><code>{formatLap(row.best)}</code></td>
                <td className="pw-num">{row.points || ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

type Link = { url: string; id: string | null };

/**
 * Share buttons for one race. The first press saves the race and gets its own link, whose preview is a picture of
 * the classification; the same picture in Instagram's 4:5 can be shared or downloaded, since Instagram posts
 * don't show link previews. Without a saved link (no database) it falls back to the game's address.
 */
export function ShareRace({ race, id, text }: { race?: SharedRace; id?: string; text: string }) {
  const { t, lang } = useLang();
  const pending = useRef<Promise<Link> | null>(null);
  const [note, setNote] = useState("");

  const link = () => {
    if (id) return Promise.resolve({ url: raceUrl(id), id });
    pending.current ??= fetch("/api/pitwall/carreras", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(race) })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data: { id: string }) => ({ url: raceUrl(data.id), id: data.id }))
      .catch(() => { pending.current = null; return { url: `${window.location.origin}/juegos/pitwall`, id: null }; });
    return pending.current;
  };

  // The tab opens on the click itself (later would be a blocked popup) and goes to the address once the link exists.
  const openWith = (build: (url: string) => string) => {
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    void link().then(({ url }) => {
      if (tab) tab.location.href = build(url);
      else window.location.href = build(url);
    });
  };

  const copy = async () => {
    const { url } = await link();
    try {
      await navigator.clipboard.writeText(url);
      setNote(t("Link copiado.", "Link copied."));
    } catch {
      setNote(url);
    }
  };

  const image = async () => {
    setNote(t("Preparando la imagen…", "Preparing the image…"));
    const { id: saved } = await link();
    if (!saved) { setNote(t("No se pudo crear la imagen. Probá de nuevo.", "Couldn't make the image. Try again.")); return; }
    try {
      const response = await fetch(`/api/pitwall/carreras/${saved}/imagen?formato=ig&lang=${lang}`);
      if (!response.ok) throw new Error(String(response.status));
      const blob = await response.blob();
      const file = new File([blob], `pitwall-${saved}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: `${text} ${raceUrl(saved)}` }).catch(() => undefined);
      } else {
        const href = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = href;
        anchor.download = file.name;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(href), 2000);
      }
      setNote("");
    } catch {
      setNote(t("No se pudo crear la imagen. Probá de nuevo.", "Couldn't make the image. Try again."));
    }
  };

  return (
    <div className="pw-share">
      <span>{t("Compartir esta carrera", "Share this race")}</span>
      <button type="button" className="pw-button" onClick={() => openWith((url) => `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`)}>X</button>
      <button type="button" className="pw-button" onClick={() => openWith((url) => `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`)}>WhatsApp</button>
      <button type="button" className="pw-button" onClick={copy}>{t("Copiar link", "Copy link")}</button>
      <button type="button" className="pw-button" onClick={image}>{t("Imagen para Instagram", "Image for Instagram")}</button>
      {note ? <small role="status">{note}</small> : null}
    </div>
  );
}

function raceUrl(id: string) {
  return `${window.location.origin}/juegos/pitwall/carrera/${id}`;
}
