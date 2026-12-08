import Link from "next/link";
import type { ReactNode } from "react";
import { SiteNav } from "@/components/SiteNav";
import { getLang } from "@/lib/server-i18n";

/**
 * The way out of a game. Games drop the full site header to give the board room,
 * so this keeps the site's sections one click away: inline on wide screens,
 * behind a "Menú" toggle (plus a direct "← Juegos") on phones.
 */
export async function GameNav({ children }: { children?: ReactNode }) {
  const lang = await getLang();
  const en = lang === "en";
  return (
    <div className="game-nav">
      <div className="game-nav-inline"><SiteNav lang={lang} /></div>
      {children}
      <Link className="game-nav-back" href="/juegos">← {en ? "Games" : "Juegos"}</Link>
      <details className="game-nav-menu">
        <summary>{en ? "Menu" : "Menú"}</summary>
        <div className="game-nav-panel"><SiteNav lang={lang} /></div>
      </details>
    </div>
  );
}
