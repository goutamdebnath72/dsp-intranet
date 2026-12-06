// src/components/tools/live/SportsCard.tsx
//
// Sports headlines: those with India directly in them, the big world events (World Cups, the Olympics, the Asian and Commonwealth Games, Grand Slams ... with or without India), and all.
// The stories are shown as the news cards are, by the very same pieces: the same wall of cards with the picture at the left (LiveStories: 180 x 120, 3:2, every card has one), the same round tabs (PillTabs), the same live strip that asks again by itself and can be paused (LiveWall),
// and the same lines under the list (LiveNotes). A story with no relevant picture, or that needs a subscription, is not shown (the route applies the rules of src/lib/live/pictureRules.ts).
// Headlines and links to the publisher's page (a new tab), not live scores: no free steady live-score feed exists, and this card says so. Nothing typed is sent anywhere.
"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { SportsData, SportsGroup } from "@/lib/live/sports";
import { LiveGate, SourceLine } from "./LivePieces";
import { LiveStories } from "./LiveStories";
import { useLiveWall, WallStrip } from "./LiveWall";
import { NotAnswering, PictureNote } from "./LiveNotes";
import { PillTabs } from "./PillTabs";

type Tab = "india" | "world" | "all";
const TABS: ReadonlyArray<readonly [Tab, string]> = [["india", "India"], ["world", "World events"], ["all", "All sports"]];

/** How often the open card asks again (the route keeps one answer for five minutes, and makes the next one in the background). */
export const SPORTS_REFRESH_MS = 60_000;

export function SportsCard() {
  const [tab, setTab] = useState<Tab>("india");
  const wall = useLiveWall<SportsData>("/api/live/sports", SPORTS_REFRESH_MS);
  const { state, env, error, reload } = wall;
  const shown = useMemo(() => {
    const items = env?.data.items ?? [];
    const keep = (i: { groups: SportsGroup[] }) => tab === "all" || i.groups.includes(tab);
    return items.filter(keep).slice(0, 12).map((i) => ({ ...i, tag: tab === "all" && i.groups.includes("world") ? "World event" : undefined }));
  }, [env, tab]);
  const count = (t: Tab) => (env?.data.items ?? []).filter((i) => t === "all" || i.groups.includes(t)).length;
  return (
    <div>
      <PillTabs label="Kind of sports news" tabs={TABS} value={tab} onChange={setTab} tone="emerald" counts={env ? count : undefined} />
      <LiveGate state={state} error={error} reload={reload} what="Sports news">
        {env && (
          <>
            <WallStrip wall={wall} env={env} />
            {/* A tab change is a soft cross-fade, as on the news card; a refresh of the same tab never remounts the list. */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={tab} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                <LiveStories items={shown} lang="en" empty={tab === "india" ? "No story with India in it in the latest headlines." : "No story of that kind in the latest headlines."} />
              </motion.div>
            </AnimatePresence>
            <NotAnswering failed={env.data.failed} />
            <p className="mt-2 text-xs leading-snug text-slate-500">India: stories with India, an Indian team, player or league in them. World events: a World Cup, the Olympics, the Asian or Commonwealth Games, a Grand Slam and the like, whether or not India plays. These are headlines with links to the publisher (new tab), not live scores.</p>
            <PictureNote />
            <SourceLine env={env} reload={reload} loading={state === "loading"} />
          </>
        )}
      </LiveGate>
    </div>
  );
}
