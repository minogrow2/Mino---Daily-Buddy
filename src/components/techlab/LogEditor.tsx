"use client";

import { DraftNote } from "@/components/ui/DraftNote";
import { useDraft } from "@/lib/drafts";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { MiniEditor } from "@/components/notes/MiniEditor";
import { ErrorNote, Modal, useConfirm } from "@/components/ui/Modal";
import { plainOf } from "@/lib/notes";
import { uploadImage } from "@/lib/media";
import { usePhotoUrls } from "@/lib/usePhotoUrls";
import type { TechLog } from "@/lib/willow/techlab";
import { removePhotos, saveProjectLog } from "@/lib/willow/techlab-actions";

const MAX_PER_PICK = 6;
const PLACEHOLDER = "What did you try? What broke? What finally worked? Bold, lists and quotes are all fine.";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Writes or edits one log entry: date, rich text and screenshots. Closing keeps everything as unsaved
 * writing; discarding it also removes the screenshots added to it.
 */
export function LogEditor({
  projectId,
  projectTitle,
  log,
  day: startDay,
  onSaved,
  onClose,
}: {
  projectId: string;
  projectTitle: string;
  log: TechLog | null;
  day: string;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [logId] = useState(() => log?.id ?? crypto.randomUUID());
  const [start] = useState(() => (log ? log.html || (log.text ? `<p>${escapeHtml(log.text)}</p>` : "") : ""));
  const draft = useDraft(`techlog:${projectId}:${log?.id ?? "new"}`, {
    day: startDay,
    html: start,
    photos: log?.photos ?? [],
    fresh: [] as string[],
  });
  const { day, html, photos, fresh } = draft.value;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { ask, dialog: confirm } = useConfirm();
  const urls = usePhotoUrls(photos);
  const originals = log?.photos ?? [];
  const latestPhotos = useRef({ photos, fresh });
  useEffect(() => {
    latestPhotos.current = { photos, fresh };
  });

  async function addPhotos(picked: File[]) {
    const files = picked.slice(0, MAX_PER_PICK);
    if (!files.length) return;
    setBusy(true);
    setErr(null);
    const ids: string[] = [];
    let reason = "";
    for (const f of files) {
      try {
        ids.push(await uploadImage(f));
      } catch (e) {
        reason = errorText(e);
      }
    }
    setBusy(false);
    if (ids.length) {
      draft.set("photos", [...latestPhotos.current.photos, ...ids]);
      draft.set("fresh", [...latestPhotos.current.fresh, ...ids]);
    }
    if (ids.length < files.length) setErr(reason || "A screenshot couldn’t be read here. Try a JPEG or PNG.");
  }

  async function removePhoto(id: string) {
    if (!(await ask("Remove this screenshot from the log?", "Remove"))) return;
    draft.set("photos", photos.filter((x) => x !== id));
    if (fresh.includes(id)) {
      draft.set("fresh", fresh.filter((x) => x !== id));
      void removePhotos([id]);
    }
  }

  function discard() {
    if (fresh.length) void removePhotos(fresh);
    draft.reset();
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!day) {
      setErr("Pick a date.");
      return;
    }
    const text = plainOf(html);
    if (!text && !photos.length) {
      setErr("Write something or add a screenshot first.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await saveProjectLog({
        id: logId,
        projectId,
        day,
        html,
        text,
        photoIds: photos,
        removedPhotoIds: originals.filter((x) => !photos.includes(x)),
      });
      draft.clear();
      onSaved();
    } catch (er) {
      setErr(errorText(er));
      setBusy(false);
    }
  }

  return (
    <>
      <Modal title={log ? "Edit log entry" : "New log entry"} eyebrow={projectTitle} onClose={onClose} wide>
        <form onSubmit={save} className="log-editor" style={{ display: "grid", gap: 10 }}>
          <DraftNote show={draft.restored} onDiscard={discard} />
          <label className="log-date-label">
            Date
            <input className="winput" type="date" value={day} onChange={(e) => draft.set("day", e.target.value)} />
          </label>
          <MiniEditor key={draft.round} html={html} label="Log entry" placeholder={PLACEHOLDER} onChange={(v) => draft.set("html", v)} />
          <div className="row-inline" style={{ justifyContent: "space-between" }}>
            <label className="wbtn soft small photo-add">
              + Add screenshot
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
            <span className="small muted">Screenshots are saved to your account.</span>
          </div>
          {photos.length ? (
            <div className="log-photos">
              {photos.map((id) => (
                <figure key={id} className="photo">
                  {urls[id] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={urls[id]} alt="Screenshot in this log" loading="lazy" />
                  )}
                  <figcaption>
                    <button type="button" className="wbtn ghost small" onClick={() => removePhoto(id)}>
                      Remove
                    </button>
                  </figcaption>
                </figure>
              ))}
            </div>
          ) : (
            <p className="small muted">No screenshot yet.</p>
          )}
          <ErrorNote error={err} />
          <div className="actions">
            <button type="submit" className="wbtn primary small" disabled={busy}>
              {busy ? "Saving…" : "Save log"}
            </button>
          </div>
        </form>
      </Modal>
      {confirm}
    </>
  );
}
