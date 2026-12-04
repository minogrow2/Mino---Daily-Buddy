"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Account } from "./useLiveData";
import {
  DRAWDOWN_LABELS,
  FLEX_50K,
  PROP_PRESETS,
  TIER_NAMES,
  TIER_ORDER,
  TIER_TITLES,
  accountSnapshot,
  bufferPlanFor,
  fmtPts,
  fmtSignedUsd,
  fmtUsd,
  replayStrategyTrades,
  round2,
  sizeByStop,
  type DrawdownType,
  type PropPreset,
  type ReplayTradeInput,
  type ReplayedTrade,
  type Rules,
  type Tier,
} from "@/lib/trading/mnq";
import type { MnqRuleOverrides, MnqStrategyPrefs } from "@/lib/trading/mnq-store";
import { countedPL, monthlyTotals, sessionStats, summarize, type TradeRow } from "@/lib/trading/metrics";
import { money, numText } from "@/lib/trading/columns";
import { MonthlyChart, SessionChart } from "../analytics/Charts";
import { fmtStamp } from "@/lib/dates";
import { ErrorNote } from "@/components/ui/Modal";

const STOP_TABLE = [5, 8, 10, 12, 15, 20, 25, 30, 40, 50];

function parseNum(v: string): number {
  const n = parseFloat(String(v).replace(/[,$\s%]/g, ""));
  return Number.isFinite(n) ? n : NaN;
}

/** Derives unified MNQ Rules strictly from the prop firm account + MNQ fine-tuning prefs. */
export function buildLiveAccountRules(account: Account, prefs: MnqStrategyPrefs): Rules {
  const rp = prefs.rules;
  const startBalance = account.starting_balance > 0 ? account.starting_balance : account.account_size;
  const maxLoss =
    account.max_overall_loss ??
    (account.max_overall_loss_pct != null ? Math.round((account.max_overall_loss_pct / 100) * account.account_size) : rp.maxLoss);
  const dailyLossLimit =
    account.max_daily_loss ??
    (account.max_daily_loss_pct != null ? Math.round((account.max_daily_loss_pct / 100) * account.account_size) : 0);
  const drawdownType: DrawdownType =
    account.drawdown_type === "static"
      ? "static"
      : rp.drawdownType === "intraday_trailing"
        ? "intraday_trailing"
        : "eod_trailing";

  return {
    ...FLEX_50K,
    startBalance,
    profitTarget: account.profit_target ?? FLEX_50K.profitTarget,
    maxLoss: Math.max(50, maxLoss),
    drawdownType,
    dailyLossLimit: Math.max(0, dailyLossLimit),
    consistency: Math.max(0, Math.min(1, rp.consistencyPct / 100)),
    maxMicros: Math.max(1, rp.maxMicros),
    maxTradesPerDay: account.max_trades_per_day ?? rp.maxTradesPerDay,
    maxLossesPerDay: Math.max(0, rp.maxLossesPerDay),
    dailyCapR: Math.max(0, rp.dailyCapR),
  };
}

export function useLiveMnqModel(
  account: Account,
  trades: (TradeRow & ReplayTradeInput & { fee?: number })[],
  prefs: MnqStrategyPrefs,
  nowTs: number,
) {
  const rules = useMemo(() => buildLiveAccountRules(account, prefs), [account, prefs]);
  const plan = useMemo(() => bufferPlanFor(rules.maxLoss), [rules.maxLoss]);
  const netTrades = useMemo(
    () => trades.map((t) => ({ ...t, pl: countedPL(t, account.include_fees) })),
    [account.include_fees, trades],
  );
  const replay = useMemo(
    () =>
      replayStrategyTrades(netTrades, rules, nowTs, {
        balanceOffset: prefs.balanceOffset,
        highFloor: prefs.highOverride ?? undefined,
        bestFloor: prefs.bestOverride ?? undefined,
      }),
    [netTrades, rules, nowTs, prefs.balanceOffset, prefs.highOverride, prefs.bestOverride],
  );

  const baseRaw = parseNum(prefs.baseRisk);
  const feeRaw = parseNum(prefs.fee);
  const base = Number.isFinite(baseRaw) && baseRaw > 0 ? baseRaw : 75;
  const fee = Number.isFinite(feeRaw) && feeRaw >= 0 ? feeRaw : 0;

  const floating = account.include_floating ? account.unrealized_pl : 0;
  const effectiveBal = round2(replay.balance + floating);
  const snap = useMemo(() => accountSnapshot(effectiveBal, replay.high, replay.best, rules), [effectiveBal, replay.high, replay.best, rules]);

  const todayTrades = useMemo(() => replay.trades.filter((t) => t.date === replay.today), [replay.trades, replay.today]);
  const dayPnl = useMemo(() => round2(todayTrades.reduce((s, t) => s + t.pnl, 0) + floating), [todayTrades, floating]);
  const dayN = todayTrades.length;
  const dayL = todayTrades.filter((t) => t.pnl < 0).length;
  const dailyLossUsed = Math.max(0, -dayPnl);
  const dailyLossLeft = rules.dailyLossLimit > 0 ? round2(Math.max(0, rules.dailyLossLimit - dailyLossUsed)) : null;
  const dailyBreached = rules.dailyLossLimit > 0 && dailyLossUsed >= rules.dailyLossLimit;

  const breached = snap.buffer <= 0;
  const tier: Tier = breached || dailyBreached ? "stop" : replay.tier;
  const rawBudget = breached || dailyBreached ? 0 : round2(base * plan.riskMultiplier[tier]);
  const budget = dailyLossLeft !== null ? Math.min(rawBudget, dailyLossLeft) : rawBudget;

  return {
    rules,
    plan,
    netTrades,
    replay,
    snap,
    base,
    fee,
    effectiveBal,
    todayTrades,
    dayPnl,
    dayN,
    dayL,
    dailyLossUsed,
    dailyLossLeft,
    dailyBreached,
    breached,
    tier,
    budget,
  };
}

