"use client";

import Link from "next/link";
import { DEFAULT_MODEL_ID, modelInfo, type ModelDriverSummary } from "@/lib/models";
import { ModelPicker } from "./ModelPicker";
import { useActiveModel, useModelFile } from "./model-store";

export type TeamModelDriver = { id: string; name: string; href: string; years: string };
type Elo = { careerRating: number; peakSeason: number | null; expectedWins: number | null; observedWins: number | null; winsAboveExpected: number | null };

/** "Sus pilotos según el modelo" on a constructor page, ranked by the selected model. */
export function TeamModelList({ team, drivers, initial }: { team: string; drivers: TeamModelDriver[]; initial: Record<string, Elo> }) {
  const [model, pick] = useActiveModel();
  const { data, loading } = useModelFile<Record<string, ModelDriverSummary>>(model, "drivers.json", DEFAULT_MODEL_ID, null);
  const source: Record<string, Elo> = model === DEFAULT_MODEL_ID ? initial : Object.fromEntries(
    Object.entries(data ?? {}).filter(([, d]) => d.careerRating !== null).map(([id, d]) => [id, { ...d, careerRating: d.careerRating as number }])
  );
  const rated = drivers.filter(d => source[d.id]).map(d => ({ ...d, elo: source[d.id] })).sort((a, b) => b.elo.careerRating - a.elo.careerRating);
  const top = rated.slice(0, 10);
  const max = top[0]?.elo.careerRating ?? 2000, min = Math.floor(((top.at(-1)?.elo.careerRating ?? 1400) - 60) / 50) * 50;
  return <>
    <p className="team-lead">ELO retrospectivo del {modelInfo(model)?.name}: mide a cada piloto contra sus rivales y su auto, carrera por carrera. Los {top.length} mejores de {rated.length}, con cifras de toda su carrera.</p>
    <ModelPicker value={model} onChange={pick} />
    <ol className={`team-elo${loading ? " model-picker-loading" : ""}`}>{top.map((d, i) => <li key={d.id}>
      <Link prefetch={false} href={d.href}>
        <span className="team-winner-rank">{i + 1}</span>
        <span className="team-elo-name"><strong>{d.name}</strong><small>{d.years} con {team}{d.elo.peakSeason ? ` · pico en ${d.elo.peakSeason}` : ""}</small></span>
        <span className="team-elo-bar"><span style={{ width: `${Math.max(4, (d.elo.careerRating - min) / Math.max(1, max - min) * 100)}%` }} /></span>
        <span className="team-elo-value"><b>{Math.round(d.elo.careerRating)}</b><small>ELO</small></span>
        <span className="team-elo-xw">{d.elo.observedWins !== null && d.elo.expectedWins !== null ? <><b className={(d.elo.winsAboveExpected ?? 0) >= 0 ? "is-up" : "is-down"}>{(d.elo.winsAboveExpected ?? 0) >= 0 ? "+" : ""}{(d.elo.winsAboveExpected ?? 0).toFixed(1)}</b><small>{d.elo.observedWins} victorias · {d.elo.expectedWins.toFixed(1)} esperadas</small></> : null}</span>
      </Link>
    </li>)}</ol>
  </>;
}
