"use client";

import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { ErrorNote, useConfirm } from "@/components/ui/Modal";
import { addHabit, deleteHabit, renameHabit, setHabitCheck, swapOrder } from "@/lib/willow/actions";
import { checkedOn, coreHabits } from "@/lib/willow/logic";
import type { Habit } from "@/lib/willow/types";
import type { HomeCtx } from "./context";
import { TextDialog } from "./TextDialog";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const TONES = ["sky", "blush", "butter", "mint", "lavender"] as const;

function HabitGlyph({ title, index }: { title: string; index: number }) {
  const t = title.toLowerCase();
  if (t.includes("water") || t.includes("hydrat")) {
    return (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3.5C12 3.5 6.5 10 6.5 14a5.5 5.5 0 0 0 11 0c0-4-5.5-10.5-5.5-10.5Z" />
      </svg>
    );
  }
  if (t.includes("read") || t.includes("learn") || t.includes("study") || t.includes("ai")) {
    return (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 5.5h5.5a2.5 2.5 0 0 1 2.5 2.5V19a2 2 0 0 0-2-2H4z" />
        <path d="M20 5.5h-5.5A2.5 2.5 0 0 0 12 8V19a2 2 0 0 1 2-2h6z" />
      </svg>
    );
  }
  if (t.includes("trad") || t.includes("chart") || t.includes("finance")) {
    return (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 17l5-5 4 3 7-8" />
        <path d="M16 7h4v4" />
      </svg>
    );
  }
  if (t.includes("workout") || t.includes("stretch") || t.includes("walk") || t.includes("run")) {
    return (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M13 4a1.5 1.5 0 1 0 0 .01M7 20l3-6 3 2 2 4M9 11l3-3 4 2" />
      </svg>
    );
  }
  if (t.includes("vitamin") || t.includes("skin") || t.includes("care") || index % 2 === 0) {
    return (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="5" />
    </svg>
  );
}

/** Today’s daily habits: 3D pill toggles with an uncluttered Edit mode for reorder, rename, and remove. */
export function Checklist({ ctx, className = "" }: { ctx: HomeCtx; className?: string }) {
  const { data, edit, reload } = ctx;
  const habits = coreHabits(data.habits);
  const checked = checkedOn(data.checks, data.today);
  const [err, setErr] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Habit | null>(null);
  const [managing, setManaging] = useState(false);
  const { ask, dialog } = useConfirm();
  const done = habits.filter((h) => checked.has(h.id)).length;

  const fail = (e: unknown) => {
    setErr(errorText(e));
    reload();
  };

  function toggle(h: Habit) {
    const on = !checked.has(h.id);
    edit((d) => ({
      ...d,
      checks: on
        ? [...d.checks, { day: d.today, habit_id: h.id }]
        : d.checks.filter((c) => !(c.day === d.today && c.habit_id === h.id)),
    }));
    setHabitCheck(data.today, h.id, on).catch(fail);
  }

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= habits.length) return;
    const a = habits[i];
    const b = habits[j];
    edit((d) => ({
      ...d,
      habits: d.habits.map((h) => (h.id === a.id ? { ...h, sort_order: b.sort_order } : h.id === b.id ? { ...h, sort_order: a.sort_order } : h)),
    }));
    swapOrder(a, b).catch(fail);
  }

  async function remove(h: Habit) {
    if (!(await ask("Remove this habit from your checklist? Its past check marks stay in your history.", "Remove"))) return;
    edit((d) => ({ ...d, habits: d.habits.filter((x) => x.id !== h.id) }));
    deleteHabit(h.id).catch(fail);
  }

  return (
    <Card
      id="checklist"
      className={className}
      title="Daily habits"
      right={
        <div className="row-inline" style={{ gap: 6 }}>
          <span className="count-pill">
            {done} / {habits.length}
          </span>
          {habits.length > 0 && (
            <button type="button" className="wbtn ghost small" onClick={() => setManaging((v) => !v)}>
              {managing ? "Done" : "Edit"}
            </button>
          )}
        </div>
      }
    >
      <ErrorNote error={err} />
      <ul className="habit-list">
        {habits.map((h, i) => {
          const on = checked.has(h.id);
          const tone = TONES[i % TONES.length];
          return (
            <li key={h.id} className={`habit-row${on ? " done" : ""}`}>
              <span className={`habit-badge tone-${tone}`}>
                <HabitGlyph title={h.title} index={i} />
              </span>
              <span className="habit-title">{h.title}</span>
              {managing ? (
                <span className="row-inline" style={{ gap: 2 }}>
                  <button type="button" className="wbtn ghost small" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">
                    ↑
                  </button>
                  <button type="button" className="wbtn ghost small" onClick={() => move(i, 1)} disabled={i === habits.length - 1} aria-label="Move down">
                    ↓
                  </button>
                  {h.custom && (
                    <button type="button" className="wbtn ghost small" onClick={() => setEditing(h)}>
                      Rename
                    </button>
                  )}
                  <button type="button" className="wbtn danger small" onClick={() => remove(h)}>
                    Remove
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className={`wtoggle tone-${tone}`}
                  role="checkbox"
                  aria-checked={on}
                  aria-label={h.title}
                  onClick={() => toggle(h)}
                />
              )}
            </li>
          );
        })}
      </ul>
      <button type="button" className="add-dashed-btn" onClick={() => setAdding(true)}>
        + Add habit
      </button>

      {adding && (
        <TextDialog
          title="New daily habit"
          draftKey="habit:new"
          label="Habit"
          max={100}
          submit="Add habit"
          onClose={() => setAdding(false)}
          onSave={async (title) => {
            const next = Math.max(0, ...data.habits.map((h) => h.sort_order)) + 1;
            const row = await addHabit(title, next);
            edit((d) => ({ ...d, habits: [...d.habits, row] }));
          }}
        />
      )}
      {editing && (
        <TextDialog
          title="Edit habit"
          draftKey={`habit:${editing.id}`}
          label="Habit"
          initial={editing.title}
          max={100}
          onClose={() => setEditing(null)}
          onSave={async (title) => {
            const id = editing.id;
            edit((d) => ({ ...d, habits: d.habits.map((h) => (h.id === id ? { ...h, title } : h)) }));
            await renameHabit(id, title);
          }}
        />
      )}
      {dialog}
    </Card>
  );
}
