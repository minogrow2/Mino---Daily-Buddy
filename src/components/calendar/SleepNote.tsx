"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ErrorNote, Modal, useConfirm } from "@/components/ui/Modal";
import { fmtDay } from "@/lib/dates";
import { deleteSleep, fmtSleep, loadSleepDay, saveSleep, type SleepEntry } from "@/lib/willow/sleep";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

const whole = (s: string, what: string) => {
  const n = s.trim() === "" ? 0 : Number(s);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${what} must be a whole number.`);
  return n;
};

/** Live sleep logger for a single day on Calendar, connected directly to sleep_entries (shared with Self Care & Analytics). */
export function SleepNote({ day, today, onChanged }: { day: string; today: string; onChanged?: () => void }) {
  const [loaded, setLoaded] = useState<{ day: string; rec: SleepEntry | null } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState(false);
  const { ask, dialog } = useConfirm();

  useEffect(() => {
    let live = true;
    loadSleepDay(day)
      .then((rec) => {
        if (live) {
          setLoaded({ day, rec });
          setErr(null);
        }
      })
      .catch((e) => {
        if (live) setErr(errorText(e));
      });
    return () => {
      live = false;
    };
  }, [day, tick]);

  const current = loaded && loaded.day === day ? loaded.rec : undefined;
  const future = day > today;

  async function remove() {
    if (!current) return;
    if (!(await ask("Delete this sleep entry?", "Delete"))) return;
    setLoaded({ day, rec: null });
    try {
      await deleteSleep(day);
      onChanged?.();
    } catch (e) {
      setErr(errorText(e));
      setTick((t) => t + 1);
    }
  }

  return (
    <>
      <ErrorNote error={err} />
      {current === undefined ? (
        <p className="small muted">Opening…</p>
      ) : current ? (
        <div className="sleep-day-readout">
          <div className="row-inline" style={{ gap: 8 }}>
            <strong className="num" style={{ fontSize: 18 }}>
              {fmtSleep(current.minutes)}
            </strong>
          </div>
          {current.note && <p className="small muted" style={{ marginTop: 3 }}>{current.note}</p>}
        </div>
      ) : (
        <p className="small muted">No sleep logged.</p>
      )}
      <div className="row-inline" style={{ marginTop: 8, gap: 6 }}>
        <button
          type="button"
          className="wbtn soft small"
          style={{ minHeight: 28, padding: "3px 10px", fontSize: 12 }}
          disabled={future}
          onClick={() => setOpen(true)}
        >
          {current ? "Edit sleep" : "+ Log sleep"}
        </button>
        {current && (
          <button
            type="button"
            className="wbtn danger small"
            style={{ minHeight: 28, padding: "3px 10px", fontSize: 12 }}
            onClick={() => void remove()}
          >
            Delete
          </button>
        )}
      </div>
      {open && (
        <SleepDayDialog
          day={day}
          initial={current ?? null}
          onSaved={() => {
            setOpen(false);
            setTick((t) => t + 1);
            onChanged?.();
          }}
          onClose={() => setOpen(false)}
        />
      )}
      {dialog}
    </>
  );
}

function SleepDayDialog({
  day,
  initial,
  onSaved,
  onClose,
}: {
  day: string;
  initial: SleepEntry | null;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [hours, setHours] = useState(initial ? String(Math.floor(initial.minutes / 60)) : "7");
  const [minutes, setMinutes] = useState(initial ? String(initial.minutes % 60) : "0");
  const [note, setNote] = useState(initial?.note ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      const h = whole(hours, "Hours");
      const m = whole(minutes, "Minutes");
      if (m > 59) throw new Error("Minutes must be between 0 and 59.");
      const total = h * 60 + m;
      if (total > 1440) throw new Error("Sleep can be at most 24 hours.");
      setBusy(true);
      await saveSleep(day, total, note.trim());
      onSaved();
    } catch (er) {
      setErr(errorText(er));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={initial ? "Edit sleep" : "Log sleep"} eyebrow={fmtDay(day, { weekday: "long", month: "long", day: "numeric" })} onClose={onClose}>
      <form onSubmit={save} className="dlg" style={{ padding: 0 }}>
        <div className="row">
          <label>
            Hours
            <input className="winput" type="number" min={0} max={24} value={hours} onChange={(e) => setHours(e.target.value)} autoFocus />
          </label>
          <label>
            Minutes
            <input className="winput" type="number" min={0} max={59} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
          </label>
        </div>
        <label>
          Note <span className="small muted">optional</span>
          <input className="winput" value={note} maxLength={500} placeholder="How did you sleep?" onChange={(e) => setNote(e.target.value)} />
        </label>
        <ErrorNote error={err} />
        <div className="actions">
          <button className="wbtn primary small" disabled={busy}>
            {busy ? "Saving…" : "Save sleep"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
