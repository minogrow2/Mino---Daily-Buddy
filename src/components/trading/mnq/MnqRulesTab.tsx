"use client";

import {
  PROP_PRESETS,
  presetForBalance,
  round2,
  type AccountPhase,
  type DrawdownType,
  type PropPreset,
  type Rules,
} from "@/lib/trading/mnq";
import { parseNum } from "@/lib/trading/mnq-rules";
import type { MnqRuleOverrides, MnqStrategyPrefs } from "@/lib/trading/mnq-store";

export function MnqRulesTab({
  rules,
  rulePrefs,
  prefs,
  balance,
  high,
  best,
  tradesNet,
  resetArmed,
  onApplyPreset,
  onSwitchPhase,
  onUpdateRules,
  onUpdatePrefs,
  onResetTap,
}: {
  rules: Rules;
  rulePrefs: MnqRuleOverrides;
  prefs: MnqStrategyPrefs;
  balance: number;
  high: number;
  best: number;
  tradesNet: number;
  resetArmed: boolean;
  onApplyPreset: (p: PropPreset) => void;
  onSwitchPhase: (phase: AccountPhase) => void;
  onUpdateRules: (patch: Partial<MnqRuleOverrides>) => void;
  onUpdatePrefs: (patch: Partial<MnqStrategyPrefs>) => void;
  onResetTap: () => void;
}) {
  const preset = presetForBalance(rules.startBalance);
  const riskOptions = rules.phase === "funded" ? preset.fundedRiskOptions : preset.evalRiskOptions;
  const activeRiskStr = rules.phase === "funded" ? prefs.fundedBaseRisk : prefs.baseRisk;

  return (
    <div className="space-y-3.5">
      {/* Only $50K EOD (Default) & $25K EOD presets */}
      <section className="rounded-[24px] border border-line p-4" style={{ background: "var(--surface)" }}>
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h3 className="font-display text-base">EOD Account Presets</h3>
          <span className="text-[11px] text-muted">$50K default · $25K option</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {PROP_PRESETS.map((p) => {
            const isMatch =
              rules.startBalance === p.rules.startBalance &&
              rules.profitTarget === p.rules.profitTarget &&
              rules.maxLoss === p.rules.maxLoss;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onApplyPreset(p)}
                className={`rounded-2xl border p-3 text-left transition ${
                  isMatch ? "border-[var(--rose)] shadow-sm" : "border-line hover:border-[var(--sage)]"
                }`}
                style={{ background: isMatch ? "color-mix(in srgb, var(--rose) 12%, var(--surface))" : "var(--surface-2)" }}
              >
                <div className="font-display text-lg leading-tight text-fg">{p.label}</div>
                <div className="mt-0.5 text-[11px] leading-snug text-muted">{p.note}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Account Phase & Drawdown Scaling */}
      <section className="space-y-3 rounded-[24px] border border-line p-4" style={{ background: "var(--surface)" }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base">Account Phase &amp; Risk</h3>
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
                aria-pressed={rules.phase === p}
                onClick={() => onSwitchPhase(p)}
                className={`rounded-full px-3.5 py-1 text-xs font-bold transition ${
                  rules.phase === p ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* Quick-select risk buttons + custom input */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-muted" htmlFor="mnq-base">
              {rules.phase === "funded" ? "Funded base risk ($)" : "Eval base risk ($)"}
            </label>
            <div className="flex gap-1.5">
              {riskOptions.map((amt) => {
                const active = parseNum(activeRiskStr) === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() =>
                      rules.phase === "funded"
                        ? onUpdatePrefs({ fundedBaseRisk: String(amt) })
                        : onUpdatePrefs({ baseRisk: String(amt) })
                    }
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
            id="mnq-base"
            className="input tabular-nums"
            type="text"
            inputMode="decimal"
            value={activeRiskStr}
            onChange={(e) =>
              rules.phase === "funded"
                ? onUpdatePrefs({ fundedBaseRisk: e.target.value })
                : onUpdatePrefs({ baseRisk: e.target.value })
            }
          />
        </div>

        {rules.phase === "eval" && (
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-line px-3.5 py-2.5 text-xs">
            <span>
              <b className="text-fg">Eval Drawdown Buffer</b>
              <span className="block text-[11px] text-muted">
                Optional 0.75x step-down if buffer &lt; 35% of max loss (back to 1.0x at 42.5%).
              </span>
            </span>
            <input
              type="checkbox"
              className="h-4 w-4 accent-[var(--sage-deep)]"
              checked={rulePrefs.evalDrawdownBuffer}
              onChange={(e) => onUpdateRules({ evalDrawdownBuffer: e.target.checked })}
            />
          </label>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="mnq-fee">MNQ RT Fee ($)</label>
            <input
              id="mnq-fee"
              className="input tabular-nums"
              type="text"
              inputMode="decimal"
              value={prefs.fee}
              onChange={(e) => onUpdatePrefs({ fee: e.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="nq-fee">NQ Mini RT Fee ($)</label>
            <input
              id="nq-fee"
              className="input tabular-nums"
              type="text"
              inputMode="decimal"
              value={prefs.feeNq}
              onChange={(e) => onUpdatePrefs({ feeNq: e.target.value })}
            />
          </div>
        </div>
      </section>

      {/* Prop Firm Rules */}
      <section className="space-y-3 rounded-[24px] border border-line p-4" style={{ background: "var(--surface)" }}>
        <h3 className="font-display text-base">Prop firm rules</h3>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="r-start">Account size ($)</label>
            <input
              id="r-start"
              key={`start-${rules.startBalance}`}
              className="input tabular-nums"
              type="text"
              inputMode="decimal"
              defaultValue={String(rules.startBalance)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                onUpdateRules({ startBalance: Number.isFinite(v) && v > 0 ? v : null });
              }}
            />
          </div>
          <div>
            <label className="label" htmlFor="r-target">Profit target ($)</label>
            <input
              id="r-target"
              key={`tgt-${rules.profitTarget}`}
              className="input tabular-nums"
              type="text"
              inputMode="decimal"
              defaultValue={String(rules.profitTarget)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                onUpdateRules({ profitTarget: Number.isFinite(v) && v > 0 ? v : null });
              }}
            />
          </div>
          <div>
            <label className="label" htmlFor="r-mll">Max loss limit ($)</label>
            <input
              id="r-mll"
              key={`mll-${rules.maxLoss}`}
              className="input tabular-nums"
              type="text"
              inputMode="decimal"
              defaultValue={String(rules.maxLoss)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                if (Number.isFinite(v) && v >= 50) onUpdateRules({ maxLoss: v });
              }}
            />
          </div>
          <div>
            <label className="label" htmlFor="r-dll">Daily loss limit ($)</label>
            <input
              id="r-dll"
              key={`dll-${rules.dailyLossLimit}`}
              className="input tabular-nums"
              type="text"
              inputMode="decimal"
              placeholder="0 = none"
              defaultValue={String(rules.dailyLossLimit)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                onUpdateRules({ dailyLossLimit: Number.isFinite(v) && v >= 0 ? v : 0 });
              }}
            />
          </div>
        </div>

        <div>
          <div className="label">Drawdown type</div>
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl p-1" style={{ background: "var(--surface-2)" }}>
            {(
              [
                ["eod_trailing", "EOD Trailing"],
                ["intraday_trailing", "Intraday"],
                ["static", "Static"],
              ] as const
            ).map(([val, lbl]) => {
              const active = rules.drawdownType === val;
              return (
                <button
                  key={val}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdateRules({ drawdownType: val as DrawdownType })}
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

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="r-dpc">Daily profit cap ($)</label>
            <input
              id="r-dpc"
              key={`dpc-${rules.dailyProfitCap}`}
              className="input tabular-nums"
              type="text"
              inputMode="decimal"
              defaultValue={String(rules.dailyProfitCap)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                onUpdateRules({ dailyProfitCap: Number.isFinite(v) && v >= 0 ? v : 0 });
              }}
            />
          </div>
          <div>
            <label className="label" htmlFor="r-cons">Consistency rule (%)</label>
            <input
              id="r-cons"
              key={`cons-${rulePrefs.consistencyPct}`}
              className="input tabular-nums"
              type="text"
              inputMode="decimal"
              placeholder="0 = off"
              defaultValue={String(rulePrefs.consistencyPct)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                onUpdateRules({ consistencyPct: Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 0 });
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2">
          <div>
            <label className="label" htmlFor="r-micros">Max micros</label>
            <input
              id="r-micros"
              key={`micros-${rules.maxMicros}`}
              className="input tabular-nums"
              type="text"
              inputMode="numeric"
              defaultValue={String(rules.maxMicros)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                if (Number.isFinite(v) && v >= 1) onUpdateRules({ maxMicros: Math.round(v) });
              }}
            />
          </div>
          <div>
            <label className="label" htmlFor="r-maxt">Max trades</label>
            <input
              id="r-maxt"
              key={`maxt-${rules.maxTradesPerDay}`}
              className="input tabular-nums"
              type="text"
              inputMode="numeric"
              defaultValue={String(rules.maxTradesPerDay)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                onUpdateRules({ maxTradesPerDay: Number.isFinite(v) && v >= 0 ? Math.round(v) : 0 });
              }}
            />
          </div>
          <div>
            <label className="label" htmlFor="r-maxl">Max losses</label>
            <input
              id="r-maxl"
              key={`maxl-${rules.maxLossesPerDay}`}
              className="input tabular-nums"
              type="text"
              inputMode="numeric"
              defaultValue={String(rules.maxLossesPerDay)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                onUpdateRules({ maxLossesPerDay: Number.isFinite(v) && v >= 0 ? Math.round(v) : 0 });
              }}
            />
          </div>
          <div>
            <label className="label" htmlFor="r-wide">Wide stop</label>
            <input
              id="r-wide"
              key={`wide-${rules.wideStopWarningPts}`}
              className="input tabular-nums"
              type="text"
              inputMode="decimal"
              defaultValue={String(rules.wideStopWarningPts)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                if (Number.isFinite(v) && v > 0) onUpdateRules({ wideStopWarningPts: v });
              }}
            />
          </div>
        </div>
      </section>

      {/* Funded Payout Rules */}
      {rules.phase === "funded" && (
        <section className="space-y-3 rounded-[24px] border border-line p-4" style={{ background: "var(--surface)" }}>
          <h3 className="font-display text-base">Funded payout rules</h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="r-fbuf">Buffer target ($)</label>
              <input
                id="r-fbuf"
                key={`fbuf-${rules.fundedBufferTarget}`}
                className="input tabular-nums"
                type="text"
                inputMode="decimal"
                defaultValue={String(rules.fundedBufferTarget)}
                onBlur={(e) => {
                  const v = parseNum(e.target.value);
                  if (Number.isFinite(v) && v >= 0) onUpdateRules({ fundedBufferTarget: v });
                }}
              />
            </div>
            <div>
              <label className="label" htmlFor="r-minpost">Min post-payout buffer ($)</label>
              <input
                id="r-minpost"
                key={`minpost-${rules.minPostPayoutBuffer}`}
                className="input tabular-nums"
                type="text"
                inputMode="decimal"
                defaultValue={String(rules.minPostPayoutBuffer)}
                onBlur={(e) => {
                  const v = parseNum(e.target.value);
                  if (Number.isFinite(v) && v >= 0) onUpdateRules({ minPostPayoutBuffer: v });
                }}
              />
            </div>
            <div>
              <label className="label" htmlFor="r-qmin">Qualifying day min ($)</label>
              <input
                id="r-qmin"
                key={`qmin-${rules.qualifyingDayMin}`}
                className="input tabular-nums"
                type="text"
                inputMode="decimal"
                defaultValue={String(rules.qualifyingDayMin)}
                onBlur={(e) => {
                  const v = parseNum(e.target.value);
                  if (Number.isFinite(v) && v >= 0) onUpdateRules({ qualifyingDayMin: v });
                }}
              />
            </div>
            <div>
              <label className="label" htmlFor="r-qdays">Qualifying days needed</label>
              <input
                id="r-qdays"
                key={`qdays-${rules.qualifyingDaysTarget}`}
                className="input tabular-nums"
                type="text"
                inputMode="numeric"
                defaultValue={String(rules.qualifyingDaysTarget)}
                onBlur={(e) => {
                  const v = parseNum(e.target.value);
                  if (Number.isFinite(v) && v >= 1) onUpdateRules({ qualifyingDaysTarget: Math.round(v) });
                }}
              />
            </div>
          </div>
        </section>
      )}

      {/* Manual Balance Sync */}
      <details className="rounded-[24px] border border-line" style={{ background: "var(--surface)" }}>
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">Balance sync &amp; reset</summary>
        <div className="space-y-3 px-4 pb-4">
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="label" htmlFor="mnq-bal">Current bal</label>
              <input
                id="mnq-bal"
                key={`bal-${balance}`}
                className="input tabular-nums"
                type="text"
                inputMode="decimal"
                defaultValue={String(balance)}
                onBlur={(e) => {
                  const v = parseNum(e.target.value);
                  if (Number.isFinite(v)) {
                    onUpdatePrefs({ balanceOffset: round2(v - (rules.startBalance + tradesNet)) });
                  }
                }}
              />
            </div>
            <div>
              <label className="label" htmlFor="mnq-high">Peak bal</label>
              <input
                id="mnq-high"
                key={`high-${high}`}
                className="input tabular-nums"
                type="text"
                inputMode="decimal"
                defaultValue={String(high)}
                onBlur={(e) => {
                  const v = parseNum(e.target.value);
                  onUpdatePrefs({ highOverride: Number.isFinite(v) ? v : null });
                }}
              />
            </div>
            <div>
              <label className="label" htmlFor="mnq-best">Best day</label>
              <input
                id="mnq-best"
                key={`best-${best}`}
                className="input tabular-nums"
                type="text"
                inputMode="decimal"
                defaultValue={String(best)}
                onBlur={(e) => {
                  const v = parseNum(e.target.value);
                  onUpdatePrefs({ bestOverride: Number.isFinite(v) && v >= 0 ? v : null });
                }}
              />
            </div>
          </div>
          <button type="button" className={resetArmed ? "btn btn-primary btn-sm" : "btn btn-sm"} onClick={onResetTap}>
            {resetArmed ? "Tap again to reset rules" : "Reset calculator settings"}
          </button>
        </div>
      </details>
    </div>
  );
}
