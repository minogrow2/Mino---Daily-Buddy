"use client";

import { useEffect, useMemo, useState } from "react";
import "@/app/willow-analytics.css";
import { Card } from "@/components/ui/Card";
import { ErrorNote } from "@/components/ui/Modal";
import { PageBuddy } from "@/components/ui/PageBuddy";
import { todayYMD, addDays } from "@/lib/dates";
import { cachedFetch, peekCache } from "@/lib/swrCache";
import { Heatmap } from "@/components/home/Heatmap";
import { loadAnalytics, loadInsights, type AnalyticsRows } from "@/lib/willow/analytics";
import { buildItems, groupItems, type Item, type Kind } from "@/lib/willow/insights";
import { BarChart, LineChart, SleepChart } from "./Charts";
import { buildFigures, php } from "./figures";
import { BarList, SearchCard, StatTiles } from "./Insights";

const RANGES = [7, 30, 90];
const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

/** Analytics: zoomed-out pastel 3D bento with log search, streaks, 2-row year heatmap, top rankings, and daily charts. */
export function AnalyticsView() {
  const [today, setToday] = useState<string | null>(null);
  const [range, setRange] = useState(30);
  const [loaded, setLoaded] = useState<{ key: string; rows: AnalyticsRows } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [items, setItems] = useState<Item[] | null>(() => (typeof window === "undefined" ? null : peekCache<Item[]>("analytics:items")));
  const [scope, setScope] = useState<"all" | "range">("all");

  useEffect(() => {
    // The clock is read only in the browser, never while the page is prerendered.
    const d = todayYMD();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the clock after mount
    setToday(d);
    const hit = peekCache<AnalyticsRows>(`analytics:${d}|30`);
    if (hit) setLoaded({ key: `${d}|30`, rows: hit });
  }, []);

  useEffect(() => {
    if (!today) return;
    let live = true;
    const key = `${today}|${range}`;
    const hit = peekCache<AnalyticsRows>(`analytics:${key}`);
    if (hit) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- instant range switch from cache
      setLoaded({ key, rows: hit });
    }
    cachedFetch(`analytics:${key}`, () => loadAnalytics(today, range))
      .then((rows) => {
        if (live) {
          setLoaded({ key, rows });
          setErr(null);
        }
      })
      .catch((e) => {
        if (live) setErr(errorText(e));
      });
    return () => {
      live = false;
    };
  }, [today, range]);

  // Everything ever logged is read once; the search and the "most logged" lists work from it.
  useEffect(() => {
    let live = true;
    cachedFetch("analytics:items", async () => buildItems(await loadInsights()))
      .then((built) => {
        if (live) setItems(built);
      })
      .catch((e) => {
        if (live) setErr(errorText(e));
      });
    return () => {
      live = false;
    };
  }, []);

  const top = (kind: Kind) => {
    const from = scope === "range" && today ? addDays(today, -(range - 1)) : "";
    return groupItems((items ?? []).filter((i) => i.kind === kind && i.day >= from));
  };

  // Figures are shown only for the range that was loaded, so a new range never mixes with the old one.
  const f = useMemo(() => {
    if (!today || !loaded || loaded.key !== `${today}|${range}`) return null;
    return buildFigures(loaded.rows, today, range);
  }, [today, range, loaded]);

  return (
    <div className="grid ana-page">
      <div className="card page-hero-card tone-mint-sky">
        <div className="page-hero-left">
          <PageBuddy kind="analytics" />
          <h1>Analytics</h1>
        </div>
        <div className="seg-tabs" role="group" aria-label="Date range">
          {RANGES.map((n) => (
            <button
              key={n}
              type="button"
              className={`seg-tab${range === n ? " on" : ""}`}
              aria-pressed={range === n}
              onClick={() => setRange(n)}
            >
              {n}d
            </button>
          ))}
        </div>
      </div>

      <ErrorNote error={err} />
      {!items && !err && <div className="empty">Opening analytics…</div>}

      {items && today && (
        <>
          <SearchCard items={items} today={today} />
          <div className="cal-day-bento">
            <div className="cal-span-5 ana-kpi-stack">
              <StatTiles items={items} today={today} range={range} />
            </div>
            <Heatmap today={today} version={0} className="cal-span-7 cal-tint-blush" />
          </div>
        </>
      )}

      {items && today && (
        <>
          <div className="ana-section-bar">
            <h2>Most logged</h2>
            <div className="seg-tabs" role="group" aria-label="Most logged range">
              <button type="button" className={`seg-tab${scope === "all" ? " on" : ""}`} aria-pressed={scope === "all"} onClick={() => setScope("all")}>
                All time
              </button>
              <button type="button" className={`seg-tab${scope === "range" ? " on" : ""}`} aria-pressed={scope === "range"} onClick={() => setScope("range")}>
                Last {range}d
              </button>
            </div>
          </div>

          <div className="cal-day-bento">
            <Card title="Me Time" right={<span className="count-pill tone-blush">Unwind</span>} className="cal-span-4 cal-tint-blush">
              <BarList groups={top("metime")} empty="No Me Time logged yet." tone="blush" />
            </Card>
            <Card title="Daily habits" right={<span className="count-pill tone-mint">Checklist</span>} className="cal-span-4 cal-tint-mint">
              <BarList groups={top("habit")} empty="No habits checked yet." tone="mint" />
            </Card>
            <Card title="Self-care" right={<span className="count-pill tone-butter">Routine</span>} className="cal-span-4 cal-tint-butter">
              <BarList groups={top("selfcare")} empty="No self-care checked yet." tone="butter" />
            </Card>
            <Card title="Goal progress" right={<span className="count-pill">Goals</span>} className="cal-span-4 cal-tint-lavender">
              <BarList groups={top("goal")} empty="No goal days logged yet." tone="lavender" />
            </Card>
            <Card title="Tech Lab" right={<span className="count-pill tone-sky">Projects</span>} className="cal-span-4 cal-tint-sky">
              <BarList groups={top("tech")} empty="No Tech Lab logs yet." tone="sky" />
            </Card>
            <Card title="Moods" right={<span className="count-pill tone-blush">Feelings</span>} className="cal-span-4 cal-tint-blush">
              <BarList groups={top("mood")} empty="No moods logged yet." tone="blush" />
            </Card>
          </div>
        </>
      )}

      {f && (
        <>
          <div className="ana-section-bar">
            <h2>Daily trends (last {range} days)</h2>
          </div>

          {!f.hasRecords && (
            <div className="card empty">No records in this range yet.</div>
          )}

          <div className="cal-day-bento">
            <Card title="Habits maintained" right={<span className="count-pill tone-mint">Daily %</span>} className="cal-span-4 cal-tint-mint">
              <LineChart label="Habits maintained" labels={f.labels} values={f.habitShare} color="#45B886" />
            </Card>
            <Card title="Sleep (hours)" right={<span className="count-pill">Nightly</span>} className="cal-span-4 cal-tint-lavender">
              <SleepChart label="Sleep in hours" labels={f.labels} values={f.sleepHours} color="#8D79EB" />
              <p className="small muted" style={{ marginTop: 4 }}>{f.sleepAvg || "No sleep recorded in this range."}</p>
            </Card>
            <Card title="Screen time (min)" right={<span className="count-pill tone-blush">Daily</span>} id="screen-chart" className="cal-span-4 cal-tint-blush">
              <BarChart
                label="Screen time in minutes"
                labels={f.labels}
                series={[{ name: "Screen", values: f.screenMinutes, color: "#E87A9F" }]}
              />
            </Card>

            <Card title="Consistency" right={<span className="count-pill tone-butter">Summary</span>} className="cal-span-5 cal-tint-butter">
              <div className="table-scroll">
                <table className="simple">
                  <tbody>
                    {f.consistency.map((c) => (
                      <tr key={c.label}>
                        <td>{c.label}</td>
                        <td className="num">
                          <span className="count-pill tone-butter">{c.text}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card title="Growth summary" right={<span className="count-pill tone-sky">Milestones</span>} className="cal-span-7 cal-tint-sky">
              <div className="day-stats" style={{ marginBottom: 8 }}>
                <span className="day-chip tone-lavender">Courses: {f.courses}</span>
                <span className="day-chip tone-mint">Tech done: {f.projectsDone}</span>
                <span className="day-chip tone-butter">Savings: {php(f.savings)}</span>
              </div>
              <ul className="ana-growth">
                {f.growth.map((g, i) => (
                  <li key={i}>{g}</li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
