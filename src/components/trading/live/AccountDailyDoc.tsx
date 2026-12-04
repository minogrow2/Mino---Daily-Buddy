"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { JSONContent } from "@tiptap/react";
import { createClient } from "@/lib/supabase/client";
import { RichEditor } from "@/components/editor/RichEditor";
import { dehydrate, hydrate, mediaIdsIn, signedUrls } from "@/lib/media";
import { fmtDay, fmtStamp, todayYMD } from "@/lib/dates";
import { readDraft, removeDraft, writeDraft } from "@/lib/drafts";
import { ErrorNote, Modal, useConfirm } from "@/components/ui/Modal";
import {
  EMPTY_DOC,
  createDailyAnalysisPage,
  ensureAccountDailyDoc,
  jsonToPlainText,
} from "@/lib/trading/live-docs";

type DailyPage = {
  id: string;
  position: number;
  title: string;
  page_date: string | null;
  content: JSONContent;
  rev: number;
};

type LinkedTradeLite = {
  id: string;
  trade_date: string;
  market: string;
  direction: string;
  pl: number;
  extra: Record<string, unknown>;
};

type Backup = { content: JSONContent; at: number; base: string };
const backupKey = (pageId: string) => `livedocpage.${pageId}`;
const RETRY_MS = 5000;
type Save = "saved" | "saving" | "error" | "idle";

/**
 * One piled-up Daily Trade Log document per Live Trading account:
 * - Each logged trade gets its own full rich-text page (same editor as Backtesting Logger: fonts, sizes, tables, lines, images).
 * - No-trade days can also add their own analysis page in the exact same document.
 * - Exports the entire piled-up doc (or active page) to PDF (0.5" margin) or Word (.doc).
 */
