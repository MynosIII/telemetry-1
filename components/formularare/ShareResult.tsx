"use client";

import { useState } from "react";
import { dayNumber, type Lang } from "@/lib/formularare/game";
import { shareText } from "@/lib/formularare/share";

/**
 * Share buttons for a finished day. The link carries the scores (not the answers) and its preview is a picture
 * of them; the same picture in 4:5 goes to Instagram, which doesn't show link previews.
 */
export function ShareResult({ code, day, points, total, position, players, lang }: { code: string; day: string; points: number[]; total: number; position: number; players: number; lang: Lang }) {
  const t = (es: string, en: string) => (lang === "en" ? en : es);
  const [note, setNote] = useState("");
  const url = () => `${window.location.origin}/juegos/formularare/r/${encodeURIComponent(code)}`;
  const text = shareText(day, points, total, position, players, lang);

  const open = (href: string) => {
    // With "noopener" window.open always returns null, so the opener is cut by hand instead.
    const tab = window.open(href, "_blank");
    if (tab) tab.opener = null;
    else window.location.href = href;
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${text}\n${url()}`);
      setNote(t("Resultado copiado.", "Result copied."));
    } catch {
      setNote(url());
    }
  };

  const image = async () => {
    setNote(t("Preparando la imagen…", "Preparing the image…"));
    try {
      const response = await fetch(`/api/formularare/imagen?c=${encodeURIComponent(code)}&formato=ig&lang=${lang}`);
      if (!response.ok) throw new Error(String(response.status));
      const blob = await response.blob();
      const file = new File([blob], `formularare-${dayNumber(day)}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: `${text}\n${url()}` }).catch(() => undefined);
      } else {
        const href = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = href;
        anchor.download = file.name;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(href), 2000);
      }
      setNote("");
    } catch {
      setNote(t("No se pudo crear la imagen. Probá de nuevo.", "Couldn't make the image. Try again."));
    }
  };

  return (
    <div className="fr-share">
      <pre className="fr-share-text">{text}</pre>
      <div className="fr-share-buttons">
        <button type="button" className="fr-button" onClick={() => open(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url())}`)}>X</button>
        <button type="button" className="fr-button" onClick={() => open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url()}`)}`)}>WhatsApp</button>
        <button type="button" className="fr-button" onClick={copy}>{t("Copiar resultado", "Copy result")}</button>
        <button type="button" className="fr-button" onClick={image}>{t("Imagen para Instagram", "Image for Instagram")}</button>
      </div>
      {note ? <small role="status">{note}</small> : null}
    </div>
  );
}
