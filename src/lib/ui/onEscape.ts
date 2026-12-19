// src/lib/ui/onEscape.ts
//
// A full-screen layer of mine (the document viewer, the announcement PDF viewer) takes Escape for itself: I stop the key on its way down, so no other handler of the page (the search window closes on Escape) sees it. Returns the function that lets go.
// (A picture opened from a card is no longer one of these: it uses the shared PictureLightbox of dsp-shared, whose viewer keeps its own Escape.)

export function onEscape(target: EventTarget, close: () => void): () => void {
  const handler = (e: Event) => {
    if ((e as KeyboardEvent).key !== "Escape") return;
    e.preventDefault();
    e.stopImmediatePropagation();
    close();
  };
  target.addEventListener("keydown", handler, { capture: true });
  return () => target.removeEventListener("keydown", handler, { capture: true });
}
