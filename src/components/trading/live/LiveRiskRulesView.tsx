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
  type PropPreset,
  type ReplayTradeInput,
} from "@/lib/trading/mnq";
import { parseNum } from "@/lib/trading/mnq-rules";
import type { MnqRuleOverrides, MnqStrategyPrefs } from "@/lib/trading/mnq-store";
import type { TradeRow } from "@/lib/trading/metrics";
import { fmtStamp } from "@/lib/dates";
import { ErrorNote } from "@/components/ui/Modal";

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

      <section className="glass space-y-4 rounded-[26px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl">Prop firm &amp; MNQ rules</h2>
          {savedMsg && <span className="tag font-semibold">{savedMsg}</span>}
        </div>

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
