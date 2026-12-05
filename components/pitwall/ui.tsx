"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { COMPOUNDS } from "@/components/replay/tyres";
import type { Compound, Lang } from "@/lib/pitwall/model";

export const LangContext = createContext<Lang>("es");

export function useLang() {
  const lang = useContext(LangContext);
  return { lang, t: (es: string, en: string) => (lang === "en" ? en : es) };
}

export function useDocumentLang(): Lang {
  const [lang, setLang] = useState<Lang>("es");
  useEffect(() => setLang(document.documentElement.lang === "en" ? "en" : "es"), []);
  return lang;
}

const LABELS: Record<Compound, [string, string]> = {
  SOFT: ["Blando", "Soft"], MEDIUM: ["Medio", "Medium"], HARD: ["Duro", "Hard"], INTERMEDIATE: ["Intermedio", "Intermediate"], WET: ["Lluvia", "Wet"]
};

export function compoundLabel(compound: Compound, lang: Lang) {
  return LABELS[compound][lang === "en" ? 1 : 0];
}

export function Tyre({ compound, age, size }: { compound: Compound; age?: number; size?: "lg" }) {
  const { lang } = useLang();
  const info = COMPOUNDS[compound];
  return (
    <span className={`tyre-chip${size === "lg" ? " pw-tyre-lg" : ""}`} title={compoundLabel(compound, lang)}>
      <b style={{ borderColor: info.color, color: info.color }}>{info.letter}</b>
      {age !== undefined ? <small>{age}</small> : null}
    </span>
  );
}

export function SpeedControl({ speed, setSpeed, options = [1, 2, 4] }: { speed: number; setSpeed: (value: number) => void; options?: number[] }) {
  const { t } = useLang();
  return (
    <div className="pw-speed" role="group" aria-label={t("Velocidad", "Speed")}>
      <button type="button" aria-pressed={speed === 0} onClick={() => setSpeed(speed === 0 ? 1 : 0)} aria-label={speed === 0 ? t("Reanudar", "Resume") : t("Pausa", "Pause")}>
        {speed === 0 ? "▶" : "❚❚"}
      </button>
      {options.map((option) => (
        <button type="button" key={option} aria-pressed={speed === option} onClick={() => setSpeed(option)}>×{option}</button>
      ))}
    </div>
  );
}

export function secondsToClock(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
