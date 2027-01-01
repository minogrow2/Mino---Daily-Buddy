"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import { ErrorNote } from "@/components/ui/Modal";
import { PageBuddy } from "@/components/ui/PageBuddy";
import { addDays, daysInMonth, fmtDay, fmtMonth, shiftMonth, todayYMD, weekday } from "@/lib/dates";
import { scoreFn } from "@/lib/willow/heat";
import { level, weekStart } from "@/lib/willow/logic";
import { peekCache } from "@/lib/swrCache";
import { loadYear } from "@/lib/willow/data";
import type { YearRows } from "@/lib/willow/types";
import { DayPanel } from "./DayPanel";

type View = { today: string; mode: "year" | "month"; year: number; month: string; selected: string };

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS_H1 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];
const MONTHS_H2 = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const isDay = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

function rangeDays(from: string, to: string): string[] {
  const start = weekStart(from);
  const end = addDays(weekStart(to), 6);
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

/** The calendar: a 2-row full-year square heatmap or compact month grid, paired with the selected day's bento. */
export function CalendarView() {
  // The clock and the ?day= link are read only in the browser, never while the page is prerendered.
  const [view, setView] = useState<View | null>(null);
  const [rows, setRows] = useState<{ year: number; data: YearRows } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const today = todayYMD();
    const asked = new URLSearchParams(window.location.search).get("day");
    const day = isDay(asked) ? asked : today;
    const yr = Number(day.slice(0, 4));
    const cachedYear = peekCache<YearRows>(`year:${yr}`);
    if (cachedYear) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- paint cached year heatmap instantly on navigation
      setRows({ year: yr, data: cachedYear });
    }
    setView({ today, mode: "year", year: yr, month: day.slice(0, 7), selected: day });
  }, []);

  const year = view?.year ?? null;
  useEffect(() => {
    if (year === null) return;
    let live = true;
    const cached = peekCache<YearRows>(`year:${year}`);
    if (cached) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- instant year switch from cache
      setRows({ year, data: cached });
    }
    loadYear(year)
      .then((data) => {
        if (live) {
          setRows({ year, data });
          setErr(null);
        }
      })
      .catch((e) => {
        if (live) setErr(errorText(e));
      });
    return () => {
      live = false;
    };
  }, [year, tick]);

  const yearRows = rows && view && rows.year === view.year ? rows.data : null;
  const score = useMemo(() => scoreFn(yearRows), [yearRows]);

  const jan1 = view ? `${view.year}-01-01` : "";
  const jun30 = view ? `${view.year}-06-30` : "";
  const jul1 = view ? `${view.year}-07-01` : "";
  const dec31 = view ? `${view.year}-12-31` : "";

  const h1 = useMemo(() => (view ? rangeDays(jan1, jun30) : []), [view, jan1, jun30]);
  const h2 = useMemo(() => (view ? rangeDays(jul1, dec31) : []), [view, jul1, dec31]);
  const activeCount = useMemo(() => {
    if (!view || !yearRows) return 0;
    let n = 0;
    for (let d = jan1; d <= dec31; d = addDays(d, 1)) if (score(d) > 0) n += 1;
    return n;
  }, [view, yearRows, jan1, dec31, score]);

  if (!view) return <div className="empty">Opening the calendar…</div>;

  const { today, mode, selected } = view;
  const thisYear = Number(today.slice(0, 4));
  const thisMonth = today.slice(0, 7);
  const setMode = (m: "year" | "month") => setView((v) => v && { ...v, mode: m });
  const jumpToday = () => setView((v) => v && { ...v, year: thisYear, month: thisMonth, selected: today });
  const pick = (d: string) => {
    setView((v) => v && { ...v, selected: d, month: d.slice(0, 7), year: Number(d.slice(0, 4)) });
    if (window.innerWidth < 900) document.getElementById("day-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  let grid: ReactNode;
  let cardTitle: string;
  let cardRight: ReactNode;

  if (mode === "year") {
    cardTitle = `${activeCount} active ${activeCount === 1 ? "day" : "days"} in ${view.year}`;
    cardRight = (
      <div className="row-inline" style={{ gap: 4 }}>
        <button
          type="button"
          className="wbtn ghost small"
          style={{ padding: "2px 8px", minHeight: 28 }}
          aria-label="Previous year"
          onClick={() => setView((v) => v && { ...v, year: v.year - 1 })}
        >
          ‹ {view.year - 1}
        </button>
        <span className="count-pill">{view.year}</span>
        <button
          type="button"
          className="wbtn ghost small"
          style={{ padding: "2px 8px", minHeight: 28 }}
          aria-label="Next year"
          disabled={view.year >= thisYear}
          onClick={() => setView((v) => v && { ...v, year: v.year + 1 })}
        >
          {view.year + 1} ›
        </button>
      </div>
    );

    const renderBand = (days: string[], minDay: string, maxDay: string, months: string[], aria: string) => (
      <div className="heat-band">
        <div className="heat-months" aria-hidden="true">
          {months.map((m) => (
            <span key={m}>{m}</span>
          ))}
        </div>
        <div className="heat-grid-half cal-year-grid" role="img" aria-label={aria}>
          {days.map((d) => {
            if (d < minDay || d > maxDay) return <span key={d} className="cell blank" aria-hidden="true" />;
            const sc = score(d);
            const lv = level(sc);
            const label = `${fmtDay(d, { weekday: "long", month: "long", day: "numeric" })}: ${sc} ${sc === 1 ? "entry" : "entries"}`;
            return (
              <button
                key={d}
                type="button"
                className={`cell l${lv}${d === today ? " today" : ""}${d === selected ? " selected" : ""}${d > today ? " future" : ""}`}
                title={label}
                aria-label={label}
                aria-pressed={d === selected}
                onClick={() => pick(d)}
              />
            );
          })}
        </div>
      </div>
    );

    grid = (
      <div className="heat-bands cal-year-bands">
        {renderBand(h1, jan1, jun30, MONTHS_H1, `January to June ${view.year}`)}
        {renderBand(h2, jul1, dec31, MONTHS_H2, `July to December ${view.year}`)}
      </div>
    );
  } else {
    const first = `${view.month}-01`;
    const lead = (weekday(first) + 6) % 7;
    cardTitle = fmtMonth(first);
    cardRight = (
      <div className="row-inline" style={{ gap: 4 }}>
        <button
          type="button"
          className="wbtn ghost small"
          style={{ padding: "2px 8px", minHeight: 28 }}
          aria-label="Previous month"
          onClick={() =>
            setView((v) => {
              if (!v) return v;
              const prev = shiftMonth(v.month, -1);
              return { ...v, month: prev, year: Number(prev.slice(0, 4)) };
            })
          }
        >
          ‹ Prev
        </button>
        {view.month !== thisMonth && (
          <button type="button" className="wbtn soft small" style={{ padding: "2px 10px", minHeight: 28 }} onClick={jumpToday}>
            Today
          </button>
        )}
        <button
          type="button"
          className="wbtn ghost small"
          style={{ padding: "2px 8px", minHeight: 28 }}
          aria-label="Next month"
          disabled={view.month >= thisMonth}
          onClick={() =>
            setView((v) => {
              if (!v) return v;
              const next = shiftMonth(v.month, 1);
              return { ...v, month: next, year: Number(next.slice(0, 4)) };
            })
          }
        >
          Next ›
        </button>
      </div>
    );

    const cells: ReactNode[] = [];
    for (const x of DOW) cells.push(<div key={`h-${x}`} className="dow">{x}</div>);
    for (let i = 0; i < lead; i++) cells.push(<div key={`b-${i}`} className="day blank" />);
    for (let k = 1; k <= daysInMonth(first); k++) {
      const ymd = `${view.month}-${String(k).padStart(2, "0")}`;
      const sc = score(ymd);
      const lv = level(sc);
      cells.push(
        <button
          key={ymd}
          type="button"
          className={`day l${lv}${ymd === today ? " today" : ""}${ymd === selected ? " selected" : ""}`}
          aria-label={`${fmtDay(ymd, { month: "long", day: "numeric" })}, ${sc} ${sc === 1 ? "entry" : "entries"}`}
          aria-pressed={ymd === selected}
          onClick={() => pick(ymd)}
        >
          <span className="cal-day-num">{k}</span>
          {sc > 0 && <span className="cal-day-badge">{sc}</span>}
        </button>,
      );
    }
    grid = <div className="month-grid cal-month-grid">{cells}</div>;
  }

  return (
    <div className="grid cal-page">
      <div className="card page-hero-card tone-sky-blush">
        <div className="page-hero-left">
          <PageBuddy kind="calendar" />
          <h1>Calendar</h1>
        </div>
        <div className="row-inline" style={{ gap: 8 }}>
          {selected !== today && (
            <button type="button" className="wbtn soft small" onClick={jumpToday}>
              Jump to today
            </button>
          )}
          <div className="seg-tabs" role="group" aria-label="Calendar view">
            <button type="button" className={`seg-tab${mode === "year" ? " on" : ""}`} aria-pressed={mode === "year"} onClick={() => setMode("year")}>
              Year
            </button>
            <button type="button" className={`seg-tab${mode === "month" ? " on" : ""}`} aria-pressed={mode === "month"} onClick={() => setMode("month")}>
              Month
            </button>
          </div>
        </div>
      </div>

      <Card className="reveal cal-overview-card" title={cardTitle} right={cardRight}>
        {grid}
        <div className="row-inline" style={{ justifyContent: "space-between", marginTop: 10 }}>
          <span className="small muted">Selected: {fmtDay(selected, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</span>
          <div className="legend">
            <span>Less</span>
            {[0, 1, 2, 3, 4].map((l) => (
              <i key={l} style={{ background: `var(--heat-${l})` }} />
            ))}
            <span>More</span>
          </div>
        </div>
      </Card>

      <ErrorNote error={err} />

      <DayPanel key={selected} day={selected} today={today} onChanged={() => setTick((t) => t + 1)} />
    </div>
  );
}
