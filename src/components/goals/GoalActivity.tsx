"use client";

import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Modal, useConfirm } from "@/components/ui/Modal";
import { CATS, type GoalKey } from "@/lib/willow/constants";
import { deleteActivity, logGoalWork, setGoalDay } from "@/lib/willow/actions";
import { hm } from "@/lib/willow/logic";
import { fmtDay } from "@/lib/dates";
import type { GoalPageData } from "@/lib/willow/goals";
import { FormModal } from "./GoalDialogs";
import type { Ctx } from "./useLoad";

/** Log today’s work on this goal, and the history of what was logged. Both save to the activity record. */
export function GoalActivity({ ctx, goal, name }: { ctx: Ctx<GoalPageData>; goal: GoalKey; name: string }) {
  const { ask, dialog } = useConfirm();
  const [viewAll, setViewAll] = useState(false);
  const [logging, setLogging] = useState(false);
  const today = ctx.data.today;
  const acts = ctx.data.activities;
  const loggedToday = acts.some((a) => a.day === today && a.checklist);

  // The day’s log goes through setGoalDay, the same write the Home page’s weekly goals use.
  function undoToday() {
    setGoalDay(today, goal, name, false).then(() => ctx.reload()).catch(ctx.fail);
  }

  async function remove(id: string) {
    if (!(await ask("Delete this activity record?"))) return;
    ctx.edit((d) => ({ ...d, activities: d.activities.filter((a) => a.id !== id) }));
    deleteActivity(id).catch(ctx.fail);
  }

  const row = (a: GoalPageData["activities"][number]) => (
    <li key={a.id} className="item">
      <span className="grow">
        {a.title}
        <br />
        <span className="small muted">
          {fmtDay(a.day)}
          {CATS[a.category] ? ` · ${CATS[a.category].label}` : ""}
          {a.minutes ? ` · ${hm(a.minutes)}` : ""}
        </span>
      </span>
      <button type="button" className="wbtn danger small" onClick={() => remove(a.id)}>
        Delete
      </button>
    </li>
  );

  return (
    <Card eyebrow="Log" title="Activity history">
      <div className="row-inline" style={{ justifyContent: "space-between", marginBottom: 8 }}>
        <span className="small muted">{loggedToday ? "Logged for today." : "Nothing logged for today yet."}</span>
        <span className="row-inline" style={{ gap: 6 }}>
          {loggedToday && (
            <button type="button" className="wbtn ghost small" onClick={undoToday}>
              Undo today
            </button>
          )}
          <button type="button" className="wbtn soft small" onClick={() => setLogging(true)}>
            Log work
          </button>
        </span>
      </div>
      {acts.length === 0 ? (
        <div className="empty">Log what you worked on for this goal.</div>
      ) : (
        <>
          <ul className="list">{acts.slice(0, 3).map(row)}</ul>
          {acts.length > 3 && (
            <button type="button" className="wbtn soft small" style={{ marginTop: 8 }} onClick={() => setViewAll(true)}>
              View all logs ({acts.length})
            </button>
          )}
        </>
      )}
      {logging && (
        <FormModal
          title={`Log work · ${name}`}
          draftKey={`goal-log:${goal}`}
          fields={[
            { name: "day", label: "Date", type: "date", required: true, value: today },
            { name: "description", label: "What did you do?", type: "textarea", max: 300, hint: "optional", placeholder: "e.g. Finished lesson 3" },
          ]}
          submit="Save log"
          onClose={() => setLogging(false)}
          onSave={async (v) => {
            if (v.day > today) throw new Error("Pick today or an earlier day.");
            await logGoalWork(v.day, goal, name, v.description.trim());
            ctx.reload();
          }}
        />
      )}
      {viewAll && (
        <Modal title="All logs" eyebrow={name} wide onClose={() => setViewAll(false)}>
          <ul className="list" style={{ maxHeight: "60vh", overflowY: "auto" }}>
            {acts.map(row)}
          </ul>
        </Modal>
      )}
      {dialog}
    </Card>
  );
}
