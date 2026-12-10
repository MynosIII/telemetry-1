"use client";

import Link from "next/link";
import { DEFAULT_MODEL_ID, modelInfo, type ModelDriverSummary } from "@/lib/models";
import { useFavoriteModel, useModelFile } from "./model-store";

type Leader = { id: string; name: string; careerRating: number };

/** Home ranking chart: the eight best career ELOs of the person's favorite model. */
export function HomeEloChart({ initial, en, head, sub, retro, archive }: { initial: Leader[]; en: boolean; head: string; sub: string; retro: string; archive: string }) {
  const model = useFavoriteModel();
  const { data } = useModelFile<Record<string, ModelDriverSummary>>(model, "drivers.json", DEFAULT_MODEL_ID, null);
  const leaders: Leader[] = model !== DEFAULT_MODEL_ID && data
    ? Object.entries(data).filter(([, d]) => d.careerRating !== null).map(([id, d]) => ({ id, name: d.name, careerRating: d.careerRating as number })).sort((a, b) => b.careerRating - a.careerRating).slice(0, 8)
    : initial;
  const high = Math.ceil((leaders[0]?.careerRating ?? 2000) / 50) * 50;
  const low = Math.floor(((leaders.at(-1)?.careerRating ?? 1500) - 100) / 100) * 100;
  const info = modelInfo(model !== DEFAULT_MODEL_ID && !data ? DEFAULT_MODEL_ID : model);
  return <figure className="telemetry-chart">
    <figcaption className="chart-head"><span>{head} — {(en ? info?.nameEn : info?.name)?.toUpperCase()}</span><b>{sub}</b></figcaption>
    <div className="chart-area">
      <div className="chart-y" aria-hidden="true">{[1, .75, .5, .25, 0].map((share) => <span key={share}>{Math.round(low + (high - low) * share)}</span>)}</div>
      <ol className="chart-bars">
        {leaders.map((driver) => (
          <li key={driver.id}>
            <Link href={`/pilotos/${driver.id}`} aria-label={`${driver.name}: ELO ${Math.round(driver.careerRating)}`}>
              <b>{Math.round(driver.careerRating)}</b>
              <i style={{ height: `${(driver.careerRating - low) / (high - low) * 100}%` }} />
              <small>{driver.name.replace(/ Jr\.$/, "").split(" ").at(-1)}</small>
            </Link>
          </li>
        ))}
      </ol>
    </div>
    <div className="chart-legend"><span><i /> {retro}</span><span>{archive}</span></div>
  </figure>;
}