export function AccountDailyDoc({
  accountId,
  accountTitle,
  trades,
  initialPageId,
  onClearInitialPage,
  onSyncTradeSummary,
  onOpenTrade,
  onOpenCalculator,
}: {
  accountId: string;
  accountTitle: string;
  trades: LinkedTradeLite[];
  initialPageId?: string | null;
  onClearInitialPage?: () => void;
  onSyncTradeSummary?: (tradeId: string, plainSummary: string) => Promise<void>;
  onOpenTrade?: (tradeId: string) => void;
  onOpenCalculator?: () => void;
}) {
  const sb = useMemo(() => createClient(), []);
  const [docId, setDocId] = useState<string | null>(null);
  const [docTitle, setDocTitle] = useState(`${accountTitle} — Daily Trade Log`);
  const [updated, setUpdated] = useState<string | null>(null);
  const [pages, setPages] = useState<DailyPage[] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(initialPageId ?? null);
  const [save, setSave] = useState<Save>("idle");
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"pdf" | "word" | null>(null);
  const [exportMenu, setExportMenu] = useState(false);
  const [addingNoTrade, setAddingNoTrade] = useState(false);
  const { ask, dialog } = useConfirm();

  const pending = useRef<Map<string, JSONContent>>(new Map());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<Map<string, JSONContent>>(new Map());
  const stamps = useRef<Map<string, string>>(new Map());
  const chain = useRef<Promise<void>>(Promise.resolve());
  const saving = useRef(0);
  const edits = useRef(0);
  const syncRef = useRef(onSyncTradeSummary);

  useEffect(() => {
    syncRef.current = onSyncTradeSummary;
  });

  // Map pageId -> linked trade for badge display & summary sync
  const tradeByPageId = useMemo(() => {
    const m = new Map<string, LinkedTradeLite>();
    for (const t of trades) {
      const pid = typeof t.extra?.doc_page_id === "string" ? t.extra.doc_page_id : null;
      if (pid) m.set(pid, t);
    }
    return m;
  }, [trades]);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    chain.current = chain.current.then(async () => {
      const batch = [...pending.current.entries()];
      if (!batch.length || !docId) return;
      pending.current = new Map();
      saving.current += 1;
      setSave("saving");
      let problem = "";
      for (const [id, content] of batch) {
        try {
          const { data, error } = await sb
            .from("trading_document_pages")
            .update({ content: dehydrate(content) })
            .eq("id", id)
            .select("updated_at")
            .maybeSingle();
          if (error) problem = error.message;
          else if (!data) problem = "the page wasn’t found. Check that you are still signed in";
          else {
            stamps.current.set(id, data.updated_at);
            const newer = pending.current.get(id);
            if (newer) writeDraft(backupKey(id), { content: dehydrate(newer), at: Date.now(), base: data.updated_at });
            else removeDraft(backupKey(id));
            // Mirror a plain summary back to the linked trade's explanation so search & calendar cards stay current.
            const linked = tradeByPageId.get(id);
            if (linked && syncRef.current) {
              const summary = jsonToPlainText(content).slice(0, 19000);
              void syncRef.current(linked.id, summary);
            }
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
        setError(`Could not save yet: ${problem}. Your writing is kept on this device and will retry.`);
        return;
      }
      const now = new Date().toISOString();
      await sb.from("trading_documents").update({ updated_at: now }).eq("id", docId);
      setUpdated(now);
      setError(null);
      setSave(pending.current.size ? "saving" : "saved");
    });
    return chain.current;
  }, [docId, sb, tradeByPageId]);

  useEffect(() => {
    if (save !== "error") return;
    const id = setInterval(() => pending.current.size && void flush(), RETRY_MS);
    return () => clearInterval(id);
  }, [save, flush]);

  const loadDoc = useCallback(
    async (focusPageId?: string | null) => {
      try {
        const id = await ensureAccountDailyDoc(accountId, accountTitle);
        setDocId(id);
        const { data: doc, error: dErr } = await sb.from("trading_documents").select("title,updated_at").eq("id", id).maybeSingle();
        if (dErr) throw new Error(dErr.message);
        const { data: pRows, error: pErr } = await sb
          .from("trading_document_pages")
          .select("id,position,title,page_date,content,updated_at")
          .eq("document_id", id)
          .order("position", { ascending: true });
        if (pErr) throw new Error(pErr.message);

        const list = pRows ?? [];
        const backups = new Map<string, JSONContent>();
        for (const r of list) {
          const b = readDraft<Backup>(backupKey(r.id));
          if (!b) continue;
          if (b.base === r.updated_at || b.at > Date.parse(r.updated_at)) backups.set(r.id, b.content);
          else removeDraft(backupKey(r.id));
        }
        const source = list.map((r) => ({
          id: String(r.id),
          position: Number(r.position ?? 0),
          title: String(r.title ?? ""),
          page_date: r.page_date ? String(r.page_date) : null,
          updated_at: String(r.updated_at),
          content: backups.get(r.id) ?? ((r.content as JSONContent) || EMPTY_DOC),
        }));
        const urls = await signedUrls(source.flatMap((r) => mediaIdsIn(r.content)));
        source.forEach((r) => stamps.current.set(r.id, r.updated_at));
        const fresh: DailyPage[] = source.map((r) => ({
          id: r.id,
          position: r.position,
          title: r.title,
          page_date: r.page_date,
          content: hydrate(r.content, urls),
          rev: 0,
        }));
        fresh.forEach((p) => latest.current.set(p.id, p.content));
        if (doc) {
          setDocTitle(String(doc.title));
          setUpdated(String(doc.updated_at));
        }
        setPages(fresh);
        const desired = focusPageId ?? initialPageId;
        if (desired && fresh.some((p) => p.id === desired)) {
          setActiveId(desired);
          onClearInitialPage?.();
        } else {
          setActiveId((cur) => (cur && fresh.some((p) => p.id === cur) ? cur : fresh[fresh.length - 1]?.id ?? null));
        }
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load Daily Trade Log.");
        setPages([]);
      }
    },
    [accountId, accountTitle, initialPageId, onClearInitialPage, sb],
  );

  useEffect(() => {
    let alive = true;
    void Promise.resolve().then(() => {
      if (alive) void loadDoc(initialPageId);
    });
    return () => {
      alive = false;
    };
  }, [initialPageId, loadDoc]);

  useEffect(() => {
    const now = () => void flush();
    const hidden = () => document.visibilityState === "hidden" && now();
    window.addEventListener("pagehide", now);
    window.addEventListener("online", now);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("pagehide", now);
      window.removeEventListener("online", now);
      document.removeEventListener("visibilitychange", hidden);
      now();
    };
  }, [flush]);

  const onChange = useCallback(
    (pageId: string, json: JSONContent) => {
      edits.current += 1;
      latest.current.set(pageId, json);
      pending.current.set(pageId, json);
      writeDraft(backupKey(pageId), { content: dehydrate(json), at: Date.now(), base: stamps.current.get(pageId) ?? "" });
      setSave("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 750);
    },
    [flush],
  );

  async function renameDoc(v: string) {
    const t = v.trim();
    if (!t || !docId) return;
    const { error } = await sb.from("trading_documents").update({ title: t }).eq("id", docId);
    if (error) setError(error.message);
    else {
      setDocTitle(t);
      setSave("saved");
    }
  }

  async function renamePage(pageId: string, nextTitle: string) {
    const t = nextTitle.trim();
    const { error } = await sb.from("trading_document_pages").update({ title: t }).eq("id", pageId);
    if (error) setError(error.message);
    else {
      setPages((ps) => ps?.map((p) => (p.id === pageId ? { ...p, title: t } : p)) ?? null);
      setSave("saved");
    }
  }

  async function switchPage(id: string) {
    await flush();
    setPages((ps) => ps && ps.map((p) => ({ ...p, content: latest.current.get(p.id) ?? p.content })));
    setActiveId(id);
  }

  async function deletePage(p: DailyPage) {
    if (!(await ask(`Delete page “${p.title || "Untitled"}” and everything on it?`))) return;
    await flush();
    pending.current.delete(p.id);
    removeDraft(backupKey(p.id));
    const { error } = await sb.from("trading_document_pages").delete().eq("id", p.id);
    if (error) return setError(error.message);
    const rest = (pages ?? []).filter((x) => x.id !== p.id);
    setPages(rest);
    if (activeId === p.id) setActiveId(rest[rest.length - 1]?.id ?? null);
  }

  async function exportAll(kind: "pdf" | "word") {
    if (!pages?.length) return;
    setExporting(kind);
    try {
      await flush();
      const contents = [...pages].sort((a, b) => a.position - b.position).map((p) => latest.current.get(p.id) ?? p.content);
      const { downloadPdf, downloadWord } = await import("@/lib/exportDoc");
      await (kind === "pdf" ? downloadPdf : downloadWord)(docTitle || "Daily Trade Log", contents);
    } catch (e) {
      setError(e instanceof Error ? `Could not prepare download: ${e.message}` : "Could not prepare download.");
    } finally {
      setExporting(null);
    }
  }

  if (pages === null) {
    return <div className="p-10 text-center text-sm text-muted">{error ? <ErrorNote error={error} /> : "Opening Daily Trade Log…"}</div>;
  }

  const activePage = pages.find((p) => p.id === activeId) ?? pages[pages.length - 1] ?? null;
  const linkedTrade = activePage ? tradeByPageId.get(activePage.id) ?? null : null;
  const status = save === "saving" ? "Saving…" : save === "error" ? "Not saved" : save === "saved" ? "Saved ✓" : updated ? `Saved ${fmtStamp(updated)}` : "";

  return (
    <div className="space-y-4">
      {/* Slim Top Utility Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <input
            aria-label="Daily log document title"
            className="font-display w-full rounded-2xl bg-transparent px-2 py-1 text-2xl leading-tight outline-none transition focus:bg-surface sm:text-3xl"
            value={docTitle}
            maxLength={200}
            onChange={(e) => setDocTitle(e.target.value)}
            onBlur={(e) => renameDoc(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
          <p className="px-2 text-xs text-muted">
            One unified document: each trade log is 1 page, plus you can add pages for no-trade analysis days.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {status && (
            <span role="status" aria-live="polite" className={`rounded-full px-2.5 py-1 text-xs ${save === "error" ? "bg-[var(--pink-soft)] text-rose" : "text-muted"}`}>
              {status}
            </span>
          )}
          <button type="button" className="btn btn-sage btn-sm" onClick={() => setAddingNoTrade(true)}>
            + No-trade day
          </button>
          {onOpenCalculator && (
            <button type="button" className="btn btn-sm" onClick={onOpenCalculator}>
              MNQ Sizer
            </button>
          )}
          <div className="relative">
            <button
              type="button"
              className="btn btn-sm"
              aria-expanded={exportMenu}
              disabled={!!exporting || pages.length === 0}
              onClick={() => setExportMenu((v) => !v)}
            >
              {exporting ? "Preparing…" : "Export ▾"}
            </button>
            {exportMenu && (
              <div role="menu" className="glass absolute right-0 z-30 mt-1.5 w-44 p-1.5 shadow-lg" style={{ background: "var(--surface)" }}>
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium text-fg hover:bg-surface-2"
                  onClick={() => {
                    setExportMenu(false);
                    void exportAll("pdf");
                  }}
                >
                  <span>Download PDF</span>
                  <span className="text-muted">0.5&quot;</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium text-fg hover:bg-surface-2"
                  onClick={() => {
                    setExportMenu(false);
                    void exportAll("word");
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

      <ErrorNote error={error} />

      {pages.length === 0 ? (
        <div className="rounded-[22px] border border-dashed border-line p-10 text-center" style={{ background: "var(--surface)" }}>
          <p className="font-display text-xl">Your Daily Trade Log starts here</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">
            Click “Open in Docs” on any trade in Analytics to give it a page here, or add a no-trade analysis day page right now.
          </p>
          <button type="button" className="btn btn-sage mt-4" onClick={() => setAddingNoTrade(true)}>
            + Add no-trade analysis page
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[240px_1fr]">
          {/* Left Page Rail — Piled-Up Daily Pages */}
          <aside className="space-y-1.5 rounded-[22px] border border-line p-2.5" style={{ background: "var(--surface)" }}>
            <div className="flex items-center justify-between px-2 py-1">
              <span className="text-xs font-bold text-muted uppercase tracking-wider">Pages ({pages.length})</span>
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1 lg:max-h-[68vh] lg:flex-col lg:overflow-y-auto" role="tablist" aria-label="Daily log pages">
              {[...pages].reverse().map((p, idx) => {
                const isSel = p.id === activePage?.id;
                const lt = tradeByPageId.get(p.id);
                const dotColor = lt
                  ? lt.pl > 0
                    ? "var(--good)"
                    : lt.pl < 0
                      ? "var(--rose)"
                      : "var(--muted)"
                  : "var(--warn)";
                return (
                  <div
                    key={p.id}
                    className={`group flex shrink-0 items-center gap-1 rounded-2xl border px-2.5 py-2 transition lg:w-full ${
                      isSel ? "border-[var(--rose)] bg-surface-2 shadow-sm" : "border-transparent hover:bg-surface-2/60"
                    }`}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isSel}
                      onClick={() => void switchPage(p.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: dotColor }} />
                        <span className="truncate text-xs font-semibold text-fg">
                          {p.title || `Page ${pages.length - idx}`}
                        </span>
                      </div>
                      <div className="mt-0.5 pl-3.5 text-[11px] text-muted">
                        {p.page_date ? fmtDay(p.page_date, { month: "short", day: "numeric", year: "numeric" }) : "Analysis page"}
                        {lt ? " · Trade" : " · No trade"}
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete page ${p.title || idx + 1}`}
                      title="Delete page"
                      onClick={() => void deletePage(p)}
                      className="rounded-lg px-1.5 py-0.5 text-xs text-muted opacity-60 hover:text-rose hover:opacity-100"
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Right Full Backtesting-Logger-Style Rich Document Editor */}
          {activePage && (
            <div className="min-w-0 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line px-3 py-2" style={{ background: "var(--surface)" }}>
                <input
                  key={`pg-title-${activePage.id}`}
                  aria-label="Page title"
                  className="font-display min-w-0 flex-1 bg-transparent text-lg outline-none"
                  defaultValue={activePage.title}
                  placeholder="Page title (e.g. Dec 4 · MNQ Buy)"
                  maxLength={200}
                  onBlur={(e) => {
                    if (e.target.value.trim() !== activePage.title) void renamePage(activePage.id, e.target.value);
                  }}
                />
                {linkedTrade && onOpenTrade && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      void flush();
                      onOpenTrade(linkedTrade.id);
                    }}
                  >
                    View trade in TradeZella →
                  </button>
                )}
              </div>

              <RichEditor
                key={`${activePage.id}:${activePage.rev}`}
                content={activePage.content}
                onChange={(j) => onChange(activePage.id, j)}
                onError={setError}
              />
            </div>
          )}
        </div>
      )}

      {addingNoTrade && docId && (
        <AddNoTradeModal
          docId={docId}
          onClose={() => setAddingNoTrade(false)}
          onCreated={(newPageId) => {
            setAddingNoTrade(false);
            void loadDoc(newPageId);
          }}
        />
      )}
      {dialog}
    </div>
  );
}

function AddNoTradeModal({
  docId,
  onClose,
  onCreated,
}: {
  docId: string;
  onClose: () => void;
  onCreated: (pageId: string) => void;
}) {
  const [day, setDay] = useState(() => todayYMD());
  const [title, setTitle] = useState("");
  const [from, setFrom] = useState("blank");
  const [templates, setTemplates] = useState<{ id: string; title: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    createClient()
      .from("trading_documents")
      .select("id,title")
      .eq("kind", "template")
      .eq("archived", false)
      .order("title")
      .then(({ data }) => setTemplates((data as { id: string; title: string }[]) ?? []));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const label = title.trim() || `${fmtDay(day, { month: "short", day: "numeric" })} · Market Analysis (No trade)`;
      const pageId = await createDailyAnalysisPage(docId, day, label, from);
      onCreated(pageId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create page.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Add no-trade analysis day" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="nt-day">Date</label>
          <input id="nt-day" type="date" className="input" value={day} onChange={(e) => setDay(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="nt-title">Page label (optional)</label>
          <input
            id="nt-title"
            className="input"
            maxLength={200}
            placeholder="e.g. Dec 5 · Choppy NY session — stayed flat"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
          />
        </div>
        <div>
          <label className="label" htmlFor="nt-from">Start from</label>
          <select id="nt-from" className="input" value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value="blank">Blank page</option>
            <option value="example">Example session template</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                Template: {t.title}
              </option>
            ))}
          </select>
        </div>
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2">
          <button className="btn btn-primary" disabled={busy}>
            {busy ? "Creating…" : "Add page"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