/** Cute, uncluttered Account Statistics powered by the MNQ buffer, bullets, and balance graph math. */
export function LiveStatsView({
  account,
  trades,
  prefs,
  nowTs,
  onUpdatePrefs,
  onOpenCalendar,
  onOpenCalculator,
}: {
  account: Account;
  trades: (TradeRow & ReplayTradeInput & { fee?: number })[];
  prefs: MnqStrategyPrefs;
  nowTs: number;
  onUpdatePrefs: (patch: Partial<MnqStrategyPrefs>) => void;
  onOpenCalendar: () => void;
  onOpenCalculator: () => void;
}) {
  const m = useLiveMnqModel(account, trades, prefs, nowTs);
  const sum = useMemo(() => summarize(m.netTrades, m.rules.startBalance), [m.netTrades, m.rules.startBalance]);
  const sessions = useMemo(() => sessionStats(m.netTrades), [m.netTrades]);
  const months = useMemo(() => monthlyTotals(m.netTrades), [m.netTrades]);

  const tierColor =
    m.tier === "full" ? "var(--good)" : m.tier === "half" ? "var(--warn)" : m.tier === "quarter" ? "var(--rose)" : "var(--muted)";
  const buddyMood: "happy" | "calm" | "worried" | "sleepy" =
    m.breached || m.dailyBreached ? "sleepy" : m.tier === "full" ? "happy" : m.tier === "half" ? "calm" : "worried";

  const unit = Math.max(m.base, m.rules.maxLoss / 40);
  const bulletCount = Math.ceil(m.rules.maxLoss / unit);
  const filledBullets = Math.min(bulletCount, Math.max(0, Math.floor(m.snap.buffer / unit + 1e-9)));

  const tierIdx = TIER_ORDER.indexOf(m.tier);
  const stepLines: string[] = [];
  if (!m.breached && !m.dailyBreached) {
    if (tierIdx < 3) {
      const nextT = TIER_ORDER[tierIdx + 1] as "half" | "quarter" | "stop";
      const dn = m.plan.stepDownBelow[nextT];
      stepLines.push(`Step down → ${TIER_NAMES[nextT]} in ${fmtUsd(Math.max(0, m.snap.buffer - dn))} (under ${fmtUsd(dn)})`);
    }
    if (tierIdx > 0) {
      const prevT = TIER_ORDER[tierIdx - 1] as "full" | "half" | "quarter";
      const up = m.plan.stepUpAt[prevT];
      stepLines.push(`Back to ${TIER_NAMES[prevT]} at ${fmtUsd(up)} buffer (${fmtUsd(Math.max(0, up - m.snap.buffer))} to go)`);
    }
  }

  const prog = m.snap.need > 0 ? Math.max(0, Math.min(1, m.snap.profit / m.snap.need)) : 0;
  const consPctLabel = Math.round(m.rules.consistency * 100);
  const consText =
    m.rules.consistency <= 0
      ? "Consistency rule is off for this account."
      : m.snap.share !== null && m.replay.best > 0
        ? `Best day ${fmtUsd(m.replay.best)} is ${Math.round(m.snap.share * 100)}% of total profit.${
            m.snap.share > m.rules.consistency
              ? ` Fits the ${consPctLabel}% rule once profit reaches ${fmtUsd(m.replay.best / m.rules.consistency)}.`
              : ` Under the ${consPctLabel}% limit.`
          }`
        : `${consPctLabel}% rule: keep your best day under ${fmtUsd(m.rules.profitTarget * m.rules.consistency)} for a ${fmtUsd(m.rules.profitTarget)} target.`;

  const pf = sum.profitFactor === "infinite" ? "∞" : sum.profitFactor === null ? "—" : numText(sum.profitFactor);

  return (
    <div className="space-y-4">
      {/* Top 2-Column Hero: Cute Buffer & Bullets Card + Balance Line Graph */}
      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        {/* Cute Buffer & Position Tier Card */}
        <section
          className="glass flex flex-col justify-between rounded-[26px] p-5"
          style={{
            background: `color-mix(in srgb, ${tierColor} 13%, var(--surface))`,
            borderColor: `color-mix(in srgb, ${tierColor} 30%, var(--line))`,
          }}
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3.5">
              <LiveBuddySvg mood={buddyMood} color={tierColor} />
              <div className="min-w-0 flex-1">
                <div className="font-display text-2xl leading-tight" style={{ color: tierColor }}>
                  {m.breached ? "Floor reached" : m.dailyBreached ? "Daily limit hit" : TIER_TITLES[m.tier]}
                </div>
                <div className="mt-0.5 text-xs text-muted">
                  {DRAWDOWN_LABELS[m.rules.drawdownType]} · Floor <b className="text-fg">{fmtUsd(m.snap.floor)}</b>
                </div>
              </div>
              <div className="text-right">
                <div className="font-display text-3xl leading-none text-fg tabular-nums">{fmtUsd(m.budget)}</div>
                <div className="mt-0.5 text-[11px] text-muted">risk / trade</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 tabular-nums">
              <div className="rounded-2xl bg-surface/85 p-3">
                <div className="text-[11px] font-semibold text-muted">Buffer left</div>
                <div className="font-display text-2xl text-fg">{fmtUsd(m.snap.buffer)}</div>
              </div>
              <div className="rounded-2xl bg-surface/85 p-3">
                <div className="text-[11px] font-semibold text-muted">Today P&amp;L</div>
                <div
                  className="font-display text-2xl"
                  style={{ color: m.dayPnl > 0 ? "var(--good)" : m.dayPnl < 0 ? "var(--rose)" : undefined }}
                >
                  {m.dayPnl === 0 ? "$0" : fmtSignedUsd(m.dayPnl)}
                </div>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs text-muted">
                <span>Bullets remaining</span>
                <span className="font-semibold text-fg tabular-nums">{filledBullets} / {bulletCount}</span>
              </div>
              <div className="flex flex-wrap gap-1" role="img" aria-label={`${filledBullets} of ${bulletCount} bullets left`}>
                {Array.from({ length: bulletCount }, (_, idx) => {
                  const i = idx + 1;
                  const lv = i * unit;
                  const on = i <= filledBullets;
                  const zColor = lv > m.plan.stepDownBelow.half ? "var(--good)" : lv > m.plan.stepDownBelow.quarter ? "var(--warn)" : "var(--rose)";
                  return (
                    <i
                      key={i}
                      className="block h-4 w-2.5 rounded-t-full rounded-b-sm"
                      style={{ background: on ? zColor : "color-mix(in srgb, var(--fg) 10%, transparent)" }}
                    />
                  );
                })}
              </div>
            </div>

            {stepLines.length > 0 && (
              <div className="space-y-1 text-xs text-muted">
                {stepLines.map((l) => (
                  <div key={l}>{l}</div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-2 border-t border-line/60 pt-3">
            <button type="button" className="btn btn-sage btn-sm flex-1" onClick={onOpenCalculator}>
              Open MNQ Sizer
            </button>
            <button type="button" className="btn btn-sm" onClick={onOpenCalendar}>
              Calendar →
            </button>
          </div>
        </section>

        {/* Balance Line Graph Card */}
        <section className="glass rounded-[26px] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-xl">Balance curve</h3>
              <p className="text-xs text-muted">Live balance after every trade against your loss floor and profit target.</p>
            </div>
            <div className="inline-flex rounded-full p-0.5" style={{ background: "var(--surface-2)" }} role="group" aria-label="Chart range">
              {(
                [
                  [false, "Full"],
                  [true, "Zoom"],
                ] as const
              ).map(([isZoom, label]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={prefs.zoom === isZoom}
                  onClick={() => onUpdatePrefs({ zoom: isZoom })}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    prefs.zoom === isZoom ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <LiveBalanceSvg
            trades={m.replay.trades}
            bal={m.effectiveBal}
            floorNow={m.snap.floor}
            tgtNow={m.rules.startBalance + m.snap.need}
            start={m.rules.startBalance}
            zoom={prefs.zoom}
          />

          <div className="mt-3.5">
            <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(prog * 100)}>
              <i style={{ width: `${(prog * 100).toFixed(1)}%`, background: "var(--rose)" }} />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold tabular-nums">
              <span>
                {(m.snap.profit < 0 ? "-" : "") + fmtUsd(Math.abs(m.snap.profit))} of {fmtUsd(m.snap.need)} target
              </span>
              <span className="text-muted">
                {m.snap.profit >= m.snap.need ? "Target reached ✦" : `${fmtUsd(m.snap.need - m.snap.profit)} to go`}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-muted">{consText}</p>
          </div>
        </section>
      </div>

      {/* Crisp Core KPIs (only the numbers that matter) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="Current Balance" value={money(m.effectiveBal, account.currency)} sub={`Start ${money(m.rules.startBalance, account.currency)}`} />
        <Kpi
          label="Net P/L"
          value={`${sum.netPL > 0 ? "+" : ""}${money(sum.netPL, account.currency)}`}
          sub={`${sum.total} trades · ${sum.wins}W ${sum.losses}L`}
          tone={sum.netPL > 0 ? "good" : sum.netPL < 0 ? "bad" : undefined}
        />
        <Kpi
          label="Win Rate"
          value={sum.winRate === null ? "—" : `${sum.winRate.toFixed(1)}%`}
          sub={`Profit factor ${pf}`}
        />
        <Kpi
          label="Avg R:R"
          value={numText(sum.avgRR)}
          sub={`Best day ${fmtUsd(m.replay.best)}`}
        />
      </div>

      {/* Charts: Sessions + Monthly P/L */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="glass rounded-[24px] p-5">
          <h3 className="font-display mb-2 text-lg">Sessions</h3>
          {sessions.length ? (
            <SessionChart data={sessions.map((x) => ({ session: x.session, net: x.net }))} currency={account.currency} />
          ) : (
            <p className="py-8 text-center text-xs text-muted">Session stats appear once trades are tagged.</p>
          )}
        </div>
        <div className="glass rounded-[24px] p-5">
          <h3 className="font-display mb-2 text-lg">Monthly P/L</h3>
          {months.length ? (
            <MonthlyChart data={months.map((x) => ({ ym: x.ym, net: x.net }))} currency={account.currency} />
          ) : (
            <p className="py-8 text-center text-xs text-muted">Monthly totals appear once trades are logged.</p>
          )}
        </div>
      </div>

      {/* Collapsible MNQ Reference Tables */}
      <div className="grid gap-3 lg:grid-cols-2">
        <details className="glass rounded-[22px]">
          <summary className="cursor-pointer px-5 py-3.5 text-sm font-semibold">Buffer step-down zones</summary>
          <div className="px-5 pb-4">
            <table className="w-full text-xs tabular-nums">
              <thead>
                <tr className="border-b border-line text-left text-muted">
                  <th className="py-1.5 pr-2">Zone</th>
                  <th className="py-1.5 pr-2">Buffer</th>
                  <th className="py-1.5 pr-2">Step up at</th>
                  <th className="py-1.5 text-right">Risk</th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["full", "Full", `${fmtUsd(m.plan.stepDownBelow.half)}+`, "—", 1],
                    ["half", "Half", `${fmtUsd(m.plan.stepDownBelow.quarter)} – ${fmtUsd(m.plan.stepDownBelow.half - 1)}`, fmtUsd(m.plan.stepUpAt.full), 0.5],
                    ["quarter", "Quarter", `${fmtUsd(m.plan.stepDownBelow.stop)} – ${fmtUsd(m.plan.stepDownBelow.quarter - 1)}`, fmtUsd(m.plan.stepUpAt.half), 0.25],
                    ["stop", "Pause", `Under ${fmtUsd(m.plan.stepDownBelow.stop)}`, fmtUsd(m.plan.stepUpAt.quarter), 0.25],
                  ] as const
                ).map(([tKey, name, range, upAt, mult]) => (
                  <tr
                    key={tKey}
                    className="border-b border-line last:border-0"
                    style={!m.breached && !m.dailyBreached && m.tier === tKey ? { background: "var(--surface-2)", fontWeight: 700 } : undefined}
                  >
                    <td className="py-1.5 pr-2">{name}</td>
                    <td className="py-1.5 pr-2">{range}</td>
                    <td className="py-1.5 pr-2">{upAt}</td>
                    <td className="py-1.5 text-right">{fmtUsd(m.base * mult)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>

        <details className="glass rounded-[22px]">
          <summary className="cursor-pointer px-5 py-3.5 text-sm font-semibold">MNQ micros by stop distance</summary>
          <div className="overflow-x-auto px-5 pb-4">
            <table className="w-full text-xs tabular-nums">
              <thead>
                <tr className="border-b border-line text-right text-muted">
                  <th className="py-1.5 text-left">Stop</th>
                  <th className="py-1.5">Micros</th>
                  <th className="py-1.5">Risk</th>
                  <th className="py-1.5">1.5 : 1</th>
                  <th className="py-1.5">2 : 1</th>
                </tr>
              </thead>
              <tbody>
                {STOP_TABLE.map((st) => {
                  const r1 = sizeByStop(m.budget, st, m.fee, 1.5, m.rules);
                  const r2 = sizeByStop(m.budget, st, m.fee, 2, m.rules);
                  return (
                    <tr key={st} className="border-b border-line text-right last:border-0">
                      <td className="py-1.5 text-left">{fmtPts(st)} pts</td>
                      <td className="py-1.5">{r1?.n ?? 0}</td>
                      <td className="py-1.5">{r1 && r1.n ? `-${fmtUsd(r1.risk)}` : "—"}</td>
                      <td className="py-1.5">{r1 && r1.n ? `+${fmtUsd(r1.reward)}` : "—"}</td>
                      <td className="py-1.5">{r2 && r2.n ? `+${fmtUsd(r2.reward)}` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </div>
  );
}

/** Unified Prop-Firm Account Rules & Live Risk Gauges synced directly to prop_accounts + MNQ Sizer. */
export function LiveRiskRulesView({
  account,
  trades,
  events,
  prefs,
  nowTs,
  onUpdatePrefs,
  onAccountSaved,
  onStatus,
  onUnrealized,
  onConfirmBreach,
  onAddHistoryNote,
}: {
  account: Account;
  trades: (TradeRow & ReplayTradeInput & { fee?: number })[];
  events: { id: string; kind: "breach_confirmed" | "status_change" | "note"; trading_day: string | null; detail: string; created_at: string }[] | null;
  prefs: MnqStrategyPrefs;
  nowTs: number;
  onUpdatePrefs: (patch: Partial<MnqStrategyPrefs>) => void;
  onAccountSaved: () => Promise<void> | void;
  onStatus: (next: Account["status"]) => Promise<void>;
  onUnrealized: (v: number) => Promise<void>;
  onConfirmBreach: () => Promise<void>;
  onAddHistoryNote: (text: string) => Promise<void>;
}) {
  const m = useLiveMnqModel(account, trades, prefs, nowTs);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [floatingDraft, setFloatingDraft] = useState(String(account.unrealized_pl));
  const [note, setNote] = useState("");

  async function saveAccountPatch(patch: Record<string, unknown>, prefPatch?: Partial<MnqStrategyPrefs>, rulePatch?: Partial<MnqRuleOverrides>) {
    setSaving(true);
    setErr(null);
    setSavedMsg(null);
    try {
      if (Object.keys(patch).length > 0) {
        const { error } = await createClient().from("prop_accounts").update(patch).eq("id", account.id);
        if (error) throw new Error(error.message);
        await onAccountSaved();
      }
      if (prefPatch || rulePatch) {
        onUpdatePrefs({
          ...(prefPatch ?? {}),
          ...(rulePatch ? { rules: { ...prefs.rules, ...rulePatch } } : {}),
        });
      }
      setSavedMsg("Synced with MNQ Sizer ✓");
      setTimeout(() => setSavedMsg(null), 2000);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not save rules.");
    } finally {
      setSaving(false);
    }
  }

  async function applyPreset(p: PropPreset) {
    await saveAccountPatch(
      {
        account_size: p.rules.startBalance,
        starting_balance: p.rules.startBalance,
        profit_target: p.rules.profitTarget,
        max_overall_loss: p.rules.maxLoss,
        max_overall_loss_pct: null,
        max_daily_loss: p.rules.dailyLossLimit > 0 ? p.rules.dailyLossLimit : null,
        max_daily_loss_pct: null,
        drawdown_type: p.rules.drawdownType === "static" ? "static" : "trailing",
        max_trades_per_day: p.rules.maxTradesPerDay > 0 ? p.rules.maxTradesPerDay : null,
      },
      { baseRisk: String(p.baseRisk), balanceOffset: 0, highOverride: null, bestOverride: null },
      {
        drawdownType: p.rules.drawdownType,
        consistencyPct: Math.round(p.rules.consistency * 100),
        maxMicros: p.rules.maxMicros,
        maxTradesPerDay: p.rules.maxTradesPerDay,
        maxLossesPerDay: p.rules.maxLossesPerDay,
        dailyCapR: p.rules.dailyCapR,
      },
    );
  }

  const ddUsed = Math.max(0, m.rules.maxLoss - m.snap.buffer);
  const ddPct = m.rules.maxLoss > 0 ? Math.min(100, (ddUsed / m.rules.maxLoss) * 100) : 0;
  const dailyPct = m.rules.dailyLossLimit > 0 ? Math.min(100, (m.dailyLossUsed / m.rules.dailyLossLimit) * 100) : null;
  const tradesPct = m.rules.maxTradesPerDay > 0 ? Math.min(100, (m.dayN / m.rules.maxTradesPerDay) * 100) : null;
  const targetPct = m.snap.need > 0 ? Math.max(0, Math.min(100, (m.snap.profit / m.snap.need) * 100)) : 0;

  return (
    <div className="space-y-4">
      <ErrorNote error={err} />

      {/* Live Risk Gauges powered by MNQ Math */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <RiskGauge
          title="Overall Buffer"
          main={fmtUsd(m.snap.buffer)}
          sub={`Floor ${fmtUsd(m.snap.floor)} · ${DRAWDOWN_LABELS[m.rules.drawdownType]}`}
          pct={ddPct}
          tone={m.breached ? "bad" : ddPct >= 60 ? "warn" : "good"}
        />
        <RiskGauge
          title="Daily Loss Limit"
          main={m.dailyLossLeft === null ? "No limit" : `${fmtUsd(m.dailyLossLeft)} left`}
          sub={m.rules.dailyLossLimit > 0 ? `Used ${fmtUsd(m.dailyLossUsed)} of ${fmtUsd(m.rules.dailyLossLimit)}` : "Optional firm rule"}
          pct={dailyPct ?? 0}
          tone={m.dailyBreached ? "bad" : (dailyPct ?? 0) >= 70 ? "warn" : "good"}
        />
        <RiskGauge
          title="Today's Trades"
          main={m.rules.maxTradesPerDay > 0 ? `${m.dayN} / ${m.rules.maxTradesPerDay}` : `${m.dayN}`}
          sub={`${m.dayL} loss${m.dayL === 1 ? "" : "es"} today · ${m.dayPnl === 0 ? "$0" : fmtSignedUsd(m.dayPnl)}`}
          pct={tradesPct ?? 0}
          tone={(tradesPct ?? 0) >= 100 ? "warn" : "good"}
        />
        <RiskGauge
          title="Profit Target"
          main={m.snap.profit >= m.snap.need ? "Reached ✦" : `${fmtUsd(m.snap.need - m.snap.profit)} left`}
          sub={`Target ${fmtUsd(m.snap.need)} (${targetPct.toFixed(0)}%)`}
          pct={targetPct}
          tone="good"
        />
      </div>

      {/* Connected Prop Firm & MNQ Rules Form (syncs both prop_accounts and MNQ Sizer!) */}
      <section className="glass space-y-4 rounded-[26px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl">Prop firm &amp; MNQ rules</h2>
            <p className="text-xs text-muted">Changes here automatically update your account risk limits and MNQ Position Sizer.</p>
          </div>
          {savedMsg && <span className="tag font-semibold">{savedMsg}</span>}
        </div>

        {/* 1-tap Presets */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {PROP_PRESETS.map((p) => {
            const match =
              m.rules.startBalance === p.rules.startBalance &&
              m.rules.profitTarget === p.rules.profitTarget &&
              m.rules.maxLoss === p.rules.maxLoss;
            return (
              <button
                key={p.id}
                type="button"
                disabled={saving}
                onClick={() => void applyPreset(p)}
                className={`rounded-2xl border p-2.5 text-left transition ${
                  match ? "border-[var(--rose)] shadow-sm" : "border-line hover:border-[var(--sage)]"
                }`}
                style={{ background: match ? "color-mix(in srgb, var(--rose) 12%, var(--surface))" : "var(--surface)" }}
              >
                <div className="font-display text-base leading-tight">{p.label}</div>
                <div className="mt-0.5 text-[11px] text-muted">{p.note}</div>
              </button>
            );
          })}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label" htmlFor="lr-size">Account size ($)</label>
            <input
              id="lr-size"
              key={`size-${account.account_size}`}
              className="input tabular-nums"
              type="number"
              step="any"
              defaultValue={String(account.account_size)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                if (Number.isFinite(v) && v > 0 && v !== account.account_size) {
                  void saveAccountPatch({ account_size: v, starting_balance: v });
                }
              }}
            />
          </div>
          <div>
            <label className="label" htmlFor="lr-tgt">Profit target ($)</label>
            <input
              id="lr-tgt"
              key={`tgt-${account.profit_target ?? ""}`}
              className="input tabular-nums"
              type="number"
              step="any"
              defaultValue={account.profit_target != null ? String(account.profit_target) : ""}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                void saveAccountPatch({ profit_target: Number.isFinite(v) && v > 0 ? v : null });
              }}
            />
          </div>
          <div>
            <label className="label" htmlFor="lr-mll">Max loss limit ($)</label>
            <input
              id="lr-mll"
              key={`mll-${m.rules.maxLoss}`}
              className="input tabular-nums"
              type="number"
              step="any"
              defaultValue={String(m.rules.maxLoss)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                if (Number.isFinite(v) && v >= 50) {
                  void saveAccountPatch({ max_overall_loss: v, max_overall_loss_pct: null }, undefined, { maxLoss: v });
                }
              }}
            />
          </div>
          <div>
            <label className="label" htmlFor="lr-dll">Daily loss limit ($)</label>
            <input
              id="lr-dll"
              key={`dll-${m.rules.dailyLossLimit}`}
              className="input tabular-nums"
              type="number"
              step="any"
              placeholder="0 = none"
              defaultValue={m.rules.dailyLossLimit ? String(m.rules.dailyLossLimit) : "0"}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                const clean = Number.isFinite(v) && v > 0 ? v : null;
                void saveAccountPatch({ max_daily_loss: clean, max_daily_loss_pct: null }, undefined, { dailyLossLimit: clean ?? 0 });
              }}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <div className="label">Drawdown type</div>
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl p-1" style={{ background: "var(--surface-2)" }}>
              {(
                [
                  ["eod_trailing", "EOD Trailing"],
                  ["intraday_trailing", "Intraday"],
                  ["static", "Static"],
                ] as const
              ).map(([val, lbl]) => {
                const active = m.rules.drawdownType === val;
                return (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      void saveAccountPatch(
                        { drawdown_type: val === "static" ? "static" : "trailing" },
                        undefined,
                        { drawdownType: val },
                      )
                    }
                    className={`rounded-xl py-1.5 text-xs font-semibold transition ${
                      active ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="label" htmlFor="lr-cons">Consistency rule (%)</label>
            <input
              id="lr-cons"
              key={`cons-${prefs.rules.consistencyPct}`}
              className="input tabular-nums"
              type="number"
              min="0"
              max="100"
              defaultValue={String(prefs.rules.consistencyPct)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                void saveAccountPatch({}, undefined, { consistencyPct: Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 0 });
              }}
            />
          </div>
          <div>
            <label className="label" htmlFor="lr-micros">Max micros</label>
            <input
              id="lr-micros"
              key={`micros-${m.rules.maxMicros}`}
              className="input tabular-nums"
              type="number"
              min="1"
              defaultValue={String(m.rules.maxMicros)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                if (Number.isFinite(v) && v >= 1) void saveAccountPatch({}, undefined, { maxMicros: Math.round(v) });
              }}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="label" htmlFor="lr-base">Full-size risk ($)</label>
            <input
              id="lr-base"
              className="input tabular-nums"
              type="text"
              inputMode="decimal"
              value={prefs.baseRisk}
              onChange={(e) => onUpdatePrefs({ baseRisk: e.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="lr-fee">Fee / micro RT ($)</label>
            <input
              id="lr-fee"
              className="input tabular-nums"
              type="text"
              inputMode="decimal"
              value={prefs.fee}
              onChange={(e) => onUpdatePrefs({ fee: e.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="lr-maxt">Max trades / day</label>
            <input
              id="lr-maxt"
              key={`maxt-${m.rules.maxTradesPerDay}`}
              className="input tabular-nums"
              type="number"
              min="0"
              defaultValue={String(m.rules.maxTradesPerDay)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                const clean = Number.isFinite(v) && v > 0 ? Math.round(v) : null;
                void saveAccountPatch({ max_trades_per_day: clean }, undefined, { maxTradesPerDay: clean ?? 0 });
              }}
            />
          </div>
          <div>
            <label className="label" htmlFor="lr-maxl">Max losses / day</label>
            <input
              id="lr-maxl"
              key={`maxl-${m.rules.maxLossesPerDay}`}
              className="input tabular-nums"
              type="number"
              min="0"
              defaultValue={String(m.rules.maxLossesPerDay)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                void saveAccountPatch({}, undefined, { maxLossesPerDay: Number.isFinite(v) && v >= 0 ? Math.round(v) : 0 });
              }}
            />
          </div>
          <div>
            <label className="label" htmlFor="lr-capr">Daily profit cap (R)</label>
            <input
              id="lr-capr"
              key={`capr-${m.rules.dailyCapR}`}
              className="input tabular-nums"
              type="number"
              min="0"
              step="any"
              defaultValue={String(m.rules.dailyCapR)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                void saveAccountPatch({}, undefined, { dailyCapR: Number.isFinite(v) && v >= 0 ? v : 0 });
              }}
            />
          </div>
        </div>
      </section>

      {/* Account Status, Open Floating P/L & Breach Confirmation */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="glass space-y-3 rounded-[24px] p-5">
          <h3 className="font-display text-lg">Account status</h3>
          <div className="flex flex-wrap gap-1.5">
            {(["active", "passed", "breached", "archived"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void onStatus(s)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                  account.status === s ? "text-white shadow-sm" : "bg-surface-2 text-muted hover:text-fg"
                }`}
                style={account.status === s ? { background: s === "breached" ? "var(--rose)" : "var(--sage-deep)" } : undefined}
              >
                {s}
              </button>
            ))}
          </div>

          {account.include_floating && (
            <div className="flex items-end gap-2 pt-1">
              <div className="flex-1">
                <label className="label" htmlFor="lr-float">Open / floating P&amp;L ({account.currency})</label>
                <input
                  id="lr-float"
                  className="input tabular-nums"
                  type="number"
                  step="any"
                  value={floatingDraft}
                  onChange={(e) => setFloatingDraft(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="btn btn-sage btn-sm"
                onClick={() => {
                  const v = Number(floatingDraft);
                  if (Number.isFinite(v)) void onUnrealized(v);
                }}
              >
                Update
              </button>
            </div>
          )}

          {(m.breached || m.dailyBreached) && account.status !== "breached" && (
            <div className="rounded-2xl p-3.5" style={{ background: "color-mix(in srgb, var(--rose) 16%, var(--surface))" }}>
              <p className="text-xs font-semibold text-rose">A limit appears to have been breached.</p>
              <button type="button" className="btn btn-primary btn-sm mt-2" onClick={() => void onConfirmBreach()}>
                Confirm breach
              </button>
            </div>
          )}
        </section>

        {/* Concise Account Event History */}
        <section className="glass space-y-3 rounded-[24px] p-5">
          <h3 className="font-display text-lg">Account history</h3>
          <div className="flex gap-2">
            <input
              className="input flex-1 text-sm"
              maxLength={2000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && note.trim()) {
                  const t = note.trim();
                  setNote("");
                  void onAddHistoryNote(t);
                }
              }}
              placeholder="Log a payout, pass, or rule note…"
            />
            <button
              type="button"
              className="btn btn-sage btn-sm"
              disabled={!note.trim()}
              onClick={() => {
                const t = note.trim();
                if (!t) return;
                setNote("");
                void onAddHistoryNote(t);
              }}
            >
              Add
            </button>
          </div>
          {events === null ? (
            <p className="text-xs text-muted">Loading…</p>
          ) : events.length === 0 ? (
            <p className="text-xs text-muted">Status changes, breaches, and milestones appear here.</p>
          ) : (
            <ul className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
              {events.map((e) => (
                <li
                  key={e.id}
                  className="rounded-xl border border-line px-3 py-2 text-xs"
                  style={{ background: e.kind === "breach_confirmed" ? "color-mix(in srgb, var(--rose) 14%, var(--surface))" : "var(--surface)" }}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                    <span className="font-semibold capitalize text-fg">{e.kind.replace("_", " ")}</span>
                    <span>{fmtStamp(e.created_at)}</span>
                  </div>
                  {e.detail && <p className="mt-1 text-fg">{e.detail}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "good" | "bad" }) {
  return (
    <div className="glass rounded-[22px] p-4 tabular-nums">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p
        className="font-display mt-1 text-2xl leading-tight"
        style={{ color: tone === "good" ? "var(--good)" : tone === "bad" ? "var(--rose)" : undefined }}
      >
        {value}
      </p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </div>
  );
}

function RiskGauge({ title, main, sub, pct, tone }: { title: string; main: string; sub: string; pct: number; tone: "good" | "warn" | "bad" }) {
  const barColor = tone === "bad" ? "var(--rose)" : tone === "warn" ? "var(--warn)" : "var(--good)";
  return (
    <div className="glass rounded-[22px] p-4 tabular-nums">
      <p className="text-xs font-medium text-muted">{title}</p>
      <p className="font-display mt-1 text-2xl leading-tight" style={{ color: tone === "bad" ? "var(--rose)" : undefined }}>
        {main}
      </p>
      <div className="bar mt-2.5">
        <i style={{ width: `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`, background: barColor }} />
      </div>
      <p className="mt-1.5 text-[11px] text-muted">{sub}</p>
    </div>
  );
}

export function LiveBuddySvg({ mood, color }: { mood: "happy" | "calm" | "worried" | "sleepy"; color: string }) {
  return (
    <svg className="h-14 w-13 flex-none" viewBox="0 0 56 60" aria-hidden="true">
      <path d="M10 52 V26 Q10 4 28 4 Q46 4 46 26 V52 Q46 56 42 56 H14 Q10 56 10 52 Z" fill={color} />
      <rect x="10" y="44" width="36" height="7" fill="var(--fg)" opacity="0.1" />
      <circle cx="16.5" cy="33" r="3" fill="var(--rose)" opacity="0.45" />
      <circle cx="39.5" cy="33" r="3" fill="var(--rose)" opacity="0.45" />
      <g stroke="var(--fg)" strokeWidth="1.9" strokeLinecap="round" fill="none">
        {mood === "happy" && (
          <>
            <circle cx="21" cy="27" r="2.6" fill="var(--fg)" stroke="none" />
            <circle cx="35" cy="27" r="2.6" fill="var(--fg)" stroke="none" />
            <path d="M23 34 Q28 39 33 34" />
          </>
        )}
        {mood === "calm" && (
          <>
            <circle cx="21" cy="27" r="2.6" fill="var(--fg)" stroke="none" />
            <circle cx="35" cy="27" r="2.6" fill="var(--fg)" stroke="none" />
            <path d="M24 35 Q28 36.5 32 35" />
          </>
        )}
        {mood === "worried" && (
          <>
            <circle cx="21" cy="27" r="2.6" fill="var(--fg)" stroke="none" />
            <circle cx="35" cy="27" r="2.6" fill="var(--fg)" stroke="none" />
            <path d="M24 37 Q28 33.5 32 37" />
          </>
        )}
        {mood === "sleepy" && (
          <>
            <path d="M18.5 28 Q21 30.5 23.5 28" />
            <path d="M32.5 28 Q35 30.5 37.5 28" />
            <path d="M24 34.5 Q28 37.5 32 34.5" />
          </>
        )}
      </g>
    </svg>
  );
}

export function LiveBalanceSvg({
  trades,
  bal,
  floorNow,
  tgtNow,
  start,
  zoom,
}: {
  trades: ReplayedTrade[];
  bal: number;
  floorNow: number;
  tgtNow: number;
  start: number;
  zoom: boolean;
}) {
  const W = 520;
  const H = 220;
  const L = 12;
  const R = 78;
  const T = 18;
  const B = 24;
  const pw = W - L - R;
  const ph = H - T - B;
  const n = trades.length;
  const bals: number[] = [];
  const fl: number[] = [];
  const tg: number[] = [];
  if (n) {
    bals.push(round2(trades[0].bal - trades[0].pnl));
    trades.forEach((t) => {
      bals.push(t.bal);
      fl.push(t.floor);
      tg.push(t.target);
    });
  } else {
    bals.push(bal);
  }
  const xMax = Math.max(n, 10);
  let lo: number;
  let hi: number;
  if (zoom) {
    const all = [...bals, bal];
    const bl = Math.min(...all);
    const bh = Math.max(...all);
    const pad = Math.max(80, Math.max(bh - bl, 300) * 0.3);
    lo = bl - pad;
    hi = bh + pad;
  } else {
    const aLo = Math.min(...bals, ...fl, floorNow, start);
    const aHi = Math.max(...bals, ...tg, tgtNow, start);
    const p = Math.max(100, (aHi - aLo) * 0.08);
    lo = aLo - p;
    hi = aHi + p;
  }

  const X = (i: number) => L + (pw * i) / xMax;
  const Y = (v: number) => T + ph * (1 - (v - lo) / (hi - lo));

  const stepPath = (levels: number[], cur: number) => {
    const pts: [number, number][] = [];
    for (let i = 1; i <= n; i++) {
      pts.push([i - 1, levels[i - 1]]);
      pts.push([i, levels[i - 1]]);
    }
    pts.push([n, cur]);
    pts.push([xMax, cur]);
    return pts.map((q, k) => `${k ? "L" : "M"}${X(q[0]).toFixed(1)} ${Y(q[1]).toFixed(1)}`).join(" ");
  };

  const floorPath = stepPath(fl, floorNow);
  const tgtPath = stepPath(tg, tgtNow);
  const zonePath = `${floorPath} L${X(xMax).toFixed(1)} ${T + ph} L${X(0).toFixed(1)} ${T + ph} Z`;
  const curvePath = bals.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(" ");

  const lx = W - R + 8;
  const rawLabels: [number, string, string][] = [
    [tgtNow, "Target", "var(--good)"],
    [start, "Start", "var(--muted)"],
    [floorNow, "Limit", "var(--rose)"],
  ];
  const labels: { y: number; nm: string; val: string; color: string }[] = [];
  let topCount = 0;
  let botCount = 0;
  for (const [v, name, color] of rawLabels) {
    let y: number;
    let nm = name;
    if (v >= lo && v <= hi) y = Y(v) - 2;
    else if (v > hi) {
      y = T + 10 + topCount * 28;
      nm = `↑ ${name}`;
      topCount += 1;
    } else {
      y = T + ph - 16 - botCount * 28;
      nm = `↓ ${name}`;
      botCount += 1;
    }
    labels.push({ y, nm, val: fmtUsd(v), color });
  }

  const last = bals[bals.length - 1];
  const ex = X(n);
  const ey = Y(last);
  const right = n / xMax > 0.7;

  return (
    <svg className="block h-auto w-full" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Account balance curve with loss limit and profit target">
      <defs>
        <clipPath id="live-bal-cp">
          <rect x={L} y={T} width={pw} height={ph} />
        </clipPath>
      </defs>
      <g clipPath="url(#live-bal-cp)">
        <path d={zonePath} fill="var(--rose)" opacity="0.1" />
        {start >= lo && start <= hi && (
          <path d={`M${L} ${Y(start).toFixed(1)} H${W - R}`} fill="none" stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="3 5" />
        )}
        <path d={tgtPath} fill="none" stroke="var(--good)" strokeWidth="2" strokeDasharray="7 5" />
        <path d={floorPath} fill="none" stroke="var(--rose)" strokeWidth="2" />
        {n > 0 && <path d={curvePath} fill="none" stroke="var(--sage-deep)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />}
        {n > 0 &&
          n <= 80 &&
          bals.slice(1).map((v, idx) => (
            <circle key={idx} cx={X(idx + 1).toFixed(1)} cy={Y(v).toFixed(1)} r="3.2" fill="var(--sage-deep)">
              <title>{`Trade ${idx + 1}: ${fmtUsd(v)}`}</title>
            </circle>
          ))}
      </g>
      {labels.map((lb) => (
        <text key={lb.nm} x={lx} y={lb.y.toFixed(1)} fill={lb.color} fontSize="11.5" fontWeight="700">
          <tspan x={lx}>{lb.nm}</tspan>
          <tspan x={lx} dy="13">{lb.val}</tspan>
        </text>
      ))}
      <circle cx={ex.toFixed(1)} cy={ey.toFixed(1)} r="5.5" fill="var(--sage-deep)" stroke="var(--surface)" strokeWidth="2.5" />
      <text
        x={(right ? ex - 9 : ex + 9).toFixed(1)}
        y={Math.max(T + 8, ey - 10).toFixed(1)}
        textAnchor={right ? "end" : "start"}
        fill="var(--fg)"
        fontSize="12"
        fontWeight="700"
      >
        {fmtUsd(last)}
      </text>
      <text x={L} y={H - 5} fill="var(--muted)" fontSize="11" fontWeight="600">Start</text>
      <text x={W - R} y={H - 5} textAnchor="end" fill="var(--muted)" fontSize="11" fontWeight="600">Trade {xMax}</text>
    </svg>
  );
}
