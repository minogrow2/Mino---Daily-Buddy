"use client";

import { useEffect, useState } from "react";
import { EntryDialog } from "@/components/journal/EntryDialog";
import { ScreenTimeNote } from "@/components/screen/ScreenTimeNote";
import { MiniEditor } from "@/components/notes/MiniEditor";
import { DraftNote } from "@/components/ui/DraftNote";
import { useDraft } from "@/lib/drafts";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { ErrorNote, useConfirm } from "@/components/ui/Modal";
import { fmtDay } from "@/lib/dates";
import { typeLabel } from "@/lib/journal";
import { usePhotoUrls } from "@/lib/usePhotoUrls";
import {
  addMoodPhoto,
  deleteActivity,
  patchTask,
  removeMoodPhoto,
  saveMoodHtml,
  setHabitCheck,
  setMeTime,
  setMood,
} from "@/lib/willow/actions";
import { CATS, ME_TIME, MOODS, MOOD_NOTES } from "@/lib/willow/constants";
import { loadDay, loadDayPhotos } from "@/lib/willow/data";
import { goalName, hm } from "@/lib/willow/logic";
import type { JournalEntry, MoodPhoto } from "@/lib/willow/types";
import { ActivityDialog } from "./ActivityDialog";

type Day = Awaited<ReturnType<typeof loadDay>>;
type DayActivity = Day["activities"][number];
type OpenDialog = { kind: "activity"; row: DayActivity | null } | { kind: "journal"; entry: JournalEntry | null } | null;

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const MOOD_TONES = ["butter", "mint", "lavender", "blush", "sky", "sky", "blush", "lavender", "butter"] as const;
const ME_TONES = ["sky", "lavender", "mint", "blush", "butter", "mint"] as const;

