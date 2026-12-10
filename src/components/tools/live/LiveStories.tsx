// src/components/tools/live/LiveStories.tsx
//
// A live wall of headline cards, each one a roller in the manner of a departure board: I made it keep itself current, and the screen never jumps.
//   - One story, one card. A card is a story (src/lib/live/rss.ts, mergeFeeds): the same event from several papers is one card, shown under the identity of the FIRST report and by the LATEST headline,
//     with the other papers named. Cards are ordered by when their story began, newest first, and a card never changes its place when its story develops.
//   - A card turns like a drum about an axis behind it. When its story develops (another paper adds a later headline) THAT card alone rolls: the old headline turns up and away, the new one turns in from
//     below, and the card says "Updated" and where the story began. A new story rolls in at the top, the others gliding down a card's height; a story that leaves rolls away. On first showing, the cards
//     roll in one after another. I stagger several rolling at once 140 ms apart, never together, and only transforms and opacity move (smooth, no layout shifts).
//   - Every card has the same height (a picture box of 180 x 120, two lines of headline, three on a phone; the whole headline is in its tooltip), so a roll never changes the size of anything around it.
//   - While you are READING (the pointer is over the list, a link has the keyboard focus, or you have scrolled down) I HOLD arrivals and developments, so that nothing turns under your hand: a small
//     pill, "2 new · 1 updated", floats at the top (taking no room in the list); click it, or take the pointer away at the top, and the cards roll.
//   - Priority news (a death of a renowned person, a big accident, a diplomatic visit, a record of the market: src/lib/live/priority.ts) stands first and has a chip saying which, and where (West Bengal, India, the world; a visit: to India, or the PM abroad).
//   - Every card has a picture at its left, 180 x 120 (3:2, the shape I measured on a news page; 126 x 84 on a phone; the picture is cropped to it, never stretched): the paper's own, made small and kept by the intranet's route (src/app/api/live/thumb). A story with no picture is not shown at all, in any tab, priority news and Steel included (news.ts applyFacts; a card whose picture fails to load goes too).
//   - A headline in Hindi is marked as Hindi for the screen reader and the font (the Steel tab and the Business tab carry Hindi headlines among English ones).
//   - Times ("12 min ago") tick on their own every 15 seconds. Reduced-motion users get the same cards with a plain fade and no turning.
// The data and their refresh belong to the card (NewsCard.tsx, useLive); this component only shows them. Nothing typed is sent anywhere.
"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, RotateCw } from "lucide-react";
import { DateTime } from "luxon";
import { diffStories, storyKey, type FeedItem } from "@/lib/live/rss";
import { thumbSrc } from "@/lib/live/thumb";
import { ago } from "@/lib/live/ago";

/** How long a story keeps its NEW chip after it comes in. */
export const NEW_CHIP_MS = 90_000;
/** A story newer than this has its time shown in green. */
export const RECENT_MIN = 30;
/** A card names at most this many of the other papers that carried its story, then says how many more (a news told by fifty papers is one card). */
export const ALSO_NAMED = 3;
/** The pause between one rolling card and the next, in seconds. */
export const ROLL_STAGGER = 0.14;
/** The pause between one card and the next when the wall is first shown, in seconds. */
export const FIRST_STAGGER = 0.07;
/** The radius of the drum in pixels: the card turns about an axis this far behind it, about half its height (the card is 140 pixels high on a larger screen). */
const DRUM = 70;
/** Seconds a roll takes in, and out. */
const ROLL_IN = 0.7, ROLL_OUT = 0.55;
const EASE = [0.4, 0, 0.2, 1] as const;

