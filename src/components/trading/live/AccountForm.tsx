"use client";

import { useState } from "react";
import { DraftNote } from "@/components/ui/DraftNote";
import { useDraft } from "@/lib/drafts";
import { createClient } from "@/lib/supabase/client";
import { Modal, ErrorNote } from "@/components/ui/Modal";
import {
  EOD_50K,
  INSTRUMENTS,
  PROP_PRESETS,
  fmtUsd,
  presetForBalance,
  type AccountPhase,
  type PropPreset,
} from "@/lib/trading/mnq";
import {
  DEFAULT_MNQ_PREFS,
  loadRemoteMnqStore,
  readLocalMnqStore,
  saveRemoteMnqStore,
  type MnqStrategyPrefs,
} from "@/lib/trading/mnq-store";
import type { Account, AccountType } from "./useLiveData";

type Values = {
  firm: string;
  label: string;
  accountType: AccountType;
  phase: AccountPhase;
  currency: string;
  size: string;
  start: string;
  target: string;
  overallAmt: string;
  dailyAmt: string;
  dailyProfitCap: string;
  baseRisk: string;
  maxTrades: string;
  maxLosses: string;
  consistencyPct: string;
  drawdown: "static" | "trailing";
  evalDrawdownBuffer: boolean;
  floating: boolean;
  fees: boolean;
  tz: string;
  resetTime: string;
  notes: string;
};

const defaultPreset = PROP_PRESETS[0]; // $50K EOD

const blank: Values = {
  firm: "",
  label: "",
  accountType: "prop_firm",
  phase: "eval",
  currency: "USD",
  size: String(defaultPreset.rules.startBalance),
  start: String(defaultPreset.rules.startBalance),
  target: String(defaultPreset.rules.profitTarget),
  overallAmt: String(defaultPreset.rules.maxLoss),
  dailyAmt: String(defaultPreset.evalDailyLossLimit),
  dailyProfitCap: String(defaultPreset.rules.dailyProfitCap),
  baseRisk: String(defaultPreset.evalBaseRisk),
  maxTrades: String(defaultPreset.rules.maxTradesPerDay),
  maxLosses: String(defaultPreset.rules.maxLossesPerDay),
  consistencyPct: String(Math.round(defaultPreset.rules.consistency * 100)),
  drawdown: "trailing",
  evalDrawdownBuffer: false,
  floating: false,
  fees: true,
  tz: "America/Chicago",
  resetTime: "17:00",
  notes: "",
};

function fromAccount(a: Account, existingPrefs?: MnqStrategyPrefs): Values {
  const startBalance = a.starting_balance > 0 ? a.starting_balance : a.account_size;
  const preset = presetForBalance(startBalance);
  const phase: AccountPhase = existingPrefs?.rules.phase === "funded" ? "funded" : "eval";
  const maxLoss =
    a.max_overall_loss ??
    (a.max_overall_loss_pct != null ? Math.round((a.max_overall_loss_pct / 100) * a.account_size) : preset.rules.maxLoss);
  const dailyLoss =
    a.max_daily_loss ??
    (a.max_daily_loss_pct != null
      ? Math.round((a.max_daily_loss_pct / 100) * a.account_size)
      : phase === "funded"
        ? preset.fundedDailyLossLimit
        : preset.evalDailyLossLimit);

  return {
    firm: a.firm_name,
    label: a.account_label,
    accountType: a.account_type ?? "prop_firm",
    phase,
    currency: a.currency,
    size: String(a.account_size),
    start: String(a.starting_balance),
    target: a.profit_target == null ? "" : String(a.profit_target),
    overallAmt: String(maxLoss),
    dailyAmt: String(dailyLoss),
    dailyProfitCap: String(existingPrefs?.rules.dailyProfitCap ?? preset.rules.dailyProfitCap),
    baseRisk:
      phase === "funded"
        ? (existingPrefs?.fundedBaseRisk ?? String(preset.fundedBaseRisk))
        : (existingPrefs?.baseRisk ?? String(preset.evalBaseRisk)),
    maxTrades: a.max_trades_per_day == null ? String(preset.rules.maxTradesPerDay) : String(a.max_trades_per_day),
    maxLosses: String(existingPrefs?.rules.maxLossesPerDay ?? preset.rules.maxLossesPerDay),
    consistencyPct: String(existingPrefs?.rules.consistencyPct ?? Math.round(preset.rules.consistency * 100)),
    drawdown: a.drawdown_type,
    evalDrawdownBuffer: !!existingPrefs?.rules.evalDrawdownBuffer,
    floating: a.include_floating,
    fees: a.include_fees,
    tz: a.reset_timezone || "America/Chicago",
    resetTime: a.reset_time || "17:00",
    notes: a.notes,
  };
}

