"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { addDays, fmtDay } from "@/lib/dates";
import { loadYear } from "@/lib/willow/data";
import { scoreFn } from "@/lib/willow/heat";
import { level, weekStart } from "@/lib/willow/logic";
import type { YearRows } from "@/lib/willow/types";

const MONTHS_T1 = ["Jan", "Feb", "Mar", "Apr"];
const MONTHS_T2 = ["May", "Jun", "Jul", "Aug"];
const MONTHS_T3 = ["Sep", "Oct", "Nov", "Dec"];

function rangeDays(from: string, to: string): string[] {
  const start = weekStart(from);
  const end = addDays(weekStart(to), 6);
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

/**
 * Full-year activity heatmap arranged vertically in 3 four-month bands (Jan–Apr, May–Aug, Sep–Dec)
 * so all 365 pastel boxes fill the card vertically with larger cells and zero horizontal scrolling.
 */
export function Heatmap({
  today,
  version,
  className = "",
  embedded = false,
}: {
  today: string;
  version: number;
  className?: string;
  embedded?: boolean;
}) {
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
  const apr30 = `${year}-04-30`;
  const may1 = `${year}-05-01`;
  const aug31 = `${year}-08-31`;
  const sep1 = `${year}-09-01`;
  const dec31 = `${year}-12-31`;

  const t1 = useMemo(() => rangeDays(jan1, apr30), [jan1, apr30]);
  const t2 = useMemo(() => rangeDays(may1, aug31), [may1, aug31]);
  const t3 = useMemo(() => rangeDays(sep1, dec31), [sep1, dec31]);

  const scoreOf = useMemo(() => scoreFn(rows), [rows]);
  const active = useMemo(() => {
    let count = 0;
    for (let d = jan1; d <= dec31; d = addDays(d, 1)) {
      if (scoreOf(d) > 0) count += 1;
    }
    return count;
  }, [jan1, dec31, scoreOf]);

  const title = `${active} ${active === 1 ? "day" : "days"} you showed up this ${year}`;
  const yearNav = (
    <div className="row-inline" style={{ gap: 2 }}>
      <button
        type="button"
        className="wbtn ghost small"
        style={{ padding: "2px 6px", minHeight: 24, fontSize: 12 }}
        aria-label="Previous year"
        onClick={() => setYear(year - 1)}
      >
        ‹
      </button>
      <span className="count-pill">{year}</span>
      <button
        type="button"
        className="wbtn ghost small"
        style={{ padding: "2px 6px", minHeight: 24, fontSize: 12 }}
        aria-label="Next year"
        disabled={year >= thisYear}
        onClick={() => setYear(year + 1)}
      >
        ›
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
      <div className="heat-grid-half" role="img" aria-label={aria}>
        {days.map((d) => {
          if (d < minDay || d > maxDay) return <span key={d} className="cell blank" aria-hidden="true" />;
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
  );

  const body = (
    <>
      {err && <p className="err">{err}</p>}
      {!rows ? (
        <p className="empty">Loading…</p>
      ) : (
        <>
          <div className="heat-bands">
            {renderBand(t1, jan1, apr30, MONTHS_T1, `January to April ${year}`)}
            {renderBand(t2, may1, aug31, MONTHS_T2, `May to August ${year}`)}
            {renderBand(t3, sep1, dec31, MONTHS_T3, `September to December ${year}`)}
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
    <Card id="heatmap" className={className} title={title} right={yearNav}>
      {body}
    </Card>
  );
}
