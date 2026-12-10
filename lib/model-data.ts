import { readFile } from "node:fs/promises";
import path from "node:path";
import { cache } from "react";
import { isAvailableModel, type ModelDriverCurve, type ModelDriverSummary } from "./models";

/** Server-side reads of public/models/<id>/ (built by scripts/build-model-summaries.mjs). */
async function readModelFile<T>(model: string, file: string): Promise<T | null> {
  if (!isAvailableModel(model) || !/^[A-Za-z0-9_/-]+\.json$/.test(file) || file.includes("..")) return null;
  try { return JSON.parse(await readFile(path.join(process.cwd(), "public/models", model, file), "utf8")); }
  catch { return null; }
}

export const getModelDrivers = cache((model: string) => readModelFile<Record<string, ModelDriverSummary>>(model, "drivers.json"));
export const getModelDriverCurve = cache((model: string, id: string) =>
  /^[A-Za-z0-9_-]+$/.test(id) ? readModelFile<ModelDriverCurve>(model, `drivers/${id}.json`) : Promise.resolve(null));
