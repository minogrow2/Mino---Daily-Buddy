"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { GoalNotes } from "@/components/notes/GoalNotes";
import { GoalBackground } from "./GoalBackground";
import { Card } from "@/components/ui/Card";
import { ErrorNote } from "@/components/ui/Modal";
import { addDays } from "@/lib/dates";
import { GOAL_TINT, goalById, type GoalKey } from "@/lib/willow/constants";
import { loadGoalPage, type GoalPageData } from "@/lib/willow/goals";
import { setMoneyActive } from "@/lib/willow/goals-actions";
import { hm } from "@/lib/willow/logic";
import "@/app/willow-goals.css";
import { GoalActivity } from "./GoalActivity";
import { GoalMilestones } from "./GoalMilestones";
import { GoalResources } from "./GoalResources";
import type { Ctx } from "./useLoad";
import { useLoad } from "./useLoad";

/** One goal page: zoomed-out compact header with inline stat pills, 3-box-per-row pastel bento, notes, and resources. */
export function GoalPage({ goal, panels }: { goal: GoalKey; panels?: ReactNode }) {
  const { ctx, error } = useLoad(() => loadGoalPage(goal), `goal:page:${goal}`);
  const g = goalById(goal);
  if (!g) return null;

  const ms = ctx?.data.milestones ?? [];
  const acts = ctx?.data.activities ?? [];
  const done = ms.filter((m) => m.done).length;
  const mins = acts.reduce((s, a) => s + a.minutes, 0);
  const last30 = ctx ? acts.filter((a) => a.day >= addDays(ctx.data.today, -30)).length : null;
  const isGlow = goal === "glow";

  return (
    <div className="grid goal-detail-page">
      <div className="row-inline" style={{ justifyContent: "space-between", gap: 8 }}>
        <Link className="wbtn soft small back-pill-btn" href="/goals">
          ← All goals
        </Link>
        <GoalBackground goal={goal} />
      </div>

      <section className="card reveal goal-hero goal-hero-compact" style={{ "--tint": GOAL_TINT[goal] } as CSSProperties}>
        <div className="goal-hero-top">
          <div className="row-inline" style={{ gap: 9 }}>
            <span className="count-pill tone-sky">{g.no}</span>
            <h1>{g.name}</h1>
          </div>
          <div className="day-stats">
            <span className="day-chip tone-mint">Milestones: {ctx ? `${done}/${ms.length}` : "—"}</span>
            <span className="day-chip tone-blush">Activities: {ctx ? acts.length : "—"}</span>
            <span className="day-chip tone-lavender">Time: {ctx ? hm(mins) : "—"}</span>
            <span className="day-chip tone-butter">30d: {last30 ?? "—"}</span>
          </div>
        </div>
      </section>

      <ErrorNote error={error} />
      {!ctx ? (
        <p className="empty">Loading…</p>
      ) : isGlow ? (
        <>
          <div className="goal-bento-3">
            <GoalMilestones ctx={ctx} goal={goal} />
            <GoalActivity ctx={ctx} goal={goal} name={g.name} />
            <GoalResources ctx={ctx} goal={goal} />
          </div>
          {panels}
          <div className="goal-notes">
            <GoalNotes goal={goal} name={g.name} />
          </div>
        </>
      ) : (
        <>
          <div className="goal-bento-3">
            <GoalMilestones ctx={ctx} goal={goal} />
            <GoalActivity ctx={ctx} goal={goal} name={g.name} />
            {goal === "money" ? <MoneyCard ctx={ctx} /> : panels}
          </div>
          <div className="cal-day-bento">
            <div className="goal-notes cal-span-7">
              <GoalNotes goal={goal} name={g.name} />
            </div>
            <div className="cal-span-5">
              <GoalResources ctx={ctx} goal={goal} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** Internet Money stays in preparation until the person chooses to start. Activating it changes this label only. */
function MoneyCard({ ctx }: { ctx: Ctx<GoalPageData> }) {
  const on = ctx.data.moneyActive;
  function toggle() {
    ctx.edit((d) => ({ ...d, moneyActive: !on }));
    setMoneyActive(!on).catch(ctx.fail);
  }
  return (
    <Card title="Preparation status" className="cal-tint-butter">
      <div className="row-inline" style={{ gap: 8, marginTop: 4 }}>
        <span className={`count-pill ${on ? "tone-mint" : "tone-butter"}`}>{on ? "Active" : "Preparation phase"}</span>
        <button type="button" className="wbtn soft small" onClick={toggle}>
          {on ? "Move to preparation" : "Mark as active"}
        </button>
      </div>
    </Card>
  );
}
