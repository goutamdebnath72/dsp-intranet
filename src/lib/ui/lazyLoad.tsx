// src/lib/ui/lazyLoad.tsx
//
// Load a piece of the page only when it is needed: this is the one place for the two small tools every lazy piece uses, so that no file writes them again.
//  - lazyComponent(loader, "Name"): a component whose code is fetched the first time it is drawn (never on the server: these are windows that open after a click). The loader is the file's own `() => import("...")`,
//    which the caller keeps so that it can ALSO call it ahead of time to warm the browser's cache (the same call returns the same, already fetched, file).
//  - whenIdle(fn): runs fn once the browser has nothing better to do (or after a short wait where it has no idle callback), and returns the function that cancels it.
// Used by src/components/TopBar.tsx (the search window and the guide), src/components/managementPanels.ts (the management pages) and src/components/PeopleAndEvents.tsx (the calendar, the confetti). I choose when each is fetched in src/lib/perf/switches.js.
import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import type { ComponentProps, ComponentType } from "react";
import { LoadingMessage, LoadingOverlay } from "@/components/tools/LoadingMessage";

/** When a lazy piece is fetched besides "when it is first drawn": "pointer" = no earlier than that (the caller warms it itself, e.g. when the pointer reaches a button), "idle" = once the browser is idle, "now" = as soon as this file is loaded. */
export type PreloadWhen = "pointer" | "idle" | "now";

/**
 * How a lazy piece waits for its code (it must never show a blank): "panel" (the default) draws "Loading . . ." in the middle of the place the piece will take; "none" draws nothing (a piece that is not a screen, such as the
 * confetti); `openProp` names the prop that says a WINDOW is open (the search window and the guide are drawn closed all the time): while that prop is true and the code has not arrived, the message is drawn over the whole screen.
 */
export interface LazyWait { loading?: "panel" | "none"; openProp?: string; label?: string }

/** A component of a file, loaded on first use (the file is named by its loader, the component by its export name; "default" for a default export) and, if asked, fetched ahead (`preload`; the values come from src/lib/perf/switches.js). */
export function lazyComponent<M extends Record<string, unknown>, K extends keyof M & string>(load: () => Promise<M>, name: K, preload: PreloadWhen = "pointer", wait: LazyWait = {}) {
  type P = M[K] extends ComponentType<infer Props> ? Props : ComponentProps<never>;
  if (typeof window !== "undefined") {
    if (preload === "now") void load().catch(() => undefined);
    else if (preload === "idle") whenIdle(() => void load().catch(() => undefined));
  }
  const label = wait.label ?? "Loading";
  const Inner = dynamic<P>(() => load().then((m) => m[name] as ComponentType<P>), { ssr: false, loading: wait.openProp || wait.loading === "none" ? () => null : () => <LoadingMessage label={label} /> });
  if (!wait.openProp) return Inner;
  // a window: drawn closed all the time, so its message shows only while it is open and its code has not come
  const openProp = wait.openProp;
  let arrived = false;
  const listeners = new Set<() => void>();
  const Window = (props: P) => {
    const [, again] = useState(0);
    const open = (props as Record<string, unknown>)[openProp] === true;
    useEffect(() => {
      if (arrived || !open) return;
      const f = () => again((n) => n + 1);
      listeners.add(f);
      void load().then(() => { arrived = true; listeners.forEach((g) => g()); }, () => undefined);
      return () => { listeners.delete(f); };
    }, [open]);
    const Piece = Inner as unknown as ComponentType<Record<string, unknown>>;
    return <>{open && !arrived && <LoadingOverlay label={label} />}<Piece {...(props as Record<string, unknown>)} /></>;
  };
  return Window as unknown as typeof Inner;
}

/** Runs fn when the browser is idle (at the latest after `maxWaitMs`); the returned function cancels it. */
export function whenIdle(fn: () => void, maxWaitMs = 4000): () => void {
  if (typeof window === "undefined") return () => undefined;
  const w = window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
  if (w.requestIdleCallback) {
    const id = w.requestIdleCallback(fn, { timeout: maxWaitMs });
    return () => w.cancelIdleCallback?.(id);
  }
  const id = window.setTimeout(fn, Math.min(1500, maxWaitMs));
  return () => window.clearTimeout(id);
}
