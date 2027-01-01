"use client";

import { DraftNote } from "@/components/ui/DraftNote";
import { useDraft } from "@/lib/drafts";
import { useEffect, useState, type FormEvent } from "react";
import { Card } from "@/components/ui/Card";
import { ErrorNote, Modal, useConfirm } from "@/components/ui/Modal";
import { PageBuddy } from "@/components/ui/PageBuddy";
import { fmtDay, todayYMD } from "@/lib/dates";
import { addActivity, deleteActivity } from "@/lib/willow/actions";
import { hm, weekStart } from "@/lib/willow/logic";
import { cachedFetch, peekCache } from "@/lib/swrCache";
import { BUCKET_CATS, REMINDERS, loadBucket, loadOffline, type BucketRow, type OfflineRow } from "@/lib/willow/metime";
import { addBucketItem, deleteBucketItem, setBucketDone } from "@/lib/willow/metime-actions";

const START_KEY = "willow.offlineStart";
const KINDS: [string, string][] = [
  ["outdoors", "Outdoors and exploring"],
  ["social", "Socializing"],
  ["personal", "Personal time"],
  ["rest", "Rest"],
  ["reading", "Reading or watching"],
  ["workout", "Workout"],
];
const QUICK_KINDS: [string, string][] = [
  ["outdoors", "Outdoors"],
  ["social", "Socializing"],
  ["personal", "Personal"],
  ["rest", "Rest"],
];

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

