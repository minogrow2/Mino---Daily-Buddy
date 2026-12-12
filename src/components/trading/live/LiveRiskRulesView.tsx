"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Account } from "./useLiveData";
import { useLiveMnqModel } from "./useLiveMnqModel";
import {
  DRAWDOWN_LABELS,
  PROP_PRESETS,
  fmtSignedUsd,
  fmtUsd,
  type AccountPhase,
  type PropPreset,
  type ReplayTradeInput,
} from "@/lib/trading/mnq";
import { parseNum } from "@/lib/trading/mnq-rules";
import type { MnqRuleOverrides, MnqStrategyPrefs } from "@/lib/trading/mnq-store";
import type { TradeRow } from "@/lib/trading/metrics";
import { fmtStamp } from "@/lib/dates";
import { ErrorNote } from "@/components/ui/Modal";

/** Unified Prop-Firm Account Rules & Live Risk Gauges synced directly to prop_accounts + NQ/MNQ Sizer. */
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
  onGraduateToFunded,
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
  onGraduateToFunded?: () => Promise<void>;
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
      setSavedMsg("Synced with Sizer ✓");
      setTimeout(() => setSavedMsg(null), 2000);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not save rules.");
    } finally {
      setSaving(false);
    }
  }

  async function applyPreset(p: PropPreset) {
    const isFunded = m.rules.phase === "funded";
    const dll = isFunded ? p.fundedDailyLossLimit : p.evalDailyLossLimit;
    await saveAccountPatch(
      {
        account_size: p.rules.startBalance,
        starting_balance: p.rules.startBalance,
        profit_target: p.rules.profitTarget,
        max_overall_loss: p.rules.maxLoss,
        max_overall_loss_pct: null,
        max_daily_loss: dll > 0 ? dll : null,
        max_daily_loss_pct: null,
        drawdown_type: p.rules.drawdownType === "static" ? "static" : "trailing",
        max_trades_per_day: p.rules.maxTradesPerDay > 0 ? p.rules.maxTradesPerDay : null,
        include_fees: true,
      },
      {
        baseRisk: String(p.evalBaseRisk),
        fundedBaseRisk: String(p.fundedBaseRisk),
        instrument: p.id === "25k" ? "MNQ" : prefs.instrument,
        balanceOffset: 0,
        highOverride: null,
        bestOverride: null,
      },
      {
        drawdownType: p.rules.drawdownType,
        dailyLossLimit: dll,
        dailyProfitCap: p.rules.dailyProfitCap,
        consistencyPct: Math.round(p.rules.consistency * 100),
        maxMicros: p.rules.maxMicros,
        maxTradesPerDay: p.rules.maxTradesPerDay,
        maxLossesPerDay: p.rules.maxLossesPerDay,
        wideStopWarningPts: p.rules.wideStopWarningPts,
        fundedBufferTarget: p.rules.fundedBufferTarget,
        minPostPayoutBuffer: p.rules.minPostPayoutBuffer,
        qualifyingDayMin: p.rules.qualifyingDayMin,
        qualifyingDaysTarget: p.rules.qualifyingDaysTarget,
      },
    );
  }

  async function switchPhase(nextPhase: AccountPhase) {
    if (m.rules.phase === nextPhase) return;
    const isDefaultDll =
      m.rules.dailyLossLimit === m.preset.evalDailyLossLimit ||
      m.rules.dailyLossLimit === m.preset.fundedDailyLossLimit;
    const nextDll = isDefaultDll
      ? nextPhase === "funded"
        ? m.preset.fundedDailyLossLimit
        : m.preset.evalDailyLossLimit
      : m.rules.dailyLossLimit;
    await saveAccountPatch(
      isDefaultDll ? { max_daily_loss: nextDll, max_daily_loss_pct: null } : {},
      undefined,
      { phase: nextPhase, dailyLossLimit: nextDll },
    );
  }

  const ddUsed = Math.max(0, m.rules.maxLoss - m.snap.buffer);
  const ddPct = m.rules.maxLoss > 0 ? Math.min(100, (ddUsed / m.rules.maxLoss) * 100) : 0;
  const dailyPct = m.rules.dailyLossLimit > 0 ? Math.min(100, (m.dailyLossUsed / m.rules.dailyLossLimit) * 100) : null;
  const tradesPct = m.rules.maxTradesPerDay > 0 ? Math.min(100, (m.dayN / m.rules.maxTradesPerDay) * 100) : null;
  const targetPct = m.snap.need > 0 ? Math.max(0, Math.min(100, (m.snap.profit / m.snap.need) * 100)) : 0;

  const riskOptions = m.rules.phase === "funded" ? m.preset.fundedRiskOptions : m.preset.evalRiskOptions;
  const activeRiskStr = m.rules.phase === "funded" ? prefs.fundedBaseRisk : prefs.baseRisk;

  return (
    <div className="space-y-4">
      <ErrorNote error={err} />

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
          sub={`${m.dayL} / ${m.rules.maxLossesPerDay} losses · ${m.dayPnl === 0 ? "$0" : fmtSignedUsd(m.dayPnl)}`}
          pct={tradesPct ?? 0}
          tone={m.lockout.code === "max_losses" || m.lockout.code === "max_trades" ? "bad" : (tradesPct ?? 0) >= 100 ? "warn" : "good"}
        />
        <RiskGauge
          title="Profit Target"
          main={m.snap.profit >= m.snap.need ? "Reached ✦" : `${fmtUsd(m.snap.need - m.snap.profit)} left`}
          sub={`Target ${fmtUsd(m.snap.need)} (${targetPct.toFixed(0)}%)`}
          pct={targetPct}
          tone="good"
        />
      </div>

      {/* Connected Prop Firm & NQ/MNQ Rules Form */}
      <section className="glass space-y-4 rounded-[26px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-xl">Prop firm &amp; NQ/MNQ rules</h2>
            <div className="inline-flex rounded-full p-0.5" style={{ background: "var(--surface-2)" }} role="group" aria-label="Account phase">
              {(
                [
                  ["eval", "Eval"],
                  ["funded", "Funded"],
                ] as const
              ).map(([p, lbl]) => (
                <button
                  key={p}
                  type="button"
                  disabled={saving}
                  aria-pressed={m.rules.phase === p}
                  onClick={() => void switchPhase(p)}
                  className={`rounded-full px-3.5 py-1 text-xs font-bold transition ${
                    m.rules.phase === p ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
          {savedMsg && <span className="tag font-semibold">{savedMsg}</span>}
        </div>

        {/* Only $50K EOD & $25K EOD presets */}
        <div className="grid grid-cols-2 gap-2.5">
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
                className={`rounded-2xl border p-3 text-left transition ${
                  match ? "border-[var(--rose)] shadow-sm" : "border-line hover:border-[var(--sage)]"
                }`}
                style={{ background: match ? "color-mix(in srgb, var(--rose) 12%, var(--surface))" : "var(--surface)" }}
              >
                <div className="font-display text-lg leading-tight">{p.label}</div>
                <div className="mt-0.5 text-[11px] text-muted">{p.note}</div>
              </button>
            );
          })}
        </div>

        {/* Core Account Limits */}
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

        {/* Drawdown, Daily Profit Cap, Consistency, Max Micros */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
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
            <label className="label" htmlFor="lr-dpc">Daily profit cap ($)</label>
            <input
              id="lr-dpc"
              key={`dpc-${m.rules.dailyProfitCap}`}
              className="input tabular-nums"
              type="number"
              min="0"
              step="any"
              defaultValue={String(m.rules.dailyProfitCap)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                void saveAccountPatch({}, undefined, { dailyProfitCap: Number.isFinite(v) && v >= 0 ? v : 0 });
              }}
            />
          </div>
          <div>
            <label className="label" htmlFor="lr-cons">Consistency (%)</label>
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

        {/* Base Risk (with quick-select), Fees, Lockout Caps & Wide Stop */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="sm:col-span-2">
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-xs text-muted" htmlFor="lr-base">
                {m.rules.phase === "funded" ? "Funded base risk ($)" : "Eval base risk ($)"}
              </label>
              <div className="flex gap-1">
                {riskOptions.map((amt) => {
                  const active = parseNum(activeRiskStr) === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() =>
                        m.rules.phase === "funded"
                          ? onUpdatePrefs({ fundedBaseRisk: String(amt) })
                          : onUpdatePrefs({ baseRisk: String(amt) })
                      }
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold transition ${
                        active ? "bg-[var(--rose)] text-white" : "bg-surface-2 text-muted hover:text-fg"
                      }`}
                    >
                      ${amt}
                    </button>
                  );
                })}
              </div>
            </div>
            <input
              id="lr-base"
              className="input tabular-nums"
              type="text"
              inputMode="decimal"
              value={activeRiskStr}
              onChange={(e) =>
                m.rules.phase === "funded"
                  ? onUpdatePrefs({ fundedBaseRisk: e.target.value })
                  : onUpdatePrefs({ baseRisk: e.target.value })
              }
            />
          </div>
          <div>
            <label className="label" htmlFor="lr-fee">MNQ RT fee ($)</label>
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
            <label className="label" htmlFor="lr-feenq">NQ RT fee ($)</label>
            <input
              id="lr-feenq"
              className="input tabular-nums"
              type="text"
              inputMode="decimal"
              value={prefs.feeNq}
              onChange={(e) => onUpdatePrefs({ feeNq: e.target.value })}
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
        </div>

        {/* Phase-specific toggles & Funded payout settings */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {m.rules.phase === "eval" && (
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-line px-3.5 py-2.5 text-xs sm:col-span-2">
              <span>
                <b className="text-fg">Eval Drawdown Buffer</b>
                <span className="block text-[11px] text-muted">
                  Optional 0.75x step-down if buffer &lt; 35% of max loss (back to 1.0x at 42.5%).
                </span>
              </span>
              <input
                type="checkbox"
                className="h-4 w-4 accent-[var(--sage-deep)]"
                checked={prefs.rules.evalDrawdownBuffer}
                onChange={(e) => void saveAccountPatch({}, undefined, { evalDrawdownBuffer: e.target.checked })}
              />
            </label>
          )}
          <div>
            <label className="label" htmlFor="lr-wide">Wide stop warn (pts)</label>
            <input
              id="lr-wide"
              key={`wide-${m.rules.wideStopWarningPts}`}
              className="input tabular-nums"
              type="number"
              min="1"
              step="any"
              defaultValue={String(m.rules.wideStopWarningPts)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                if (Number.isFinite(v) && v > 0) void saveAccountPatch({}, undefined, { wideStopWarningPts: v });
              }}
            />
          </div>
          <label className="flex cursor-pointer items-center justify-between gap-2 rounded-2xl border border-line px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-fg">Include fees in P/L</span>
            <input
              type="checkbox"
              className="h-4 w-4 accent-[var(--sage-deep)]"
              checked={account.include_fees}
              onChange={(e) => void saveAccountPatch({ include_fees: e.target.checked })}
            />
          </label>
        </div>

        {m.rules.phase === "funded" && (
          <div className="grid gap-3 border-t border-line pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="label" htmlFor="lr-fbuf">Funded buffer target ($)</label>
              <input
                id="lr-fbuf"
                key={`fbuf-${m.rules.fundedBufferTarget}`}
                className="input tabular-nums"
                type="number"
                min="0"
                step="any"
                defaultValue={String(m.rules.fundedBufferTarget)}
                onBlur={(e) => {
                  const v = parseNum(e.target.value);
                  if (Number.isFinite(v) && v >= 0) void saveAccountPatch({}, undefined, { fundedBufferTarget: v });
                }}
              />
            </div>
            <div>
              <label className="label" htmlFor="lr-minpost">Min post-payout buffer ($)</label>
              <input
                id="lr-minpost"
                key={`minpost-${m.rules.minPostPayoutBuffer}`}
                className="input tabular-nums"
                type="number"
                min="0"
                step="any"
                defaultValue={String(m.rules.minPostPayoutBuffer)}
                onBlur={(e) => {
                  const v = parseNum(e.target.value);
                  if (Number.isFinite(v) && v >= 0) void saveAccountPatch({}, undefined, { minPostPayoutBuffer: v });
                }}
              />
            </div>
            <div>
              <label className="label" htmlFor="lr-qmin">Qualifying day min ($)</label>
              <input
                id="lr-qmin"
                key={`qmin-${m.rules.qualifyingDayMin}`}
                className="input tabular-nums"
                type="number"
                min="0"
                step="any"
                defaultValue={String(m.rules.qualifyingDayMin)}
                onBlur={(e) => {
                  const v = parseNum(e.target.value);
                  if (Number.isFinite(v) && v >= 0) void saveAccountPatch({}, undefined, { qualifyingDayMin: v });
                }}
              />
            </div>
            <div>
              <label className="label" htmlFor="lr-qdays">Qualifying days needed</label>
              <input
                id="lr-qdays"
                key={`qdays-${m.rules.qualifyingDaysTarget}`}
                className="input tabular-nums"
                type="number"
                min="1"
                defaultValue={String(m.rules.qualifyingDaysTarget)}
                onBlur={(e) => {
                  const v = parseNum(e.target.value);
                  if (Number.isFinite(v) && v >= 1) void saveAccountPatch({}, undefined, { qualifyingDaysTarget: Math.round(v) });
                }}
              />
            </div>
          </div>
        )}
      </section>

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

          {m.rules.phase === "eval" && onGraduateToFunded && account.status !== "breached" && account.status !== "archived" && (
            <div
              className="rounded-2xl p-3.5"
              style={{
                background: "color-mix(in srgb, var(--good) 14%, var(--surface))",
                border: "1px solid color-mix(in srgb, var(--good) 28%, var(--line))",
              }}
            >
              <p className="text-xs font-semibold text-fg">Passed this Evaluation?</p>
              <p className="mt-0.5 text-[11px] text-muted">
                Marks this Eval as Passed and opens a fresh Funded account with $0 P/L, {fmtUsd(m.preset.fundedBaseRisk)} base risk, and {fmtUsd(m.preset.fundedDailyLossLimit)} DLL.
              </p>
              <button
                type="button"
                disabled={saving}
                className="btn btn-sage btn-sm mt-2"
                onClick={() => void onGraduateToFunded()}
              >
                Graduate to Funded →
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
