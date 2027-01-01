"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { ErrorNote } from "@/components/ui/Modal";
import { fmtDay, addDays } from "@/lib/dates";
import { GOALS, GOAL_TINT, GOAL_CAT } from "@/lib/willow/constants";
import { setGoalDay } from "@/lib/willow/actions";
import { hm, weekAggregate, weekStart } from "@/lib/willow/logic";
import type { Activity } from "@/lib/willow/types";
import type { HomeCtx } from "./context";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

/** This week, Monday to Sunday: a circle per goal per day, and the life balance beside it. */
export function WeeklyGoals({ ctx }: { ctx: HomeCtx }) {
  const { data, edit, reload } = ctx;
  const today = data.today;
  const start = weekStart(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const range = `${fmtDay(start, { month: "short", day: "numeric" })} – ${fmtDay(days[6], { month: "short", day: "numeric" })}`;
  const [err, setErr] = useState<string | null>(null);

  const loggedOn = (goalId: string, day: string) => data.activities.some((a) => a.goal_id === goalId && a.day === day);

  function toggle(goalId: string, day: string) {
    if (day > today) return;
    const goal = GOALS.find((g) => g.id === goalId);
    if (!goal) return;
    const mine = data.activities.filter((a) => a.goal_id === goalId && a.day === day);
    const ticked = mine.some((a) => a.checklist);
    if (!ticked && mine.length) {
      setErr(`${goal.name} is logged on its goal page for that day. Delete it there to untick the day.`);
      return;
    }
    setErr(null);
    const on = !ticked;
    edit((d) => ({
      ...d,
      activities: on
        ? [
            ...d.activities,
            {
              id: `pending-${goalId}-${day}`, day, category: GOAL_CAT[goal.id], goal_id: goal.id, title: goal.name,
              minutes: 0, offline: false, note: "", checklist: true, me_key: "",
            } as Activity,
          ]
        : d.activities.filter((a) => !(a.goal_id === goalId && a.day === day && a.checklist)),
    }));
    setGoalDay(day, goalId, goal.name, on).catch((e) => {
      setErr(errorText(e));
      reload();
    });
  }

  const wk = weekAggregate(today, data.activities, data.checks);
  const balance = [
    { label: "Learning", v: wk.learning },
    { label: "Health", v: wk.health },
    { label: "Life", v: wk.personal },
  ];

  return (
    <Card
      id="goal-week"
      title="Goal progress · This week"
      right={
        <div className="row-inline" style={{ gap: 6 }}>
          <span className="count-pill">{range}</span>
          <Link className="wbtn ghost small" href="/goals">
            All goals
          </Link>
        </div>
      }
    >
      <ErrorNote error={err} />
      <div className="wk-pill-list">
        {GOALS.map((g) => {
          const n = days.filter((d) => loggedOn(g.id, d)).length;
          const href = g.id === "trading" ? "/goals/finance-trading" : `/goals/${g.id}`;
          return (
            <div key={g.id} className="wk-pill-row" style={{ "--tint": GOAL_TINT[g.id] } as CSSProperties}>
              <div className="wk-head">
                <Link className="wk-name" href={href}>
                  <span className="wk-tint" aria-hidden="true" />
                  <span>{g.name}</span>
                </Link>
                <span className="small muted num">{n}/7</span>
              </div>
              <div className="wk-pill-days" role="group" aria-label={`${g.name}, this week`}>
                {days.map((d, i) => {
                  const on = loggedOn(g.id, d);
                  const label = fmtDay(d, { weekday: "long", month: "short", day: "numeric" });
                  return (
                    <button
                      key={d}
                      type="button"
                      className={`wk-pill${on ? " on" : ""}${d === today ? " today" : ""}`}
                      aria-pressed={on}
                      aria-label={`${label}: ${on ? "logged" : "not logged"}`}
                      disabled={d > today}
                      onClick={() => toggle(g.id, d)}
                    >
                      {DOW[i]}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="balance-row" aria-label="Life balance this week">
        {balance.map((b) => (
          <div key={b.label} className="stat">
            <div className="small muted">{b.label}</div>
            <div className="v">{b.v.count}</div>
            <div className="small muted">{hm(b.v.minutes)}</div>
          </div>
        ))}
      </div>
    </Card>
  );
}
