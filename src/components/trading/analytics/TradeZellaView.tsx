"use client";

import { useMemo, useState } from "react";
import { deleteMedia, uploadImage } from "@/lib/media";
import { coerce, customId, isComputed, money, numText, pctText, readValue, RESULTS, type ColumnDef } from "@/lib/trading/columns";
import { tradeImageIds } from "@/lib/trading/mnq";
import { plainOf } from "@/lib/notes";
import { ColumnSettings } from "../trades/ColumnSettings";
import { TradeNotesEditor, TradeNotesPreview } from "./TradeNotesEditor";
import { ErrorNote, useConfirm } from "@/components/ui/Modal";
import { fmtDay } from "@/lib/dates";

export type BacktestTradeRow = {
  id: string;
  strategy_id?: string;
  account_id?: string;
  trade_date: string;
  position: number;
  created_at: string;
  screenshot_id: string | null;
  market: string;
  session: string;
  direction: string;
  lot_size: number | null;
  stop_loss?: number | null;
  take_profit?: number | null;
  fee?: number;
  rr: number | null;
  result: string;
  pl: number;
  emotion: string;
  explanation: string;
  extra: Record<string, unknown>;
};

export type TradeViewRow = BacktestTradeRow;

type Props = {
  scope?: "backtest" | "live";
  strategyName: string;
  columns: ColumnDef[];
  rows: BacktestTradeRow[];
  urls: Record<string, string>;
  pctById: Record<string, number | null>;
  currency: string;
  selectedTradeId: string | null;
  onSelectTradeId: (id: string | null) => void;
  onColumnsChange: (cols: ColumnDef[]) => Promise<void> | void;
  onCreate: () => Promise<string | void>;
  onPatch: (id: string, patch: Record<string, unknown>) => Promise<void>;
  onDelete: (ids: string[]) => Promise<void>;
  /** When provided (Live Trading), connects this trade's Notes directly to its dedicated page in the Docs Logger. */
  onOpenTradeDoc?: (trade: BacktestTradeRow) => Promise<void> | void;
};

type SideTab = "stats" | "notes" | "photos";

