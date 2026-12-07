"use client";

import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { addDays, fmtDay } from "@/lib/dates";
import { setHabitCheck } from "@/lib/willow/actions";
import type { GlowData, GlowHabit } from "@/lib/willow/goals";
import { FormModal } from "./GoalDialogs";

const WINDOW = 30;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Longest run of consecutive days, and the run that is still going (today counts only if it is ticked; yesterday keeps it alive). */
function streaks(days: Set<string>, today: string) {
  const sorted = [...days].sort();
  let best = 0;
  let run = 0;
  let prev = "";
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  let current = 0;
  let d = days.has(today) ? today : addDays(today, -1);
  while (days.has(d)) {
    current += 1;
    d = addDays(d, -1);
  }
  return { current, best };
}

/** For each self-care habit: how many days it was done, the streak, and the last 30 days as a strip of squares. */
export function HabitProgress({ data, onChanged }: { data: GlowData; onChanged: () => void }) {
  const { today } = data;
  const [logging, setLogging] = useState<GlowHabit | null>(null);
  const days = Array.from({ length: WINDOW }, (_, i) => addDays(today, i - (WINDOW - 1)));
  const todayTicked = new Set(data.checkedIds);

  return (
    <Card eyebrow="Progress" title="Self-care habit history" className="habit-progress">
      {data.habits.length === 0 ? (
        <p className="empty">Add a habit above and tick it each day. Its history shows up here.</p>
      ) : (
        <ul className="list">
          {data.habits.map((h) => {
            // The saved ticks, with today's tick taken from the checklist so a tap shows at once.
            const done = new Set(data.history.filter((x) => x.habit_id === h.id && x.day !== today).map((x) => x.day));
            if (todayTicked.has(h.id)) done.add(today);
            const { current, best } = streaks(done, today);
            const last30 = days.filter((d) => done.has(d)).length;
            const first = [...done].sort()[0];
            return (
              <li key={h.id} className="item" style={{ display: "block" }}>
                <div className="row-inline" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
                  <strong>{h.title}</strong>
                  <span className="small muted">
                    {done.size ? `${plural(done.size, "day")} in total${first ? ` · since ${fmtDay(first)}` : ""}` : "Not done yet"}
                  </span>
                </div>
                <div className="row-inline" style={{ justifyContent: "flex-end", margin: "2px 0" }}>
                  <button type="button" className="wbtn soft small" onClick={() => setLogging(h)}>
                    + Log a missed day
                  </button>
                </div>
                <div className="small muted" style={{ margin: "2px 0 6px" }}>
                  {last30} of the last {WINDOW} days · streak {plural(current, "day")} · best {plural(best, "day")}
                </div>
                <div role="img" aria-label={`${h.title}: ${last30} of the last ${WINDOW} days`} style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
                  {days.map((d) => (
                    <span
                      key={d}
                      title={`${fmtDay(d)}: ${done.has(d) ? "done" : "not done"}`}
                      style={{
                        width: 14,
                        height: 14,
                        borderRadius: 4,
                        background: done.has(d) ? "var(--rose)" : "transparent",
                        border: done.has(d) ? "1px solid var(--rose)" : "1px solid currentColor",
                        opacity: done.has(d) ? 1 : 0.25,
                      }}
                    />
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {logging && (
        <FormModal
          title={`Log a day for “${logging.title}”`}
          draftKey={`habit-day:${logging.id}`}
          fields={[
            { name: "day", label: "Date", type: "date", required: true, value: addDays(today, -1) },
            {
              name: "state",
              label: "Mark it as",
              type: "select",
              options: [
                ["done", "Done"],
                ["not", "Not done (remove the mark)"],
              ],
              value: "done",
            },
          ]}
          submit="Save"
          onClose={() => setLogging(null)}
          onSave={async (v) => {
            if (v.day > today) throw new Error("Pick today or an earlier day.");
            await setHabitCheck(v.day, logging.id, v.state !== "not");
            onChanged();
          }}
        />
      )}
    </Card>
  );
}
