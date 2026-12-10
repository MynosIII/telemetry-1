"use client";

import { DEFAULT_MODEL_ID, modelInfo, type ModelCar } from "@/lib/models";
import { ModelPicker } from "./ModelPicker";
import { useActiveModel, useModelFile } from "./model-store";

const pct = (value: number) => `${(value * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })}%`;

/** A chassis seen by the selected model: sustained dominance, its rank and its win probability race by race. */
export function CarModelPanel({ carId, initial }: { carId: string; initial: ModelCar | null }) {
  const [model, pick] = useActiveModel();
  const { data: car, loading } = useModelFile<ModelCar>(model, `cars/${carId}.json`, DEFAULT_MODEL_ID, initial);
  const name = modelInfo(model)?.name ?? "";
  const points = car?.points ?? [];
  const high = Math.max(.1, ...points.map(p => p[2]));
  const x = (i: number) => 40 + (points.length > 1 ? i / (points.length - 1) : .5) * 740;
  const y = (v: number) => 150 - v / high * 130;
  return <div className={`model-car${loading ? " model-picker-loading" : ""}`}>
    <ModelPicker value={model} onChange={pick} />
    {car ? <>
      <dl>
        <div><dt>Dominio sostenido</dt><dd>{car.dominance.toLocaleString("es-AR")}</dd></div>
        <div><dt>Puesto entre {car.of.toLocaleString("es-AR")} autos</dt><dd>#{car.dominanceRank}</dd></div>
        <div><dt>Pico de victoria esperada</dt><dd>{car.peak.toLocaleString("es-AR", { maximumFractionDigits: 1 })}%</dd></div>
        <div><dt>Grandes Premios</dt><dd>{car.events}</dd></div>
      </dl>
      {points.length > 1 ? <svg viewBox="0 0 800 175" role="img" aria-label={`Probabilidad de victoria del ${car.name} carrera por carrera según el ${name}`}>
        {[0, .5, 1].map(f => <g key={f}><line x1="40" x2="780" y1={y(high * f)} y2={y(high * f)} stroke="#333" /><text x="0" y={y(high * f) + 4}>{pct(high * f)}</text></g>)}
        <polyline points={points.map((p, i) => `${x(i).toFixed(1)},${y(p[2]).toFixed(1)}`).join(" ")} fill="none" stroke="#e10600" strokeWidth="2.5" />
        <text x="40" y="172">{points[0][0]} R{points[0][1]}</text>
        <text x="780" y="172" textAnchor="end">{points.at(-1)![0]} R{points.at(-1)![1]}</text>
      </svg> : null}
      <p className="model-picker-note">Probabilidad de victoria que el {name} le asigna al auto en cada carrera; el dominio sostenido suma esas probabilidades.{car.peakEvent ? ` Su mejor carrera fue ${car.peakEvent} ${car.peakSeason}.` : ""}</p>
    </> : <p className="model-picker-note">{loading ? "Cargando…" : `El ${name} no tiene datos para este auto.`}</p>}
  </div>;
}
