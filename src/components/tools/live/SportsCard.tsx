// src/components/tools/live/SportsCard.tsx
//
// Sports headlines in two tabs: India (India, an Indian team, player, league or body is in the story) and International (every other story, from the rest of the world). A story is in ONE of the two, never both, and no further tab repeats them.
// The stories are shown as the news cards are, by the very same pieces: the same wall of cards with the picture at the left (LiveStories: 180 x 120, 3:2, every card has one), the same round tabs (PillTabs), the same live strip that asks again by itself and can be paused (LiveWall),
// and the same lines under the list (LiveNotes). A story with no relevant picture, or that needs a subscription, is not shown (the route applies the rules of src/lib/live/pictureRules.ts).
// Headlines and links to the publisher's page (a new tab), not live scores: no free steady live-score feed exists, and this card says so. Nothing typed is sent anywhere.
"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { kindOf, type SportsData } from "@/lib/live/sports";
import { LiveGate, SourceLine } from "./LivePieces";
import { LiveStories } from "./LiveStories";
import { useLiveWall, WallStrip } from "./LiveWall";
import { NotAnswering, PictureNote } from "./LiveNotes";
import { PillTabs } from "./PillTabs";

type Tab = "india" | "world";
const TABS: ReadonlyArray<readonly [Tab, string]> = [["india", "India"], ["world", "International"]];

/** How often the open card asks again (the route keeps one answer for five minutes, and makes the next one in the background). */
export const SPORTS_REFRESH_MS = 60_000;

/** The tab of a story is India or International (kindOf says "world" for the latter). Every story of the tab is shown, so the number on the tab is the number of cards under it. */
const inTab = (i: { groups: readonly string[] }, t: Tab) => kindOf(i) === t;

export function SportsCard() {
  const [tab, setTab] = useState<Tab>("india");
  const wall = useLiveWall<SportsData>("/api/live/sports", SPORTS_REFRESH_MS);
  const { state, env, error, reload } = wall;
  const shown = useMemo(() => (env?.data.items ?? []).filter((i) => inTab(i, tab)), [env, tab]);
  const count = (t: Tab) => (env?.data.items ?? []).filter((i) => inTab(i, t)).length;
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
                <LiveStories items={shown} lang="en" empty={tab === "india" ? "No story with India in it in the latest headlines." : "No international story in the latest headlines."} />
              </motion.div>
            </AnimatePresence>
            <NotAnswering failed={env.data.failed} />
            <p className="mt-2 text-xs leading-snug text-slate-500">India: only stories with India, an Indian team, player, league or sports body in them. International: the sports news of the rest of the world, without India. A story is in one tab only. Each tab keeps at most 30 stories of the last two days. These are headlines with links to the publisher (new tab), not live scores.</p>
            <PictureNote />
            <SourceLine env={env} reload={reload} loading={state === "loading"} />
          </>
        )}
      </LiveGate>
    </div>
  );
}
