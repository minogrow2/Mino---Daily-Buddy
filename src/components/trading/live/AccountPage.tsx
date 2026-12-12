"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fmtDay, todayYMD } from "@/lib/dates";
import { useRows } from "../useRows";
import { ACCOUNT_TYPE_LABEL, useAccount, type Account } from "./useLiveData";
import type { FlexRow } from "../trades/FlexTable";
import { TradeZellaView, type TradeViewRow } from "../analytics/TradeZellaView";
import { MnqCalculatorModal } from "../mnq/MnqModalLazy";
import { countedPL, dailyStats, equitySeries, tradingDay, type TradeRow } from "@/lib/trading/metrics";
import { money, resolveColumns, type ColumnDef } from "@/lib/trading/columns";
import { PHASE_LABELS, presetForBalance, tradeImageIds } from "@/lib/trading/mnq";
import {
  DEFAULT_MNQ_PREFS,
  loadRemoteMnqStore,
  readLocalMnqStore,
  saveRemoteMnqStore,
  type MnqStoreState,
  type MnqStrategyPrefs,
} from "@/lib/trading/mnq-store";
import { defaultPrefsForAccount } from "@/lib/trading/mnq-rules";

const TabLoader = () => <div className="glass rounded-[24px] p-10 text-center text-sm text-muted">Loading…</div>;
const AccountForm = dynamic(() => import("./AccountForm").then((m) => m.AccountForm), { ssr: false });
const AccountDailyDoc = dynamic(() => import("./AccountDailyDoc").then((m) => m.AccountDailyDoc), { ssr: false, loading: TabLoader });
const LiveStatsView = dynamic(() => import("./LiveStatsView").then((m) => m.LiveStatsView), { ssr: false, loading: TabLoader });
const LiveRiskRulesView = dynamic(() => import("./LiveRiskRulesView").then((m) => m.LiveRiskRulesView), { ssr: false, loading: TabLoader });
const FlexTable = dynamic(() => import("../trades/FlexTable").then((m) => m.FlexTable), { ssr: false, loading: TabLoader });
const MonthCalendar = dynamic(() => import("../analytics/MonthCalendar").then((m) => m.MonthCalendar), { ssr: false, loading: TabLoader });
const DocLibrary = dynamic(() => import("../DocLibrary").then((m) => m.DocLibrary), { ssr: false, loading: TabLoader });
const DocEditor = dynamic(() => import("@/components/editor/DocEditor").then((m) => m.DocEditor), { ssr: false, loading: TabLoader });
import { ensureTradeDocPage } from "@/lib/trading/live-docs";
import { plainOf } from "@/lib/notes";
import { ErrorNote, useConfirm } from "@/components/ui/Modal";

type LiveTrade = TradeRow &
  TradeViewRow & {
    account_id: string;
    stop_loss: number | null;
    take_profit: number | null;
    fee: number;
  };

type RiskEvent = { id: string; kind: "breach_confirmed" | "status_change" | "note"; trading_day: string | null; detail: string; created_at: string };

type MainMode = "analytics" | "docs";
type AnalyticsTab = "trades" | "calendar" | "statistics" | "risk";
type TradesLayout = "tradezella" | "table";
type DocsSubTab = "daily" | "general";

const nowMs = () => Date.now();

