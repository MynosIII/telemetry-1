"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  dailyPrompts, dayNumber, fieldFor, hash, LAP, matchAnswer, MAX_POINTS, msToNext, pointsFor, rarityLabel, ROUNDS, shareCode,
  shares, todayKey, type Counts, type Lang, type Prompt, type RareData, type RareDriver
} from "@/lib/formularare/game";
import { ShareResult } from "./ShareResult";
import { RareTrack } from "./RareTrack";

type Answer = { id: string | null; points: number };
type Saved = { answers: Answer[]; prompts?: string[] };
type Stats = { counts: Counts[]; totals: number[] };

const STORE = "telemetry-one:formularare";

function playerId() {
  try {
    let id = localStorage.getItem(`${STORE}:jugador`);
    if (!id) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join("");
      localStorage.setItem(`${STORE}:jugador`, id);
    }
    return id;
  } catch {
    return null;
  }
}

function post(body: object) {
  return fetch("/api/formularare", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true }).catch(() => undefined);
}

export function FormulaRare({ lang }: { lang: Lang }) {
  const t = (es: string, en: string) => (lang === "en" ? en : es);
  const [day] = useState(() => todayKey());
  const [data, setData] = useState<RareData | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [reveal, setReveal] = useState<{ driver: RareDriver | null; points: number; top: string[] } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/formularare/drivers.json").then((r) => r.json()).then(setData).catch(() => setNote(t("No se pudo cargar el juego. Recargá la página.", "Couldn't load the game. Reload the page.")));
    fetch(`/api/formularare?dia=${day}`).then((r) => r.json()).then((s: Stats) => setStats({ counts: s.counts?.length ? s.counts : [], totals: s.totals ?? [] })).catch(() => setStats({ counts: [], totals: [] }));
    try {
      const saved = JSON.parse(localStorage.getItem(`${STORE}:${day}`) ?? "null") as Saved | null;
      if (saved?.answers) setSaved(saved);
    } catch { /* first visit */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);

  const prompts = useMemo(() => (data ? dailyPrompts(data, day) : []), [data, day]);
  const keys = prompts.map((p) => p.key).join("|");

  // Restore a game in progress once the prompts are known, unless they changed since it was saved.
  useEffect(() => {
    if (!prompts.length || loaded) return;
    if (saved && (!saved.prompts || saved.prompts.join("|") === keys)) setAnswers(saved.answers.slice(0, ROUNDS));
    setLoaded(true);
  }, [prompts, keys, saved, loaded]);

  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(`${STORE}:${day}`, JSON.stringify({ answers, prompts: keys.split("|") })); } catch { /* private mode */ }
  }, [answers, day, loaded, keys]);

  const valid = useMemo(() => (data ? prompts.map((p) => data.drivers.filter((d) => p.test(d, data))) : []), [data, prompts]);
  const counts = useMemo(() => prompts.map((_, i) => stats?.counts[i] ?? {}), [prompts, stats]);
  const field = useMemo(() => (data && stats ? fieldFor(day, data, prompts, counts, stats.totals) : []), [data, stats, day, prompts, counts]);
  const circuit = useMemo(() => hash(`circuito:${day}`), [day]);

  const round = answers.length;
  const done = round >= ROUNDS && !reveal;
  const total = answers.reduce((sum, a) => sum + a.points, 0);
  const used = new Set(answers.map((a) => a.id).filter(Boolean));
  const ahead = field.filter((x) => x > total).length;
  const position = ahead + 1;

  useEffect(() => {
    if (round >= ROUNDS) {
      const player = playerId();
      if (player && !localStorage.getItem(`${STORE}:${day}:enviado`)) {
        localStorage.setItem(`${STORE}:${day}:enviado`, "1");
        void post({ dia: day, jugador: player, total });
      }
    }
  }, [round, day, total]);

  const commit = (driver: RareDriver | null) => {
    const i = answers.length;
    const share = shares(valid[i], counts[i]);
    const points = driver ? pointsFor(driver.id, share) : 0;
    const top = [...share.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => data!.drivers.find((d) => d.id === id)!.n);
    setAnswers([...answers, { id: driver?.id ?? null, points }]);
    setReveal({ driver, points, top });
    setText("");
    setNote(null);
    const player = playerId();
    if (driver && player) void post({ dia: day, jugador: player, consigna: i, piloto: driver.id });
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!data || reveal) return;
    const prompt = prompts[round];
    const match = matchAnswer(text, data, (d) => prompt.test(d, data) && !used.has(d.id));
    if (match.kind === "unknown") { setNote(t("No encontramos a ese piloto en la historia de la Fórmula 1. Revisá cómo se escribe.", "We couldn't find that driver in Formula 1 history. Check the spelling.")); return; }
    if (match.kind === "invalid") {
      setNote(used.has(match.driver.id)
        ? t(`Ya usaste a ${match.driver.n} hoy.`, `You already used ${match.driver.n} today.`)
        : t(`${match.driver.n} no cumple esta consigna.`, `${match.driver.n} doesn't fit this one.`));
      return;
    }
    commit(match.driver);
  };

  const next = () => { setReveal(null); setTimeout(() => input.current?.focus(), 0); };

  if (!data || !stats) {
    return <div className="fr"><p className="fr-muted">{note ?? t("Cargando la grilla de hoy…", "Loading today's grid…")}</p></div>;
  }

  const date = new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
  const prompt: Prompt | undefined = prompts[Math.min(round, ROUNDS - 1)];
  const shown = reveal ? answers.length - 1 : round;

  return (
    <div className="fr">
      <header className="fr-head">
        <div>
          <h2>FormulaRare <span>Nº {dayNumber(day)}</span></h2>
          <p className="fr-muted">{date}</p>
        </div>
        <div className="fr-score" aria-live="polite">
          <b>{total}</b><span>/ {LAP}</span>
          {done ? <small>{t(`P${position} de ${field.length + 1}`, `P${position} of ${field.length + 1}`)}</small> : null}
        </div>
      </header>

      <RareTrack seed={circuit} distance={total} others={field} lang={lang} />

      {round === 0 && !reveal ? (
        <p className="fr-rules">
          {t(
            "Seis consignas. Para cada una, nombrá un piloto de Fórmula 1 que la cumpla. Cuanto menos lo nombre el resto, más avanzás en la vuelta: hasta 25 por respuesta. No se puede repetir piloto.",
            "Six prompts. For each one, name a Formula 1 driver who fits. The fewer other players name them, the further you go round the lap: up to 25 per answer. No repeats."
          )}
        </p>
      ) : null}

      {!done && prompt ? (
        <section className="fr-card" aria-labelledby="fr-prompt">
          <p className="fr-step">{t(`Consigna ${shown + 1} de ${ROUNDS}`, `Prompt ${shown + 1} of ${ROUNDS}`)}</p>
          <h3 id="fr-prompt">{lang === "en" ? prompts[shown].en : prompts[shown].es}</h3>
          {reveal ? (
            <div className="fr-reveal">
              {reveal.driver ? (
                <p className="fr-answer"><b>{reveal.driver.n}</b><span className="fr-gain">+{reveal.points}</span></p>
              ) : (
                <p className="fr-answer"><b>{t("Pasaste", "Skipped")}</b><span className="fr-gain">+0</span></p>
              )}
              {reveal.driver ? <p className="fr-muted">{rarityLabel(reveal.points, lang)}.</p> : null}
              <p className="fr-muted">{t("Los más nombrados: ", "Most named: ")}{reveal.top.join(", ")}.</p>
              <button type="button" className="fr-primary" onClick={next} autoFocus>
                {answers.length >= ROUNDS ? t("Ver resultado", "See result") : t("Siguiente consigna", "Next prompt")}
              </button>
            </div>
          ) : (
            <form className="fr-form" onSubmit={submit}>
              <input
                ref={input}
                value={text}
                onChange={(e) => { setText(e.target.value); setNote(null); }}
                placeholder={t("Nombre del piloto", "Driver's name")}
                aria-label={t("Nombre del piloto", "Driver's name")}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                autoFocus
              />
              <button type="submit" className="fr-primary" disabled={text.trim().length < 2}>{t("Responder", "Answer")}</button>
              <button type="button" className="fr-link" onClick={() => commit(null)}>{t("Pasar", "Skip")}</button>
              {note ? <p className="fr-note" role="status">{note}</p> : null}
            </form>
          )}
        </section>
      ) : null}

      {answers.length ? (
        <ol className="fr-list">
          {answers.map((a, i) => (
            <li key={i}>
              <span className="fr-list-prompt">{lang === "en" ? prompts[i].en : prompts[i].es}</span>
              <b>{a.id ? data.drivers.find((d) => d.id === a.id)?.n : t("—", "—")}</b>
              <span className="fr-bar" aria-hidden="true"><i style={{ width: `${(a.points / MAX_POINTS) * 100}%` }} /></span>
              <code>+{a.points}</code>
            </li>
          ))}
        </ol>
      ) : null}

      {done ? (
        <section className="fr-end">
          <p className="fr-verdict">
            {t(`Terminaste ${total} de ${LAP}: P${position} entre ${field.length + 1} jugadores.`, `You finished on ${total} of ${LAP}: P${position} of ${field.length + 1} players.`)}
          </p>
          <ShareResult code={shareCode(day, answers.map((a) => a.points), position, field.length + 1)} day={day} points={answers.map((a) => a.points)} total={total} position={position} players={field.length + 1} lang={lang} />
          <Countdown lang={lang} />
          <p className="fr-muted"><Link href="/juegos">{t("← Más juegos", "← More games")}</Link></p>
        </section>
      ) : null}
    </div>
  );
}

function Countdown({ lang }: { lang: Lang }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(msToNext());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  if (left === null) return null;
  const h = Math.floor(left / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  const s = Math.floor((left % 60_000) / 1000);
  const clock = `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return <p className="fr-muted">{lang === "en" ? `New prompts in ${clock}.` : `Nuevas consignas en ${clock}.`}</p>;
}
