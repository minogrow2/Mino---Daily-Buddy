"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ErrorNote } from "@/components/ui/Modal";
import { todayYMD } from "@/lib/dates";
import { peekCache, writeCache } from "@/lib/swrCache";
import { loadHome, loadYear } from "@/lib/willow/data";
import type { HomeData } from "@/lib/willow/types";
import { Checklist } from "./Checklist";
import type { HomeCtx } from "./context";
import { Heatmap } from "./Heatmap";
import { Hero } from "./Hero";
import { MonthPreview } from "./MonthPreview";
import { MoodCard } from "./MoodCard";
import { Priorities } from "./Priorities";
import { QuickJournal } from "./QuickJournal";
import { Suggestions } from "./Suggestions";
import { WeeklyGoals, LifeBalanceCard } from "./WeeklyGoals";
import { WillowChat } from "./WillowChat";

/**
 * The Home page:
 * - Desktop (>= 1024px): 24-col 4-row bento:
 *   Row 1: Hero + Mood & Me Time
 *   Row 2: Daily Habits + Year Heatmap + (Right tall Month Calendar & Quick Journal)
 *   Row 3: Full-width This Week's Goal Progress + (Right tall card continues)
 *   Row 4: Chat with Willow + Today's Priorities + Life Balance & Suggestions
 * - Tablet (720px–1023px): dense multi-box grid
 * - Mobile (< 720px): cleanly scrollable single-column stack
 */
export function HomeView() {
  // The month shown; null means the current month. Time is read only in the browser, never while the page is prerendered.
  const [month, setMonth] = useState<string | null>(null);
  const [data, setData] = useState<HomeData | null>(() => {
    if (typeof window === "undefined") return null;
    const today = todayYMD();
    return peekCache<HomeData>(`home:${today}:${today.slice(0, 7)}`);
  });
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const load = useCallback(async () => {
    try {
      const today = todayYMD();
      const targetMonth = month ?? today.slice(0, 7);
      // Warm this year's heatmap in parallel with Home data to eliminate the sequential waterfall.
      void loadYear(Number(today.slice(0, 4))).catch(() => {});
      const next = await loadHome(today, targetMonth);
      setData(next);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your day. Try again.");
    }
  }, [month]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount and when the month changes; state is set after the await
    load();
  }, [load]);

  const edit = useCallback(
    (fn: (d: HomeData) => HomeData) =>
      setData((d) => {
        if (!d) return d;
        const next = fn(d);
        writeCache(`home:${next.today}:${month ?? next.today.slice(0, 7)}`, next);
        return next;
      }),
    [month],
  );
  const ctx = useMemo<HomeCtx | null>(() => (data ? { data, edit, reload: load } : null), [data, edit, load]);

  if (!data || !ctx) {
    return (
      <div className="home-wrap" style={{ padding: "16px 0" }}>
        <ErrorNote error={error} />
        {!error && <div className="empty">Opening Willow…</div>}
      </div>
    );
  }

  const shown = month ?? data.today.slice(0, 7);
  return (
    <div>
      <div className="home-bento">
        <Hero today={data.today} name={data.name} />
        <MoodCard ctx={ctx} className="bento-mood" />
        <Checklist ctx={ctx} className="bento-habits" />
        <Heatmap today={data.today} version={version} className="bento-heatmap" />

        <section className="card bento-right-col" aria-label="Calendar and quick journal">
          <MonthPreview ctx={ctx} month={shown} setMonth={setMonth} embedded />
          <div className="bento-right-divider" aria-hidden="true" />
          <QuickJournal ctx={ctx} onSaved={() => setVersion((v) => v + 1)} embedded />
        </section>

        <WeeklyGoals ctx={ctx} className="bento-goals" />
      </div>

      <div className="home-secondary">
        <div className="sec-chat">
          <WillowChat ctx={ctx} />
        </div>
        <div className="sec-priorities">
          <Priorities ctx={ctx} />
        </div>
        <div className="sec-side">
          <LifeBalanceCard ctx={ctx} />
          <Suggestions ctx={ctx} />
        </div>
      </div>
    </div>
  );
}
