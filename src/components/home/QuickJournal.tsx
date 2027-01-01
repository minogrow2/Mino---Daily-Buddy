"use client";

import Link from "next/link";
import { useState } from "react";
import { MiniEditor } from "@/components/notes/MiniEditor";
import { Card } from "@/components/ui/Card";
import { DraftNote } from "@/components/ui/DraftNote";
import { ErrorNote } from "@/components/ui/Modal";
import { useDraft } from "@/lib/drafts";
import { plainOf } from "@/lib/notes";
import { saveQuickJournal } from "@/lib/willow/actions";
import type { HomeCtx } from "./context";

/** Today’s quick journal entry, written in the same rich-text editor as the mood page. */
export function QuickJournal({ ctx, onSaved, embedded = false }: { ctx: HomeCtx; onSaved: () => void; embedded?: boolean }) {
  const today = ctx.data.today;
  const draft = useDraft("quick-journal", { html: "" });
  const html = draft.value.html;
  const [active, setActive] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const editorOpen = active || Boolean(plainOf(html));

  async function save() {
    const body = plainOf(html);
    if (!body) {
      setSaved(false);
      setErr("Write a line first.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await saveQuickJournal(today, html, body);
      draft.reset();
      setActive(false);
      setSaved(true);
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const openLink = (
    <Link className="wbtn ghost small" style={{ padding: "2px 7px", minHeight: 24, fontSize: 11.5 }} href="/journal">
      Open
    </Link>
  );

  const body = (
    <>
      <ErrorNote error={err} />
      <DraftNote show={draft.restored} onDiscard={draft.reset} />
      {editorOpen ? (
        <MiniEditor
          key={draft.round}
          html={html}
          label="Quick journal entry"
          placeholder="Thoughts for today…"
          checklist
          autoFocus={active}
          onChange={(v) => {
            draft.set("html", v);
            setSaved(false);
          }}
        />
      ) : (
        <button
          type="button"
          className="rt-wrap"
          onClick={() => setActive(true)}
          style={{
            width: "100%",
            textAlign: "left",
            cursor: "text",
            padding: "11px 13px",
            minHeight: 82,
            color: "var(--muted)",
            fontSize: 13.5,
            display: "flex",
            alignItems: "flex-start",
          }}
          aria-label="Write quick journal entry"
        >
          Thoughts for today…
        </button>
      )}
      <div className="row-inline" style={{ justifyContent: "flex-end", marginTop: 8 }}>
        {saved && <span className="small muted">Saved.</span>}
        <button type="button" className="wbtn sky small" onClick={save} disabled={busy || !editorOpen}>
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </>
  );

  if (embedded) {
    return (
      <div id="quick-journal" style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <div className="card-head">
          <h2>Quick journal</h2>
          {openLink}
        </div>
        {body}
      </div>
    );
  }

  return (
    <Card id="quick-journal" title="Quick journal" right={openLink}>
      {body}
    </Card>
  );
}
