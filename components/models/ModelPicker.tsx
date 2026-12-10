"use client";

import { useEffect } from "react";
import { AVAILABLE_MODELS, modelInfo } from "@/lib/models";
import { useAccount } from "@/components/account/account-store";
import { setFavoriteModel, storeFavoriteModel, useFavoriteModel } from "./model-store";

/** Keeps the browser's favorite in step with the account's once the account loads. */
export function useAccountFavoriteSync() {
  const account = useAccount();
  const remote = account?.user ? account.favoriteModel : null;
  useEffect(() => { if (remote) storeFavoriteModel(remote); }, [remote]);
  return Boolean(account?.user);
}

/**
 * Model switch shown on fichas: one button per model plus a star to make it the default everywhere.
 * `value` is the model the ficha shows; `onChange` switches only this page.
 */
export function ModelPicker({ value, onChange, en = false, note }: { value: string; onChange: (id: string) => void; en?: boolean; note?: string }) {
  const favorite = useFavoriteModel();
  const signedIn = useAccountFavoriteSync();
  const active = modelInfo(value);
  if (AVAILABLE_MODELS.length < 2) return null;
  return <div className="model-picker">
    <div className="model-picker-options" role="group" aria-label={en ? "Rating model" : "Modelo de rating"}>
      {AVAILABLE_MODELS.map(model => {
        const isFavorite = favorite === model.id;
        const label = en ? model.nameEn : model.name;
        return <span className="model-picker-option" key={model.id}>
          <button type="button" aria-pressed={model.id === value} onClick={() => onChange(model.id)}>{label} <small>{model.short}</small></button>
          <button type="button" className="model-picker-star" aria-pressed={isFavorite}
            aria-label={isFavorite ? (en ? `${label} is your favorite model` : `${label} es tu modelo favorito`) : (en ? `Make ${label} your default model` : `Usar ${label} por defecto`)}
            title={isFavorite ? (en ? "Your favorite model" : "Tu modelo favorito") : (en ? "Make it your default" : "Marcar como favorito")}
            onClick={() => { void setFavoriteModel(model.id, signedIn); onChange(model.id); }}>{isFavorite ? "★" : "☆"}</button>
        </span>;
      })}
    </div>
    {active ? <p className="model-picker-note">{en ? active.descriptionEn : active.description}{note ? ` ${note}` : ""}</p> : null}
  </div>;
}

/** Mounted on pages without a picker (the ranking frame) so the account's favorite reaches the lab. */
export function ModelFavoriteSync() {
  useAccountFavoriteSync();
  return null;
}
