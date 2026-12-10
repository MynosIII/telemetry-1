"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { DEFAULT_MODEL_ID } from "@/lib/models";
import { useFavoriteModel } from "./model-store";

/** Server-rendered pages that pick the model by URL (?modelo=) open on the person's favorite when none is given. */
export function FavoriteModelRedirect({ param = "modelo" }: { param?: string }) {
  const favorite = useFavoriteModel();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  useEffect(() => {
    if (search.has(param) || favorite === DEFAULT_MODEL_ID) return;
    const next = new URLSearchParams(search.toString());
    next.set(param, favorite);
    router.replace(`${pathname}?${next}`, { scroll: false });
  }, [favorite, param, pathname, router, search]);
  return null;
}
