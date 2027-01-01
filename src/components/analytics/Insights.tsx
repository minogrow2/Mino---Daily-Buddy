"use client";

import { useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { addDays, fmtDay } from "@/lib/dates";
import { groupItems, search, streaks, type Group, type Item } from "@/lib/willow/insights";

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const CHIP_TONES = ["lavender", "blush", "mint", "butter", "sky"] as const;

/** A compact pastel bar ranking list with cute 3D rank pills (#1, #2, #3). */
export function BarList({
  groups,
  max = 5,
  empty,
  tone = "blush",
}: {
  groups: Group[];
  max?: number;
  empty: string;
  tone?: "blush" | "mint" | "butter" | "lavender" | "sky";
}) {
  const top = groups.slice(0, max);
  const most = Math.max(1, ...top.map((g) => g.days));
  if (!top.length) return <p className="small muted">{empty}</p>;
  return (
    <ul className="ana-bar-list">
      {top.map((g, i) => (
        <li key={g.key} className="ana-bar-item">
          <div className="row-inline" style={{ justifyContent: "space-between", gap: 6 }}>
            <span className="ana-bar-name">
              <span className={`ana-rank rank-${i < 3 ? i + 1 : "n"}`}>#{i + 1}</span>
              <span className="ana-bar-label">{g.label}</span>
            </span>
            <span className="small muted num">{plural(g.days, "day")}</span>
          </div>
          <div className={`bar ana-bar tone-${tone}`}>
            <span style={{ width: `${Math.max(8, (g.days / most) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Three compact pastel 3D KPI cards: current streak, best streak, and active days in range. */
export function StatTiles({ items, today, range }: { items: Item[]; today: string; range: number }) {
  const days = useMemo(() => new Set(items.filter((i) => i.kind !== "mood").map((i) => i.day)), [items]);
  const { current, best } = streaks(days, today);
  const from = addDays(today, -(range - 1));
  const inRange = [...days].filter((d) => d >= from && d <= today).length;
  const tiles = [
    {
      tone: "blush",
      label: "Current streak",
      big: current,
      unit: current === 1 ? "day" : "days",
      icon: (
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3c2.5 3.5 5 6.2 5 10a5 5 0 1 1-10 0c0-2.1 1-4.1 2.2-5.6.3 1.5 1.3 2.4 2.3 2.6C11 7.8 11.4 5.2 12 3Z" />
        </svg>
      ),
    },
    {
      tone: "butter",
      label: "Best streak",
      big: best,
      unit: best === 1 ? "day" : "days",
      icon: (
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3l2.6 5.3 5.9.8-4.3 4.1 1 5.8L12 16.2 6.8 19l1-5.8-4.3-4.1 5.9-.8Z" />
        </svg>
      ),
    },
    {
      tone: "mint",
      label: `Last ${range} days`,
      big: inRange,
      unit: `of ${range}`,
      icon: (
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
          <path d="M3.5 10h17M8 3v4M16 3v4M9 15l2 2 4-4" />
        </svg>
      ),
    },
  ];
  return (
    <div className="ana-kpi-grid">
      {tiles.map((t) => (
        <section key={t.label} className={`card ana-kpi cal-tint-${t.tone}`}>
          <div className="row-inline" style={{ justifyContent: "space-between", gap: 6 }}>
            <span className="ana-kpi-label">{t.label}</span>
            <span className={`card-ico tone-${t.tone}`} aria-hidden="true">
              {t.icon}
            </span>
          </div>
          <div className="ana-kpi-val">
            <span className="num">{t.big}</span>
            <span className="ana-kpi-unit">{t.unit}</span>
          </div>
        </section>
      ))}
    </div>
  );
}

/** Ask the logs a question ("sudoku", "workout", "vitamins"…) and see exact day counts & 60-day square strip. */
export function SearchCard({ items, today, className = "" }: { items: Item[]; today: string; className?: string }) {
  const [q, setQ] = useState("");
  const chips = useMemo(() => groupItems(items.filter((i) => i.kind !== "goal" && i.kind !== "priority")).slice(0, 8), [items]);
  const result = useMemo(() => search(items, q), [items, q]);
  const stripDays = Array.from({ length: 60 }, (_, i) => addDays(today, i - 59));
  const run = result ? streaks(result.days, today) : null;

  return (
    <Card
      className={`cal-tint-sky ana-search-card ${className}`.trim()}
      title="How many days have I…?"
      right={<span className="count-pill tone-sky">Ask logs</span>}
    >
      <div className="quick-add-bar hist-search-well">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ color: "var(--muted)", flex: "none" }}>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          className="quick-add-input"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Try: workout, vitamin, reading, AI…"
          aria-label="Search everything you have logged"
          maxLength={60}
        />
        {q && (
          <button type="button" className="wbtn ghost small" style={{ minHeight: 24, padding: "2px 8px", fontSize: 12 }} onClick={() => setQ("")}>
            Clear
          </button>
        )}
      </div>

      {chips.length > 0 && (
        <div className="hist-filter-row" style={{ marginTop: 8 }}>
          {chips.map((c, idx) => (
            <button
              key={c.key}
              type="button"
              className={`seg-chip tone-${CHIP_TONES[idx % CHIP_TONES.length]}${q.trim().toLowerCase() === c.label.toLowerCase() ? " on" : ""}`}
              style={{ minHeight: 25, padding: "2px 9px", fontSize: 11.5 }}
              onClick={() => setQ(c.label)}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}

      {!q.trim() && (
        <p className="small muted" style={{ marginTop: 8 }}>
          Search across habits, self-care, Me Time, goals, Tech Lab, and moods.
        </p>
      )}
      {q.trim() && !result && (
        <p className="small muted" style={{ marginTop: 8 }}>
          Type at least 2 letters to count matching days.
        </p>
      )}
      {result && result.total === 0 && (
        <p className="small muted" style={{ marginTop: 8 }}>
          Nothing logged for “{q.trim()}” yet.
        </p>
      )}
      {result && result.total > 0 && run && (
        <div className="ana-search-res">
          <div className="row-inline" style={{ justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
            <div className="row-inline" style={{ alignItems: "baseline", gap: 7 }}>
              <span className="num ana-res-big">{result.days.size}</span>
              <strong>{result.days.size === 1 ? "day" : "days"}</strong>
            </div>
            <div className="row-inline" style={{ gap: 5 }}>
              <span className="count-pill tone-blush">Streak {run.current}d</span>
              <span className="count-pill tone-butter">Best {run.best}d</span>
            </div>
          </div>
          <p className="small muted" style={{ margin: "2px 0 8px" }}>
            {plural(result.total, "log")}
            {result.first ? ` · first ${fmtDay(result.first)}` : ""}
            {result.last ? ` · latest ${fmtDay(result.last)}` : ""}
          </p>
          <div className="ana-strip" role="img" aria-label="The last 60 days">
            {stripDays.map((d) => (
              <span
                key={d}
                className={`ana-strip-cell${result.days.has(d) ? " on" : ""}`}
                title={`${fmtDay(d)}: ${result.days.has(d) ? "yes" : "no"}`}
              />
            ))}
          </div>
          {result.groups.length > 1 && <BarList groups={result.groups} max={5} empty="" tone="sky" />}
        </div>
      )}
    </Card>
  );
}
