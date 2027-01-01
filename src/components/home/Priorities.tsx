"use client";

import { useState, type FormEvent } from "react";
import { Card } from "@/components/ui/Card";
import { ErrorNote, useConfirm } from "@/components/ui/Modal";
import { addTask, deleteTask, patchTask, swapTaskOrder } from "@/lib/willow/actions";
import type { Task } from "@/lib/willow/types";
import type { HomeCtx } from "./context";
import { TextDialog } from "./TextDialog";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const MAX_PRIORITIES = 3;
const STRIP_TONES = ["butter", "mint", "sky"] as const;

/** Today’s tasks. Star up to three as priorities in pastel 3D strips; everything else sits neatly below. */
export function Priorities({ ctx, className = "" }: { ctx: HomeCtx; className?: string }) {
  const { data, edit, reload } = ctx;
  const today = data.today;
  const tasks = data.tasks.filter((t) => t.day === today).sort((a, b) => a.sort_order - b.sort_order);
  const priorities = tasks.filter((t) => t.priority);
  const others = tasks.filter((t) => !t.priority);
  const [title, setTitle] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState<Task | null>(null);
  const [managing, setManaging] = useState(false);
  const { ask, dialog } = useConfirm();

  const fail = (e: unknown) => {
    setErr(errorText(e));
    reload();
  };
  const patch = (id: string, p: Partial<Task>) => edit((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === id ? { ...t, ...p } : t)) }));

  function toggleDone(t: Task) {
    patch(t.id, { done: !t.done });
    patchTask(t.id, { done: !t.done }).catch(fail);
  }

  function togglePriority(t: Task) {
    if (!t.priority && priorities.length >= MAX_PRIORITIES) {
      setErr("Three priorities is the limit. Un-star one first.");
      return;
    }
    setErr(null);
    patch(t.id, { priority: !t.priority });
    patchTask(t.id, { priority: !t.priority }).catch(fail);
  }

  function moveById(id: string, dir: -1 | 1) {
    const i = tasks.findIndex((t) => t.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= tasks.length) return;
    const a = tasks[i];
    const b = tasks[j];
    edit((d) => ({
      ...d,
      tasks: d.tasks.map((t) => (t.id === a.id ? { ...t, sort_order: b.sort_order } : t.id === b.id ? { ...t, sort_order: a.sort_order } : t)),
    }));
    swapTaskOrder(a, b).catch(fail);
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) return setErr("Name the task first.");
    setErr(null);
    const next = Math.max(0, ...tasks.map((x) => x.sort_order)) + 1;
    setTitle("");
    try {
      const row = await addTask(today, t.slice(0, 140), next);
      edit((d) => ({ ...d, tasks: [...d.tasks, { ...row, day: today }] }));
    } catch (er) {
      fail(er);
    }
  }

  async function remove(t: Task) {
    if (!(await ask("Delete this task?"))) return;
    edit((d) => ({ ...d, tasks: d.tasks.filter((x) => x.id !== t.id) }));
    deleteTask(t.id).catch(fail);
  }

  const renderActions = (t: Task) => {
    const idx = tasks.findIndex((x) => x.id === t.id);
    return (
      <span className="row-inline" style={{ gap: 2 }}>
        <button type="button" className="wbtn ghost small" onClick={() => moveById(t.id, -1)} disabled={idx <= 0} aria-label="Move up">
          ↑
        </button>
        <button type="button" className="wbtn ghost small" onClick={() => setEditing(t)}>
          Rename
        </button>
        <button type="button" className="wbtn danger small" onClick={() => remove(t)}>
          Delete
        </button>
      </span>
    );
  };

  return (
    <Card
      id="priorities"
      className={className}
      title="Today’s priorities"
      right={
        <div className="row-inline" style={{ gap: 6 }}>
          <span className="count-pill">
            {priorities.length} / {MAX_PRIORITIES}
          </span>
          {tasks.length > 0 && (
            <button type="button" className="wbtn ghost small" onClick={() => setManaging((v) => !v)}>
              {managing ? "Done" : "Edit"}
            </button>
          )}
        </div>
      }
    >
      <ErrorNote error={err} />

      {priorities.length > 0 && (
        <ul className="prio-list">
          {priorities.map((t, idx) => (
            <li key={t.id} className={`prio-strip tone-${STRIP_TONES[idx % STRIP_TONES.length]}${t.done ? " done" : ""}`}>
              <button type="button" className="check" role="checkbox" aria-checked={t.done} aria-label={t.title} onClick={() => toggleDone(t)}>
                {t.done ? "✓" : ""}
              </button>
              <button type="button" className="star-btn" aria-pressed={true} aria-label="Remove from priorities" onClick={() => togglePriority(t)}>
                ★
              </button>
              <span className="prio-title">{t.title}</span>
              {managing && renderActions(t)}
            </li>
          ))}
        </ul>
      )}

      {others.length > 0 && (
        <ul className="list" style={{ marginTop: priorities.length > 0 ? 12 : 0 }}>
          {others.map((t) => (
            <li key={t.id} className={`item${t.done ? " done" : ""}`}>
              <button type="button" className="check" role="checkbox" aria-checked={t.done} aria-label={t.title} onClick={() => toggleDone(t)}>
                {t.done ? "✓" : ""}
              </button>
              <span className="grow">{t.title}</span>
              <button type="button" className="star-btn" aria-pressed={false} aria-label="Star as priority" onClick={() => togglePriority(t)}>
                ☆
              </button>
              {managing && renderActions(t)}
            </li>
          ))}
        </ul>
      )}

      {!tasks.length && <p className="empty">No tasks yet today.</p>}

      <form onSubmit={add} className="quick-add-bar">
        <input
          className="quick-add-input"
          value={title}
          maxLength={140}
          placeholder="Quick-add task…"
          aria-label="New task"
          onChange={(e) => setTitle(e.target.value)}
        />
        <button type="submit" className="quick-add-btn" aria-label="Add task">
          +
        </button>
      </form>

      {editing && (
        <TextDialog
          title="Edit task"
          draftKey={`task:${editing.id}`}
          label="Task"
          initial={editing.title}
          onClose={() => setEditing(null)}
          onSave={async (value) => {
            const id = editing.id;
            patch(id, { title: value });
            await patchTask(id, { title: value }).catch((er) => {
              fail(er);
              throw er;
            });
          }}
        />
      )}
      {dialog}
    </Card>
  );
}
