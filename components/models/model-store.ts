"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { DEFAULT_MODEL_ID, isAvailableModel } from "@/lib/models";

/**
 * The person's favorite model. It lives in localStorage (shared with the ranking lab, same origin)
 * and, when signed in, in the account. The favorite is the default on every ficha and in the ranking.
 */
export const FAVORITE_KEY = "t1:modelo-favorito";
const EVENT = "t1-model-favorite";

function read(): string {
  try {
    const value = window.localStorage.getItem(FAVORITE_KEY);
    return isAvailableModel(value) ? value : DEFAULT_MODEL_ID;
  } catch {
    return DEFAULT_MODEL_ID;
  }
}

function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => { if (event.key === FAVORITE_KEY) listener(); };
  window.addEventListener(EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useFavoriteModel() {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_MODEL_ID);
}

/** Stores locally; the account copy is written by the caller when signed in (see setFavoriteModel). */
export function storeFavoriteModel(id: string) {
  if (!isAvailableModel(id)) return;
  try { window.localStorage.setItem(FAVORITE_KEY, id); } catch { /* private mode */ }
  window.dispatchEvent(new Event(EVENT));
}

export async function setFavoriteModel(id: string, signedIn: boolean) {
  storeFavoriteModel(id);
  if (!signedIn) return;
  await fetch("/api/me/model", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: id })
  }).catch(() => null);
}

/**
 * The model the fichas show: the favorite until the person picks another one. The pick is shared by every
 * widget on the page (strip, chart, tables), so they always agree.
 */
let picked: string | null = null;
const pickListeners = new Set<() => void>();
function subscribePick(listener: () => void) { pickListeners.add(listener); return () => { pickListeners.delete(listener); }; }
export function pickModel(id: string | null) {
  picked = id && isAvailableModel(id) ? id : null;
  pickListeners.forEach(listener => listener());
}

export function useActiveModel() {
  const favorite = useFavoriteModel();
  const current = useSyncExternalStore(subscribePick, () => picked, () => null);
  return [current ?? favorite, pickModel, favorite] as const;
}

const cache = new Map<string, Promise<unknown>>();

/** Fetches a file under /models/<model>/, once per page. Resolves to null when the model has no data for it. */
export function loadModelFile<T>(model: string, file: string): Promise<T | null> {
  const key = `${model}/${file}`;
  if (!cache.has(key)) {
    cache.set(key, fetch(`/models/${model}/${file}`).then(r => r.ok ? r.json() : null).catch(() => null));
  }
  return cache.get(key) as Promise<T | null>;
}

/** Loads a per-model file for the active model; `initial` is the server-rendered default model's copy. */
export function useModelFile<T>(model: string, file: string | null, initialModel: string, initial: T | null) {
  const [state, setState] = useState<{ key: string; data: T | null } | null>(null);
  const key = `${model}/${file}`;
  useEffect(() => {
    if (!file || model === initialModel) return;
    let live = true;
    loadModelFile<T>(model, file).then(data => { if (live) setState({ key, data }); });
    return () => { live = false; };
  }, [model, file, initialModel, key]);
  if (!file || model === initialModel) return { data: initial, loading: false };
  if (state?.key !== key) return { data: null, loading: true };
  return { data: state.data, loading: false };
}
