"use client";

import { useEffect, useMemo, useState } from "react";
import "@/app/willow-analytics.css";
import { Card } from "@/components/ui/Card";
import { ErrorNote } from "@/components/ui/Modal";
import { todayYMD } from "@/lib/dates";
import { Heatmap } from "@/components/home/Heatmap";
import { loadAnalytics, loadInsights, type AnalyticsRows } from "@/lib/willow/analytics";
import { addDays } from "@/lib/dates";
import { buildItems, groupItems, type Item, type Kind } from "@/lib/willow/insights";
import { BarChart, LineChart, SleepChart } from "./Charts";
import { buildFigures, php } from "./figures";
import { BarList, SearchCard, StatTiles } from "./Insights";

const RANGES = [7, 30, 90];
const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

/** Analytics: search your logs, the year heatmap, what you log the most, and the daily charts for the last 7, 30 or 90 days. */
export function AnalyticsView() {
  const [today, setToday] = useState<string | null>(null);
  const [range, setRange] = useState(30);
  const [draft, setDraft] = useState(30);
  const [loaded, setLoaded] = useState<{ key: string; rows: AnalyticsRows } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [items, setItems] = useState<Item[] | null>(null);
  const [scope, setScope] = useState<"all" | "range">("all");

  useEffect(() => {
    // The clock is read only in the browser, never while the page is prerendered.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the clock after mount
    setToday(todayYMD());
  }, []);

  useEffect(() => {
    if (!today) return;
    let live = true;
    loadAnalytics(today, range)
      .then((rows) => {
        if (live) {
          setLoaded({ key: `${today}|${range}`, rows });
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
    loadInsights()
      .then((rows) => {
        if (live) setItems(buildItems(rows));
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
    <div className="grid">
      <div className="row-inline ana-head">
        <div>
          <div className="eyebrow">Progress you can read</div>
          <h1>Analytics</h1>
        </div>
        <form
          className="row-inline"
          onSubmit={(e) => {
            e.preventDefault();
            setRange(draft);
          }}
        >
          <select
            className="winput ana-range"
            name="range"
            aria-label="Date range"
            value={draft}
            onChange={(e) => setDraft(Number(e.target.value))}
          >
            {RANGES.map((n) => (
              <option key={n} value={n}>
                Last {n} days
              </option>
            ))}
          </select>
          <button type="submit" className="wbtn soft small">
            Apply
          </button>
        </form>
      </div>

      <ErrorNote error={err} />
      {!items && !err && <div className="empty">Opening analytics…</div>}

      {items && today && <SearchCard items={items} today={today} />}
      {today && <Heatmap today={today} version={0} />}
      {items && today && <StatTiles items={items} today={today} range={range} />}

      {items && today && (
        <>
          <div className="row-inline" style={{ justifyContent: "space-between" }}>
            <h2 style={{ margin: 0 }}>What you log the most</h2>
            <select className="winput ana-range" aria-label="Most logged over" value={scope} onChange={(e) => setScope(e.target.value as "all" | "range")}>
              <option value="all">All time</option>
              <option value="range">Last {range} days</option>
            </select>
          </div>
          <div className="grid two">
            <Card eyebrow="Me Time" title="Favourite ways to unwind">
              <BarList groups={top("metime")} empty="Tick things on the Me Time page and they rank here." />
            </Card>
            <Card eyebrow="Checklist" title="Daily habits">
              <BarList groups={top("habit")} empty="Check off your daily habits to see which you keep." />
            </Card>
            <Card eyebrow="Checklist" title="Self-care">
              <BarList groups={top("selfcare")} empty="Check off your self-care habits to see which you keep." />
            </Card>
            <Card eyebrow="Goals" title="Goal progress days">
              <BarList groups={top("goal")} empty="Log work on a goal and it ranks here." />
            </Card>
            <Card eyebrow="Tech Lab" title="Projects you work on">
              <BarList groups={top("tech")} empty="Add logs to your Tech Lab projects." />
            </Card>
            <Card eyebrow="Mood" title="How you have felt">
              <BarList groups={top("mood")} empty="Pick a mood on Home to see the pattern." />
            </Card>
          </div>
        </>
      )}

      {f && (
        <>
          {!f.hasRecords && (
            <div className="empty">Nothing to chart yet. Check off habits and log activities. Your charts fill in as you go.</div>
          )}

          <div className="grid two">
            <Card eyebrow="Daily" title="Habits maintained">
              <LineChart label="Habits maintained" labels={f.labels} values={f.habitShare} />
            </Card>
            <Card eyebrow="Daily" title="Sleep (hours)">
              <SleepChart label="Sleep in hours" labels={f.labels} values={f.sleepHours} />
              <p className="small muted">{f.sleepAvg || "No sleep recorded in this range. Log it under My Goals, Self Care."}</p>
            </Card>
            <Card eyebrow="Daily" title="Screen time (minutes)" id="screen-chart">
              <BarChart
                label="Screen time in minutes"
                labels={f.labels}
                series={[{ name: "Screen", values: f.screenMinutes, color: "var(--rose)" }]}
              />
            </Card>
            <Card eyebrow="Weekly and monthly" title="Consistency">
              <div className="table-scroll">
                <table className="simple">
                  <tbody>
                    {f.consistency.map((c) => (
                      <tr key={c.label}>
                        <td>{c.label}</td>
                        <td className="num">{c.text}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <Card eyebrow="Personal growth" title="Growth summary">
            <ul className="ana-growth">
              {f.growth.map((g, i) => (
                <li key={i}>{g}</li>
              ))}
            </ul>
            <p className="small muted ana-summary">
              Courses: {f.courses}. Tech projects completed: {f.projectsDone}. Total savings: {php(f.savings)}.
            </p>
          </Card>
        </>
      )}
    </div>
  );
}