const CHIP = ["bg-sky-100 text-sky-800", "bg-rose-100 text-rose-800", "bg-emerald-100 text-emerald-800", "bg-violet-100 text-violet-800", "bg-amber-100 text-amber-800", "bg-cyan-100 text-cyan-800"];
/** The chips of priority news: a death of a renowned person, a big accident, a record of the market; and where. */
export const FLAG_LABEL = { demise: "Demise", accident: "Accident", massacre: "Massacre", record: "Record", visit: "Visit" } as const;
export const FLAG_CHIP = { demise: "bg-slate-800", accident: "bg-rose-600", massacre: "bg-red-800", record: "bg-emerald-600", visit: "bg-indigo-600" } as const;
export const SCOPE_LABEL = { wb: "West Bengal", india: "India", world: "World" } as const;
/** A visit says where it is by who goes where: a foreign visitor comes TO India (scope india), the Prime Minister goes ABROAD (scope world). */
export const VISIT_SCOPE_LABEL = { wb: "In West Bengal", india: "To India", world: "PM abroad" } as const;

/** The size of the picture box of a card, in pixels: 180 x 120 (3:2, as I measured on a news page: more height than 16:9 at the same width, and never stretched); on a phone 126 x 84. The same for every card. The route makes the picture twice this, for sharp screens (src/lib/live/thumb.ts). */
export const THUMB_BOX = { w: 180, h: 120 } as const;
export const THUMB_BOX_PHONE = { w: 126, h: 84 } as const;

/**
 * The small picture at the left of a card. The picture is the paper's own, made small by this intranet's route (a few KB, kept by the browser and the host); it loads lazily, so a card that is far down the list costs nothing until it nears the
 * screen, and the box has its size from the start, so nothing moves when it arrives. A story with no picture in its paper's feed (the Google News searches have none), or whose picture could not be had, shows a tile in the colour of its paper
 * with the paper's initial, so that the cards all look alike.
 */
export function Thumb({ image, source, onBroken }: { image?: string | null; source: string; onBroken?: () => void }) {
  const [failed, setFailed] = useState(false);
  const src = thumbSrc(image);
  // the initial of the paper's own name: "The Hindu" is H, not T ("The" begins half the papers)
  const initial = Array.from(source.trim().replace(/^the\s+/i, ""))[0]?.toUpperCase() ?? "";
  return (
    <span aria-hidden="true" className="relative h-[5.25rem] w-[7.875rem] shrink-0 self-center overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200/70 sm:h-[7.5rem] sm:w-[11.25rem]">
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" width={THUMB_BOX.w} height={THUMB_BOX.h} loading="lazy" decoding="async" draggable={false} onError={() => { setFailed(true); onBroken?.(); }} className="h-full w-full object-cover" />
      ) : (
        <span className={`flex h-full w-full items-center justify-center text-3xl font-extrabold ${chipOf(source)}`}>{initial}</span>
      )}
    </span>
  );
}
export const chipOf = (source: string) => CHIP[[...source].reduce((a, c) => a + c.charCodeAt(0), 0) % CHIP.length];

/** Is this story under half an hour old at `now`? With no time I make no claim. */
export function isRecent(iso: string, now: DateTime): boolean {
  if (!iso) return false;
  const d = DateTime.fromISO(iso);
  return d.isValid && now.diff(d, "minutes").minutes < RECENT_MIN;
}

/** True when the headline on the card is a LATER headline than the story's first report, that is, when the story has developed. */
export const isUpdated = (it: FeedItem): boolean => !!it.id && it.id !== it.link;

export type Plan<T> = { kind: "idle" } | { kind: "hold"; added: number; changed: number } | { kind: "apply"; added: T[]; changed: T[] };

/**
 * What to do when a refresh arrives, as a plain decision: nothing (the same cards), hold it (someone is reading and there are new stories or developments, so I say how many), or take it in (nobody is
 * reading). A refresh that only removes stories, or only changes which papers are named, also waits for a moment of no reading, so that nothing changes under the hand.
 */
