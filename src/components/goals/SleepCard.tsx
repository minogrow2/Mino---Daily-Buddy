"use client";

import { useState } from "react";
import { SleepChart } from "@/components/analytics/Charts";
import { Card } from "@/components/ui/Card";
import { ErrorNote, Modal, useConfirm } from "@/components/ui/Modal";
import { addDays, fmtDay, todayYMD } from "@/lib/dates";
import { deleteSleep, fmtSleep, loadSleep, saveSleep } from "@/lib/willow/sleep";
import { FormModal, type FormField } from "./GoalDialogs";
import { useLoad } from "./useLoad";

const DAYS = 14;

const fields = (today: string): FormField[] => [
  { name: "day", label: "Night you woke up on", type: "date", required: true, value: today },
  { name: "hours", label: "Hours", type: "number", min: 0, required: true, placeholder: "7" },
  { name: "minutes", label: "Minutes", type: "number", min: 0, value: "0", hint: "0 to 59" },
  { name: "note", label: "Note", max: 500, hint: "optional" },
];

const whole = (s: string, what: string) => {
  const n = s.trim() === "" ? 0 : Number(s);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${what} must be a whole number.`);
  return n;
};

/** Sleep tracker: log a night as hours and minutes, and see the last two weeks as a line. */
export function SleepCard() {
  const today = todayYMD();
  const { ctx, error } = useLoad(() => loadSleep(todayYMD(), 30), "goal:sleep");
  const [adding, setAdding] = useState(false);
  const [viewAll, setViewAll] = useState(false);
  const { ask, dialog } = useConfirm();

  const rows = ctx?.data ?? [];
  const days = Array.from({ length: DAYS }, (_, i) => addDays(today, i - (DAYS - 1)));
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const values = days.map((d) => (byDay.has(d) ? (byDay.get(d)!.minutes as number) / 60 : null));
  const labels = days.map((d) => fmtDay(d, { month: "numeric", day: "numeric" }));
  const recent = [...rows].reverse();
  const inView = days.map((d) => byDay.get(d)?.minutes).filter((m): m is number => m !== undefined);
  const avg = inView.length ? Math.round(inView.reduce((a, b) => a + b, 0) / inView.length) : null;

  async function remove(day: string) {
    if (!(await ask("Delete this sleep entry?", "Delete"))) return;
    ctx?.edit((x) => x.filter((r) => r.day !== day));
    deleteSleep(day).catch(ctx?.fail);
  }

  const row = (r: (typeof recent)[number]) => (
    <li key={r.day} className="item">
      <span className="grow">
        <strong>{fmtSleep(r.minutes)}</strong> <span className="small muted">{fmtDay(r.day)}</span>
        {r.note && (
          <>
            <br />
            <span className="small muted">{r.note}</span>
          </>
        )}
      </span>
      <button type="button" className="wbtn danger small" onClick={() => remove(r.day)}>
        Delete
      </button>
    </li>
  );

  return (
    <Card
      eyebrow="Rest"
      title="Sleep tracker"
      right={
        <button type="button" className="wbtn soft small" onClick={() => setAdding(true)}>
          + Log sleep
        </button>
      }
    >
      <ErrorNote error={error} />
      {!ctx && !error && <p className="empty">Loading…</p>}
      {ctx && (
        <>
          <SleepChart label="Sleep in hours, last 14 days" labels={labels} values={values} />
          <p className="small muted">
            {avg !== null ? `Average ${fmtSleep(avg)} over ${inView.length} ${inView.length === 1 ? "night" : "nights"} in the last 14 days.` : "Log how long you slept to see your line."}
          </p>
          <ul className="list">{recent.slice(0, 3).map(row)}</ul>
          {recent.length > 3 && (
            <button type="button" className="wbtn soft small" style={{ marginTop: 8 }} onClick={() => setViewAll(true)}>
              View all logs ({recent.length})
            </button>
          )}
        </>
      )}
      {viewAll && (
        <Modal title="All sleep logs" eyebrow="Last 30 days" wide onClose={() => setViewAll(false)}>
          <ul className="list" style={{ maxHeight: "60vh", overflowY: "auto" }}>
            {recent.map(row)}
          </ul>
        </Modal>
      )}
      {adding && (
        <FormModal
          title="Log sleep"
          draftKey="sleep:new"
          fields={fields(today)}
          submit="Save sleep"
          onClose={() => setAdding(false)}
          onSave={async (v) => {
            const h = whole(v.hours, "Hours");
            const m = whole(v.minutes, "Minutes");
            if (m > 59) throw new Error("Minutes must be between 0 and 59.");
            const total = h * 60 + m;
            if (total > 1440) throw new Error("Sleep can be at most 24 hours.");
            if (v.day > today) throw new Error("Pick today or an earlier day.");
            await saveSleep(v.day, total, v.note.trim());
            ctx?.reload();
          }}
        />
      )}
      {dialog}
    </Card>
  );
}