export function TradeZellaView({
  scope = "backtest",
  strategyName,
  columns,
  rows,
  urls,
  pctById,
  currency,
  selectedTradeId,
  onSelectTradeId,
  onColumnsChange,
  onCreate,
  onPatch,
  onDelete,
  onOpenTradeDoc,
}: Props) {
  const [q, setQ] = useState("");
  const [resultFilter, setResultFilter] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [moreMenu, setMoreMenu] = useState(false);
  const [sideTab, setSideTab] = useState<SideTab>("stats");
  const [photoView, setPhotoView] = useState<{ tradeId: string | null; idx: number; lightbox: boolean }>({
    tradeId: null,
    idx: 0,
    lightbox: false,
  });
  const [colSettings, setColSettings] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { ask, dialog } = useConfirm();

  const textCols = useMemo(() => columns.filter((c) => c.type === "text" || c.type === "long"), [columns]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.filter((r) => !resultFilter || r.result === resultFilter);
    if (needle) {
      list = list.filter((r) =>
        textCols.some((c) => plainOf(String(readValue(r, c) ?? "")).toLowerCase().includes(needle)),
      );
    }
    return list;
  }, [rows, resultFilter, q, textCols]);

  const currentIdx = useMemo(() => {
    if (!shown.length) return -1;
    if (selectedTradeId) {
      const i = shown.findIndex((r) => r.id === selectedTradeId);
      if (i >= 0) return i;
    }
    return shown.length - 1;
  }, [shown, selectedTradeId]);

  const trade = currentIdx >= 0 ? shown[currentIdx] : null;
  const imgIds = useMemo(() => (trade ? tradeImageIds(trade) : []), [trade]);
  const photoIdx = photoView.tradeId === (trade?.id ?? null) ? photoView.idx : 0;
  const lightbox = photoView.tradeId === (trade?.id ?? null) && photoView.lightbox;
  const setPhotoIdx = (next: number | ((prev: number) => number)) => {
    const tid = trade?.id ?? null;
    setPhotoView((v) => {
      const cur = v.tradeId === tid ? v.idx : 0;
      const idx = typeof next === "function" ? next(cur) : next;
      return { tradeId: tid, idx, lightbox: v.tradeId === tid ? v.lightbox : false };
    });
  };
  const setLightbox = (open: boolean) => {
    const tid = trade?.id ?? null;
    setPhotoView((v) => ({ tradeId: tid, idx: v.tradeId === tid ? v.idx : 0, lightbox: open }));
  };
  const safePhotoIdx = imgIds.length ? Math.min(photoIdx, imgIds.length - 1) : 0;
  const activeImgId = imgIds[safePhotoIdx] ?? null;
  const activeImgUrl = activeImgId ? urls[activeImgId] : undefined;

  const visibleCols = useMemo(() => columns.filter((c) => c.visible), [columns]);
  const statCols = useMemo(
    () => visibleCols.filter((c) => c.type !== "image" && c.type !== "long" && !isComputed(c)),
    [visibleCols],
  );
  const noteCols = useMemo(() => visibleCols.filter((c) => c.type === "long"), [visibleCols]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function addTrade() {
    await run(async () => {
      const newId = await onCreate();
      if (typeof newId === "string" && newId) onSelectTradeId(newId);
    });
  }

  async function removeCurrentTrade() {
    if (!trade) return;
    if (!(await ask("Delete this trade and its record? This can’t be undone."))) return;
    const nextTarget = shown[currentIdx - 1]?.id ?? shown[currentIdx + 1]?.id ?? null;
    await run(async () => {
      await onDelete([trade.id]);
      onSelectTradeId(nextTarget);
    });
  }

  async function addPhotos(files: FileList | File[]) {
    if (!trade) return;
    const list = Array.from(files);
    if (!list.length) return;
    setUploading(true);
    setError(null);
    try {
      const uploaded: string[] = [];
      for (const f of list) {
        const id = await uploadImage(f);
        uploaded.push(id);
      }
      const nextIds = [...imgIds, ...uploaded];
      const nextExtra = { ...(trade.extra ?? {}), screenshot_ids: nextIds };
      await onPatch(trade.id, {
        screenshot_id: trade.screenshot_id ?? nextIds[0] ?? null,
        extra: nextExtra,
      });
      setPhotoIdx(nextIds.length - 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not upload image.");
    } finally {
      setUploading(false);
    }
  }

  async function removePhoto(idToRemove: string) {
    if (!trade) return;
    if (!(await ask("Remove this screenshot from the trade?"))) return;
    setUploading(true);
    setError(null);
    try {
      const remaining = imgIds.filter((id) => id !== idToRemove);
      const nextExtra = { ...(trade.extra ?? {}), screenshot_ids: remaining };
      await onPatch(trade.id, {
        screenshot_id: remaining[0] ?? null,
        extra: nextExtra,
      });
      try {
        await deleteMedia(idToRemove);
      } catch {
        // Ignore if referenced elsewhere
      }
      setPhotoIdx((i) => Math.max(0, Math.min(i, remaining.length - 1)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove image.");
    } finally {
      setUploading(false);
    }
  }

  async function setCoverPhoto(id: string) {
    if (!trade) return;
    const reordered = [id, ...imgIds.filter((x) => x !== id)];
    await run(async () => {
      await onPatch(trade.id, {
        screenshot_id: id,
        extra: { ...(trade.extra ?? {}), screenshot_ids: reordered },
      });
      setPhotoIdx(0);
    });
  }

  function patchCol(col: ColumnDef, rawVal: unknown) {
    if (!trade) return;
    const v = coerce(col, rawVal);
    const x = customId(col);
    const patch = x ? { extra: { ...(trade.extra ?? {}), [x]: v } } : { [col.key]: v };
    void run(() => onPatch(trade.id, patch));
  }

  function patchExtraField(key: string, val: unknown) {
    if (!trade) return;
    void run(() => onPatch(trade.id, { extra: { ...(trade.extra ?? {}), [key]: val } }));
  }

  function patchMnqField(field: "entry" | "stopPrice" | "tgtPrice", rawVal: string) {
    if (!trade) return;
    const curMnq = (trade.extra?.mnq as Record<string, unknown> | undefined) ?? {};
    const numVal = rawVal.trim() === "" ? null : Number(rawVal);
    const clean = numVal !== null && Number.isFinite(numVal) ? numVal : null;
    const nextMnq = { ...curMnq, [field]: clean };
    const patch: Record<string, unknown> = { extra: { ...(trade.extra ?? {}), mnq: nextMnq } };
    if (scope === "live" && field === "stopPrice") patch.stop_loss = clean && clean > 0 ? clean : null;
    if (scope === "live" && field === "tgtPrice") patch.take_profit = clean && clean > 0 ? clean : null;
    void run(() => onPatch(trade.id, patch));
  }

  const mnqMeta = (trade?.extra?.mnq as Record<string, unknown> | undefined) ?? {};
  const displayTarget = scope === "live" ? (trade?.take_profit ?? mnqMeta.tgtPrice) : mnqMeta.tgtPrice;
  const displayStop = scope === "live" ? (trade?.stop_loss ?? mnqMeta.stopPrice) : mnqMeta.stopPrice;
  const rating = typeof trade?.extra?.rating === "number" ? trade.extra.rating : 0;
  const pctChange = trade ? pctById[trade.id] : null;
  const tradeNumber = trade ? rows.findIndex((r) => r.id === trade.id) + 1 : 0;
  const hasFilters = Boolean(q.trim() || resultFilter);
  const hasExplanation = trade ? plainOf(trade.explanation).length > 0 : false;

  return (
    <div className="space-y-3">
      {/* Slim, calm Trade Header */}
      <div className="glass flex flex-wrap items-center gap-2 rounded-[22px] px-3.5 py-2.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="btn btn-sm h-8 w-8 p-0"
            aria-label="Previous trade"
            disabled={currentIdx <= 0}
            onClick={() => currentIdx > 0 && onSelectTradeId(shown[currentIdx - 1].id)}
          >
            ‹
          </button>
          <button
            type="button"
            className="btn btn-sm h-8 w-8 p-0"
            aria-label="Next trade"
            disabled={currentIdx < 0 || currentIdx >= shown.length - 1}
            onClick={() => currentIdx >= 0 && currentIdx < shown.length - 1 && onSelectTradeId(shown[currentIdx + 1].id)}
          >
            ›
          </button>
        </div>

        {trade ? (
          <div className="flex flex-wrap items-center gap-2 pl-1">
            <span className="font-display text-xl leading-none">{trade.market || `Trade #${tradeNumber}`}</span>
            <span className="text-sm text-muted">
              {fmtDay(trade.trade_date, { month: "short", day: "numeric", year: "numeric" })}
            </span>
            {trade.direction && <span className="tag text-xs">{trade.direction}</span>}
            {trade.result && (
              <span
                className="rounded-full px-3 py-0.5 text-xs font-semibold"
                style={{
                  background:
                    trade.result === "Win"
                      ? "color-mix(in srgb, var(--good) 22%, var(--surface))"
                      : trade.result === "Loss"
                        ? "color-mix(in srgb, var(--rose) 20%, var(--surface))"
                        : "var(--surface-2)",
                  color: trade.result === "Win" ? "var(--good)" : trade.result === "Loss" ? "var(--rose)" : "var(--muted)",
                }}
              >
                {trade.result}
              </span>
            )}
            <span className="text-xs text-muted tabular-nums">
              {currentIdx + 1} / {shown.length}
            </span>
          </div>
        ) : (
          <span className="text-sm text-muted">No trades</span>
        )}

        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            className={`btn btn-sm ${hasFilters || showFilters ? "border-[var(--rose)] text-rose" : ""}`}
            onClick={() => setShowFilters((v) => !v)}
          >
            {hasFilters ? "Filtered" : "Filter"}
          </button>
          <button type="button" className="btn btn-sage btn-sm" disabled={busy} onClick={() => void addTrade()}>
            + Add trade
          </button>
          <div className="relative">
            <button
              type="button"
              className="btn btn-sm"
              aria-label="Trade options"
              aria-expanded={moreMenu}
              onClick={() => setMoreMenu((v) => !v)}
            >
              ⋯
            </button>
            {moreMenu && (
              <div
                role="menu"
                className="glass absolute right-0 z-30 mt-1.5 w-44 space-y-0.5 p-1.5 shadow-lg"
                style={{ background: "var(--surface)" }}
              >
                <button
                  type="button"
                  role="menuitem"
                  className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-fg hover:bg-surface-2"
                  onClick={() => {
                    setMoreMenu(false);
                    setColSettings(true);
                  }}
                >
                  Customize columns
                </button>
                {trade && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={busy}
                    className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-rose hover:bg-surface-2"
                    onClick={() => {
                      setMoreMenu(false);
                      void removeCurrentTrade();
                    }}
                  >
                    Delete this trade
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Expandable Filter Tray */}
      {showFilters && (
        <div className="glass flex flex-wrap items-center gap-2 rounded-[20px] px-3.5 py-2.5">
          <input
            className="input max-w-56 py-1.5 text-sm"
            type="search"
            placeholder="Search market, notes…"
            aria-label="Search trades"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select
            className="input w-auto py-1.5 text-sm"
            aria-label="Filter by result"
            value={resultFilter}
            onChange={(e) => setResultFilter(e.target.value)}
          >
            <option value="">All results</option>
            {RESULTS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          {hasFilters && (
            <button
              type="button"
              className="text-xs font-semibold text-rose hover:underline"
              onClick={() => {
                setQ("");
                setResultFilter("");
              }}
            >
              Clear
            </button>
          )}
        </div>
      )}

      <ErrorNote error={error} />

      {/* Soft pill trade selector */}
      {shown.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1" role="listbox" aria-label="Trades list">
          {shown.map((r) => {
            const active = r.id === trade?.id;
            const photosCount = tradeImageIds(r).length;
            const num = rows.findIndex((x) => x.id === r.id) + 1;
            const dotColor = r.pl > 0 ? "var(--good)" : r.pl < 0 ? "var(--rose)" : "var(--muted)";
            return (
              <button
                key={r.id}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => onSelectTradeId(r.id)}
                className={`flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs transition ${
                  active ? "border-[var(--rose)] bg-surface shadow-sm" : "border-line bg-surface/65 hover:bg-surface"
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ background: dotColor }} />
                <span className="text-muted">#{num}</span>
                <span className="font-semibold text-fg">{r.market || "Trade"}</span>
                <span className="font-semibold tabular-nums" style={{ color: dotColor }}>
                  {r.pl > 0 ? "+" : ""}
                  {money(r.pl, currency)}
                </span>
                {photosCount > 0 && <span className="text-[11px] text-muted">· {photosCount}p</span>}
              </button>
            );
          })}
        </div>
      )}

      {!trade ? (
        <div className="glass rounded-[24px] p-12 text-center">
          <p className="font-display text-2xl">{rows.length === 0 ? "No trades logged yet" : "No matching trades"}</p>
          <p className="mt-1 text-sm text-muted">
            {rows.length === 0
              ? "Add your first trade or log one right from the MNQ Sizer."
              : "Clear your filter to see all trades."}
          </p>
          {rows.length === 0 && (
            <button type="button" className="btn btn-sage mt-4" disabled={busy} onClick={() => void addTrade()}>
              + Add first trade
            </button>
          )}
        </div>
      ) : (
        /* TradeZella Split: Compact Cute Side Panel Left + MAXIMUM Chart Stage Right */
        <div className="grid grid-cols-1 items-start gap-3.5 lg:grid-cols-[295px_1fr] xl:grid-cols-[315px_1fr]">
          {/* LEFT PANEL */}
          <aside className="glass space-y-3.5 rounded-[24px] p-3.5">
            {/* Soft Pastel Net P&L Hero Card */}
            <div
              className="rounded-[20px] p-3.5"
              style={{
                background:
                  trade.pl > 0
                    ? "color-mix(in srgb, var(--good) 15%, var(--surface))"
                    : trade.pl < 0
                      ? "color-mix(in srgb, var(--rose) 15%, var(--surface))"
                      : "var(--surface)",
                border: `1px solid ${
                  trade.pl > 0
                    ? "color-mix(in srgb, var(--good) 30%, var(--line))"
                    : trade.pl < 0
                      ? "color-mix(in srgb, var(--rose) 30%, var(--line))"
                      : "var(--line)"
                }`,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-muted">Net P&amp;L</span>
                {pctChange !== null && pctChange !== undefined && (
                  <span
                    className="rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums"
                    style={{
                      background: "var(--surface)",
                      color: pctChange >= 0 ? "var(--good)" : "var(--rose)",
                    }}
                  >
                    {pctText(pctChange)}
                  </span>
                )}
              </div>
              <div
                className="font-display mt-0.5 text-4xl leading-tight tabular-nums"
                style={{ color: trade.pl > 0 ? "var(--good)" : trade.pl < 0 ? "var(--rose)" : undefined }}
              >
                {trade.pl > 0 ? "+" : ""}
                {money(trade.pl, currency)}
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <span className="tag max-w-[140px] truncate px-2.5 py-0.5 text-xs font-semibold">{strategyName}</span>
                <div className="flex items-center gap-0.5" role="group" aria-label="Trade rating">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      aria-label={`Rate ${star} out of 5`}
                      onClick={() => patchExtraField("rating", rating === star ? 0 : star)}
                      className="px-0.5 text-lg leading-none transition hover:scale-110"
                      style={{ color: star <= rating ? "var(--butter-deep)" : "var(--line)" }}
                    >
                      ★
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Pill Sub-tabs */}
            <div className="flex gap-1 rounded-full p-1" style={{ background: "var(--surface-2)" }} role="tablist" aria-label="Trade details">
              {(
                [
                  ["stats", "Stats"],
                  ["notes", onOpenTradeDoc ? "Docs" : "Notes"],
                  ["photos", `Photos (${imgIds.length})`],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={sideTab === k}
                  onClick={() => setSideTab(k)}
                  className={`flex-1 rounded-full py-1.5 text-xs font-bold transition ${
                    sideTab === k ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>

            {sideTab === "stats" && (
              <div className="space-y-3.5">
                {/* Compact Box, Bigger Cuter Text with Zero Wasted Gap */}
                <div className="space-y-1.5">
                  {statCols.map((c) => (
                    <SideField key={`${trade.id}-${c.id}`} col={c} value={readValue(trade, c)} onCommit={(v) => patchCol(c, v)} />
                  ))}
                </div>

                {/* Price Levels — Always Visible by Default in Compact Cute Pastel Cards */}
                <div className="space-y-2 rounded-[20px] border border-line p-3" style={{ background: "var(--surface)" }}>
                  <div className="font-display text-base leading-none text-fg">Price levels</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="rounded-xl p-1.5" style={{ background: "var(--surface-2)" }}>
                      <label className="block text-[11px] font-bold text-muted" htmlFor="tz-entry">Entry</label>
                      <input
                        id="tz-entry"
                        key={`${trade.id}-entry-${String(mnqMeta.entry ?? "")}`}
                        className="mt-1 w-full rounded-lg bg-surface px-1.5 py-1 text-sm font-semibold text-fg tabular-nums outline-none ring-1 ring-transparent focus:ring-[var(--rose)]"
                        type="number"
                        step="any"
                        placeholder="—"
                        defaultValue={mnqMeta.entry != null ? String(mnqMeta.entry) : ""}
                        onBlur={(e) => patchMnqField("entry", e.target.value)}
                      />
                    </div>
                    <div className="rounded-xl p-1.5" style={{ background: "color-mix(in srgb, var(--good) 15%, var(--surface))" }}>
                      <label className="block text-[11px] font-bold" style={{ color: "var(--good)" }} htmlFor="tz-tgt">Target</label>
                      <input
                        id="tz-tgt"
                        key={`${trade.id}-tgt-${String(displayTarget ?? "")}`}
                        className="mt-1 w-full rounded-lg bg-surface px-1.5 py-1 text-sm font-semibold text-fg tabular-nums outline-none ring-1 ring-transparent focus:ring-[var(--good)]"
                        type="number"
                        step="any"
                        placeholder="—"
                        defaultValue={displayTarget != null ? String(displayTarget) : ""}
                        onBlur={(e) => patchMnqField("tgtPrice", e.target.value)}
                      />
                    </div>
                    <div className="rounded-xl p-1.5" style={{ background: "color-mix(in srgb, var(--rose) 15%, var(--surface))" }}>
                      <label className="block text-[11px] font-bold" style={{ color: "var(--rose)" }} htmlFor="tz-stop">Stop</label>
                      <input
                        id="tz-stop"
                        key={`${trade.id}-stop-${String(displayStop ?? "")}`}
                        className="mt-1 w-full rounded-lg bg-surface px-1.5 py-1 text-sm font-semibold text-fg tabular-nums outline-none ring-1 ring-transparent focus:ring-[var(--rose)]"
                        type="number"
                        step="any"
                        placeholder="—"
                        defaultValue={displayStop != null ? String(displayStop) : ""}
                        onBlur={(e) => patchMnqField("stopPrice", e.target.value)}
                      />
                    </div>
                  </div>

                  {(mnqMeta.plannedRisk != null || mnqMeta.plannedReward != null || mnqMeta.plannedRR != null) && (
                    <div className="space-y-1.5 border-t border-line pt-2.5 text-sm tabular-nums">
                      {mnqMeta.plannedReward != null && (
                        <div className="flex justify-between">
                          <span className="text-muted">Initial Target</span>
                          <span className="font-semibold" style={{ color: "var(--good)" }}>
                            {money(Number(mnqMeta.plannedReward), currency)}
                          </span>
                        </div>
                      )}
                      {mnqMeta.plannedRisk != null && (
                        <div className="flex justify-between">
                          <span className="text-muted">Trade Risk</span>
                          <span className="font-semibold" style={{ color: "var(--rose)" }}>
                            -{money(Math.abs(Number(mnqMeta.plannedRisk)), currency)}
                          </span>
                        </div>
                      )}
                      {mnqMeta.plannedRR != null && (
                        <div className="flex justify-between">
                          <span className="text-muted">Planned R</span>
                          <span className="font-semibold">{numText(Number(mnqMeta.plannedRR))}R</span>
                        </div>
                      )}
                      {mnqMeta.plannedRisk != null && Number(mnqMeta.plannedRisk) > 0 && (
                        <div className="flex justify-between">
                          <span className="text-muted">Realized R</span>
                          <span className="font-semibold">{numText(trade.pl / Number(mnqMeta.plannedRisk))}R</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {sideTab === "notes" && (
              <div className="space-y-4">
                {onOpenTradeDoc && (
                  <div className="space-y-2.5 rounded-[20px] border border-line p-3.5" style={{ background: "var(--surface)" }}>
                    <div className="font-display text-base text-fg">Daily Trade Log Page</div>
                    <p className="text-xs text-muted">
                      Open this trade’s full page in Docs Logger for images, fonts, sizes, dividers, tables, and PDF/Word export.
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void run(async () => { await onOpenTradeDoc(trade); })}
                      className="btn btn-sage btn-sm w-full"
                    >
                      View / Edit Full Docs →
                    </button>
                  </div>
                )}
                {noteCols.map((c) => {
                  const val = String(readValue(trade, c) ?? "");
                  return (
                    <div key={`${trade.id}-${c.id}`} className="space-y-1.5">
                      <div className="font-display text-base text-fg">{c.label}</div>
                      <TradeNotesEditor
                        key={`${trade.id}-${c.id}`}
                        value={val}
                        onSave={(html) => {
                          if (html !== val) patchCol(c, html);
                        }}
                      />
                    </div>
                  );
                })}
                {noteCols.length === 0 && !onOpenTradeDoc && (
                  <p className="py-4 text-center text-sm text-muted">Enable a Long text column in Columns to write notes here.</p>
                )}
              </div>
            )}

            {sideTab === "photos" && (
              <div className="space-y-3">
                <label className="btn btn-sage btn-sm w-full cursor-pointer py-2 text-sm">
                  {uploading ? "Uploading…" : "+ Add chart photo(s)"}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    disabled={uploading}
                    onChange={(e) => {
                      if (e.target.files) void addPhotos(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
                {imgIds.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted">No screenshots attached yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {imgIds.map((id, i) => (
                      <li
                        key={id}
                        className={`flex items-center gap-3 rounded-2xl border p-2.5 ${
                          i === safePhotoIdx ? "border-[var(--rose)] bg-surface" : "border-line"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setPhotoIdx(i)}
                          className="h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-line bg-surface-2"
                        >
                          {urls[id] && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={urls[id]} alt={`Chart ${i + 1}`} className="h-full w-full object-cover" />
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold">
                            Chart {i + 1} {i === 0 ? "· Main" : ""}
                          </div>
                          {i > 0 && (
                            <button type="button" className="text-xs font-medium text-rose hover:underline" onClick={() => void setCoverPhoto(id)}>
                              Set as main
                            </button>
                          )}
                        </div>
                        <button type="button" className="btn btn-sm btn-danger" disabled={uploading} onClick={() => void removePhoto(id)}>
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </aside>

          {/* RIGHT PANEL: HUGE Clean Chart Stage + Rich Trade Notes Card */}
          <section
            className={`glass flex min-h-[460px] flex-col overflow-hidden rounded-[26px] p-3.5 sm:min-h-[560px] lg:min-h-[660px] ${
              dragOver ? "ring-2 ring-[var(--rose)]" : ""
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files?.length) void addPhotos(e.dataTransfer.files);
            }}
          >
            {/* Minimal Gallery Header */}
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2">
                {imgIds.length > 0 ? (
                  <span className="rounded-full px-3 py-1 text-xs font-semibold tabular-nums text-muted" style={{ background: "var(--surface-2)" }}>
                    Chart {safePhotoIdx + 1} of {imgIds.length}
                  </span>
                ) : (
                  <span className="text-sm font-semibold text-muted">Chart Screenshots</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {imgIds.length > 1 && (
                  <>
                    <button
                      type="button"
                      className="btn btn-sm"
                      aria-label="Previous picture"
                      onClick={() => setPhotoIdx((i) => (i - 1 + imgIds.length) % imgIds.length)}
                    >
                      ‹ Prev
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      aria-label="Next picture"
                      onClick={() => setPhotoIdx((i) => (i + 1) % imgIds.length)}
                    >
                      Next ›
                    </button>
                  </>
                )}
                {activeImgUrl && (
                  <button type="button" className="btn btn-sm" onClick={() => setLightbox(true)}>
                    Expand
                  </button>
                )}
                <label className="btn btn-sage btn-sm cursor-pointer">
                  {uploading ? "Uploading…" : "+ Photo"}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    disabled={uploading}
                    onChange={(e) => {
                      if (e.target.files) void addPhotos(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
                {activeImgId && (
                  <button type="button" className="btn btn-sm btn-danger" disabled={uploading} onClick={() => void removePhoto(activeImgId)}>
                    Remove
                  </button>
                )}
              </div>
            </div>

            {/* HUGE Image Canvas */}
            <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-[22px] border border-line bg-black/5 dark:bg-black/35">
              {activeImgUrl ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeImgUrl}
                    alt={`${trade.market || "Trade"} screenshot ${safePhotoIdx + 1} of ${imgIds.length}`}
                    onClick={() => setLightbox(true)}
                    className="max-h-[70vh] w-full cursor-zoom-in object-contain"
                  />

                  {imgIds.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="Previous picture"
                        onClick={() => setPhotoIdx((i) => (i - 1 + imgIds.length) % imgIds.length)}
                        className="absolute top-1/2 left-3 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/50 text-xl text-white backdrop-blur-md transition hover:scale-105 hover:bg-black/75"
                      >
                        ‹
                      </button>
                      <button
                        type="button"
                        aria-label="Next picture"
                        onClick={() => setPhotoIdx((i) => (i + 1) % imgIds.length)}
                        className="absolute top-1/2 right-3 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/50 text-xl text-white backdrop-blur-md transition hover:scale-105 hover:bg-black/75"
                      >
                        ›
                      </button>
                    </>
                  )}
                </>
              ) : imgIds.length > 0 ? (
                <p className="p-8 text-sm text-muted">Loading screenshot…</p>
              ) : (
                <label className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-3 p-10 text-center transition hover:bg-black/5">
                  <div
                    className="flex h-16 w-16 items-center justify-center rounded-[20px] border border-line text-2xl shadow-sm"
                    style={{ background: "var(--surface)" }}
                  >
                    ✦
                  </div>
                  <div>
                    <p className="font-display text-xl">Drop your chart screenshot here</p>
                    <p className="mt-1 text-sm text-muted">Upload one or multiple timeframes — flip between them anytime.</p>
                  </div>
                  <span className="btn btn-sage btn-sm">{uploading ? "Uploading…" : "Choose image(s)"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    disabled={uploading}
                    onChange={(e) => {
                      if (e.target.files) void addPhotos(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </div>

            {/* Thumbnail Strip */}
            {imgIds.length > 1 && (
              <div className="mt-2.5 flex items-center gap-2 overflow-x-auto pb-0.5">
                {imgIds.map((id, i) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPhotoIdx(i)}
                    aria-label={`View screenshot ${i + 1}`}
                    className={`relative h-14 w-22 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                      i === safePhotoIdx ? "border-[var(--rose)] shadow-sm" : "border-transparent opacity-65 hover:opacity-100"
                    }`}
                  >
                    {urls[id] && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={urls[id]} alt={`Thumbnail ${i + 1}`} className="h-full w-full object-cover" />
                    )}
                    <span className="absolute right-1 bottom-1 rounded-full bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {i + 1}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Rich Text Notes / Full Docs Preview Card below the Chart */}
            {sideTab === "stats" && (() => {
              const linkedPageId = typeof trade.extra?.doc_page_id === "string" ? trade.extra.doc_page_id : null;
              const showRich = hasExplanation || !!linkedPageId;
              return (
                <div className="mt-3 rounded-[20px] border border-line px-4 py-3.5" style={{ background: "var(--surface)" }}>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-base text-fg">{onOpenTradeDoc ? "Trade Docs Note" : "Trade Notes"}</span>
                    <div className="flex items-center gap-2">
                      {onOpenTradeDoc ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void run(async () => { await onOpenTradeDoc(trade); })}
                          className="btn btn-sage btn-sm"
                        >
                          View docs →
                        </button>
                      ) : (
                        <button type="button" className="text-xs font-semibold text-rose hover:underline" onClick={() => setSideTab("notes")}>
                          {hasExplanation ? "Edit rich notes ✎" : "+ Write notes"}
                        </button>
                      )}
                    </div>
                  </div>
                  {showRich ? (
                    <TradeNotesPreview key={`${trade.id}-${linkedPageId ?? "html"}`} value={trade.explanation} docPageId={linkedPageId} />
                  ) : (
                    <button
                      type="button"
                      onClick={() => (onOpenTradeDoc ? void run(async () => { await onOpenTradeDoc(trade); }) : setSideTab("notes"))}
                      className="w-full rounded-xl border border-dashed border-line px-3 py-3 text-left text-sm text-muted transition hover:border-[var(--rose)] hover:text-fg"
                    >
                      {onOpenTradeDoc ? "+ Open full page in Docs Logger" : "+ Write notes"}
                    </button>
                  )}
                </div>
              );
            })()}
          </section>
        </div>
      )}

      {/* Fullscreen Lightbox */}
      {lightbox && activeImgUrl && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-black/90 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Full screen chart screenshot"
        >
          <div className="mb-3 flex items-center justify-between text-white">
            <span className="font-display text-lg">
              {trade?.market || "Chart"} · {safePhotoIdx + 1} / {imgIds.length}
            </span>
            <div className="flex items-center gap-2">
              {imgIds.length > 1 && (
                <>
                  <button
                    type="button"
                    className="rounded-full bg-white/15 px-3 py-1.5 text-sm hover:bg-white/25"
                    onClick={() => setPhotoIdx((i) => (i - 1 + imgIds.length) % imgIds.length)}
                  >
                    ‹ Prev
                  </button>
                  <button
                    type="button"
                    className="rounded-full bg-white/15 px-3 py-1.5 text-sm hover:bg-white/25"
                    onClick={() => setPhotoIdx((i) => (i + 1) % imgIds.length)}
                  >
                    Next ›
                  </button>
                </>
              )}
              <button
                type="button"
                aria-label="Close fullscreen"
                className="rounded-full bg-white/20 px-3 py-1.5 text-sm font-semibold hover:bg-white/30"
                onClick={() => setLightbox(false)}
              >
                ✕ Close
              </button>
            </div>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={activeImgUrl} alt="Full size chart" className="max-h-full max-w-full object-contain" />
          </div>
        </div>
      )}

      {colSettings && (
        <ColumnSettings
          scope={scope}
          columns={columns}
          onClose={() => setColSettings(false)}
          onSave={async (next) => {
            await onColumnsChange(next);
            setColSettings(false);
          }}
        />
      )}
      {dialog}
    </div>
  );
}

function SideField({
  col,
  value,
  onCommit,
}: {
  col: ColumnDef;
  value: unknown;
  onCommit: (v: unknown) => void;
}) {
  const strVal = value === null || value === undefined ? "" : String(value);
  const accentStyle =
    col.key === "result"
      ? strVal === "Win"
        ? { color: "var(--good)" }
        : strVal === "Loss"
          ? { color: "var(--rose)" }
          : undefined
      : col.key === "direction"
        ? strVal === "Buy"
          ? { color: "var(--good)" }
          : strVal === "Sell"
            ? { color: "var(--rose)" }
            : undefined
        : undefined;

  const inputCls =
    "w-full min-w-0 rounded-xl border border-transparent bg-surface-2/85 px-2 py-1 text-right text-[13px] font-semibold text-fg outline-none transition hover:border-line focus:border-[var(--rose)] focus:bg-surface";

  if (col.type === "date") {
    return (
      <div className="flex items-center justify-between gap-2 rounded-xl px-1 py-0.5 text-xs">
        <span className="shrink-0 text-xs font-medium text-muted">{col.label}</span>
        <input
          type="date"
          className="w-32 rounded-xl border border-transparent bg-surface-2/85 px-2 py-1 text-right text-xs font-semibold text-fg outline-none transition hover:border-line focus:border-[var(--rose)] focus:bg-surface"
          aria-label={col.label}
          value={strVal}
          onChange={(e) => onCommit(e.target.value)}
        />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[84px_1fr] items-center gap-2 rounded-xl px-1 py-0.5 text-[13px]">
      <span className="truncate text-xs font-medium text-muted" title={col.label}>{col.label}</span>
      {col.type === "select" ? (
        <select className={inputCls} style={accentStyle} aria-label={col.label} value={strVal} onChange={(e) => onCommit(e.target.value)}>
          <option value="">—</option>
          {(col.options ?? []).map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : col.type === "number" ? (
        <input
          type="number"
          step="any"
          className={`${inputCls} tabular-nums`}
          aria-label={col.label}
          defaultValue={strVal}
          onBlur={(e) => {
            if (e.target.value !== strVal) onCommit(e.target.value === "" ? null : e.target.value);
          }}
        />
      ) : (
        <input
          type="text"
          className={inputCls}
          aria-label={col.label}
          maxLength={col.key === "market" ? 40 : 200}
          defaultValue={strVal}
          onBlur={(e) => {
            if (e.target.value !== strVal) onCommit(e.target.value);
          }}
        />
      )}
    </div>
  );
}