/** The day bento: mood, photos, checklist, me time, tasks, activities, journal, and screen time for one day. */
export function DayPanel({ day, today, onChanged }: { day: string; today: string; onChanged: () => void }) {
  const [data, setData] = useState<Day | null>(null);
  const [photos, setPhotos] = useState<MoodPhoto[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const { ask, dialog: confirm } = useConfirm();
  const urls = usePhotoUrls(photos.map((p) => p.media_id));

  useEffect(() => {
    let live = true;
    Promise.all([loadDay(day), loadDayPhotos(day)])
      .then(([d, p]) => {
        if (live) {
          setData(d);
          setPhotos(p);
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

  if (!data) {
    return (
      <Card id="day-panel">
        <ErrorNote error={err} />
        {!err && <p className="empty">Opening the day…</p>}
      </Card>
    );
  }

  const reload = () => setTick((t) => t + 1);
  const fail = (e: unknown) => {
    setErr(errorText(e));
    reload();
  };

  const checked = new Set(data.checkedIds);
  const core = data.habits.filter((h) => h.grp !== "glow");
  const manual = data.activities.filter((a) => !a.me_key);
  const ticked = (key: string) => data.activities.some((a) => a.me_key === key);
  const score = data.activities.length + checked.size + data.journal.length;
  const doneHabits = core.filter((h) => checked.has(h.id)).length;
  const learnMin = data.activities.filter((a) => CATS[a.category]?.learn).reduce((s, a) => s + a.minutes, 0);
  const goals = [...new Set(data.activities.map((a) => a.goal_id).filter((g): g is string => !!g))].map((g) => goalName(g)).filter(Boolean);
  const stats = [
    { tone: "blush", text: `${score} ${score === 1 ? "entry" : "entries"}` },
    { tone: "mint", text: `${doneHabits} / ${core.length} habits` },
    { tone: "sky", text: learnMin ? `${hm(learnMin)} learning` : "0m learning" },
    { tone: "lavender", text: goals.length ? goals.join(", ") : "No goal work" },
  ];

  const mood = data.mood?.mood ?? null;
  const moodNote = mood ? MOOD_NOTES[mood] : undefined;

  const pickMood = (key: string) => {
    setData((d) => d && { ...d, mood: { mood: key, html: d.mood?.html ?? "", note: d.mood?.note ?? "" } });
    setMood(day, key).catch(fail);
  };

  const saveBehind = async (html: string) => {
    await saveMoodHtml(day, html);
    setData((d) => d && { ...d, mood: { mood: d.mood?.mood ?? null, note: d.mood?.note ?? "", html } });
  };

  const toggleHabit = (id: string) => {
    const on = !checked.has(id);
    setData((d) => d && { ...d, checkedIds: on ? [...d.checkedIds, id] : d.checkedIds.filter((x) => x !== id) });
    setHabitCheck(day, id, on).then(onChanged).catch(fail);
  };

  const toggleMe = (key: string) => {
    const item = ME_TIME.find((m) => m.key === key);
    if (!item) return;
    const on = !ticked(key);
    setData(
      (d) =>
        d && {
          ...d,
          activities: on
            ? [
                ...d.activities,
                { id: `pending-${key}`, category: item.category, goal_id: null, title: item.label, minutes: 0, me_key: key, checklist: false },
              ]
            : d.activities.filter((a) => a.me_key !== key),
        },
    );
    setMeTime(day, key, on).then(onChanged).catch(fail);
  };

  const toggleTask = (id: string, done: boolean) => {
    setData((d) => d && { ...d, tasks: d.tasks.map((t) => (t.id === id ? { ...t, done: !done } : t)) });
    patchTask(id, { done: !done }).catch(fail);
  };

  const addPhotos = async (files: File[]) => {
    let next = photos.length;
    for (const file of files.slice(0, 6)) {
      try {
        const mediaId = await addMoodPhoto(day, file, next);
        setPhotos((p) => [...p, { day, media_id: mediaId, position: next }]);
        next += 1;
      } catch (e) {
        setErr(`A photo couldn’t be saved. ${errorText(e)}`);
      }
    }
  };

  const removePhoto = async (mediaId: string) => {
    if (!(await ask("Remove this photo from this day? It is deleted from your account.", "Remove"))) return;
    setPhotos((p) => p.filter((x) => x.media_id !== mediaId));
    removeMoodPhoto(day, mediaId).catch(fail);
  };

  const removeActivity = async (a: DayActivity) => {
    if (!(await ask("Delete this activity for good?"))) return;
    setData((d) => d && { ...d, activities: d.activities.filter((x) => x.id !== a.id) });
    deleteActivity(a.id).then(onChanged).catch(fail);
  };

  return (
    <section id="day-panel" className="cal-day-wrap" aria-label="Selected day details">
      <div className="card cal-day-banner">
        <div className="cal-day-banner-head">
          <div className="row-inline" style={{ gap: 10 }}>
            <span className={`hero-date-pill${day === today ? "" : " past"}`}>{day === today ? "Today" : "Day log"}</span>
            <h2>{fmtDay(day, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</h2>
          </div>
          <div className="day-stats">
            {stats.map((s) => (
              <span key={s.text} className={`day-chip tone-${s.tone}`}>
                {s.text}
              </span>
            ))}
          </div>
        </div>
        <ErrorNote error={err} />
      </div>

      <div className="cal-day-bento">
        <section className="card cal-span-7 cal-tint-blush">
          <div className="card-head">
            <h2 className="card-title-row">
              <span className="card-ico tone-blush" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M8.5 14a4 4 0 0 0 7 0" />
                  <path d="M9 9.5h.01M15 9.5h.01" />
                </svg>
              </span>
              Mood &amp; note
            </h2>
            {mood && <span className="count-pill tone-blush">{MOODS.find((m) => m.key === mood)?.label}</span>}
          </div>
          <div className="mood-pills" role="group" aria-label="Mood for this day">
            {MOODS.map((m, idx) => (
              <button
                key={m.key}
                type="button"
                className={`mood-pill tone-${MOOD_TONES[idx % MOOD_TONES.length]}`}
                aria-pressed={mood === m.key}
                onClick={() => pickMood(m.key)}
              >
                <span className="mood-pill-ico" aria-hidden="true">
                  <Icon body={m.icon} className="mi" />
                </span>
                <span>{m.label}</span>
              </button>
            ))}
          </div>
          {moodNote && (
            <p className="small muted" style={{ marginTop: 8 }}>
              {moodNote}
            </p>
          )}
          <div style={{ marginTop: 10 }}>
            <MoodBehind key={day} day={day} html={data.mood?.html ?? ""} onSave={saveBehind} />
          </div>
        </section>

        <section className="card cal-span-5 cal-tint-butter">
          <div className="card-head">
            <h2 className="card-title-row">
              <span className="card-ico tone-butter" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="6" width="18" height="14" rx="3" />
                  <circle cx="12" cy="13" r="3.2" />
                  <path d="M8.5 6 10 4h4l1.5 2" />
                </svg>
              </span>
              Photos
            </h2>
            <label className="wbtn soft small photo-add" style={{ minHeight: 30, padding: "4px 12px", fontSize: 12.5 }}>
              + Add photo
              <input
                className="sr-only"
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  void addPhotos(files);
                }}
              />
            </label>
          </div>
          {photos.length > 0 ? (
            <div className="photo-grid day-photos">
              {photos.map((p) => (
                <figure key={p.media_id} className="photo">
                  <span className="photo-tape" aria-hidden="true" />
                  {urls[p.media_id] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={urls[p.media_id]} alt="Photo from this day" loading="lazy" />
                  )}
                  <figcaption>
                    <button type="button" className="wbtn ghost small" onClick={() => removePhoto(p.media_id)}>
                      Remove
                    </button>
                  </figcaption>
                </figure>
              ))}
            </div>
          ) : (
            <p className="empty" style={{ padding: "22px 12px" }}>
              No photos for this day.
            </p>
          )}
        </section>

        <section className="card cal-span-4 cal-tint-mint">
          <div className="card-head">
            <h2 className="card-title-row">
              <span className="card-ico tone-mint" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 20v-7" />
                  <path d="M12 13c0-3.2 2.2-5.2 5.5-5.2 0 3.2-2.2 5.2-5.5 5.2Z" />
                  <path d="M12 15.5c0-3-2-4.8-5.2-4.8 0 3 2 4.8 5.2 4.8Z" />
                </svg>
              </span>
              Daily habits
            </h2>
            <span className="count-pill tone-mint">
              {doneHabits} / {core.length}
            </span>
          </div>
          {core.length > 0 ? (
            <ul className="habit-list" style={{ marginBottom: 0 }}>
              {core.map((h, idx) => {
                const on = checked.has(h.id);
                const tone = MOOD_TONES[idx % MOOD_TONES.length];
                return (
                  <li key={h.id} className={`habit-row${on ? " done" : ""}`}>
                    <span className={`habit-dot tone-${tone}`} aria-hidden="true" />
                    <span className="habit-title">{h.title}</span>
                    <button
                      className="wtoggle"
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-label={h.title}
                      onClick={() => toggleHabit(h.id)}
                    />
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="small muted">No habits yet.</p>
          )}
        </section>

        <section className="card cal-span-4 cal-tint-lavender">
          <div className="card-head">
            <h2 className="card-title-row">
              <span className="card-ico tone-lavender" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
                </svg>
              </span>
              Me time
            </h2>
            <span className="count-pill">
              {ME_TIME.filter((m) => ticked(m.key)).length} / {ME_TIME.length}
            </span>
          </div>
          <div className="me-toggle-grid cal-me-grid" role="group" aria-label="Me time for this day">
            {ME_TIME.map((m, idx) => {
              const on = ticked(m.key);
              const tone = ME_TONES[idx % ME_TONES.length];
              return (
                <button
                  key={m.key}
                  type="button"
                  className={`me-toggle-card tone-${tone}${on ? " on" : ""}`}
                  aria-pressed={on}
                  onClick={() => toggleMe(m.key)}
                >
                  <span className="me-ico" aria-hidden="true">
                    <Icon body={m.icon} className="mi" />
                  </span>
                  <span className="me-label">{m.label}</span>
                  <span className="me-mini-sw" aria-hidden="true">
                    {on ? "ON" : "OFF"}
                    <i className="me-mini-knob" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="card cal-span-4 cal-tint-sky">
          <div className="card-head">
            <h2 className="card-title-row">
              <span className="card-ico tone-sky" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 11l3 3L20 6" />
                  <path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9" />
                </svg>
              </span>
              Tasks
            </h2>
            <span className="count-pill tone-sky">
              {data.tasks.filter((t) => t.done).length} / {data.tasks.length}
            </span>
          </div>
          {data.tasks.length > 0 ? (
            <ul className="day-list">
              {data.tasks.map((t) => (
                <li key={t.id} className={`day-row${t.done ? " done" : ""}`}>
                  <button className="check" type="button" role="checkbox" aria-checked={t.done} aria-label={t.title} onClick={() => toggleTask(t.id, t.done)}>
                    {t.done ? "✓" : ""}
                  </button>
                  <span className="grow">{t.title}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="small muted">No tasks on this day.</p>
          )}
        </section>

        <section className="card cal-span-4 cal-tint-butter">
          <div className="card-head">
            <h2 className="card-title-row">
              <span className="card-ico tone-butter" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2Z" />
                </svg>
              </span>
              Activities
            </h2>
            <button type="button" className="wbtn soft small" style={{ minHeight: 28, padding: "3px 10px", fontSize: 12 }} onClick={() => setDialog({ kind: "activity", row: null })}>
              + Log
            </button>
          </div>
          {manual.length > 0 ? (
            <ul className="day-list">
              {manual.map((a) => (
                <li key={a.id} className="day-row">
                  <span className="grow">
                    {a.title}
                    <span className="small muted">
                      {" "}
                      · {CATS[a.category]?.label ?? a.category}
                      {a.minutes ? ` · ${hm(a.minutes)}` : ""}
                    </span>
                  </span>
                  <button type="button" className="wbtn ghost small" onClick={() => setDialog({ kind: "activity", row: a })}>
                    Edit
                  </button>
                  <button type="button" className="wbtn danger small" onClick={() => removeActivity(a)}>
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="small muted">No activities logged.</p>
          )}
        </section>

        <section className="card cal-span-4 cal-tint-blush">
          <div className="card-head">
            <h2 className="card-title-row">
              <span className="card-ico tone-blush" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20z" />
                </svg>
              </span>
              Journal
            </h2>
            <button type="button" className="wbtn sky small" style={{ minHeight: 28, padding: "3px 10px", fontSize: 12 }} onClick={() => setDialog({ kind: "journal", entry: null })}>
              + Entry
            </button>
          </div>
          {data.journal.length > 0 ? (
            <ul className="day-list">
              {data.journal.map((j) => (
                <li key={j.id} className="day-row">
                  <span className="grow">
                    {j.title || "Entry"}
                    <span className="small muted"> · {typeLabel(j.type)}</span>
                  </span>
                  <button type="button" className="wbtn ghost small" onClick={() => setDialog({ kind: "journal", entry: { ...j, day } })}>
                    Edit
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="small muted">No journal entry.</p>
          )}
        </section>

        <section className="card cal-span-4 cal-tint-lavender">
          <div className="card-head">
            <h2 className="card-title-row">
              <span className="card-ico tone-lavender" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
                  <path d="M11 18.5h2" />
                </svg>
              </span>
              Screen time
            </h2>
          </div>
          <ScreenTimeNote day={day} />
        </section>
      </div>

      {dialog?.kind === "activity" && (
        <ActivityDialog
          day={day}
          row={dialog.row}
          onSaved={() => {
            reload();
            onChanged();
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "journal" && (
        <EntryDialog
          entry={dialog.entry}
          defaultDay={day}
          onSaved={() => {
            reload();
            onChanged();
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {confirm}
    </section>
  );
}

/** The explanation under a mood. It is saved with the Save button, and only offered once something has changed. */
function MoodBehind({ day, html, onSave }: { day: string; html: string; onSave: (html: string) => Promise<void> }) {
  const draft = useDraft(`day-note:${day}`, { html });
  const value = draft.value.html;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  return (
    <>
      <DraftNote show={draft.restored} onDiscard={draft.reset} />
      <MiniEditor key={draft.round} html={value} label="What is behind this mood?" placeholder="What is behind it?" onChange={(v) => draft.set("html", v)} />
      {value !== html && (
        <div className="row-inline" style={{ justifyContent: "flex-end", marginTop: 8 }}>
          <button
            type="button"
            className="wbtn primary small"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setErr(null);
              try {
                await onSave(value);
                draft.clear();
              } catch (e) {
                setErr(errorText(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Saving…" : "Save note"}
          </button>
        </div>
      )}
      <ErrorNote error={err} />
    </>
  );
}
