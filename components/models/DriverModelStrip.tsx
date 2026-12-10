"use client";

import { DEFAULT_MODEL_ID, modelInfo, type ModelDriverSummary } from "@/lib/models";
import { ModelPicker } from "./ModelPicker";
import { useActiveModel, useModelFile } from "./model-store";

type Values = { rank: number | null; careerRating: number | null; peakRating: number | null; sustainedPrime: number | null };

const show = (value: number | null | undefined) => value === null || value === undefined ? "—" : value;

/** The four model numbers on a driver page, for whichever model is selected. */
export function DriverModelStrip({ driverId, initial }: { driverId: string; initial: Values | null }) {
  const [model, pick] = useActiveModel();
  const { data, loading } = useModelFile<Record<string, ModelDriverSummary>>(model, "drivers.json", DEFAULT_MODEL_ID, null);
  const values: Values | null = model === DEFAULT_MODEL_ID ? initial : data?.[driverId] ?? null;
  const name = modelInfo(model)?.name ?? "";
  return <div className="driver-model">
    <ModelPicker value={model} onChange={pick} />
    {values ? <div className={`model-strip${loading ? " model-picker-loading" : ""}`} aria-label={name}>
      <div><span>RANKING HISTÓRICO</span><strong>{values.rank ? `#${values.rank}` : "—"}</strong></div>
      <div><span>ELO DE CARRERA</span><strong>{show(values.careerRating)}</strong></div>
      <div><span>PICO ELO</span><strong>{show(values.peakRating)}</strong></div>
      <div><span>PRIME SOSTENIDO</span><strong>{show(values.sustainedPrime)}</strong></div>
    </div> : <p className="model-picker-note">{loading ? "Cargando…" : `${name} no tiene una estimación para este piloto.`}</p>}
  </div>;
}
