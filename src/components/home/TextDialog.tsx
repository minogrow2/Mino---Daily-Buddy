"use client";

import { DraftNote } from "@/components/ui/DraftNote";
import { useDraft } from "@/lib/drafts";
import { useState, type FormEvent } from "react";
import { ErrorNote, Modal } from "@/components/ui/Modal";

/** A small dialog with one text field, used to add or rename a habit or a task. */
export function TextDialog({
  title,
  label,
  initial = "",
  max = 140,
  submit = "Save",
  draftKey,
  onSave,
  onClose,
}: {
  draftKey: string;
  title: string;
  label: string;
  initial?: string;
  max?: number;
  submit?: string;
  onSave: (value: string) => Promise<void>;
  onClose: () => void;
}) {
  const draft = useDraft(`text:${draftKey}`, { value: initial });
  const { value } = draft.value;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function go(e: FormEvent) {
    e.preventDefault();
    const t = value.trim();
    if (!t) return setError("Give it a short title first.");
    setBusy(true);
    setError(null);
    try {
      await onSave(t.slice(0, max));
      draft.clear();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={go} className="dlg" style={{ padding: 0 }}>
        <DraftNote show={draft.restored} onDiscard={draft.reset} />
        <label>
          {label}
          <input className="winput" value={value} maxLength={max} autoFocus onChange={(e) => draft.set("value", e.target.value)} />
        </label>
        <ErrorNote error={error} />
        <div className="actions">
          <button className="wbtn primary small" disabled={busy}>
            {busy ? "Saving…" : submit}
          </button>
        </div>
      </form>
    </Modal>
  );
}
