"use client";

import {
  evaluatePayoutSafety,
  fmtUsd,
  type FundedPayoutStatus,
  type Rules,
} from "@/lib/trading/mnq";
import { parseNum } from "@/lib/trading/mnq-rules";

/** Funded Payout & Buffer Tracker: qualifying winning days, buffer target progress, and payout safety check. */
export function FundedPayoutCard({
  balance,
  rules,
  status,
  payoutDraft,
  onPayoutDraftChange,
}: {
  balance: number;
  rules: Rules;
  status: FundedPayoutStatus;
  payoutDraft: string;
  onPayoutDraftChange: (v: string) => void;
}) {
  const payoutNum = parseNum(payoutDraft);
  const payout = Number.isFinite(payoutNum) && payoutNum >= 0 ? payoutNum : 0;
  const safety = evaluatePayoutSafety(balance, payout, rules);
  const daysPct = Math.min(100, (status.qualifyingDays / Math.max(1, status.qualifyingDaysTarget)) * 100);
  const bufPct =
    status.fundedBufferTarget > 0 ? Math.min(100, (status.bufferAboveStart / status.fundedBufferTarget) * 100) : 0;

  return (
    <section className="glass space-y-3.5 rounded-[24px] p-4 sm:p-5" style={{ background: "var(--surface)" }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg">Funded Payout &amp; Buffer Tracker</h3>
        <span className="tag font-semibold">
          Locked floor {fmtUsd(status.lockedFloor)}
        </span>
      </div>

      {/* Qualifying Winning Days + Buffer Target Progress */}
      <div className="grid gap-3 sm:grid-cols-2 tabular-nums">
        <div className="rounded-2xl p-3" style={{ background: "var(--surface-2)" }}>
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-semibold text-muted">Qualifying days (≥ {fmtUsd(status.qualifyingDayMin)})</span>
            <span className="font-display text-base text-fg">
              {status.qualifyingDays} / {status.qualifyingDaysTarget}
            </span>
          </div>
          <div className="bar mt-2">
            <i style={{ width: `${daysPct.toFixed(1)}%`, background: status.qualifyingDays >= status.qualifyingDaysTarget ? "var(--good)" : "var(--sage-deep)" }} />
          </div>
        </div>

        <div className="rounded-2xl p-3" style={{ background: "var(--surface-2)" }}>
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-semibold text-muted">Funded buffer target</span>
            <span className="font-display text-base text-fg">
              {fmtUsd(status.bufferAboveStart)} / {fmtUsd(status.fundedBufferTarget)}
            </span>
          </div>
          <div className="bar mt-2">
            <i style={{ width: `${bufPct.toFixed(1)}%`, background: status.bufferAboveStart >= status.fundedBufferTarget ? "var(--good)" : "var(--rose)" }} />
          </div>
        </div>
      </div>

      {/* Interactive Payout Safety Check */}
      <div className="rounded-2xl border border-line p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="min-w-[140px] flex-1">
            <label className="label" htmlFor="funded-payout-check">Payout amount ($)</label>
            <input
              id="funded-payout-check"
              className="input tabular-nums"
              type="text"
              inputMode="decimal"
              value={payoutDraft}
              onChange={(e) => onPayoutDraftChange(e.target.value)}
            />
          </div>
          <div className="text-right tabular-nums">
            <div className="text-[11px] font-semibold text-muted">Max safe payout</div>
            <div className="font-display text-xl text-fg">{fmtUsd(safety.maxSafePayout)}</div>
          </div>
        </div>

        <div
          className="rounded-xl px-3 py-2 text-xs font-semibold tabular-nums"
          style={{
            background: safety.safe
              ? "color-mix(in srgb, var(--good) 16%, var(--surface))"
              : "color-mix(in srgb, var(--rose) 18%, var(--surface))",
            color: safety.safe ? "var(--good)" : "var(--rose)",
          }}
        >
          {safety.safe ? (
            <>
              Safe payout ✓ — Post-payout buffer is {fmtUsd(safety.postPayoutBuffer)} (above {fmtUsd(status.minPostPayoutBuffer)} minimum).
            </>
          ) : (
            <>
              Unsafe payout — Post-payout buffer drops to {fmtUsd(safety.postPayoutBuffer)}, below the {fmtUsd(status.minPostPayoutBuffer)} minimum safety buffer.
            </>
          )}
        </div>
      </div>
    </section>
  );
}