const opt = (s: string) => (s.trim() === "" ? null : Number(s));
const CURRENCIES = ["USD", "EUR", "GBP", "AUD", "JPY", "PHP"];

function validTz(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function AccountForm({
  account,
  onClose,
  onSaved,
}: {
  account: Account | null;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const existingPrefs = account ? readLocalMnqStore().byStrategy[`live:${account.id}`] : undefined;
  const draft = useDraft<Values>(
    `account-v2:${account?.id ?? "new"}`,
    account ? fromAccount(account, existingPrefs) : blank,
  );
  const v = draft.value;
  const set = draft.set;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const activeSize = Number(v.size) || EOD_50K.startBalance;
  const preset = presetForBalance(activeSize);
  const riskOptions = v.phase === "funded" ? preset.fundedRiskOptions : preset.evalRiskOptions;

  function patchValues(patch: Partial<Values>) {
    (Object.keys(patch) as (keyof Values)[]).forEach((k) => {
      const val = patch[k];
      if (val !== undefined) set(k, val as Values[typeof k]);
    });
  }

  function applyPreset(p: PropPreset) {
    const isFunded = v.phase === "funded";
    patchValues({
      size: String(p.rules.startBalance),
      start: String(p.rules.startBalance),
      target: String(p.rules.profitTarget),
      overallAmt: String(p.rules.maxLoss),
      dailyAmt: String(isFunded ? p.fundedDailyLossLimit : p.evalDailyLossLimit),
      dailyProfitCap: String(p.rules.dailyProfitCap),
      baseRisk: String(isFunded ? p.fundedBaseRisk : p.evalBaseRisk),
      maxTrades: String(p.rules.maxTradesPerDay),
      maxLosses: String(p.rules.maxLossesPerDay),
      consistencyPct: String(Math.round(p.rules.consistency * 100)),
      drawdown: "trailing",
      fees: true,
    });
  }

  function switchPhase(nextPhase: AccountPhase) {
    if (v.phase === nextPhase) return;
    const isFunded = nextPhase === "funded";
    const curDll = Number(v.dailyAmt);
    const nextDll =
      curDll === preset.evalDailyLossLimit || curDll === preset.fundedDailyLossLimit || !Number.isFinite(curDll)
        ? String(isFunded ? preset.fundedDailyLossLimit : preset.evalDailyLossLimit)
        : v.dailyAmt;
    const curRisk = Number(v.baseRisk);
    const nextRisk =
      curRisk === preset.evalBaseRisk ||
      curRisk === preset.fundedBaseRisk ||
      preset.evalRiskOptions.includes(curRisk) ||
      preset.fundedRiskOptions.includes(curRisk)
        ? String(isFunded ? preset.fundedBaseRisk : preset.evalBaseRisk)
        : v.baseRisk;
    patchValues({
      phase: nextPhase,
      dailyAmt: nextDll,
      baseRisk: nextRisk,
    });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const size = Number(v.size);
    const start = Number(v.start.trim() === "" ? v.size : v.start);
    if (!v.firm.trim()) return setError("Enter the prop firm or account name.");
    if (!(size > 0)) return setError("Enter an account size above zero.");
    if (!(start >= 0)) return setError("Starting balance must be zero or more.");
    if (v.target.trim() !== "" && !(Number(v.target) > 0)) return setError("Profit target must be above zero.");
    if (v.overallAmt.trim() !== "" && !(Number(v.overallAmt) > 0)) return setError("Max overall loss must be above zero.");
    if (v.dailyAmt.trim() !== "" && !(Number(v.dailyAmt) >= 0)) return setError("Daily loss limit must be zero or more.");
    if (!validTz(v.tz.trim())) return setError("Enter a valid timezone (e.g. America/Chicago).");
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.resetTime)) return setError("Reset time must be HH:MM (e.g. 17:00).");

    setBusy(true);
    setError(null);

    const row = {
      firm_name: v.firm.trim(),
      account_label: v.label.trim(),
      account_type: v.accountType,
      currency: v.currency,
      account_size: size,
      starting_balance: start,
      max_daily_loss: Number(v.dailyAmt) > 0 ? Number(v.dailyAmt) : null,
      max_daily_loss_pct: null,
      max_overall_loss: opt(v.overallAmt),
      max_overall_loss_pct: null,
      drawdown_type: v.drawdown,
      daily_loss_basis: "account_size" as const,
      include_floating: v.floating,
      include_fees: v.fees,
      profit_target: opt(v.target),
      max_trades_per_day: Number(v.maxTrades) > 0 ? Math.round(Number(v.maxTrades)) : null,
      reset_timezone: v.tz.trim(),
      reset_time: v.resetTime,
      warn_low: 70,
      warn_high: 85,
      notes: v.notes.trim(),
    };

    const sb = createClient();
    let savedId = account?.id ?? "";
    if (account) {
      const { error: err } = await sb.from("prop_accounts").update(row).eq("id", account.id);
      if (err) {
        setBusy(false);
        return setError(err.message);
      }
    } else {
      const { data, error: err } = await sb.from("prop_accounts").insert(row).select("id").single();
      if (err || !data) {
        setBusy(false);
        return setError(err?.message ?? "Could not create the account.");
      }
      savedId = String(data.id);
    }

    // Immediately sync the connected NQ/MNQ sizer store for this account
    try {
      const matched = presetForBalance(start);
      const store = await loadRemoteMnqStore();
      const key = `live:${savedId}`;
      const prev = store.byStrategy[key] ?? DEFAULT_MNQ_PREFS;
      const riskVal = Number(v.baseRisk);
      const cleanRisk = Number.isFinite(riskVal) && riskVal > 0 ? String(riskVal) : String(v.phase === "funded" ? matched.fundedBaseRisk : matched.evalBaseRisk);
      const nextPrefs: MnqStrategyPrefs = {
        ...prev,
        instrument: matched.id === "25k" ? "MNQ" : prev.instrument,
        baseRisk: v.phase === "eval" ? cleanRisk : (prev.baseRisk || String(matched.evalBaseRisk)),
        fundedBaseRisk: v.phase === "funded" ? cleanRisk : (prev.fundedBaseRisk || String(matched.fundedBaseRisk)),
        fee: prev.fee || String(INSTRUMENTS.MNQ.defaultFee.toFixed(2)),
        feeNq: prev.feeNq || String(INSTRUMENTS.NQ.defaultFee.toFixed(2)),
        rules: {
          ...prev.rules,
          startBalance: start,
          profitTarget: opt(v.target),
          maxLoss: Math.max(50, Number(v.overallAmt) || matched.rules.maxLoss),
          drawdownType: v.drawdown === "static" ? "static" : "eod_trailing",
          phase: v.phase,
          evalDrawdownBuffer: v.evalDrawdownBuffer,
          dailyLossLimit: Math.max(0, Number(v.dailyAmt) || 0),
          dailyProfitCap: Math.max(0, Number(v.dailyProfitCap) || 0),
          consistencyPct: Math.max(0, Math.min(100, Number(v.consistencyPct) || 0)),
          maxMicros: matched.rules.maxMicros,
          maxTradesPerDay: Math.max(0, Math.round(Number(v.maxTrades) || 0)),
          maxLossesPerDay: Math.max(0, Math.round(Number(v.maxLosses) || 0)),
          wideStopWarningPts: matched.rules.wideStopWarningPts,
          fundedBufferTarget: matched.rules.fundedBufferTarget,
          minPostPayoutBuffer: matched.rules.minPostPayoutBuffer,
          qualifyingDayMin: matched.rules.qualifyingDayMin,
          qualifyingDaysTarget: matched.rules.qualifyingDaysTarget,
        },
      };
      await saveRemoteMnqStore({
        ...store,
        byStrategy: { ...store.byStrategy, [key]: nextPrefs },
      });
    } catch {
      // Non-fatal: account was created; defaults will still derive cleanly from prop_accounts.
    }

    setBusy(false);
    draft.clear();
    onSaved(savedId);
  }

  return (
    <Modal title={account ? "Edit trading account" : "New trading account"} onClose={onClose} wide>
      <form onSubmit={save} className="space-y-4">
        <DraftNote show={draft.restored} onDiscard={draft.reset} />

        {/* 1. Preset ($50K EOD | $25K EOD) + Phase (Eval | Funded) */}
        <div className="space-y-3 rounded-[22px] border border-line p-3.5" style={{ background: "var(--surface)" }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-display text-base">Account Preset &amp; Phase</span>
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
                  aria-pressed={v.phase === p}
                  onClick={() => switchPhase(p)}
                  className={`rounded-full px-3.5 py-1 text-xs font-bold transition ${
                    v.phase === p ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {PROP_PRESETS.map((p) => {
              const match = Number(v.size) === p.rules.startBalance && Number(v.overallAmt) === p.rules.maxLoss;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className={`rounded-2xl border p-3 text-left transition ${
                    match ? "border-[var(--rose)] shadow-sm" : "border-line hover:border-[var(--sage)]"
                  }`}
                  style={{ background: match ? "color-mix(in srgb, var(--rose) 12%, var(--surface))" : "var(--surface-2)" }}
                >
                  <div className="font-display text-lg leading-tight text-fg">{p.label}</div>
                  <div className="mt-0.5 text-[11px] text-muted">{p.note}</div>
                </button>
              );
            })}
          </div>

          {/* Live Summary Strip */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2 text-xs text-muted tabular-nums" style={{ background: "var(--surface-2)" }}>
            <span>Size <b className="text-fg">{fmtUsd(Number(v.size) || 0)}</b></span>
            <span>· Target <b className="text-fg">{v.target ? fmtUsd(Number(v.target)) : "—"}</b></span>
            <span>· EOD DD <b className="text-fg">{v.overallAmt ? fmtUsd(Number(v.overallAmt)) : "—"}</b></span>
            <span>· DLL <b className="text-fg">{Number(v.dailyAmt) > 0 ? fmtUsd(Number(v.dailyAmt)) : "Off"}</b></span>
            <span>· Profit Cap <b className="text-fg">{Number(v.dailyProfitCap) > 0 ? fmtUsd(Number(v.dailyProfitCap)) : "Off"}</b></span>
          </div>
        </div>

        {/* 2. Core Details: Account Type, Firm Name, Label, Base Risk */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <div className="label">Account type</div>
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl p-1" style={{ background: "var(--surface-2)" }}>
              {(
                [
                  ["prop_firm", "Prop Firm"],
                  ["demo", "Demo · Forward"],
                  ["personal_live", "Personal Live"],
                ] as const
              ).map(([val, lbl]) => {
                const active = v.accountType === val;
                return (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={active}
                    onClick={() => set("accountType", val)}
                    className={`rounded-xl py-1.5 text-xs font-semibold transition ${active ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"}`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="label" htmlFor="a-firm">
              {v.accountType === "prop_firm" ? "Prop firm name" : "Broker / Account name"}
            </label>
            <input
              id="a-firm"
              className="input"
              placeholder="e.g. Topstep, Tradeify, FundedNext"
              value={v.firm}
              maxLength={120}
              onChange={(e) => set("firm", e.target.value)}
              autoFocus={!account}
            />
          </div>

          <div>
            <label className="label" htmlFor="a-label">Account label (optional)</label>
            <input
              id="a-label"
              className="input"
              placeholder={v.phase === "funded" ? "e.g. 50K Funded #1" : "e.g. 50K Eval #1"}
              value={v.label}
              maxLength={120}
              onChange={(e) => set("label", e.target.value)}
            />
          </div>

          <div className="sm:col-span-2">
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-xs text-muted" htmlFor="a-risk">
                {v.phase === "funded" ? "Funded base risk per trade ($)" : "Eval base risk per trade ($)"}
              </label>
              <div className="flex gap-1.5">
                {riskOptions.map((amt) => {
                  const active = Number(v.baseRisk) === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => set("baseRisk", String(amt))}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold transition ${
                        active ? "bg-[var(--rose)] text-white shadow-sm" : "bg-surface-2 text-muted hover:text-fg"
                      }`}
                    >
                      ${amt}
                    </button>
                  );
                })}
              </div>
            </div>
            <input
              id="a-risk"
              className="input tabular-nums"
              type="number"
              min="1"
              step="any"
              value={v.baseRisk}
              onChange={(e) => set("baseRisk", e.target.value)}
            />
          </div>
        </div>

        {/* 3. Collapsible Customize Rules */}
        <details className="rounded-[22px] border border-line" style={{ background: "var(--surface)" }}>
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">Customize rules &amp; limits</summary>
          <div className="space-y-3 px-4 pb-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="label" htmlFor="a-size">Account size ($)</label>
                <input id="a-size" className="input tabular-nums" type="number" min="0" step="any" value={v.size} onChange={(e) => set("size", e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="a-start">Starting balance ($)</label>
                <input id="a-start" className="input tabular-nums" type="number" min="0" step="any" value={v.start} onChange={(e) => set("start", e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="a-target">Profit target ($)</label>
                <input id="a-target" className="input tabular-nums" type="number" min="0" step="any" value={v.target} onChange={(e) => set("target", e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="a-oam">Max overall loss ($)</label>
                <input id="a-oam" className="input tabular-nums" type="number" min="0" step="any" value={v.overallAmt} onChange={(e) => set("overallAmt", e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="a-dam">Daily loss limit ($)</label>
                <input id="a-dam" className="input tabular-nums" type="number" min="0" step="any" value={v.dailyAmt} onChange={(e) => set("dailyAmt", e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="a-dpc">Daily profit cap ($)</label>
                <input id="a-dpc" className="input tabular-nums" type="number" min="0" step="any" value={v.dailyProfitCap} onChange={(e) => set("dailyProfitCap", e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="a-dd">Drawdown type</label>
                <select id="a-dd" className="input" value={v.drawdown} onChange={(e) => set("drawdown", e.target.value as "static" | "trailing")}>
                  <option value="trailing">EOD Trailing</option>
                  <option value="static">Static</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="a-maxt">Max trades / day</label>
                <input id="a-maxt" className="input tabular-nums" type="number" min="0" step="1" value={v.maxTrades} onChange={(e) => set("maxTrades", e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="a-maxl">Max losses / day</label>
                <input id="a-maxl" className="input tabular-nums" type="number" min="0" step="1" value={v.maxLosses} onChange={(e) => set("maxLosses", e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="a-cons">Consistency (%)</label>
                <input id="a-cons" className="input tabular-nums" type="number" min="0" max="100" value={v.consistencyPct} onChange={(e) => set("consistencyPct", e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="a-cur">Currency</label>
                <select id="a-cur" className="input" value={v.currency} onChange={(e) => set("currency", e.target.value)}>
                  {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="a-rt">CME Reset (CT)</label>
                <input id="a-rt" className="input tabular-nums" value={v.resetTime} onChange={(e) => set("resetTime", e.target.value)} />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={v.fees} onChange={(e) => set("fees", e.target.checked)} className="accent-[var(--sage-deep)]" />
                Subtract RT fees ($1.20 MNQ / $4.00 NQ)
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={v.floating} onChange={(e) => set("floating", e.target.checked)} className="accent-[var(--sage-deep)]" />
                Count floating P/L
              </label>
              {v.phase === "eval" && (
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={v.evalDrawdownBuffer} onChange={(e) => set("evalDrawdownBuffer", e.target.checked)} className="accent-[var(--sage-deep)]" />
                  Eval 0.75x safety buffer (&lt;35% DD)
                </label>
              )}
            </div>

            <div>
              <label className="label" htmlFor="a-notes">Notes (optional)</label>
              <textarea id="a-notes" className="input" rows={2} maxLength={5000} value={v.notes} onChange={(e) => set("notes", e.target.value)} />
            </div>
          </div>
        </details>

        <ErrorNote error={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : account ? "Save changes" : `Create ${v.phase === "funded" ? "Funded" : "Eval"} account`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
