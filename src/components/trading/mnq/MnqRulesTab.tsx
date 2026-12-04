"use client";

import { PROP_PRESETS, round2, type DrawdownType, type PropPreset, type Rules } from "@/lib/trading/mnq";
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
  onUpdateRules: (patch: Partial<MnqRuleOverrides>) => void;
  onUpdatePrefs: (patch: Partial<MnqStrategyPrefs>) => void;
  onResetTap: () => void;
}) {
  return (
    <div className="space-y-3.5">
      <section className="rounded-[24px] border border-line p-4" style={{ background: "var(--surface)" }}>
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h3 className="font-display text-base">Quick account presets</h3>
          <span className="text-[11px] text-muted">Tap to fill, then tweak freely</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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
                className={`rounded-2xl border p-2.5 text-left transition ${
                  isMatch ? "border-[var(--rose)] shadow-sm" : "border-line hover:border-[var(--sage)]"
                }`}
                style={{ background: isMatch ? "color-mix(in srgb, var(--rose) 12%, var(--surface))" : "var(--surface-2)" }}
              >
                <div className="font-display text-base leading-tight text-fg">{p.label}</div>
                <div className="mt-0.5 text-[10px] leading-snug text-muted">{p.note}</div>
              </button>
            );
          })}
        </div>
      </section>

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
              defaultValue={rules.dailyLossLimit ? String(rules.dailyLossLimit) : "0"}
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
        </div>
      </section>

      <section className="space-y-3 rounded-[24px] border border-line p-4" style={{ background: "var(--surface)" }}>
        <h3 className="font-display text-base">Risk &amp; daily discipline</h3>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="mnq-base">Full-size risk ($)</label>
            <input
              id="mnq-base"
              className="input tabular-nums"
              type="text"
              inputMode="decimal"
              value={prefs.baseRisk}
              onChange={(e) => onUpdatePrefs({ baseRisk: e.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="mnq-fee">Fee / micro RT ($)</label>
            <input
              id="mnq-fee"
              className="input tabular-nums"
              type="text"
              inputMode="decimal"
              value={prefs.fee}
              onChange={(e) => onUpdatePrefs({ fee: e.target.value })}
            />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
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
            <label className="label" htmlFor="r-capr">Profit cap (R)</label>
            <input
              id="r-capr"
              key={`capr-${rules.dailyCapR}`}
              className="input tabular-nums"
              type="text"
              inputMode="decimal"
              defaultValue={String(rules.dailyCapR)}
              onBlur={(e) => {
                const v = parseNum(e.target.value);
                onUpdateRules({ dailyCapR: Number.isFinite(v) && v >= 0 ? v : 0 });
              }}
            />
          </div>
        </div>
        <p className="text-[11px] text-muted">Enter 0 for any limit you want turned off. Buffer zones and bullets rescale automatically to your Max Loss.</p>
      </section>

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
          <p className="text-[11px] text-muted">
            Synced automatically from this strategy’s trades. Resetting restores default calculator rules without deleting logged trades.
          </p>
          <button type="button" className={resetArmed ? "btn btn-primary btn-sm" : "btn btn-sm"} onClick={onResetTap}>
            {resetArmed ? "Tap again to reset rules" : "Reset calculator settings"}
          </button>
        </div>
      </details>
    </div>
  );
}
