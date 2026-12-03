"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fmtDay, todayYMD } from "@/lib/dates";
import { useRows } from "../useRows";
import { FlexTable } from "../trades/FlexTable";
import { AnalyticsView } from "./AnalyticsView";
import { MonthCalendar } from "./MonthCalendar";
import { TradeZellaView, type BacktestTradeRow } from "./TradeZellaView";
import { StrategyForm, type Strategy } from "./StrategyForm";
import { MnqCalculatorModal } from "../mnq/MnqCalculatorModal";
import { money, numText, pctText, resolveColumns, type ColumnDef } from "@/lib/trading/columns";
import { dailyStats, equitySeries, summarize } from "@/lib/trading/metrics";
import { tradeImageIds } from "@/lib/trading/mnq";
import { ErrorNote, useConfirm } from "@/components/ui/Modal";

type Tab = "trades" | "calendar" | "analytics" | "compare";
type TradesMode = "tradezella" | "table";

export function AnalyticsHome() {
  const sb = useMemo(() => createClient(), []);
  const strategies = useRows<Strategy>("strategies", null, [{ column: "created_at" }]);
  const trades = useRows<BacktestTradeRow>("backtest_trades", null, [{ column: "trade_date" }, { column: "position" }]);
  const [selId, setSelId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [tab, setTab] = useState<Tab>("trades");
  const [tradesMode, setTradesMode] = useState<TradesMode>("tradezella");
  const [selectedTradeId, setSelectedTradeId] = useState<string | null>(null);
  const [calDay, setCalDay] = useState<string | null>(null);
  const [mnqOpen, setMnqOpen] = useState(false);
  const [editing, setEditing] = useState<Strategy | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { ask, dialog } = useConfirm();

  const all = strategies.rows ?? [];
  const list = all.filter((s) => showArchived || s.status === "active");
  const sel = list.find((s) => s.id === selId) ?? list[0] ?? null;
  const loadError = strategies.error ?? trades.error;

  const mine = useMemo(() => (sel && trades.rows ? trades.rows.filter((t) => t.strategy_id === sel.id) : []), [sel, trades.rows]);
  const columns = useMemo<ColumnDef[]>(() => (sel ? resolveColumns(sel.columns, "backtest") : []), [sel]);
  const pctById = useMemo(() => {
    if (!sel) return {};
    return Object.fromEntries(equitySeries(mine, sel.starting_balance).map((p) => [p.trade_id, p.pctChange]));
  }, [mine, sel]);
  const daily = useMemo(() => dailyStats(mine), [mine]);
  const dayTrades = useMemo(() => (calDay ? mine.filter((t) => t.trade_date === calDay) : []), [calDay, mine]);
  const compare = useMemo(
    () => list.map((s) => ({ s, sum: summarize((trades.rows ?? []).filter((t) => t.strategy_id === s.id), s.starting_balance) })),
    [list, trades.rows],
  );

  async function addRow(): Promise<string | void> {
    if (!sel) return;
    const { data, error } = await sb
      .from("backtest_trades")
      .insert({ strategy_id: sel.id, trade_date: todayYMD(), position: mine.length })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    await trades.reload();
    return data?.id ? String(data.id) : undefined;
  }
  async function patchRow(id: string, patch: Record<string, unknown>) {
    const { error } = await sb.from("backtest_trades").update(patch).eq("id", id);
    if (error) throw new Error(error.message);
    await trades.reload();
  }
  async function deleteRows(ids: string[]) {
    const { error } = await sb.from("backtest_trades").delete().in("id", ids);
    if (error) throw new Error(error.message);
    await trades.reload();
  }
  async function saveColumns(cols: ColumnDef[]) {
    if (!sel) return;
    const { error } = await sb.from("strategies").update({ columns: cols }).eq("id", sel.id);
    if (error) throw new Error(error.message);
    await strategies.reload();
  }
  async function setStatus(s: Strategy, status: "active" | "archived") {
    const { error } = await sb.from("strategies").update({ status }).eq("id", s.id);
    if (error) return setError(error.message);
    setError(null);
    strategies.reload();
  }
  async function removeStrategy(s: Strategy) {
    const n = (trades.rows ?? []).filter((t) => t.strategy_id === s.id).length;
    const msg = n
      ? `Delete “${s.name}” and its ${n} trade${n === 1 ? "" : "s"}? This can’t be undone. Archive it instead to keep the records.`
      : `Delete “${s.name}”? This can’t be undone.`;
    if (!(await ask(msg))) return;
    const { error } = await sb.from("strategies").delete().eq("id", s.id);
    if (error) return setError(error.message);
    setSelId(null);
    strategies.reload();
    trades.reload();
  }

  function openTradeInViewer(tradeId: string) {
    setSelectedTradeId(tradeId);
    setTradesMode("tradezella");
    setTab("trades");
  }

  return (
    <div className="ft-bg">
      <main className="mx-auto max-w-7xl space-y-5 p-4 sm:p-8">
        <header className="glass overflow-hidden">
          <div className="relative h-32 sm:h-40">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/img/ft/analytics.webp" alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-black/10" />
            <div className="relative flex h-full flex-col justify-end p-5 text-white">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Link href="/goals/finance-trading" className="w-fit rounded-full bg-white/20 px-3 py-1 text-xs backdrop-blur-md hover:bg-white/30">
                  ← Finance Trading
                </Link>
                <Link href="/goals/finance-trading/backtesting" className="w-fit rounded-full bg-white/20 px-3 py-1 text-xs backdrop-blur-md hover:bg-white/30">
                  Backtesting Logger →
                </Link>
              </div>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h1 className="font-display text-3xl sm:text-4xl">Backtesting Analytics</h1>
                <button
                  type="button"
                  onClick={() => setMnqOpen(true)}
                  className="rounded-full border border-white/30 bg-white/20 px-4 py-1.5 text-sm font-medium text-white backdrop-blur-md transition hover:bg-white/30"
                >
                  🧮 MNQ Position Sizer
                </button>
              </div>
            </div>
          </div>
          <p className="p-4 text-sm text-muted">
            Each strategy keeps its own trades, chart screenshots, calendar, and statistics. Inspect trades with big chart visuals or switch to the table anytime.
          </p>
        </header>

        <ErrorNote error={loadError ?? error} />

        {strategies.rows === null ? (
          <p className="py-10 text-center text-sm text-muted">Loading…</p>
        ) : (
          <>
            <section className="glass flex flex-wrap items-center gap-2 p-3" aria-label="Strategies">
              {list.map((s) => (
                <button
                  key={s.id}
                  aria-pressed={sel?.id === s.id}
                  onClick={() => {
                    setSelId(s.id);
                    setSelectedTradeId(null);
                    setCalDay(null);
                  }}
                  className={`rounded-full px-3 py-1.5 text-sm transition ${sel?.id === s.id ? "text-white" : "text-muted hover:text-fg"}`}
                  style={sel?.id === s.id ? { background: "var(--sage-deep)" } : { background: "var(--sage-fill)" }}
                >
                  {s.name}
                  {s.status === "archived" ? " · archived" : ""}
                </button>
              ))}
              {list.length === 0 && (
                <span className="text-sm text-muted">
                  {showArchived ? "No strategies yet." : "No active strategies. Create one to start."}
                </span>
              )}
              <label className="ml-auto flex items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => setShowArchived(e.target.checked)}
                  className="accent-[var(--sage-deep)]"
                />{" "}
                Show archived
              </label>
              <button className="btn btn-sage btn-sm" onClick={() => setEditing("new")}>
                + New strategy
              </button>
            </section>

            {!sel ? (
              <div className="glass p-10 text-center">
                <p className="font-display text-xl">Create your first strategy</p>
                <p className="mt-1 text-sm text-muted">Each strategy gets its own trade journal, screenshots, monthly calendar, and MNQ sizer memory.</p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-2xl">{sel.name}</h2>
                  {sel.category && <span className="tag">{sel.category}</span>}
                  <span className="text-sm text-muted">Starting balance {money(sel.starting_balance, sel.currency)}</span>
                  <div className="ml-auto flex flex-wrap gap-2">
                    <button className="btn btn-sage btn-sm" onClick={() => setMnqOpen(true)}>
                      🧮 MNQ Calculator
                    </button>
                    <button className="btn btn-sm" onClick={() => setEditing(sel)}>
                      Edit
                    </button>
                    <button className="btn btn-sm" onClick={() => setStatus(sel, sel.status === "active" ? "archived" : "active")}>
                      {sel.status === "active" ? "Archive" : "Restore"}
                    </button>
                    <button className="btn btn-sm btn-danger" onClick={() => removeStrategy(sel)}>
                      Delete
                    </button>
                  </div>
                </div>
                {sel.description && <p className="text-sm text-muted">{sel.description}</p>}

                {/* Section Tabs + View Mode Switcher */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="glass inline-flex flex-wrap p-1" role="tablist" aria-label="Analytics sections">
                    {(
                      [
                        ["trades", "Trades"],
                        ["calendar", "Calendar"],
                        ["analytics", "Statistics"],
                        ["compare", "Compare strategies"],
                      ] as const
                    ).map(([k, l]) => (
                      <button
                        key={k}
                        role="tab"
                        aria-selected={tab === k}
                        onClick={() => setTab(k)}
                        className={`rounded-full px-4 py-1.5 text-sm transition ${tab === k ? "text-white" : "text-muted hover:text-fg"}`}
                        style={tab === k ? { background: "var(--sage-deep)" } : undefined}
                      >
                        {l}
                      </button>
                    ))}
                  </div>

                  {tab === "trades" && (
                    <div className="glass inline-flex p-1" role="group" aria-label="Trade layout">
                      {(
                        [
                          ["tradezella", "TradeZella view"],
                          ["table", "Table view"],
                        ] as const
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={tradesMode === mode}
                          onClick={() => setTradesMode(mode)}
                          className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                            tradesMode === mode ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {tab === "trades" && tradesMode === "tradezella" && (
                  <TradeZellaView
                    strategyName={sel.name}
                    columns={columns}
                    rows={mine}
                    urls={trades.urls}
                    pctById={pctById}
                    currency={sel.currency}
                    selectedTradeId={selectedTradeId}
                    onSelectTradeId={setSelectedTradeId}
                    onColumnsChange={saveColumns}
                    onCreate={addRow}
                    onPatch={patchRow}
                    onDelete={deleteRows}
                  />
                )}

                {tab === "trades" && tradesMode === "table" && (
                  <FlexTable
                    scope="backtest"
                    columns={columns}
                    rows={mine}
                    urls={trades.urls}
                    pctById={pctById}
                    currency={sel.currency}
                    csvName={`${sel.name} backtest trades`}
                    onColumnsChange={saveColumns}
                    onCreate={async () => {
                      await addRow();
                    }}
                    onPatch={patchRow}
                    onDelete={deleteRows}
                    onInspectRow={openTradeInViewer}
                  />
                )}

                {tab === "calendar" && trades.rows !== null && (
                  <div className="space-y-4">
                    <div className="glass p-5">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display text-2xl">Monthly Trade Calendar</h3>
                          <p className="text-xs text-muted">
                            Green is a profitable day, rose is a losing day. Tap any day to inspect its trades and screenshots.
                          </p>
                        </div>
                        <button type="button" className="btn btn-sage btn-sm" onClick={() => setMnqOpen(true)}>
                          🧮 Log via MNQ Sizer
                        </button>
                      </div>
                      <MonthCalendar
                        daily={daily}
                        today={todayYMD()}
                        initialYm={todayYMD().slice(0, 7)}
                        selected={calDay}
                        onSelect={(d) => setCalDay(d === calDay ? null : d)}
                        currency={sel.currency}
                      />
                    </div>

                    {calDay && (
                      <div className="glass p-5">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <h4 className="font-display text-xl">
                            {fmtDay(calDay, { weekday: "long", month: "short", day: "numeric", year: "numeric" })}
                          </h4>
                          {daily[calDay] && (
                            <span
                              className="font-display text-xl tabular-nums"
                              style={{
                                color:
                                  daily[calDay].net > 0
                                    ? "var(--good)"
                                    : daily[calDay].net < 0
                                      ? "var(--rose)"
                                      : "var(--muted)",
                              }}
                            >
                              {daily[calDay].net > 0 ? "+" : ""}
                              {money(daily[calDay].net, sel.currency)}
                            </span>
                          )}
                        </div>
                        {dayTrades.length === 0 ? (
                          <p className="py-4 text-sm text-muted">No trades logged on this day.</p>
                        ) : (
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {dayTrades.map((t) => {
                              const imgs = tradeImageIds(t);
                              const cover = imgs[0] ? trades.urls[imgs[0]] : undefined;
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => openTradeInViewer(t.id)}
                                  className="group flex flex-col overflow-hidden rounded-2xl border border-line text-left transition hover:border-[var(--rose)] hover:shadow-md"
                                  style={{ background: "var(--surface)" }}
                                >
                                  <div className="relative h-36 w-full overflow-hidden bg-black/5 dark:bg-black/30">
                                    {cover ? (
                                      /* eslint-disable-next-line @next/next/no-img-element */
                                      <img src={cover} alt={`${t.market || "Trade"} chart`} className="h-full w-full object-cover transition group-hover:scale-[1.02]" />
                                    ) : (
                                      <div className="flex h-full items-center justify-center text-xs text-muted">No chart screenshot</div>
                                    )}
                                    {imgs.length > 1 && (
                                      <span className="absolute right-2 bottom-2 rounded-full bg-black/65 px-2 py-0.5 text-[11px] font-medium text-white">
                                        {imgs.length} pics
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex flex-1 flex-col gap-1 p-3">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-display text-base">{t.market || "Trade"}</span>
                                      <span
                                        className="font-semibold tabular-nums"
                                        style={{ color: t.pl > 0 ? "var(--good)" : t.pl < 0 ? "var(--rose)" : "var(--muted)" }}
                                      >
                                        {t.pl > 0 ? "+" : ""}
                                        {money(t.pl, sel.currency)}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                                      {t.result && <span className="tag">{t.result}</span>}
                                      {t.direction && <span>{t.direction}</span>}
                                      {t.lot_size != null && <span>· {t.lot_size} lots</span>}
                                    </div>
                                    {t.explanation && (
                                      <p className="mt-1 line-clamp-2 text-xs text-muted">{t.explanation}</p>
                                    )}
                                    <span className="mt-auto pt-2 text-xs font-semibold text-rose">Open in TradeZella →</span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {tab === "analytics" && trades.rows !== null && (
                  <AnalyticsView
                    trades={mine}
                    startingBalance={sel.starting_balance}
                    currency={sel.currency}
                    today={todayYMD()}
                    profitTarget={sel.target_pl}
                    hideCalendar
                    onOpenCalendar={() => setTab("calendar")}
                  />
                )}

                {tab === "compare" && (
                  <div className="glass overflow-x-auto p-4">
                    <p className="mb-3 text-sm text-muted">Each row uses only that strategy’s trades and starting balance.</p>
                    <table className="w-full min-w-max text-sm">
                      <thead>
                        <tr className="text-left text-xs text-muted">
                          <th className="px-2 py-2">Strategy</th>
                          <th className="px-2 py-2">Trades</th>
                          <th className="px-2 py-2">Win rate</th>
                          <th className="px-2 py-2">Net P/L</th>
                          <th className="px-2 py-2">Profit factor</th>
                          <th className="px-2 py-2">Growth</th>
                        </tr>
                      </thead>
                      <tbody>
                        {compare.map(({ s, sum }) => (
                          <tr key={s.id} className="border-t border-line">
                            <td className="px-2 py-2">
                              <button
                                className="font-medium hover:underline"
                                onClick={() => {
                                  setSelId(s.id);
                                  setSelectedTradeId(null);
                                  setTab("trades");
                                }}
                              >
                                {s.name}
                              </button>
                            </td>
                            <td className="px-2 py-2">{sum.total}</td>
                            <td className="px-2 py-2">{sum.winRate === null ? "—" : `${sum.winRate.toFixed(1)}%`}</td>
                            <td className="px-2 py-2">{money(sum.netPL, s.currency)}</td>
                            <td className="px-2 py-2">{sum.profitFactor === "infinite" ? "∞" : numText(sum.profitFactor)}</td>
                            <td className="px-2 py-2">{pctText(sum.growthPct)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {compare.length === 0 && <p className="py-6 text-center text-sm text-muted">No strategies to compare yet.</p>}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </main>

      {mnqOpen && (
        <MnqCalculatorModal
          onClose={() => setMnqOpen(false)}
          strategies={list}
          trades={trades.rows ?? []}
          activeStrategyId={sel?.id ?? null}
          onSelectStrategy={(id) => {
            setSelId(id);
            setSelectedTradeId(null);
          }}
          onTradesChanged={() => trades.reload()}
          onOpenCalendar={() => setTab("calendar")}
        />
      )}

      {editing && (
        <StrategyForm
          strategy={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(id) => {
            setEditing(null);
            setSelId(id);
            strategies.reload();
          }}
        />
      )}
      {dialog}
    </div>
  );
}
