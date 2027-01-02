"use client";

import { useState } from "react";
import { MoodExplain } from "@/components/mood/MoodExplain";
import { Card } from "@/components/ui/Card";
import { ErrorNote, useConfirm } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { usePhotoUrls } from "@/lib/usePhotoUrls";
import { CATS, ME_TIME, MOODS, MOOD_NOTES } from "@/lib/willow/constants";
import { addMoodPhoto, removeMoodPhoto, setMeTime, setMood } from "@/lib/willow/actions";
import type { DayMood, MoodPhoto } from "@/lib/willow/types";
import type { HomeCtx } from "./context";

const MAX_PHOTOS_PER_PICK = 6;

/** Upserts one day in a list of day rows, the same way the database does. */
const withDay = (list: DayMood[], day: string, patch: Partial<DayMood>): DayMood[] => {
  if (!list.some((m) => m.day === day)) return [...list, { day, mood: null, note: "", html: "", ...patch }];
  return list.map((m) => (m.day === day ? { ...m, ...patch } : m));
};

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

/** How are you feeling today: compact mood pills, Me Time 3D toggles, and 1-click expandable note & photos. */
export function MoodCard({ ctx, className = "" }: { ctx: HomeCtx; className?: string }) {
  const { data, edit, reload } = ctx;
  const today = data.today;
  const row = data.moods.find((m) => m.day === today) ?? null;
  const mood = row?.mood ?? null;
  const photos: MoodPhoto[] = data.moodPhotos.filter((p) => p.day === today).sort((a, b) => a.position - b.position);
  const urls = usePhotoUrls(photos.map((p) => p.media_id));
  const { ask, dialog } = useConfirm();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);

  const pick = (key: string) => {
    edit((d) => ({ ...d, moods: withDay(d.moods, today, { mood: key }) }));
    setMood(today, key).catch((e) => {
      setErr(errorText(e));
      reload();
    });
  };

  const addPhotos = async (files: File[]) => {
    const picked = files.slice(0, MAX_PHOTOS_PER_PICK);
    if (!picked.length) return;
    setBusy(true);
    setErr(null);
    let next = photos.length;
    for (const file of picked) {
      try {
        const mediaId = await addMoodPhoto(today, file, next);
        edit((d) => ({ ...d, moodPhotos: [...d.moodPhotos, { day: today, media_id: mediaId, position: next }] }));
        next += 1;
      } catch (e) {
        setErr(`A photo couldn’t be saved. ${errorText(e)}`);
      }
    }
    setBusy(false);
  };

  const removePhoto = async (mediaId: string) => {
    if (!(await ask("Remove this photo from this day? It is deleted from your account.", "Remove"))) return;
    edit((d) => ({ ...d, moodPhotos: d.moodPhotos.filter((p) => p.media_id !== mediaId) }));
    removeMoodPhoto(today, mediaId).catch((e) => {
      setErr(errorText(e));
      reload();
    });
  };

  const ticked = (key: string) => data.activities.some((a) => a.day === today && a.me_key === key);
  const tickedCount = ME_TIME.filter((m) => ticked(m.key)).length;

  const toggleMe = (key: string) => {
    const item = ME_TIME.find((m) => m.key === key);
    if (!item) return;
    const on = ticked(key);
    edit((d) => ({
      ...d,
      activities: on
        ? d.activities.filter((a) => !(a.day === today && a.me_key === key))
        : [
            ...d.activities,
            {
              id: `pending-${key}`, day: today, category: item.category, goal_id: null, title: item.label, minutes: 0,
              offline: !!CATS[item.category]?.offline, note: "", checklist: false, me_key: key,
            },
          ],
    }));
    setMeTime(today, key, !on).catch((e) => {
      setErr(errorText(e));
      reload();
    });
  };

  const note = mood ? MOOD_NOTES[mood] : undefined;
  const hasNote = !!(row?.html && row.html.replace(/<[^>]*>/g, "").trim());
  const hasExtra = hasNote || photos.length > 0;
  const moodTones = ["butter", "mint", "lavender", "blush", "sky", "sky", "blush", "lavender", "butter"] as const;
  const meTones = ["sky", "lavender", "mint", "blush", "butter", "mint"] as const;

  return (
    <Card
      id="mood-card"
      className={className}
      title="How are you feeling today?"
      right={
        <button
          type="button"
          className="wbtn soft small"
          aria-expanded={noteOpen}
          onClick={() => setNoteOpen((v) => !v)}
          style={{ minHeight: 28, padding: "3px 10px", fontSize: 12 }}
        >
          {hasExtra && !noteOpen && <span className="note-dot" aria-hidden="true" />}
          {noteOpen ? "Hide note" : photos.length > 0 ? `Note (${photos.length} photo${photos.length === 1 ? "" : "s"})` : hasNote ? "Edit note" : "+ Note / photo"}
        </button>
      }
    >
      <ErrorNote error={err} />
      <div className="mood-pills" role="group" aria-label="Choose a mood">
        {MOODS.map((m, idx) => (
          <button
            key={m.key}
            type="button"
            className={`mood-pill tone-${moodTones[idx % moodTones.length]}`}
            aria-pressed={mood === m.key}
            onClick={() => pick(m.key)}
          >
            <span className="mood-pill-ico" aria-hidden="true">
              <Icon body={m.icon} className="mi" />
            </span>
            <span>{m.label}</span>
          </button>
        ))}
      </div>
      {note && (
        <p className="small muted" style={{ marginTop: 8 }}>
          {note}
        </p>
      )}

      <div className="me-time">
        <div className="row-inline" style={{ justifyContent: "space-between" }}>
          <p className="eyebrow">Me Time</p>
          <span className="count-pill">
            {tickedCount} / {ME_TIME.length}
          </span>
        </div>
        <div className="me-toggle-grid" role="group" aria-label="Me time for today">
          {ME_TIME.map((m, idx) => {
            const on = ticked(m.key);
            const tone = meTones[idx % meTones.length];
            return (
              <button
                key={m.key}
                type="button"
                aria-pressed={on}
                className={`me-toggle-card tone-${tone}${on ? " on" : ""}`}
                onClick={() => toggleMe(m.key)}
              >
                <span className="me-ico" aria-hidden="true">
                  <Icon body={m.icon} className="mi" />
                </span>
                <span className="me-toggle-label">{m.label}</span>
                <span className="me-mini-sw" aria-hidden="true">
                  <span>{on ? "ON" : "OFF"}</span>
                  <span className="me-mini-knob" />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {noteOpen && (
        <div className="mood-drawer">
          <MoodExplain
            day={today}
            html={row?.html ?? ""}
            onSaved={(h) => edit((d) => ({ ...d, moods: d.moods.map((m) => (m.day === today ? { ...m, html: h } : m)) }))}
          />
          <div className="row-inline" style={{ marginTop: 10 }}>
            <label className="wbtn soft small photo-add">
              + Add photo
              <input
                className="sr-only"
                type="file"
                accept="image/*"
                multiple
                disabled={busy}
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  void addPhotos(files);
                }}
              />
            </label>
          </div>
          {photos.length > 0 && (
            <div className="photo-grid">
              {photos.map((p) => (
                <figure key={p.media_id} className="photo">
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
          )}
        </div>
      )}
      {dialog}
    </Card>
  );
}
