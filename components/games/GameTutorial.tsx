"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import "./tutorial.css";

/**
 * Intro tutorial for the games: short clips recorded from the real game
 * (scripts/tutorial-clips.mjs) with one line each. Opens by itself the first
 * time someone plays and can be reopened with <TutorialButton>.
 */
export type TutorialStep = {
  /** Clip name in public/juegos/tutorial: <clip>-d.mp4 (desktop) and <clip>-m.mp4 (phone), each with a .jpg poster. */
  clip: string;
  es: [title: string, text: string];
  en: [title: string, text: string];
};

const OPEN_EVENT = "telemetry-one:tutorial";
const seenKey = (id: string) => `telemetry-one:tutorial:${id}`;

function readSeen(id: string) {
  try {
    return localStorage.getItem(seenKey(id)) === "1";
  } catch {
    return true;
  }
}

function markSeen(id: string) {
  try {
    localStorage.setItem(seenKey(id), "1");
  } catch {
    // Private mode: the tutorial will show again next time.
  }
}

function useLang() {
  const [lang, setLang] = useState<"es" | "en">("es");
  useEffect(() => setLang(document.documentElement.lang === "en" ? "en" : "es"), []);
  return { lang, t: (es: string, en: string) => (lang === "en" ? en : es) };
}

export function TutorialButton({ id, className }: { id: string; className?: string }) {
  const { t } = useLang();
  return (
    <button type="button" className={className ?? "tut-open"} onClick={() => window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }))}>
      {t("Ver tutorial", "Watch tutorial")}
    </button>
  );
}

export function GameTutorial({ id, name, steps }: { id: string; name: string; steps: TutorialStep[] }) {
  const { lang, t } = useLang();
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [step, setStep] = useState(0);
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState(false);
  const [still, setStill] = useState(false);

  const show = useCallback(() => {
    setStep(0);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    markSeen(id);
    setOpen(false);
  }, [id]);

  useEffect(() => {
    const phoneQuery = window.matchMedia("(max-width: 700px)");
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setPhone(phoneQuery.matches);
      setStill(motionQuery.matches);
    };
    sync();
    phoneQuery.addEventListener("change", sync);
    const onOpen = (event: Event) => {
      if ((event as CustomEvent<string>).detail === id) show();
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    if (!readSeen(id)) show();
    return () => {
      phoneQuery.removeEventListener("change", sync);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, [id, show]);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
  }, [open]);

  // Restart the clip whenever the step or the layout changes.
  useEffect(() => {
    const node = video.current;
    if (!node || !open) return;
    node.load();
    if (!still) node.play().catch(() => {});
  }, [step, phone, open, still]);

  const current = steps[step];
  const last = step === steps.length - 1;
  const [title, text] = lang === "en" ? current.en : current.es;
  const src = `/juegos/tutorial/${current.clip}-${phone ? "m" : "d"}`;

  return (
    <dialog
      ref={dialog}
      className="tut"
      aria-labelledby={`tut-${id}-title`}
      onCancel={(event) => { event.preventDefault(); close(); }}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight" && !last) setStep(step + 1);
        if (event.key === "ArrowLeft" && step > 0) setStep(step - 1);
      }}
    >
      {open ? (
        <div className="tut-box">
          <div className="tut-head">
            <h2 id={`tut-${id}-title`}>{t(`Cómo se juega ${name}`, `How to play ${name}`)}</h2>
            <button type="button" className="tut-skip" onClick={close}>{t("Saltar tutorial", "Skip tutorial")}</button>
          </div>
          <div className={`tut-media${phone ? " is-phone" : ""}`}>
            <video
              ref={video}
              key={src}
              poster={`${src}.jpg`}
              muted
              loop
              playsInline
              autoPlay={!still}
              controls={still}
              preload="auto"
              aria-label={title}
            >
              <source src={`${src}.mp4`} type="video/mp4" />
            </video>
          </div>
          <div className="tut-copy" aria-live="polite">
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
          <div className="tut-foot">
            <ol className="tut-steps" aria-label={t(`Paso ${step + 1} de ${steps.length}`, `Step ${step + 1} of ${steps.length}`)}>
              {steps.map((s, i) => (
                <li key={s.clip}>
                  <button type="button" aria-current={i === step ? "step" : undefined} aria-label={t(`Paso ${i + 1}`, `Step ${i + 1}`)} onClick={() => setStep(i)} />
                </li>
              ))}
            </ol>
            <div className="tut-nav">
              {step > 0 ? <button type="button" className="tut-back" onClick={() => setStep(step - 1)}>{t("Anterior", "Back")}</button> : null}
              <button type="button" className="tut-next" autoFocus onClick={() => (last ? close() : setStep(step + 1))}>
                {last ? t("Jugar", "Play") : t("Siguiente", "Next")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