export function planRefresh<T extends FeedItem>(shown: T[], items: T[], reading: boolean): Plan<T> {
  const { added, removed, changed } = diffStories(shown, items);
  const richer = items.some((i) => { const o = shown.find((s) => storyKey(s) === storyKey(i)); return !!o && o.link === i.link && (o.also ?? []).join("|") !== (i.also ?? []).join("|"); });
  if (!added.length && !removed.length && !changed.length && !richer) return { kind: "idle" };
  if (reading) return added.length || changed.length ? { kind: "hold", added: added.length, changed: changed.length } : { kind: "idle" };
  return { kind: "apply", added, changed };
}

/** "↑ 2 new stories", "↻ 1 updated story", "↑ 2 new · 1 updated" */
export function pillText(added: number, changed: number): string {
  const parts = [added ? `${added} new${changed ? "" : added === 1 ? " story" : " stories"}` : "", changed ? `${changed} updated${added ? "" : changed === 1 ? " story" : " stories"}` : ""].filter(Boolean);
  return `${added ? "↑ " : "↻ "}${parts.join(" · ")}`;
}

/** The seconds each rolling card waits, by the link of the headline it shows: cards that roll together are staggered, in the order of the wall. */
export type Delays = Record<string, number>;

/** The roll of a card: it turns about an axis behind it, in from below and out upward; with reduced motion I use a plain fade. */
export function rollVariants(link: string, calm: boolean) {
  const wait = (d: Delays) => d?.[link] ?? 0;
  return calm
    ? {
        enter: { opacity: 0 },
        center: (d: Delays) => ({ opacity: 1, transition: { delay: wait(d), duration: 0.2 } }),
        exit: (d: Delays) => ({ opacity: 0, transition: { delay: wait(d), duration: 0.2 } }),
      }
    : {
        enter: { rotateX: 90, opacity: 0 },
        center: (d: Delays) => ({ rotateX: 0, opacity: 1, transition: { delay: wait(d), duration: ROLL_IN, ease: EASE } }),
        exit: (d: Delays) => ({ rotateX: -90, opacity: 0, pointerEvents: "none" as const, transition: { delay: wait(d), duration: ROLL_OUT, ease: EASE } }),
      };
}