export function AccountPage({ id }: { id: string }) {
  const router = useRouter();
  const sb = useMemo(() => createClient(), []);
  const { account, missing, error: accErr, reload: reloadAccount } = useAccount(id);
  const trades = useRows<LiveTrade>("live_trades", { field: "account_id", value: id }, [{ column: "trade_date" }, { column: "position" }]);
  const events = useRows<RiskEvent>("risk_events", { field: "account_id", value: id }, [{ column: "created_at", ascending: false }]);

  const [mainMode, setMainMode] = useState<MainMode>("analytics");
  const [tab, setTab] = useState<AnalyticsTab>("trades");
  const [tradesLayout, setTradesLayout] = useState<TradesLayout>("tradezella");
  const [selectedTradeId, setSelectedTradeId] = useState<string | null>(null);
  const [calDay, setCalDay] = useState<string | null>(null);
  const [docsSub, setDocsSub] = useState<DocsSubTab>("daily");
  const [targetDailyPageId, setTargetDailyPageId] = useState<string | null>(null);
  const [openGeneralDocId, setOpenGeneralDocId] = useState<string | null>(null);
  const [mnqOpen, setMnqOpen] = useState(false);
  const [accMenu, setAccMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mnqStore, setMnqStore] = useState<MnqStoreState>(() => readLocalMnqStore());
  const [nowTs, setNowTs] = useState(() => nowMs());
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { ask, dialog } = useConfirm();

  useEffect(() => {
    let alive = true;
    void loadRemoteMnqStore().then((remote) => {
      if (alive) setMnqStore(remote);
    });
    const onFocus = () => setNowTs(nowMs());
    window.addEventListener("focus", onFocus);
    return () => {
      alive = false;
      window.removeEventListener("focus", onFocus);
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, []);

  const prefKey = `live:${id}`;
  const accountDefaultPrefs = useMemo(
    () => (account ? defaultPrefsForAccount(account) : DEFAULT_MNQ_PREFS),
    [account],
  );
  const mnqPrefs: MnqStrategyPrefs = mnqStore.byStrategy[prefKey] ?? accountDefaultPrefs;

  const updateMnqPrefs = useCallback(
    (patch: Partial<MnqStrategyPrefs>) => {
      setMnqStore((prev) => {
        const cur = prev.byStrategy[prefKey] ?? accountDefaultPrefs;
        const next: MnqStoreState = {
          ...prev,
          byStrategy: {
            ...prev.byStrategy,
            [prefKey]: { ...cur, ...patch },
          },
        };
        if (saveTimer.current) clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(() => {
          void saveRemoteMnqStore(next);
        }, 350);
        return next;
      });
    },
    [accountDefaultPrefs, prefKey],
  );

  const rows = useMemo(() => trades.rows ?? [], [trades.rows]);
  const netRows = useMemo(
    () => (account ? rows.map((t) => ({ ...t, pl: countedPL(t, account.include_fees) })) : rows),
    [account, rows],
  );
  const today = account && trades.rows ? tradingDay(new Date(), account.reset_timezone, account.reset_time) : "";
  const columns = useMemo<ColumnDef[]>(() => (account ? resolveColumns(account.columns, "live") : []), [account]);
  const pctById = useMemo(() => {
    if (!account) return {};
    return Object.fromEntries(equitySeries(netRows, account.starting_balance).map((p) => [p.trade_id, p.pctChange]));
  }, [netRows, account]);
  const daily = useMemo(() => dailyStats(netRows), [netRows]);
  const dayTrades = useMemo(() => (calDay ? netRows.filter((t) => t.trade_date === calDay) : []), [calDay, netRows]);

  const fail = (e: { message: string } | null) => {
    if (e) throw new Error(e.message);
  };
  async function addRow(): Promise<string | void> {
    const { data, error } = await sb
      .from("live_trades")
      .insert({ account_id: id, trade_date: today || todayYMD(), position: rows.length })
      .select("id")
      .single();
    fail(error);
    await trades.reload();
    return data?.id ? String(data.id) : undefined;
  }
  async function patchRow(rowId: string, patch: Record<string, unknown>) {
    fail((await sb.from("live_trades").update(patch).eq("id", rowId)).error);
    await trades.reload();
  }
  async function deleteRows(ids: string[]) {
    fail((await sb.from("live_trades").delete().in("id", ids)).error);
    await trades.reload();
  }
  async function saveColumns(cols: ColumnDef[]) {
    fail((await sb.from("prop_accounts").update({ columns: cols }).eq("id", id)).error);
    await reloadAccount();
  }
  async function logEvent(kind: RiskEvent["kind"], detail: string) {
    fail((await sb.from("risk_events").insert({ account_id: id, kind, detail, trading_day: today || null })).error);
    await events.reload();
  }
  async function setStatus(next: Account["status"]) {
    if (!account || next === account.status) return;
    try {
      fail((await sb.from("prop_accounts").update({ status: next }).eq("id", id)).error);
      await logEvent("status_change", `Status changed from ${account.status} to ${next}.`);
      await reloadAccount();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not change the status.");
    }
  }
  async function setUnrealized(v: number) {
    try {
      fail((await sb.from("prop_accounts").update({ unrealized_pl: v }).eq("id", id)).error);
      await reloadAccount();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the open P/L.");
    }
  }
  async function confirmBreach() {
    if (!(await ask("Confirm that this account has breached a limit? The status will change to breached and the event will be logged.", "Confirm breach"))) return;
    try {
      fail((await sb.from("prop_accounts").update({ status: "breached" }).eq("id", id)).error);
      await logEvent("breach_confirmed", "Breach confirmed by the account owner.");
      await reloadAccount();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not record the breach.");
    }
  }
  async function addHistoryNote(text: string) {
    try {
      await logEvent("note", text);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the note.");
    }
  }
  async function graduateToFunded() {
    if (!account) return;
    if (!(await ask(`Mark “${account.firm_name}” Eval as Passed and create a fresh Funded account with $0 P/L?`, "Graduate to Funded"))) return;
    try {
      const startBal = account.starting_balance > 0 ? account.starting_balance : account.account_size;
      const preset = presetForBalance(startBal);
      const baseLabel = account.account_label.replace(/\s*\(?(eval|evaluation)\)?/gi, "").trim();
      const fundedLabel = baseLabel ? `${baseLabel} · Funded` : `${preset.label} Funded`;

      fail((await sb.from("prop_accounts").update({ status: "passed" }).eq("id", id)).error);
      await logEvent("status_change", "Passed Evaluation — graduated to Funded account");

      const { data: created, error: createErr } = await sb
        .from("prop_accounts")
        .insert({
          firm_name: account.firm_name,
          account_label: fundedLabel,
          account_type: account.account_type ?? "prop_firm",
          currency: account.currency,
          account_size: account.account_size,
          starting_balance: startBal,
          max_daily_loss: preset.fundedDailyLossLimit,
          max_daily_loss_pct: null,
          max_overall_loss: account.max_overall_loss ?? preset.rules.maxLoss,
          max_overall_loss_pct: null,
          drawdown_type: account.drawdown_type,
          daily_loss_basis: "account_size",
          include_floating: account.include_floating,
          include_fees: true,
          profit_target: preset.rules.fundedBufferTarget,
          max_trades_per_day: account.max_trades_per_day ?? preset.rules.maxTradesPerDay,
          reset_timezone: account.reset_timezone || "America/Chicago",
          reset_time: account.reset_time || "17:00",
          warn_low: account.warn_low,
          warn_high: account.warn_high,
          notes: account.notes,
        })
        .select("id")
        .single();
      fail(createErr);
      const newId = created?.id ? String(created.id) : "";
      if (!newId) return;

      const fundedPrefs: MnqStrategyPrefs = {
        ...mnqPrefs,
        baseRisk: String(preset.evalBaseRisk),
        fundedBaseRisk: String(preset.fundedBaseRisk),
        overrideLockout: false,
        balanceOffset: 0,
        highOverride: null,
        bestOverride: null,
        rules: {
          ...mnqPrefs.rules,
          startBalance: startBal,
          profitTarget: preset.rules.fundedBufferTarget,
          maxLoss: account.max_overall_loss ?? preset.rules.maxLoss,
          phase: "funded",
          dailyLossLimit: preset.fundedDailyLossLimit,
          dailyProfitCap: preset.rules.dailyProfitCap,
          fundedBufferTarget: preset.rules.fundedBufferTarget,
          minPostPayoutBuffer: preset.rules.minPostPayoutBuffer,
          qualifyingDayMin: preset.rules.qualifyingDayMin,
          qualifyingDaysTarget: preset.rules.qualifyingDaysTarget,
        },
      };
      const nextStore: MnqStoreState = {
        ...mnqStore,
        byStrategy: { ...mnqStore.byStrategy, [`live:${newId}`]: fundedPrefs },
      };
      await saveRemoteMnqStore(nextStore);
      router.push(`/goals/finance-trading/live/accounts/${newId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not graduate account to Funded.");
    }
  }
  async function removeAccount() {
    if (!account) return;
    if (!(await ask(`Delete “${account.firm_name}” and all its trades, docs, and history? This can’t be undone.`))) return;
    const { error } = await sb.from("prop_accounts").delete().eq("id", id);
    if (error) return setError(error.message);
    router.push("/goals/finance-trading/live");
  }

  /** Opens (or lazily creates) this trade's dedicated page inside the account's piled-up Daily Trade Log doc. */
  async function openTradeDoc(trade: TradeViewRow) {
    if (!account) return;
    setError(null);
    const title = account.account_label ? `${account.firm_name} (${account.account_label})` : account.firm_name;
    const { pageId } = await ensureTradeDocPage(account.id, title, account.currency, trade);
    await trades.reload();
    setTargetDailyPageId(pageId);
    setDocsSub("daily");
    setMainMode("docs");
  }

  function openTradeInViewer(tradeId: string) {
    setSelectedTradeId(tradeId);
    setTradesLayout("tradezella");
    setTab("trades");
    setMainMode("analytics");
  }

  if (missing) {
    return (
      <div className="mx-auto max-w-xl p-10 text-center">
        <p className="mb-4">This account doesn’t exist or isn’t yours.</p>
        <Link className="btn" href="/goals/finance-trading/live">← Live Trading</Link>
      </div>
    );
  }
  if (!account) {
    return <div className="p-10 text-center text-sm text-muted">{accErr ? <ErrorNote error={accErr} /> : "Opening account…"}</div>;
  }

  const accTypeLabel = ACCOUNT_TYPE_LABEL[account.account_type ?? "prop_firm"];
  const accountTitle = account.account_label ? `${account.firm_name} · ${account.account_label}` : account.firm_name;

  return (
    <div className="ft-bg">
      <main className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
        {/* Account Header: bigger account name with <- Live Trading stacked above Prop Firm / status / size */}
        <header className="glass flex flex-wrap items-center justify-between gap-3 rounded-[24px] p-4 sm:px-5">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">
            <h1 className="font-display truncate text-3xl leading-tight sm:text-4xl">{account.firm_name}</h1>
            <div className="flex flex-col items-start gap-1">
              <Link
                href="/goals/finance-trading/live"
                className="inline-flex items-center rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11px] font-medium text-muted transition hover:text-fg"
              >
                ← Live Trading
              </Link>
              <div className="flex flex-wrap items-center gap-2">
                <span className="tag">{PHASE_LABELS[mnqPrefs.rules.phase]}</span>
                <span className="tag">{accTypeLabel}</span>
                <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize text-muted" style={{ background: "var(--surface-2)" }}>
                  {account.status}
                </span>
                <span className="text-xs text-muted sm:text-sm">
                  {account.account_label ? `${account.account_label} · ` : ""}
                  {money(account.account_size, account.currency)}
                  {account.profit_target ? ` · Goal ${money(account.profit_target, account.currency)}` : ""}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button type="button" className="btn btn-sage btn-sm" onClick={() => setMnqOpen(true)}>
              MNQ Sizer
            </button>
            <div className="relative">
              <button
                type="button"
                className="btn btn-sm"
                aria-label="Account options"
                aria-expanded={accMenu}
                onClick={() => setAccMenu((v) => !v)}
              >
                ⋯
              </button>
              {accMenu && (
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
                      setAccMenu(false);
                      setEditing(true);
                    }}
                  >
                    Full account wizard
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-fg hover:bg-surface-2"
                    onClick={() => {
                      setAccMenu(false);
                      void setStatus(account.status === "archived" ? "active" : "archived");
                    }}
                  >
                    {account.status === "archived" ? "Restore account" : "Archive account"}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-rose hover:bg-surface-2"
                    onClick={() => {
                      setAccMenu(false);
                      void removeAccount();
                    }}
                  >
                    Delete account
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <ErrorNote error={error ?? trades.error ?? events.error} />

        {/* Primary Workspace Switcher: Analytics vs. Docs Logger */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="glass inline-flex rounded-full p-1" role="tablist" aria-label="Account workspace">
            {(
              [
                ["analytics", "Analytics"],
                ["docs", "Docs Logger"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={mainMode === k}
                onClick={() => setMainMode(k)}
                className={`rounded-full px-5 py-1.5 text-sm font-semibold transition ${
                  mainMode === k ? "text-white shadow-sm" : "text-muted hover:text-fg"
                }`}
                style={mainMode === k ? { background: "var(--sage-deep)" } : undefined}
              >
                {label}
              </button>
            ))}
          </div>

          {mainMode === "analytics" && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="glass inline-flex flex-wrap rounded-full p-1" role="tablist" aria-label="Analytics sections">
                {(
                  [
                    ["trades", "Trades"],
                    ["calendar", "Calendar"],
                    ["statistics", "Statistics"],
                    ["risk", "Risk & Rules"],
                  ] as const
                ).map(([k, l]) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={tab === k}
                    onClick={() => setTab(k)}
                    className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                      tab === k ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>

              {tab === "trades" && (
                <div className="glass inline-flex rounded-full p-1" role="group" aria-label="Trade layout">
                  {(
                    [
                      ["tradezella", "TradeZella"],
                      ["table", "Table"],
                    ] as const
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={tradesLayout === mode}
                      onClick={() => setTradesLayout(mode)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                        tradesLayout === mode ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {mainMode === "docs" && !openGeneralDocId && (
            <div className="glass inline-flex rounded-full p-1" role="tablist" aria-label="Document section">
              {(
                [
                  ["daily", "Daily Trade Log"],
                  ["general", "General Journal"],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={docsSub === k}
                  onClick={() => setDocsSub(k)}
                  className={`rounded-full px-4 py-1 text-xs font-semibold transition ${
                    docsSub === k ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ANALYTICS WORKSPACE */}
        {mainMode === "analytics" && (
          <>
            {tab === "trades" &&
              (trades.rows === null ? (
                <p className="py-10 text-center text-sm text-muted">Loading trades…</p>
              ) : tradesLayout === "tradezella" ? (
                <TradeZellaView
                  scope="live"
                  strategyName={accountTitle}
                  columns={columns}
                  rows={rows}
                  urls={trades.urls}
                  pctById={pctById}
                  currency={account.currency}
                  selectedTradeId={selectedTradeId}
                  onSelectTradeId={setSelectedTradeId}
                  onColumnsChange={saveColumns}
                  onCreate={addRow}
                  onPatch={patchRow}
                  onDelete={deleteRows}
                  onOpenTradeDoc={openTradeDoc}
                />
              ) : (
                <FlexTable
                  scope="live"
                  columns={columns}
                  rows={rows as FlexRow[]}
                  urls={trades.urls}
                  pctById={pctById}
                  currency={account.currency}
                  csvName={`${account.firm_name} live trades`}
                  onColumnsChange={saveColumns}
                  onCreate={async () => {
                    await addRow();
                  }}
                  onPatch={patchRow}
                  onDelete={deleteRows}
                  onInspectRow={openTradeInViewer}
                />
              ))}

            {tab === "calendar" && trades.rows !== null && today && (
              <div className="space-y-4">
                <div className="glass rounded-[24px] p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-2xl">Monthly Trade Calendar</h3>
                    <button type="button" className="btn btn-sage btn-sm" onClick={() => setMnqOpen(true)}>
                      Log via MNQ Sizer
                    </button>
                  </div>
                  <MonthCalendar
                    daily={daily}
                    today={today}
                    initialYm={today.slice(0, 7)}
                    selected={calDay}
                    onSelect={(d) => setCalDay(d === calDay ? null : d)}
                    currency={account.currency}
                  />
                </div>

                {calDay && (
                  <div className="glass rounded-[24px] p-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-display text-xl">
                        {fmtDay(calDay, { weekday: "long", month: "short", day: "numeric", year: "numeric" })}
                      </h4>
                      {daily[calDay] && (
                        <span
                          className="font-display text-xl tabular-nums"
                          style={{
                            color: daily[calDay].net > 0 ? "var(--good)" : daily[calDay].net < 0 ? "var(--rose)" : "var(--muted)",
                          }}
                        >
                          {daily[calDay].net > 0 ? "+" : ""}
                          {money(daily[calDay].net, account.currency)}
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
                              className="group flex flex-col overflow-hidden rounded-[22px] border border-line text-left transition hover:border-[var(--rose)] hover:shadow-md"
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
                              <div className="flex flex-1 flex-col gap-1 p-3.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-display text-base">{t.market || "Trade"}</span>
                                  <span
                                    className="font-semibold tabular-nums"
                                    style={{ color: t.pl > 0 ? "var(--good)" : t.pl < 0 ? "var(--rose)" : "var(--muted)" }}
                                  >
                                    {t.pl > 0 ? "+" : ""}
                                    {money(t.pl, account.currency)}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                                  {t.result && <span className="tag">{t.result}</span>}
                                  {t.direction && <span>{t.direction}</span>}
                                  {t.lot_size != null && <span>· {t.lot_size} qty</span>}
                                </div>
                                {plainOf(t.explanation) && (
                                  <p className="mt-1 line-clamp-2 text-xs text-muted">{plainOf(t.explanation)}</p>
                                )}
                                <span className="mt-auto pt-2 text-xs font-semibold text-rose">Open trade →</span>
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

            {tab === "statistics" && trades.rows !== null && (
              <LiveStatsView
                account={account}
                trades={rows}
                prefs={mnqPrefs}
                nowTs={nowTs}
                onUpdatePrefs={updateMnqPrefs}
                onOpenCalendar={() => setTab("calendar")}
                onOpenCalculator={() => setMnqOpen(true)}
              />
            )}

            {tab === "risk" && trades.rows !== null && (
              <LiveRiskRulesView
                account={account}
                trades={rows}
                events={events.rows}
                prefs={mnqPrefs}
                nowTs={nowTs}
                onUpdatePrefs={updateMnqPrefs}
                onAccountSaved={reloadAccount}
                onStatus={setStatus}
                onUnrealized={setUnrealized}
                onConfirmBreach={confirmBreach}
                onAddHistoryNote={addHistoryNote}
                onGraduateToFunded={graduateToFunded}
              />
            )}
          </>
        )}

        {/* INTEGRATED DOCS LOGGER: Piled-Up Daily Trade Log (1 page per trade + no-trade days) + Separate General Journal */}
        {mainMode === "docs" && (
          <div className="glass rounded-[24px] p-4 sm:p-6">
            {docsSub === "daily" ? (
              <AccountDailyDoc
                accountId={account.id}
                accountTitle={accountTitle}
                trades={rows}
                initialPageId={targetDailyPageId}
                onClearInitialPage={() => setTargetDailyPageId(null)}
                onSyncTradeSummary={async (tradeId, plainSummary) => {
                  await sb.from("live_trades").update({ explanation: plainSummary }).eq("id", tradeId);
                  await trades.reload();
                }}
                onOpenTrade={openTradeInViewer}
                onOpenCalculator={() => setMnqOpen(true)}
              />
            ) : openGeneralDocId ? (
              <DocEditor
                key={openGeneralDocId}
                documentId={openGeneralDocId}
                backLabel="General Journal"
                onBack={() => setOpenGeneralDocId(null)}
                onOpenCalculator={() => setMnqOpen(true)}
              />
            ) : (
              <div className="space-y-3">
                <h2 className="font-display text-2xl">General Journal</h2>
                <DocLibrary kind="live_note" accountId={account.id} noun="journal doc" onOpenDoc={setOpenGeneralDocId} />
              </div>
            )}
          </div>
        )}
      </main>

      {mnqOpen && (
        <MnqCalculatorModal
          mode="live"
          onClose={() => {
            setMnqOpen(false);
            // Reload mnqStore in case Size/Log prefs changed inside the popup
            setMnqStore(readLocalMnqStore());
          }}
          liveAccounts={[account]}
          activeAccountId={account.id}
          trades={rows}
          onTradesChanged={() => trades.reload()}
          onOpenCalendar={() => {
            setMainMode("analytics");
            setTab("calendar");
          }}
          onOpenRules={() => {
            setMainMode("analytics");
            setTab("risk");
          }}
        />
      )}

      {editing && (
        <AccountForm
          account={account}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            reloadAccount();
          }}
        />
      )}
      {dialog}
    </div>
  );
}
