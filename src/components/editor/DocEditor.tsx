"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { JSONContent } from "@tiptap/react";
import { createClient } from "@/lib/supabase/client";
import { RichEditor } from "./RichEditor";
import { dehydrate, hydrate, mediaIdsIn, signedUrls } from "@/lib/media";
import { fmtStamp } from "@/lib/dates";
import { ErrorNote, useConfirm } from "@/components/ui/Modal";
import { readDraft, removeDraft, writeDraft } from "@/lib/drafts";
import { MnqCalculatorModal } from "@/components/trading/mnq/MnqModalLazy";

type Page = { id: string; position: number; content: JSONContent; rev: number };
/** The copy of a page kept on this device until it is saved. `base` is the saved version it was written on top of. */
type Backup = { content: JSONContent; at: number; base: string };
const backupKey = (pageId: string) => `docpage.${pageId}`;
const RETRY_MS = 5000;
type Save = "saved" | "saving" | "error" | "idle";
const EMPTY: JSONContent = { type: "doc", content: [] };

export function DocEditor({
  documentId,
  backHref,
  backLabel,
  showMnqCalculator = false,
  onBack,
  onOpenCalculator,
}: {
  documentId: string;
  backHref?: string;
  backLabel: string;
  showMnqCalculator?: boolean;
  /** When set, renders inline inside a parent tab and calls onBack instead of navigating. */
  onBack?: () => void;
  /** Optional custom handler for the MNQ Sizer button (e.g. Live Trading account sizer). */
  onOpenCalculator?: () => void;
}) {
  const sb = useMemo(() => createClient(), []);
  const [title, setTitle] = useState("");
  const [updated, setUpdated] = useState<string | null>(null);
  const [pages, setPages] = useState<Page[] | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [save, setSave] = useState<Save>("idle");
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [exporting, setExporting] = useState<"pdf" | "word" | null>(null);
  const [exportMenu, setExportMenu] = useState(false);
  const [mnqOpen, setMnqOpen] = useState(false);
  const pending = useRef<Map<string, JSONContent>>(new Map());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<Map<string, JSONContent>>(new Map());
  const { ask, dialog } = useConfirm();
  const stamps = useRef<Map<string, string>>(new Map());
  const chain = useRef<Promise<void>>(Promise.resolve());
  const saving = useRef(0);
  const edits = useRef(0);

  // Saves run one after another, so an older version can never land on top of a newer one.
  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    chain.current = chain.current.then(async () => {
      const batch = [...pending.current.entries()];
      if (!batch.length) return;
      pending.current = new Map();
      saving.current += 1;
      setSave("saving");
      let problem = "";
      for (const [id, content] of batch) {
        try {
          const { data, error } = await sb.from("trading_document_pages").update({ content: dehydrate(content) }).eq("id", id).select("updated_at").maybeSingle();
          if (error) problem = error.message;
          else if (!data) problem = "the page wasn’t found. Check that you are still signed in";
          else {
            stamps.current.set(id, data.updated_at);
            const newer = pending.current.get(id);
            if (newer) writeDraft(backupKey(id), { content: dehydrate(newer), at: Date.now(), base: data.updated_at });
            else removeDraft(backupKey(id));
            continue;
          }
        } catch (e) {
          problem = e instanceof Error ? e.message : "no connection";
        }
        if (!pending.current.has(id)) pending.current.set(id, content);
      }
      saving.current -= 1;
      if (problem) {
        setSave("error");
        setError(`Could not save yet: ${problem}. Your writing is kept on this device and will be tried again.`);
        return;
      }
      const now = new Date().toISOString();
      await sb.from("trading_documents").update({ updated_at: now }).eq("id", documentId);
      setUpdated(now);
      setError(null);
      setSave(pending.current.size ? "saving" : "saved");
    });
    return chain.current;
  }, [sb, documentId]);

  // A save that failed is tried again after a short wait.
  useEffect(() => {
    if (save !== "error") return;
    const t = setTimeout(() => void flush(), RETRY_MS);
    return () => clearTimeout(t);
  }, [save, flush]);

  // Runs when the page opens and again each time you come back to it.
  useEffect(() => {
    let alive = true;
    (async () => {
      await flush();
      const seen = edits.current;
      const { data: doc, error: e1 } = await sb.from("trading_documents").select("title,updated_at").eq("id", documentId).maybeSingle();
      if (e1) return setError(e1.message);
      if (!doc) return setMissing(true);
      const first = await sb.from("trading_document_pages").select("id,position,content,updated_at").eq("document_id", documentId).order("position");
      if (first.error) return setError(first.error.message);
      let rows = first.data;
      if (!rows?.length) {
        const ins = await sb.from("trading_document_pages").insert({ document_id: documentId, position: 0, content: EMPTY }).select("id,position,content,updated_at");
        if (ins.error) return setError(ins.error.message);
        rows = ins.data;
      }
      // Writing that never reached the server comes back, unless the page was saved somewhere else after it.
      const backups = new Map<string, JSONContent>();
      for (const r of rows!) {
        const b = readDraft<Backup>(backupKey(r.id));
        if (!b) continue;
        if (b.base === r.updated_at || b.at > Date.parse(r.updated_at)) backups.set(r.id, b.content);
        else removeDraft(backupKey(r.id));
      }
      const source = rows!.map((r) => ({ ...r, content: backups.get(r.id) ?? (r.content as JSONContent) }));
      const urls = await signedUrls(source.flatMap((r) => mediaIdsIn(r.content)));
      // Anything typed while this was loading, or still waiting to be saved, wins over what was fetched.
      if (!alive || edits.current !== seen || pending.current.size) return;
      const changed = new Set(source.filter((r) => backups.has(r.id) || stamps.current.get(r.id) !== r.updated_at).map((r) => r.id));
      source.forEach((r) => stamps.current.set(r.id, r.updated_at));
      const fresh = source.map((r) => ({ id: r.id, position: r.position, content: hydrate(r.content, urls) }));
      fresh.forEach((p) => changed.has(p.id) && latest.current.set(p.id, p.content));
      setTitle(doc.title);
      setUpdated(doc.updated_at);
      // A page whose saved version changed gets a new editor; the others keep what is on screen.
      setPages((old) =>
        fresh.map((p) => {
          const was = old?.find((o) => o.id === p.id);
          if (was && !changed.has(p.id)) return { ...was, position: p.position, content: latest.current.get(p.id) ?? was.content };
          return { ...p, rev: was ? was.rev + 1 : 0 };
        }),
      );
      setActive((a) => (a && fresh.some((p) => p.id === a) ? a : fresh[0].id));
      if (backups.size) {
        backups.forEach((_, id) => pending.current.set(id, latest.current.get(id)!));
        void flush();
      }
    })().catch((e) => alive && setError(e instanceof Error ? e.message : "Could not open the document."));
    return () => {
      alive = false;
    };
  }, [sb, documentId, flush]);

  const onChange = useCallback(
    (pageId: string, json: JSONContent) => {
      edits.current += 1;
      latest.current.set(pageId, json);
      pending.current.set(pageId, json);
      writeDraft(backupKey(pageId), { content: dehydrate(json), at: Date.now(), base: stamps.current.get(pageId) ?? "" });
      setSave("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 800);
    },
    [flush],
  );

  // Save at once when the page is left, the app is put in the background, the tab closes or the connection returns.
  useEffect(() => {
    const now = () => void flush();
    const hidden = () => document.visibilityState === "hidden" && now();
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current.size || saving.current) {
        now();
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", warn);
    window.addEventListener("pagehide", now);
    window.addEventListener("online", now);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("pagehide", now);
      window.removeEventListener("online", now);
      document.removeEventListener("visibilitychange", hidden);
      now();
    };
  }, [flush]);

  async function renameTitle(v: string) {
    const t = v.trim();
    if (!t) return;
    const { error } = await sb.from("trading_documents").update({ title: t }).eq("id", documentId);
    if (error) setError(error.message);
    else {
      setTitle(t);
      setSave("saved");
    }
  }
  async function switchPage(id: string) {
    await flush();
    // Carry unsaved-in-state edits into the page list so the remounted editor shows them.
    setPages((ps) => ps && ps.map((p) => ({ ...p, content: latest.current.get(p.id) ?? p.content })));
    setActive(id);
  }
  async function addPage() {
    await flush();
    setPages((ps) => ps && ps.map((p) => ({ ...p, content: latest.current.get(p.id) ?? p.content })));
    const position = Math.max(-1, ...(pages ?? []).map((p) => p.position)) + 1;
    const { data, error } = await sb.from("trading_document_pages").insert({ document_id: documentId, position, content: EMPTY }).select("id,position,content,updated_at").single();
    if (error) return setError(error.message);
    latest.current.set(data.id, EMPTY);
    stamps.current.set(data.id, data.updated_at);
    setPages((ps) => [...(ps ?? []), { id: data.id, position: data.position, content: EMPTY, rev: 0 }]);
    setActive(data.id);
  }
  async function deletePage(p: Page, n: number) {
    if ((pages?.length ?? 0) <= 1) return;
    if (!(await ask(`Delete page ${n} and everything on it?`))) return;
    await flush();
    pending.current.delete(p.id);
    removeDraft(backupKey(p.id));
    const { error } = await sb.from("trading_document_pages").delete().eq("id", p.id);
    if (error) return setError(error.message);
    const rest = pages!.filter((x) => x.id !== p.id);
    setPages(rest);
    if (active === p.id) setActive(rest[0].id);
  }

  async function exportDoc(kind: "pdf" | "word") {
    if (!pages) return;
    setExporting(kind);
    try {
      await flush();
      const contents = [...pages].sort((a, b) => a.position - b.position).map((p) => latest.current.get(p.id) ?? p.content);
      const { downloadPdf, downloadWord } = await import("@/lib/exportDoc");
      await (kind === "pdf" ? downloadPdf : downloadWord)(title || "Document", contents);
    } catch (e) {
      setError(e instanceof Error ? `Could not prepare the download: ${e.message}` : "Could not prepare the download.");
    } finally {
      setExporting(null);
    }
  }

  const backButton = onBack ? (
    <button
      type="button"
      className="btn px-4 py-1.5 text-sm font-semibold"
      onClick={() => {
        void flush();
        onBack();
      }}
    >
      ← {backLabel}
    </button>
  ) : (
    <Link href={backHref ?? "/goals/finance-trading"} onClick={() => flush()} className="btn px-4 py-1.5 text-sm font-semibold">
      ← {backLabel}
    </Link>
  );

  if (missing)
    return (
      <div className="mx-auto max-w-xl p-10 text-center">
        <p className="mb-4">This document doesn’t exist or isn’t yours.</p>
        {backButton}
      </div>
    );
  if (!pages || !active)
    return <div className="p-10 text-center text-sm text-muted">{error ? <ErrorNote error={error} /> : "Opening document…"}</div>;

  const page = pages.find((p) => p.id === active)!;
  const index = pages.findIndex((p) => p.id === active);
  const status = save === "saving" ? "Saving…" : save === "error" ? "Not saved" : save === "saved" ? "All changes saved" : updated ? `Last saved ${fmtStamp(updated)}` : "";

  return (
    <div className={onBack ? "" : "ft-bg min-h-screen"}>
      <div className={onBack ? "space-y-1" : "mx-auto max-w-7xl px-1 py-2 sm:px-2 sm:py-3"}>
        <div className={onBack ? "" : "glass rounded-[24px] p-4 sm:p-6"}>
        {/* Slim top utility bar */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {backButton}

          <div className="flex flex-wrap items-center gap-2">
            {status && (
              <span
                role="status"
                aria-live="polite"
                className={`rounded-full px-2.5 py-1 text-xs ${save === "error" ? "bg-[var(--pink-soft)] text-rose" : "text-muted"}`}
              >
                {status}
              </span>
            )}
            {(showMnqCalculator || onOpenCalculator) && (
              <button
                type="button"
                className="btn btn-sage btn-sm"
                onClick={() => (onOpenCalculator ? onOpenCalculator() : setMnqOpen(true))}
              >
                MNQ Sizer
              </button>
            )}
            <div className="relative">
              <button
                type="button"
                className="btn btn-sm"
                aria-expanded={exportMenu}
                aria-haspopup="menu"
                disabled={!!exporting}
                onClick={() => setExportMenu((v) => !v)}
              >
                {exporting ? "Preparing…" : "Export ▾"}
              </button>
              {exportMenu && (
                <div
                  role="menu"
                  className="glass absolute right-0 z-30 mt-1.5 w-44 p-1.5 shadow-lg"
                  style={{ background: "var(--surface)" }}
                >
                  <button
                    type="button"
                    role="menuitem"
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium text-fg transition hover:bg-surface-2"
                    onClick={() => {
                      setExportMenu(false);
                      void exportDoc("pdf");
                    }}
                  >
                    <span>Download PDF</span>
                    <span className="text-muted">0.5&quot;</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium text-fg transition hover:bg-surface-2"
                    onClick={() => {
                      setExportMenu(false);
                      void exportDoc("word");
                    }}
                  >
                    <span>Download Word</span>
                    <span className="text-muted">.doc</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Dedicated full-width document title */}
        <div className="mb-4">
          <input
            aria-label="Document title"
            placeholder="Untitled document"
            className="font-display w-full rounded-2xl bg-transparent px-2 py-1.5 text-3xl leading-tight outline-none transition focus:bg-surface sm:text-4xl"
            value={title}
            maxLength={200}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={(e) => renameTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
        </div>

        <div className="mb-3"><ErrorNote error={error} /></div>
        <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Pages">
          <button className="btn btn-sm" aria-label="Previous page" disabled={index <= 0} onClick={() => switchPage(pages[index - 1].id)}>
            ‹
          </button>
          <span className="min-w-20 text-center text-sm font-medium" aria-live="polite">
            Page {index + 1}
            {pages.length > 1 && <span className="font-normal text-muted"> of {pages.length}</span>}
          </span>
          <button className="btn btn-sm" aria-label="Next page" disabled={index >= pages.length - 1} onClick={() => switchPage(pages[index + 1].id)}>
            ›
          </button>
          <button className="btn btn-sm ml-1" onClick={addPage}>+ Page</button>
          {pages.length > 1 && (
            <button aria-label={`Delete page ${index + 1}`} title="Delete this page" onClick={() => deletePage(page, index + 1)} className="btn btn-sm text-muted hover:text-rose">
              ✕
            </button>
          )}
        </div>
        <RichEditor key={`${page.id}:${page.rev}`} content={page.content} onChange={(j) => onChange(page.id, j)} onError={setError} />
        </div>
      </div>
      {mnqOpen && !onOpenCalculator && <MnqCalculatorModal onClose={() => setMnqOpen(false)} showAnalyticsLink />}
      {dialog}
    </div>
  );
}