/* The running timer is kept per browser, so it survives a reload. Storage can be blocked, so every access is guarded. */
function readStart(): number | null {
  try {
    const n = Number(window.localStorage.getItem(START_KEY));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}
function writeStart(v: number | null) {
  try {
    if (v === null) window.localStorage.removeItem(START_KEY);
    else window.localStorage.setItem(START_KEY, String(v));
  } catch {
    /* the timer still works for this visit */
  }
}
const clock = (secs: number) =>
  [Math.floor(secs / 3600), Math.floor((secs % 3600) / 60), secs % 60].map((n) => String(n).padStart(2, "0")).join(":");

/** Me Time: a gentle prompt, an optional offline timer and quick log, this week, and the 100-things bucket list. */
export function MeTimeView() {
  const [today, setToday] = useState<string | null>(null);
  const [offline, setOffline] = useState<OfflineRow[] | null>(() => (typeof window === "undefined" ? null : peekCache<OfflineRow[]>("metime:offline")));
  const [bucket, setBucket] = useState<BucketRow[] | null>(() => (typeof window === "undefined" ? null : peekCache<BucketRow[]>("metime:bucket")));
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [start, setStart] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [saving, setSaving] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [quick, setQuick] = useState({ title: "", category: "outdoors", minutes: "" });
  const { ask, dialog } = useConfirm();

  // The clock and the saved timer are read after mount, never while the page is prerendered.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the clock and the timer after mount
    setToday(todayYMD());
    setStart(readStart());
  }, []);

  useEffect(() => {
    let live = true;
    Promise.all([cachedFetch("metime:offline", loadOffline), cachedFetch("metime:bucket", loadBucket)])
      .then(([o, b]) => {
        if (live) {
          setOffline(o);
          setBucket(b);
          setErr(null);
        }
      })
      .catch((e) => {
        if (live) setErr(errorText(e));
      });
    return () => {
      live = false;
    };
  }, [tick]);

  useEffect(() => {
    if (start === null) return;
    const h = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(h);
  }, [start]);

  const reload = () => setTick((t) => t + 1);
  const fail = (e: unknown) => {
    setErr(errorText(e));
    reload();
  };

  const startTimer = () => {
    const s = Date.now();
    writeStart(s);
    setStart(s);
    setNow(s);
  };
  const stopTimer = () => {
    if (start === null) return;
    const mins = Math.max(1, Math.round((Date.now() - start) / 60000));
    writeStart(null);
    setStart(null);
    setSaving(mins);
  };
  const saveTimer = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const title = String(fd.get("title") ?? "").trim();
    if (!title || !today) return;
    setSaving(null);
    addActivity(today, { title, category: String(fd.get("category") ?? "outdoors"), minutes: Number(fd.get("minutes")) || 0, offline: true })
      .then(reload)
      .catch(fail);
  };

  const quickSave = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const title = quick.title.trim();
    if (!title || !today) return;
    addActivity(today, { title, category: quick.category, minutes: Number(quick.minutes) || 0, offline: true })
      .then(() => {
        setQuick({ title: "", category: quick.category, minutes: "" });
        reload();
      })
      .catch(fail);
  };

  const removeOffline = async (a: OfflineRow) => {
    if (!(await ask("Delete this offline entry?"))) return;
    setOffline((list) => list?.filter((x) => x.id !== a.id) ?? null);
    deleteActivity(a.id).catch(fail);
  };

  const toggleBucket = (b: BucketRow) => {
    const done = !b.done;
    const doneDay = done && today ? today : null;
    setBucket((list) => list?.map((x) => (x.id === b.id ? { ...x, done, done_day: doneDay } : x)) ?? null);
    setBucketDone(b.id, done, doneDay).catch(fail);
  };

  const removeBucket = async (b: BucketRow) => {
    if (!(await ask("Remove this from your bucket list?", "Remove"))) return;
    setBucket((list) => list?.filter((x) => x.id !== b.id) ?? null);
    deleteBucketItem(b.id).catch(fail);
  };

  const addBucket = async (v: BucketInput) => {
    try {
      const row = await addBucketItem({ title: v.title.trim(), category: v.category, note: v.note.trim() });
      setBucket((list) => [...(list ?? []), row]);
      setAdding(false);
      return true;
    } catch (e) {
      fail(e);
      setAdding(false);
      return false;
    }
  };

  const reminder = today ? REMINDERS[(parseInt(today.slice(-2), 10) + 1) % REMINDERS.length] : "";
  const weekFrom = today ? weekStart(today) : "";
  const weekOffline = (offline ?? []).filter((a) => weekFrom && a.day >= weekFrom);
  const weekMins = weekOffline.reduce((s, a) => s + a.minutes, 0);
  const social = (offline ?? []).filter((a) => a.category === "social").length;
  const bucketDone = (bucket ?? []).filter((b) => b.done).length;
  // Until the first tick (now is still 0 after a reload), the clock reads zero rather than a huge number.
  const secs = start === null ? 0 : Math.max(0, Math.floor(((now || start) - start) / 1000));

  return (
    <div className="grid metime-page">
      <div className="card page-hero-card tone-blush-butter">
        <div className="page-hero-left">
          <PageBuddy kind="metime" />
          <div>
            <h1>Me Time</h1>
            {reminder && <div className="small muted">{reminder}</div>}
          </div>
        </div>
        <div className="day-stats">
          <span className="day-chip tone-blush">Offline: {hm(weekMins)}</span>
          <span className="day-chip tone-mint">Entries: {weekOffline.length}</span>
          <span className="day-chip tone-sky">Social: {social}</span>
          <span className="day-chip tone-butter">Bucket: {bucketDone}/{(bucket ?? []).length}</span>
        </div>
      </div>
      <ErrorNote error={err} />

      <div className="cal-day-bento">
        <Card title="Offline timer" right={<span className="count-pill tone-blush">Journal</span>} className="cal-span-5 cal-tint-blush">
          <div className="row-inline" style={{ justifyContent: "space-between", gap: 10, margin: "4px 0 10px" }}>
            <p className="display num" style={{ fontSize: 30, margin: 0, lineHeight: 1 }}>
              {clock(secs)}
            </p>
            {start === null ? (
              <button type="button" className="wbtn primary small" disabled={!today} onClick={startTimer}>
                Start timer
              </button>
            ) : (
              <button type="button" className="wbtn primary small" onClick={stopTimer}>
                Stop &amp; save
              </button>
            )}
          </div>
          <form className="row-inline" style={{ gap: 6 }} onSubmit={quickSave}>
            <input
              className="winput"
              style={{ minHeight: 34, padding: "5px 10px", fontSize: 13 }}
              value={quick.title}
              maxLength={120}
              placeholder="Quick log: e.g. Walk by the river"
              aria-label="Quick offline log"
              onChange={(e) => setQuick({ ...quick, title: e.target.value })}
            />
            <select
              className="winput"
              value={quick.category}
              aria-label="Kind"
              style={{ flex: "0 1 120px", minHeight: 34, padding: "5px 8px", fontSize: 12.5 }}
              onChange={(e) => setQuick({ ...quick, category: e.target.value })}
            >
              {QUICK_KINDS.map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <input
              className="winput"
              type="number"
              min={0}
              value={quick.minutes}
              placeholder="Min"
              aria-label="Minutes"
              style={{ flex: "0 1 68px", minHeight: 34, padding: "5px 8px", fontSize: 12.5 }}
              onChange={(e) => setQuick({ ...quick, minutes: e.target.value })}
            />
            <button className="wbtn sky small" style={{ minHeight: 34 }} type="submit" disabled={!today}>
              Save
            </button>
          </form>
        </Card>

        <Card title="Recent offline" right={<span className="count-pill tone-mint">This week</span>} className="cal-span-7 cal-tint-mint">
          <ul className="list">
            {(offline ?? []).slice(0, 6).map((a) => (
              <li key={a.id} className="item" style={{ padding: "5px 2px", fontSize: 13 }}>
                <span className="grow">
                  {a.title} <span className="small muted">{fmtDay(a.day)}{a.minutes ? ` · ${hm(a.minutes)}` : ""}</span>
                </span>
                <button type="button" className="wbtn danger small" style={{ minHeight: 26, padding: "2px 8px", fontSize: 12 }} onClick={() => void removeOffline(a)}>
                  Delete
                </button>
              </li>
            ))}
            {offline !== null && offline.length === 0 && <li className="empty">No offline entries yet.</li>}
          </ul>
        </Card>
      </div>

      <Card
        title="100 things to experience"
        className="cal-tint-butter"
        right={
          <button type="button" className="wbtn small soft" style={{ minHeight: 28, padding: "3px 10px", fontSize: 12 }} onClick={() => setAdding(true)}>
            + Add
          </button>
        }
      >
        <ul className="list grid two" style={{ gap: "4px 16px" }}>
          {(bucket ?? []).map((b) => (
            <li key={b.id} className={`item ${b.done ? "done" : ""}`} style={{ padding: "5px 2px", fontSize: 13 }}>
              <button
                type="button"
                className="check"
                role="checkbox"
                aria-checked={b.done}
                aria-label={b.title}
                onClick={() => toggleBucket(b)}
              >
                {b.done ? "✓" : ""}
              </button>
              <span className="grow">
                {b.title}
                <span className="small muted">
                  {" "}
                  · {b.category}
                  {b.done_day ? ` · done ${fmtDay(b.done_day)}` : ""}
                  {b.note ? ` · ${b.note}` : ""}
                </span>
              </span>
              <button type="button" className="wbtn danger small" style={{ minHeight: 24, padding: "2px 7px", fontSize: 11.5 }} onClick={() => void removeBucket(b)}>
                Delete
              </button>
            </li>
          ))}
          {bucket !== null && bucket.length === 0 && <li className="empty">Add experiences you want to try.</li>}
        </ul>
      </Card>

      {saving !== null && (
        <Modal title="Save this offline time" eyebrow="Offline timer" onClose={() => setSaving(null)}>
          <p className="small muted">That was about {hm(saving)}. Name it and it goes in your offline journal.</p>
          <form className="grid" onSubmit={saveTimer}>
            <label>
              What were you doing?
              <input className="winput" name="title" required maxLength={120} />
            </label>
            <label>
              Kind
              <select className="winput" name="category" defaultValue="outdoors">
                {KINDS.map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Minutes
              <input className="winput" name="minutes" type="number" min={0} defaultValue={saving} />
            </label>
            <div className="actions">
              <button type="submit" className="wbtn primary small">
                Save
              </button>
            </div>
          </form>
        </Modal>
      )}

      {adding && (
        <Modal title="Add to my 100 things" eyebrow="Bucket list" onClose={() => setAdding(false)}>
          <BucketForm onAdd={addBucket} />
        </Modal>
      )}
      {dialog}
    </div>
  );
}

type BucketInput = { title: string; category: string; note: string };

/** The "100 things" form. What is typed stays until it has been added. */
function BucketForm({ onAdd }: { onAdd: (v: BucketInput) => Promise<boolean> }) {
  const draft = useDraft("bucket:new", { title: "", category: "Experiences", note: "" });
  const { title, category, note } = draft.value;
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    if (await onAdd(draft.value)) draft.clear();
    else setBusy(false);
  }

  return (
    <form className="grid" onSubmit={submit}>
      <DraftNote show={draft.restored} onDiscard={draft.reset} />
      <label>
        Experience or place
        <input className="winput" required maxLength={140} value={title} onChange={(e) => draft.set("title", e.target.value)} />
      </label>
      <label>
        Category
        <select className="winput" value={category} onChange={(e) => draft.set("category", e.target.value)}>
          {BUCKET_CATS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <label>
        Why it matters
        <textarea className="winput" rows={2} maxLength={300} value={note} onChange={(e) => draft.set("note", e.target.value)} />
      </label>
      <div className="actions">
        <button type="submit" className="wbtn primary small" disabled={busy}>
          {busy ? "Adding…" : "Add"}
        </button>
      </div>
    </form>
  );
}
