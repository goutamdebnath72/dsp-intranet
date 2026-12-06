// src/components/tools/live/LiveWall.tsx
//
// THE LIVE BEHAVIOUR OF A WALL OF STORY CARDS, for the news card and the sports card alike: the route is asked again by itself every `everyMs` (quietly: nothing is replaced by a loading box), only while the page is in view, and it can be paused by hand; the strip above the cards
// (LiveStrip: LIVE or PAUSED, the time of the answer, the countdown, Pause and Check now) is built from the same state. The data come from useLive; the cards are LiveStories.
"use client";

import React, { useEffect, useState } from "react";
import { useLive, type UseLive } from "@/hooks/useLive";
import type { LiveEnvelope } from "@/lib/live/envelope";
import { LiveStrip, modeOf } from "./LiveStrip";

export interface LiveWall<T> extends UseLive<T> {
  paused: boolean;
  togglePause: () => void;
  /** When the last answer came in (for the countdown and the bar). */
  arrivedAt: number;
  everyMs: number;
}

export function useLiveWall<T>(path: string, everyMs: number): LiveWall<T> {
  const [paused, setPaused] = useState(false);
  const live = useLive<T>(path, true, { refreshMs: paused ? 0 : everyMs });
  const [arrivedAt, setArrivedAt] = useState(() => Date.now());
  useEffect(() => { setArrivedAt(Date.now()); }, [live.env, path]);
  return { ...live, paused, togglePause: () => setPaused((p) => !p), arrivedAt, everyMs };
}

/** The strip for the answer `env` (the answer of the open tab). */
export function WallStrip<T>({ wall, env }: { wall: LiveWall<T>; env: LiveEnvelope<T> }) {
  return <LiveStrip fetchedAt={env.fetchedAt} arrivedAt={wall.arrivedAt} everyMs={wall.everyMs} mode={modeOf(wall.paused, wall.lagging)} refreshing={wall.refreshing} onTogglePause={wall.togglePause} onRefresh={wall.refresh} />;
}
