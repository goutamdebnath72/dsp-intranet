// src/tools/dsphistory/HeadsTab.tsx
//
// TAB "HEADS OF DSP" of the story card: every head of the plant from 1956 in the strict order he took charge, each as a portrait in a vertical oval with the tenure beside it in colour.
// The data is heads.ts; the portraits are rows of the database, served to signed-in people at /api/md-portrait/<id> (src/lib/mdPortraits/). The tab itself opens only for a signed-in reader (HeadsGate.tsx); where a portrait still cannot be shown (not loaded yet, or the
// session ended) the oval shows the head's initials, so the list is complete either way.
//   * Every oval has the same shape: a 3 : 4 picture (the stored portraits are all 3 : 4) cut to an ellipse, with a ring whose colour is the decade the head took charge in.
//   * The tenure is two coloured pills, green FROM and red TO (or TO NOW for the head in charge), then how long it was, in blue.
//   * The portrait opens larger over the page (dsp-shared PictureLightbox, the one viewer of all the apps), and, as every picture of the app, cannot be dragged, saved or printed (data-photo, dsp-shared ImageGuard).
"use client";

import React, { useEffect, useRef, useState } from "react";
import { Users } from "lucide-react";
import { PictureLightbox, lightboxOpener, type LightboxPicture } from "dsp-shared/PictureLightbox";
import { HEADS, again, dayText, decadeOf, initialsOf, lengthOf, numberOf, portraitSrc, tenureText, type MdHead } from "./heads";

/** The ring of an oval, by the decade the head took charge in: a warm-to-cool run, so that the list reads as a timeline from 1956 to now. */
const RING: Record<number, string> = {
  1950: "from-amber-400 to-orange-500", 1960: "from-orange-500 to-rose-500", 1970: "from-rose-500 to-fuchsia-500", 1980: "from-fuchsia-500 to-violet-500",
  1990: "from-violet-500 to-indigo-500", 2000: "from-indigo-500 to-sky-500", 2010: "from-sky-500 to-teal-500", 2020: "from-teal-500 to-emerald-500",
};

function Oval({ head }: { head: MdHead }) {
  const [big, setBig] = useState(false);
  const [missing, setMissing] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // a picture that failed before React took over the page has already fired its error: look at it once more
  useEffect(() => { const el = img.current; if (el && el.complete && el.naturalWidth === 0) setMissing(true); }, []);
  const src = portraitSrc(head.id);
  const ring = RING[decadeOf(head)] ?? RING[2020];
  const label = `${head.name}, ${tenureText(head)}`;
  // The portrait as the shared viewer shows it. The opener carries it (lightboxOpener), so that all the portraits of the page are one set and the viewer's arrows walk through them: no code of mine for that.
  const pic: LightboxPicture = { src, alt: label, title: head.name, tag: `${head.from.slice(0, 4)} – ${head.to ? head.to.slice(0, 4) : "now"}` };
  const face = (
    <span className="relative block aspect-[3/4] w-28 overflow-hidden rounded-[50%] bg-gradient-to-b from-slate-200 to-slate-300 ring-2 ring-white sm:w-32">
      <span aria-hidden="true" data-head-initials className="absolute inset-0 flex items-center justify-center text-3xl font-extrabold tracking-wide text-slate-500">{initialsOf(head.name)}</span>
      {!missing && (
        // eslint-disable-next-line @next/next/no-img-element
        <img ref={img} src={src} alt={label} loading="lazy" decoding="async" onError={() => setMissing(true)} className="absolute inset-0 h-full w-full object-cover" />
      )}
    </span>
  );
  return (
    <div className="relative shrink-0" data-photo={`md-${head.id}`}>
      {missing ? (
        <span className={`block rounded-[50%] bg-gradient-to-br p-1 shadow-md ${ring}`}>{face}</span>
      ) : (
        <>
          <button type="button" {...lightboxOpener(pic)} onClick={() => setBig(true)} aria-label={`${label}: view the portrait larger`} data-head-photo={head.id} className={`block rounded-[50%] bg-gradient-to-br p-1 shadow-md ${ring}`}>{face}</button>
          <PictureLightbox picture={big ? pic : null} onClose={() => setBig(false)} />
        </>
      )}
      <span data-head-no className="absolute -left-1 bottom-3 flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-zinc-700 via-zinc-900 to-black ring-2 ring-amber-400 shadow-[0_0_0_0.1875rem_rgba(251,191,36,0.25),0_0.375rem_0.875rem_rgba(0,0,0,0.35)]">
        <span className="sr-only">Number </span>
        <span aria-hidden="true" className="bg-gradient-to-b from-amber-200 via-yellow-400 to-amber-600 bg-clip-text text-base font-black leading-none tabular-nums text-transparent">{numberOf(HEADS, head.id)}</span>
      </span>
    </div>
  );
}

function Tenure({ head }: { head: MdHead }) {
  const length = lengthOf(head);
  return (
    <div className="mt-2 space-y-1.5" data-head-tenure>
      <div className="flex flex-wrap items-center gap-1.5">
        <span data-tenure-from className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-extrabold text-emerald-900"><span className="mr-1 text-[0.625rem] uppercase tracking-widest text-emerald-700">From</span>{dayText(head.from)}</span>
        {head.to
          ? <span data-tenure-to className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-extrabold text-rose-900"><span className="mr-1 text-[0.625rem] uppercase tracking-widest text-rose-700">To</span>{dayText(head.to)}</span>
          : <span data-tenure-to className="rounded-full bg-teal-100 px-2.5 py-1 text-xs font-extrabold text-teal-900"><span className="mr-1 text-[0.625rem] uppercase tracking-widest text-teal-700">To</span>now, in charge</span>}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {length && <span data-tenure-length className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[0.6875rem] font-extrabold text-sky-900">{length} in the chair</span>}
        {again(HEADS, head.id) && <span data-tenure-again className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[0.6875rem] font-extrabold text-amber-900">second time in charge</span>}
      </div>
    </div>
  );
}

export function HeadsTab() {
  return (
    <div role="tabpanel" id="dsphistory-panel-heads" aria-labelledby="dsphistory-tabs" className="space-y-3">
      <p className="flex items-start gap-2 rounded-2xl border border-rose-100 bg-rose-50/70 px-3 py-2 text-xs leading-relaxed text-slate-700">
        <Users size={15} className="mt-px shrink-0 text-rose-700" aria-hidden="true" />
        <span>
          <strong>The heads of the plant, in the order they took charge.</strong> {HEADS.length} heads from {HEADS[0].from.slice(0, 4)} to now, from the portraits framed in the Managing Director&apos;s conference room, each with the dates he served.
          The portraits are kept in the plant&apos;s database and shown to signed-in employees only.
        </span>
      </p>
      <ol className="grid gap-3 lg:grid-cols-2" data-heads>
        {HEADS.map((h) => (
          <li key={h.id}>
            <article data-head={h.id} className="flex h-full items-center gap-4 rounded-3xl border border-slate-200 bg-white/85 p-3 pl-4 shadow-xs">
              <Oval head={h} />
              <div className="min-w-0">
                <h4 className="text-lg font-extrabold leading-snug text-slate-900">{h.name}</h4>
                {h.aka && <p className="text-[0.6875rem] italic text-slate-500">{h.aka}</p>}
                <Tenure head={h} />
                {h.note && <p className="mt-1.5 text-[0.6875rem] leading-relaxed text-slate-500">{h.note}</p>}
              </div>
            </article>
          </li>
        ))}
      </ol>
    </div>
  );
}
