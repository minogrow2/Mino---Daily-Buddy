"use client";

import { useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { addDays, fmtDay } from "@/lib/dates";
import { groupItems, search, streaks, type Group, type Item } from "@/lib/willow/insights";

const BAR = "linear-gradient(90deg, var(--pink), var(--rose))";
const MEDAL = ["🥇", "🥈", "🥉"];
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** A row of horizontal bars, longest first, with a medal for the top three. */
export function BarList({ groups, max = 5, empty }: { groups: Group[]; max?: number; empty: string }) {
  const top = groups.slice(0, max);
  const most = Math.max(1, ...top.map((g) => g.days));
  if (!top.length) return <p className="empty">{empty}</p>;
  return (
    <ul className="list" style={{ gap: 10 }}>
      {top.map((g, i) => (
        <li key={g.key} className="item" style={{ display: "block", padding: "6px 0" }}>
          <div className="row-inline" style={{ justifyContent: "space-between", gap: 8 }}>
            <span>
              <span aria-hidden style={{ marginRight: 6 }}>
                {MEDAL[i] ?? g.emoji}
              </span>
              <strong>{g.label}</strong>
            </span>
            <span className="small muted">{plural(g.days, "day")}</span>
          </div>
          <div style={{ height: 10, borderRadius: 999, background: "color-mix(in srgb, currentColor 10%, transparent)", marginTop: 4, overflow: "hidden" }}>
            <div style={{ width: `${Math.max(6, (g.days / most) * 100)}%`, height: "100%", borderRadius: 999, background: BAR }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Big friendly numbers: the streak, the days that counted, the best run. */
export function StatTiles({ items, today, range }: { items: Item[]; today: string; range: number }) {
  const days = useMemo(() => new Set(items.filter((i) => i.kind !== "mood").map((i) => i.day)), [items]);
  const { current, best } = streaks(days, today);
  const from = addDays(today, -(range - 1));
  const inRange = [...days].filter((d) => d >= from && d <= today).length;
  const tiles = [
    { emoji: "🔥", big: current, small: current === 1 ? "day in a row" : "days in a row", note: "Your streak of showing up" },
    { emoji: "🏆", big: best, small: best === 1 ? "day" : "days", note: "Your longest streak ever" },
    { emoji: "📅", big: inRange, small: `of ${range} days`, note: "Days you showed up" },
  ];
  return (
    <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
      {tiles.map((t) => (
        <section key={t.note} className="card" style={{ textAlign: "center" }}>
          <div style={{ fontSize: 30 }} aria-hidden>
            {t.emoji}
          </div>
          <div className="num" style={{ fontSize: 34, fontWeight: 700, lineHeight: 1.1 }}>
            {t.big}
          </div>
          <div className="small">{t.small}</div>
          <div className="small muted">{t.note}</div>
        </section>
      ))}
    </div>
  );
}

/** Ask the logs a question: "sudoku", "workout", "lymphatic drainage"… and see how many days it happened. */
export function SearchCard({ items, today }: { items: Item[]; today: string }) {
  const [q, setQ] = useState("");
  const chips = useMemo(() => groupItems(items.filter((i) => i.kind !== "goal" && i.kind !== "priority")).slice(0, 8), [items]);
  const result = useMemo(() => search(items, q), [items, q]);
  const stripDays = Array.from({ length: 60 }, (_, i) => addDays(today, i - 59));
  const run = result ? streaks(result.days, today) : null;
  return (
    <Card eyebrow="Ask your logs" title="How many days have I…?">
      <input
        className="winput"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Try: sudoku, workout, lymphatic drainage, sad…"
        aria-label="Search everything you have logged"
        maxLength={60}
      />
      <div className="row-inline" style={{ flexWrap: "wrap", gap: 6, marginTop: 8 }}>
        {chips.map((c) => (
          <button key={c.key} type="button" className="wbtn ghost small" onClick={() => setQ(c.label)}>
            {c.emoji} {c.label}
          </button>
        ))}
      </div>
      {!q.trim() && <p className="small muted" style={{ marginTop: 10 }}>Type anything you track. I count the days across your habits, self-care, Me Time, goals, Tech Lab and moods.</p>}
      {q.trim() && !result && <p className="small muted" style={{ marginTop: 10 }}>Try a longer word, like “sudoku” or “workout”.</p>}
      {result && result.total === 0 && <p className="empty" style={{ marginTop: 10 }}>Nothing logged for “{q.trim()}” yet.</p>}
      {result && result.total > 0 && run && (
        <div style={{ marginTop: 12 }}>
          <div className="row-inline" style={{ alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
            <span className="num" style={{ fontSize: 44, fontWeight: 700, lineHeight: 1 }}>
              {result.days.size}
            </span>
            <strong>{result.days.size === 1 ? "day" : "days"} 🎉</strong>
            <span className="small muted">
              {plural(result.total, "log")} · first {result.first ? fmtDay(result.first) : ""} · latest {result.last ? fmtDay(result.last) : ""}
            </span>
          </div>
          <div className="small" style={{ margin: "4px 0 8px" }}>
            🔥 streak {plural(run.current, "day")} · 🏆 best {plural(run.best, "day")}
          </div>
          <div role="img" aria-label="The last 60 days" style={{ display: "flex", flexWrap: "wrap", gap: 3, marginBottom: 12 }}>
            {stripDays.map((d) => (
              <span
                key={d}
                title={`${fmtDay(d)}: ${result.days.has(d) ? "yes" : "no"}`}
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 4,
                  background: result.days.has(d) ? "var(--rose)" : "transparent",
                  border: "1px solid " + (result.days.has(d) ? "var(--rose)" : "currentColor"),
                  opacity: result.days.has(d) ? 1 : 0.2,
                }}
              />
            ))}
          </div>
          {result.groups.length > 1 && <BarList groups={result.groups} max={6} empty="" />}
        </div>
      )}
    </Card>
  );
}
