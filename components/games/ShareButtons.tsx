"use client";

import { useRef, useState } from "react";

type Saved = { url: string; id: string | null };

type Props = {
  /** What to post to `endpoint` the first time a button is pressed. Ignored when `id` is given. */
  payload?: unknown;
  /** Already saved: the buttons only spread the link. */
  id?: string;
  /** POST endpoint that answers { id }. */
  endpoint: string;
  /** The shared page is `${pageBase}/<id>`. Plain strings, so server pages can render the buttons too. */
  pageBase: string;
  /** The picture is `${endpoint}/<id>/imagen?${imageQuery}`; the Instagram format adds formato=ig. */
  imageQuery?: string;
  /** Where the link points if saving fails (no database). */
  fallback: string;
  text: string;
  label: string;
  file: string;
  lang?: "es" | "en";
  className?: string;
};

/**
 * Share buttons for a game moment (a PitWall race, an Escudería team). The first press saves it and gets its own
 * link, whose preview is a picture; the same picture in Instagram's 4:5 can be shared or downloaded, since
 * Instagram posts don't show link previews.
 */
export function ShareButtons({ payload, id, endpoint, pageBase, imageQuery = "", fallback, text, label, file, lang = "es", className = "pw-share" }: Props) {
  const t = (es: string, en: string) => (lang === "en" ? en : es);
  const pending = useRef<Promise<Saved> | null>(null);
  const [note, setNote] = useState("");
  const absolute = (path: string) => `${window.location.origin}${path}`;
  const pageFor = (saved: string) => `${pageBase}/${saved}`;

  const save = () => {
    if (id) return Promise.resolve({ url: absolute(pageFor(id)), id });
    pending.current ??= fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data: { id: string }) => ({ url: absolute(pageFor(data.id)), id: data.id }))
      .catch(() => { pending.current = null; return { url: absolute(fallback), id: null }; });
    return pending.current;
  };

  // The tab opens on the click itself (later would be a blocked popup) and goes to the address once the link exists.
  const openWith = (build: (url: string) => string) => {
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    void save().then(({ url }) => {
      if (tab) tab.location.href = build(url);
      else window.location.href = build(url);
    });
  };

  const copy = async () => {
    const { url } = await save();
    try {
      await navigator.clipboard.writeText(url);
      setNote(t("Link copiado.", "Link copied."));
    } catch {
      setNote(url);
    }
  };

  const image = async () => {
    setNote(t("Preparando la imagen…", "Preparing the image…"));
    const { id: saved, url } = await save();
    const failed = t("No se pudo crear la imagen. Probá de nuevo.", "Couldn't make the image. Try again.");
    if (!saved) { setNote(failed); return; }
    try {
      const response = await fetch(`${endpoint}/${saved}/imagen?formato=ig${imageQuery ? `&${imageQuery}` : ""}`);
      if (!response.ok) throw new Error(String(response.status));
      const blob = await response.blob();
      const png = new File([blob], `${file}-${saved}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [png] })) {
        await navigator.share({ files: [png], text: `${text} ${url}` }).catch(() => undefined);
      } else {
        const href = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = href;
        anchor.download = png.name;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(href), 2000);
      }
      setNote("");
    } catch {
      setNote(failed);
    }
  };

  return (
    <div className={className}>
      <span>{label}</span>
      <button type="button" className="pw-button" onClick={() => openWith((url) => `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`)}>X</button>
      <button type="button" className="pw-button" onClick={() => openWith((url) => `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`)}>WhatsApp</button>
      <button type="button" className="pw-button" onClick={copy}>{t("Copiar link", "Copy link")}</button>
      <button type="button" className="pw-button" onClick={image}>{t("Imagen para Instagram", "Image for Instagram")}</button>
      {note ? <small role="status">{note}</small> : null}
    </div>
  );
}
