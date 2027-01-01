"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ErrorNote } from "@/components/ui/Modal";
import { todayYMD } from "@/lib/dates";
import { loadHome } from "@/lib/willow/data";
import type { HomeData } from "@/lib/willow/types";
import { Checklist } from "./Checklist";
import type { HomeCtx } from "./context";
import { Heatmap } from "./Heatmap";
import { Hero } from "./Hero";
import { MonthPreview } from "./MonthPreview";
import { MoodCard } from "./MoodCard";
import { Priorities } from "./Priorities";
import { QuickJournal } from "./QuickJournal";
import { Reflection } from "./Reflection";
import { Suggestions } from "./Suggestions";
import { WeeklyGoals, LifeBalanceCard } from "./WeeklyGoals";
import { WillowChat } from "./WillowChat";

/** The Home page: Version A 3-column bento on desktop, dense multi-box grid on tablet, scrollable cards on mobile. */
export function HomeView() {
  // The month shown; null means the current month. Time is read only in the browser, never while the page is prerendered.
  const [month, setMonth] = useState<string | null>(null);
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const load = useCallback(async () => {
    try {
      const today = todayYMD();
      const next = await loadHome(today, month ?? today.slice(0, 7));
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

  const edit = useCallback((fn: (d: HomeData) => HomeData) => setData((d) => (d ? fn(d) : d)), []);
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
        <Priorities ctx={ctx} className="bento-priorities" />

        <section className="card bento-right-col" aria-label="Calendar and quick journal">
          <MonthPreview ctx={ctx} month={shown} setMonth={setMonth} embedded />
          <div className="bento-right-divider" aria-hidden="true" />
          <QuickJournal ctx={ctx} onSaved={() => setVersion((v) => v + 1)} embedded />
        </section>

        <section className="card bento-bottom-wide" aria-label="Weekly goal progress and year activity">
          <div className="bento-wide-split">
            <div className="bento-wide-pane">
              <WeeklyGoals ctx={ctx} embedded />
            </div>
            <div className="bento-wide-pane">
              <Heatmap today={data.today} version={version} embedded />
            </div>
          </div>
        </section>
      </div>

      <div className="home-secondary">
        <div className="sec-chat">
          <WillowChat ctx={ctx} />
        </div>
        <div className="sec-reflect">
          <Reflection ctx={ctx} />
        </div>
        <div className="sec-side">
          <LifeBalanceCard ctx={ctx} />
          <Suggestions ctx={ctx} />
        </div>
      </div>
    </div>
  );
}
