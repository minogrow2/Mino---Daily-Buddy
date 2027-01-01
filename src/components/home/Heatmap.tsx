"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { addDays, fmtDay } from "@/lib/dates";
import { loadYear } from "@/lib/willow/data";
import { scoreFn } from "@/lib/willow/heat";
import { level, weekStart } from "@/lib/willow/logic";
import type { YearRows } from "@/lib/willow/types";

/** One square per day of a year, Monday at the top, columns are weeks. Tap a day to open it on the calendar. */
export function Heatmap({ today, version, embedded = false }: { today: string; version: number; embedded?: boolean }) {
  const router = useRouter();
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [rows, setRows] = useState<YearRows | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadYear(year)
      .then((r) => {
        if (alive) {
          setRows(r);
          setErr(null);
        }
      })
      .catch((e: Error) => {
        if (alive) setErr(e.message);
      });
    return () => {
      alive = false;
    };
  }, [year, version]);

  const jan1 = `${year}-01-01`;
  const dec31 = `${year}-12-31`;
  const days = useMemo(() => {
    const start = weekStart(jan1);
    const end = addDays(weekStart(dec31), 6);
    const out: string[] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
    return out;
  }, [jan1, dec31]);

  const scoreOf = useMemo(() => scoreFn(rows), [rows]);
  const active = useMemo(
    () => days.filter((d) => d >= jan1 && d <= dec31 && scoreOf(d) > 0).length,
    [days, jan1, dec31, scoreOf],
  );

  const title = `${active} ${active === 1 ? "day" : "days"} you showed up this ${year}`;
  const yearNav = (
    <div className="row-inline" style={{ gap: 2 }}>
      <button type="button" className="wbtn ghost small" style={{ padding: "2px 6px", minHeight: 24, fontSize: 12 }} aria-label="Previous year" onClick={() => setYear(year - 1)}>
        ‹
      </button>
      <span className="count-pill">{year}</span>
      <button type="button" className="wbtn ghost small" style={{ padding: "2px 6px", minHeight: 24, fontSize: 12 }} aria-label="Next year" disabled={year >= thisYear} onClick={() => setYear(year + 1)}>
        ›
      </button>
    </div>
  );

  const body = (
    <>
      {err && <p className="err">{err}</p>}
      {!rows ? (
        <p className="empty">Loading…</p>
      ) : (
        <>
          <div className="heat-wrap">
            <div className="heat" role="img" aria-label={`Activity map for ${year}`}>
              {days.map((d) => {
                if (d < jan1 || d > dec31) return <span key={d} className="cell blank" aria-hidden="true" />;
                const score = scoreOf(d);
                const future = d > today;
                const label = `${fmtDay(d, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}: ${score} ${score === 1 ? "entry" : "entries"}`;
                return (
                  <button
                    key={d}
                    type="button"
                    className={`cell l${level(score)}${d === today ? " today" : ""}${future ? " future" : ""}`}
                    disabled={future}
                    title={label}
                    aria-label={label}
                    onClick={() => router.push(`/calendar?day=${d}`)}
                  />
                );
              })}
            </div>
          </div>
          <div className="row-inline" style={{ justifyContent: "flex-end", marginTop: 8 }}>
            <span className="legend">
              Less <i style={{ background: "var(--heat-0)" }} /> <i style={{ background: "var(--heat-1)" }} /> <i style={{ background: "var(--heat-2)" }} />{" "}
              <i style={{ background: "var(--heat-3)" }} /> <i style={{ background: "var(--heat-4)" }} /> More
            </span>
          </div>
        </>
      )}
    </>
  );

  if (embedded) {
    return (
      <div id="heatmap">
        <div className="card-head">
          <h2>{title}</h2>
          {yearNav}
        </div>
        {body}
      </div>
    );
  }

  return (
    <Card id="heatmap" title={title} right={yearNav}>
      {body}
    </Card>
  );
}
