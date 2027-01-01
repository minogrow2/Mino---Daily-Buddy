"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { ErrorNote } from "@/components/ui/Modal";
import { PageBuddy } from "@/components/ui/PageBuddy";
import { GOALS, GOAL_TINT, type GoalKey } from "@/lib/willow/constants";
import { loadGoalTiles } from "@/lib/willow/goals";
import "@/app/willow-goals.css";
import { useLoad } from "./useLoad";

/** The activities a goal’s ring is measured against over 30 days. */
const GOAL_MONTH_TARGET = 12;

const GOAL_PIC: Record<GoalKey, string> = {
  trading: "/img/willow/card-scene-desk.webp",
  ai: "/img/willow/card-scene-hollow.webp",
  glow: "/img/willow/card-scene-bath.webp",
  tech: "/img/willow/card-scene-fishing.webp",
  money: "/img/willow/card-scene-grass.webp",
  reading: "/img/willow/card-goal-reading.webp",
  cs: "/img/willow/card-goal-cs.webp",
};

const GOAL_CARD_TINTS = ["blush", "sky", "mint", "lavender", "butter", "blush", "sky"] as const;

/** Compact 48px progress ring: 30-day count against the monthly goal. */
function Ring({ count, label }: { count: number | null; label: string }) {
  const r = 20;
  const c = 2 * Math.PI * r;
  const p = count === null ? 0 : Math.min(1, count / GOAL_MONTH_TARGET);
  return (
    <div className="ring-wrap goal-ring-sm" role="img" aria-label={label}>
      <svg viewBox="0 0 50 50" aria-hidden="true">
        <circle className="ring-track" cx="25" cy="25" r={r} />
        <circle
          className="ring-arc"
          cx="25"
          cy="25"
          r={r}
          transform="rotate(-90 25 25)"
          strokeDasharray={c.toFixed(1)}
          strokeDashoffset={(c * (1 - p)).toFixed(1)}
        />
      </svg>
      <span className="ring-num">{count ?? "–"}</span>
    </div>
  );
}

/** My goals: compact zoomed-out 3–4 column grid with cute pastel PageBuddy header and zero status/date clutter. */
export function GoalList() {
  const { ctx, error } = useLoad(loadGoalTiles, "goals");
  const data = ctx?.data ?? null;
  return (
    <div className="grid goals-page">
      <div className="card page-hero-card tone-mint-sky">
        <div className="page-hero-left">
          <PageBuddy kind="goals" />
          <div>
            <div className="eyebrow">Seven life goals</div>
            <h1>My goals</h1>
          </div>
        </div>
        <span className="count-pill tone-mint">{GOALS.length} goals</span>
      </div>

      <ErrorNote error={error} />

      <div className="goals-grid">
        {GOALS.map((g, idx) => {
          const count = data ? (data.monthCounts[g.id] ?? 0) : null;
          const ms = data ? data.milestones.filter((m) => m.goal_id === g.id) : [];
          const done = ms.filter((m) => m.done).length;
          const href = g.id === "trading" ? "/goals/finance-trading" : `/goals/${g.id}`;
          return (
            <Link
              key={g.id}
              href={href}
              className={`card reveal goal-card goal-tile cal-tint-${GOAL_CARD_TINTS[idx % GOAL_CARD_TINTS.length]}`}
              style={{ "--tint": GOAL_TINT[g.id] } as CSSProperties}
            >
              <div className="goal-pic">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={GOAL_PIC[g.id]} alt="" loading="lazy" />
                <span className="goal-no">{g.no}</span>
              </div>
              <div className="goal-body">
                <h2 className="goal-name">{g.name}</h2>
                <div className="goal-foot">
                  <Ring count={count} label={`${count ?? 0} activities logged in the last 30 days, goal ${GOAL_MONTH_TARGET}`} />
                  <div className="goal-stats">
                    <span className="goal-stat-label">Last 30 days</span>
                    <span className="small muted">Goal {GOAL_MONTH_TARGET}</span>
                    {ms.length > 0 && (
                      <span className="small muted">
                        {done}/{ms.length} milestones
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
