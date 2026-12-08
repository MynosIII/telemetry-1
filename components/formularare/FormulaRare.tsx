"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  dailyPrompts, randomPrompts, dayNumber, fieldFor, hash, LAP, matchAnswer, MAX_POINTS, msToNext, pointsFor, ROUNDS, shareCode,
  shares, tierFor, tierName, TIERS, todayKey, type Counts, type Lang, type Prompt, type RareData, type RareDriver
} from "@/lib/formularare/game";
import { ShareResult } from "./ShareResult";
import { RareTrack } from "./RareTrack";

type Answer = { id: string | null; points: number };

/** Face crop of an archive driver (every archive driver has one in /drivers/faces). */
function Face({ id, size }: { id: string | null; size: number }) {
  if (!id) return <span className="fr-face is-empty" style={{ width: size, height: size }} aria-hidden="true" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="fr-face" src={`/drivers/faces/${id}.webp`} alt="" width={size} height={size} loading="lazy" />;
}

/** Rarity tier as coloured text with a square, or "Pasaste" for a skip. */
function TierTag({ points, lang }: { points: number; lang: Lang }) {
  const tier = tierFor(points);
  if (!tier) return <span className="fr-tier is-none">{lang === "en" ? "Skipped" : "Pasaste"}</span>;
  return <span className="fr-tier" style={{ "--tier": tier.color } as React.CSSProperties}>{tierName(tier, lang)}</span>;
}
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
  // After the daily game: random prompts, scored on rarity alone, never saved or sent.
  const [practice, setPractice] = useState<number | null>(null);
  const dailyAnswers = useRef<Answer[]>([]);

  useEffect(() => {
    fetch("/formularare/drivers.json").then((r) => r.json()).then(setData).catch(() => setNote(t("No se pudo cargar el juego. Recargá la página.", "Couldn't load the game. Reload the page.")));
    fetch(`/api/formularare?dia=${day}`).then((r) => r.json()).then((s: Stats) => setStats({ counts: s.counts?.length ? s.counts : [], totals: s.totals ?? [] })).catch(() => setStats({ counts: [], totals: [] }));
    try {
      const saved = JSON.parse(localStorage.getItem(`${STORE}:${day}`) ?? "null") as Saved | null;
      if (saved?.answers) setSaved(saved);
    } catch { /* first visit */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);

  const prompts = useMemo(() => (data ? (practice === null ? dailyPrompts(data, day) : randomPrompts(data, practice)) : []), [data, day, practice]);
  const keys = prompts.map((p) => p.key).join("|");

  // Restore a game in progress once the prompts are known, unless they changed since it was saved.
  useEffect(() => {
    if (!prompts.length || loaded) return;
    if (saved && (!saved.prompts || saved.prompts.join("|") === keys)) setAnswers(saved.answers.slice(0, ROUNDS));
    setLoaded(true);
  }, [prompts, keys, saved, loaded]);

  useEffect(() => {
    if (!loaded || practice !== null) return;
    try { localStorage.setItem(`${STORE}:${day}`, JSON.stringify({ answers, prompts: keys.split("|") })); } catch { /* private mode */ }
  }, [answers, day, loaded, keys, practice]);

  const valid = useMemo(() => (data ? prompts.map((p) => data.drivers.filter((d) => p.test(d, data))) : []), [data, prompts]);
  const counts = useMemo(() => prompts.map((_, i) => (practice === null ? stats?.counts[i] ?? {} : {})), [prompts, stats, practice]);
  const field = useMemo(() => (data && stats && practice === null ? fieldFor(day, data, prompts, counts, stats.totals) : []), [data, stats, day, prompts, counts, practice]);
  const circuit = useMemo(() => hash(practice === null ? `circuito:${day}` : `circuito:aleatorio:${practice}`), [day, practice]);

  const round = answers.length;
  const done = round >= ROUNDS && !reveal;
  const total = answers.reduce((sum, a) => sum + a.points, 0);
  const used = new Set(answers.map((a) => a.id).filter(Boolean));
  const ahead = field.filter((x) => x > total).length;
  const position = ahead + 1;

  useEffect(() => {
    if (round >= ROUNDS && practice === null) {
      const player = playerId();
      if (player && !localStorage.getItem(`${STORE}:${day}:enviado`)) {
        localStorage.setItem(`${STORE}:${day}:enviado`, "1");
        void post({ dia: day, jugador: player, total });
      }
    }
  }, [round, day, total, practice]);

  const playRandom = () => {
    if (practice === null) dailyAnswers.current = answers;
    setPractice(Math.floor(Math.random() * 2 ** 31));
    setAnswers([]);
    setReveal(null);
    setText("");
    setNote(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const backToDaily = () => {
    setPractice(null);
    setAnswers(dailyAnswers.current);
    setReveal(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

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
    if (driver && player && practice === null) void post({ dia: day, jugador: player, consigna: i, piloto: driver.id });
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
          <h2>FormulaRare <span>{practice === null ? `Nº ${dayNumber(day)}` : t("Aleatorio", "Random")}</span></h2>
          <p className="fr-muted">{practice === null ? date : t("Práctica: no cuenta para el día", "Practice: doesn't count for the day")}</p>
        </div>
        <div className="fr-score" aria-live="polite">
          <b>{total}</b><span>/ {LAP}</span>
          {done && practice === null ? <small>{t(`P${position} de ${field.length + 1}`, `P${position} of ${field.length + 1}`)}</small> : null}
        </div>
      </header>

      {done && practice !== null ? (
        <section className="fr-end">
          <p className="fr-practice-total">{t(`Hiciste ${total} de ${LAP}.`, `You made ${total} of ${LAP}.`)}</p>
          <div className="fr-tally-row" aria-hidden="true">
            {answers.map((a, i) => <span key={i} style={{ background: tierFor(a.points)?.color ?? "#222" }} />)}
          </div>
          <div className="fr-end-actions">
            <button type="button" className="fr-primary" onClick={playRandom}>{t("Otra aleatoria", "Another random one")}</button>
            <button type="button" className="fr-link" onClick={backToDaily}>{t("Volver al resultado de hoy", "Back to today's result")}</button>
          </div>
        </section>
      ) : null}

      {done && practice === null ? (
        <EndScreen
          onRandom={playRandom}
          lang={lang}
          day={day}
          answers={answers}
          names={answers.map((a) => (a.id ? data.drivers.find((d) => d.id === a.id)?.n ?? "" : ""))}
          total={total}
          position={position}
          field={field}
        />
      ) : null}

      <RareTrack seed={circuit} distance={total} others={field} lang={lang} />

      {round === 0 && !reveal && practice === null ? (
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
            <div className="fr-reveal" style={{ "--tier": tierFor(reveal.points)?.color ?? "#555" } as React.CSSProperties}>
              <div className="fr-answer">
                <Face id={reveal.driver?.id ?? null} size={72} />
                <div>
                  <b>{reveal.driver ? reveal.driver.n : t("Pasaste", "Skipped")}</b>
                  <TierTag points={reveal.points} lang={lang} />
                </div>
                <span className="fr-gain">+{reveal.points}</span>
              </div>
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
          {answers.map((a, i) => {
            const tier = tierFor(a.points);
            return (
              <li key={i} style={{ "--tier": tier?.color ?? "#444" } as React.CSSProperties}>
                <Face id={a.id} size={40} />
                <span className="fr-list-main">
                  <span className="fr-list-prompt">{lang === "en" ? prompts[i].en : prompts[i].es}</span>
                  <b>{a.id ? data.drivers.find((d) => d.id === a.id)?.n : "—"}</b>
                </span>
                <TierTag points={a.points} lang={lang} />
                <span className="fr-bar" aria-hidden="true"><i style={{ width: `${(a.points / MAX_POINTS) * 100}%` }} /></span>
                <code>+{a.points}</code>
              </li>
            );
          })}
        </ol>
      ) : null}

    </div>
  );
}

function EndScreen({ lang, day, answers, names, total, position, field, onRandom }: { lang: Lang; day: string; answers: Answer[]; names: string[]; total: number; position: number; field: number[]; onRandom: () => void }) {
  const t = (es: string, en: string) => (lang === "en" ? en : es);
  const players = field.length + 1;
  const beaten = field.filter((x) => x < total).length;
  const percent = field.length ? Math.round((beaten / field.length) * 100) : 100;
  const best = answers.reduce((b, a, i) => (a.points > answers[b].points ? i : b), 0);
  const bestTier = tierFor(answers[best].points);
  const points = answers.map((a) => a.points);
  const record = Math.max(total, ...field);

  // Where everyone finished, in steps of 10, with the player's own step marked.
  const step = 10;
  const buckets = Array.from({ length: LAP / step }, () => 0);
  for (const x of [...field, total]) buckets[Math.min(buckets.length - 1, Math.floor(x / step))]++;
  const mine = Math.min(buckets.length - 1, Math.floor(total / step));
  const tallest = Math.max(...buckets);
  const tally = TIERS.map((tier) => ({ tier, n: answers.filter((a) => tierFor(a.points)?.key === tier.key).length })).filter((x) => x.n);

  return (
    <section className="fr-end">
      <div className="fr-result">
        <div className="fr-result-place">
          <b>P{position}</b>
          <span>{t(`de ${players} jugadores`, `of ${players} players`)}</span>
        </div>
        <div className="fr-result-detail">
          <p>{t(`Hiciste ${total} de ${LAP} y le ganaste al ${percent}% de los jugadores de hoy.`, `You made ${total} of ${LAP} and beat ${percent}% of today's players.`)}</p>
          <p className="fr-record">{t(`Récord del día: ${record} de ${LAP}`, `Today's record: ${record} of ${LAP}`)}</p>
          {bestTier ? (
            <p className="fr-best">
              <Face id={answers[best].id} size={44} />
              <span>
                <small>{t("Tu mejor respuesta", "Your best answer")}</small>
                <b>{names[best]}</b>
                <span className="fr-tier" style={{ "--tier": bestTier.color } as React.CSSProperties}>{tierName(bestTier, lang)} · +{answers[best].points}</span>
              </span>
            </p>
          ) : null}
        </div>
      </div>

      <div className="fr-tally" aria-label={t("Rareza de tus respuestas", "Rarity of your answers")}>
        <div className="fr-tally-row">
          {answers.map((a, i) => (
            <span key={i} style={{ background: tierFor(a.points)?.color ?? "#222" }} title={names[i] || "—"} />
          ))}
        </div>
        <p>
          {tally.map(({ tier, n }) => (
            <span key={tier.key} className="fr-tier" style={{ "--tier": tier.color } as React.CSSProperties}>{n} {tierName(tier, lang)}</span>
          ))}
        </p>
      </div>

      <figure className="fr-dist">
        <svg viewBox={`0 0 ${buckets.length * 20} 64`} preserveAspectRatio="none" role="img" aria-label={t("Dónde terminó cada jugador", "Where every player finished")}>
          {buckets.map((n, i) => {
            const h = n ? Math.max(3, (n / tallest) * 56) : 0;
            return <rect key={i} x={i * 20 + 2} y={60 - h} width={16} height={h} className={i === mine ? "is-mine" : undefined} />;
          })}
          <line x1="0" x2={buckets.length * 20} y1="61" y2="61" />
        </svg>
        <figcaption><span>0</span><span>{t("Dónde terminó cada jugador", "Where every player finished")}</span><span>{LAP}</span></figcaption>
      </figure>

      <ShareResult code={shareCode(day, points, position, players)} day={day} points={points} total={total} position={position} players={players} lang={lang} />
      <button type="button" className="fr-primary" onClick={onRandom}>{t("Seguir jugando en aleatorio", "Keep playing at random")}</button>
      <div className="fr-end-foot">
        <Countdown lang={lang} />
        <Link href="/juegos">{t("← Más quizzes", "← More quizzes")}</Link>
      </div>
    </section>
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