export function LiveStories({ items, lang, empty, pictureRequired = true }: { items: FeedItem[]; lang?: string; empty: string; pictureRequired?: boolean }) {
  const calm = !!useReducedMotion();
  const [shown, setShown] = useState<FeedItem[]>(items);
  const [pending, setPending] = useState({ added: 0, changed: 0 });
  const [freshAt, setFreshAt] = useState<Record<string, number>>({});
  // First showing: I roll the cards in one after another.
  const [delays, setDelays] = useState<Delays>(() => Object.fromEntries(items.map((it, i) => [it.link, FIRST_STAGGER * i])));
  const [now, setNow] = useState(() => DateTime.now());
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [atTop, setAtTop] = useState(true);
  const [said, setSaid] = useState("");
  const top = useRef<HTMLDivElement>(null);
  const settled = useRef(false);
  // my rule: a story with no picture is not shown, so a card whose picture could not be loaded goes (priority news keeps its tile)
  const [broken, setBroken] = useState<Set<string>>(() => new Set());

  // The clock of the page: I re-read times and chips every 15 seconds.
  useEffect(() => {
    settled.current = true;
    const t = setInterval(() => setNow(DateTime.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  // Is the top of the list in view? If it is scrolled away, I take it that you are reading further down.
  useEffect(() => {
    const el = top.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setAtTop(e.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const reading = hover || focus || !atTop;

  const apply = (next: FeedItem[], added: FeedItem[], changed: FeedItem[]) => {
    // The cards that roll, in the order of the wall, each a beat after the one before. A changed card's OLD headline leaves on the same beat its new one comes in.
    const addedKeys = new Set(added.map(storyKey)), changedKeys = new Set(changed.map(storyKey));
    const d: Delays = {};
    let k = 0;
    for (const it of next) {
      const key = storyKey(it);
      if (!addedKeys.has(key) && !changedKeys.has(key)) continue;
      d[it.link] = k * ROLL_STAGGER;
      const before = shown.find((s) => storyKey(s) === key);
      if (before) d[before.link] = k * ROLL_STAGGER;
      k++;
    }
    setDelays(d);
    setShown(next);
    setPending({ added: 0, changed: 0 });
    if (added.length) {
      const at = Date.now();
      setFreshAt((f) => ({ ...f, ...Object.fromEntries(added.map((a) => [storyKey(a), at])) }));
    }
    if (added.length || changed.length) setSaid(`${added.length ? `${added.length} new ${added.length === 1 ? "story" : "stories"}` : ""}${added.length && changed.length ? ", " : ""}${changed.length ? `${changed.length} updated` : ""}`);
  };

  // A refresh arrived: I take it in at once when nobody is reading, otherwise I hold it and say how many are waiting.
  useEffect(() => {
    const plan = planRefresh(shown, items, reading);
    if (plan.kind === "idle") { if (pending.added || pending.changed) setPending({ added: 0, changed: 0 }); return; }
    if (plan.kind === "hold") { if (plan.added !== pending.added || plan.changed !== pending.changed) setPending({ added: plan.added, changed: plan.changed }); return; }
    apply(items, plan.added, plan.changed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, reading]);

  const showNow = () => {
    const d = diffStories(shown, items);
    apply(items, d.added, d.changed);
    top.current?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "nearest" });
  };

  const visible = pictureRequired ? shown.filter((it) => !broken.has(it.link)) : shown;
  if (!visible.length) return <p className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-4 py-3 text-sm text-slate-600">{empty}</p>;
  const spring = calm ? { duration: 0 } : { type: "spring" as const, stiffness: 340, damping: 32, mass: 0.9 };
  const first = !settled.current;
  const havePending = pending.added > 0 || pending.changed > 0;
  return (
    <div lang={lang}>
      <div ref={top} aria-hidden="true" className="h-px" />
      {/* The pill takes no room in the list: I use a zero-height, sticky holder. */}
      <div className="sticky top-2 z-20 h-0 overflow-visible">
        <AnimatePresence>
          {havePending && (
            <motion.button
              key="pill"
              type="button"
              onClick={showNow}
              initial={calm ? false : { opacity: 0, y: -10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={calm ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.95 }}
              transition={spring}
              className="absolute left-1/2 -top-4 -translate-x-1/2 whitespace-nowrap rounded-full bg-slate-900 px-4 py-1.5 text-xs font-extrabold text-white shadow-xl shadow-slate-900/30 ring-2 ring-white transition hover:bg-slate-800"
            >
              {pillText(pending.added, pending.changed)}
            </motion.button>
          )}
        </AnimatePresence>
      </div>
      <p className="sr-only" role="status" aria-live="polite">{said}</p>
      <ol
        className="relative grid gap-2"
        onPointerEnter={(e) => { if (e.pointerType === "mouse") setHover(true); }}
        onPointerLeave={() => setHover(false)}
        onFocus={() => setFocus(true)}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocus(false); }}
      >
        <AnimatePresence initial={first} mode="popLayout" custom={delays}>
          {visible.map((it) => {
            const id = storyKey(it);
            const at = freshAt[id];
            const isNew = at !== undefined && Date.now() - at < NEW_CHIP_MS;
            const recent = isRecent(it.publishedAt, now);
            const updated = isUpdated(it);
            // Under the headline: where a developed story began, or the other papers that carried it.
            const others = (it.also ?? []).filter((n) => n !== it.firstSource);
            const alsoText = `${others.slice(0, ALSO_NAMED).join(", ")}${others.length > ALSO_NAMED ? ` and ${others.length - ALSO_NAMED} more` : ""}`;
            const began = updated ? `first reported by ${it.firstSource ?? "another paper"}${it.firstAt ? ` ${ago(it.firstAt, now)}` : ""}${others.length ? ` · also ${alsoText}` : ""}` : it.also?.length ? `also in ${(it.also ?? []).slice(0, ALSO_NAMED).join(", ")}${(it.also ?? []).length > ALSO_NAMED ? ` and ${(it.also ?? []).length - ALSO_NAMED} more` : ""}` : "";
            return (
              // The slot has a fixed height, so a roll never changes the size of anything around it; it only glides when cards above it come or go.
              <motion.li key={it.link} layout={calm ? false : "position"} transition={spring} className="relative h-[7.25rem] [perspective:56.25rem] sm:h-[8.75rem]">
                {/* The card: a drum that turns about an axis behind it. The slot gives the perspective, so a card at rest is exactly its own size. */}
                <motion.div
                  custom={delays}
                  variants={rollVariants(it.link, calm)}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  style={calm ? undefined : { originX: 0.5, originY: 0.5, originZ: -DRUM, backfaceVisibility: "hidden" }}
                  className="absolute inset-0"
                >
                  <a href={it.link} target="_blank" rel="noopener noreferrer" title={it.title} className={`group relative flex h-full items-start gap-3 overflow-hidden rounded-2xl border bg-white/90 border-slate-200 px-3.5 py-2.5 shadow-xs transition-[border-color,box-shadow] hover:border-slate-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500`}>
                    {at !== undefined && !calm && <motion.span aria-hidden="true" initial={{ opacity: 0.7 }} animate={{ opacity: 0 }} transition={{ duration: 2.6, ease: "easeOut" }} className="pointer-events-none absolute inset-0 bg-emerald-300/40" />}
                    <Thumb image={it.image} source={it.source} onBroken={() => setBroken((b) => (b.has(it.link) ? b : new Set(b).add(it.link)))} />
                    <span className="relative flex h-full min-w-0 flex-1 flex-col justify-center gap-1.5">
                      <span lang={/[\u0900-\u097F]/.test(it.title) ? "hi" : undefined} className="line-clamp-3 text-sm font-semibold leading-snug text-slate-900 group-hover:underline sm:line-clamp-2">{it.title}</span>
                      <span className="flex min-w-0 flex-nowrap items-center gap-2 overflow-hidden whitespace-nowrap text-xs">
                        {it.flag && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[0.625rem] font-extrabold uppercase tracking-wider text-white ${FLAG_CHIP[it.flag.kind]}`}>{FLAG_LABEL[it.flag.kind]}</span>}
                        {it.flag && it.flag.kind !== "record" && <span className="shrink-0 text-[0.625rem] font-bold uppercase tracking-wider text-slate-500">{(it.flag.kind === "visit" ? VISIT_SCOPE_LABEL : SCOPE_LABEL)[it.flag.scope]}</span>}
                        <span className={`shrink-0 rounded-full px-2 py-0.5 font-bold ${chipOf(it.source)}`}>{it.source}</span>
                        {it.publishedAt && (
                          <span className={`shrink-0 tabular-nums ${recent ? "font-bold text-emerald-700" : "text-slate-500"}`}>
                            {recent && <span aria-hidden="true" className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 align-middle" />}
                            {ago(it.publishedAt, now)}
                          </span>
                        )}
                        {it.tag && <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[0.625rem] font-extrabold uppercase tracking-wider text-amber-800">{it.tag}</span>}
                        {updated && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[0.625rem] font-extrabold uppercase tracking-wider text-indigo-800"><RotateCw size={10} aria-hidden="true" />Updated</span>}
                        {isNew && <span className="shrink-0 rounded-full bg-emerald-600 px-2 py-0.5 text-[0.625rem] font-extrabold uppercase tracking-wider text-white">New</span>}
                        {began && <span className="min-w-0 truncate text-slate-500">{began}</span>}
                      </span>
                    </span>
                    <ArrowUpRight size={16} className="relative mt-1 shrink-0 text-slate-300 transition group-hover:text-slate-600" />
                  </a>
                </motion.div>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ol>
    </div>
  );
}
