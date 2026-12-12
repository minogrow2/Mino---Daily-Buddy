"use client";

import {
  DRAWDOWN_LABELS,
  INSTRUMENTS,
  PHASE_LABELS,
  evaluateFundedStatus,
  fmtUsd,
  sizeByStop,
  type BufferPlan,
  type Instrument,
  type ReplayedTrade,
  type Rules,
  type Tier,
} from "@/lib/trading/mnq";
import { STOP_TABLE } from "@/lib/trading/mnq-rules";
import { BalanceSvg } from "./MnqVisuals";
import { FundedPayoutCard } from "./FundedPayoutCard";

export function MnqStatsTab({
  trades,
  balance,
  snap,
  rules,
  plan,
  tier,
  hardLocked,
  base,
  budget,
  fee,
  instrument,
  zoom,
  prog,
  consText,
  payoutDraft,
  onPayoutDraftChange,
  onZoomChange,
}: {
  trades: ReplayedTrade[];
  balance: number;
  snap: { floor: number; need: number; buffer: number; profit: number };
  rules: Rules;
  plan: BufferPlan;
  tier: Tier;
  hardLocked: boolean;
  base: number;
  budget: number;
  fee: number;
  instrument: Instrument;
  zoom: boolean;
  prog: number;
  consText: string;
  payoutDraft: string;
  onPayoutDraftChange: (v: string) => void;
  onZoomChange: (zoom: boolean) => void;
}) {
  const fundedStatus = evaluateFundedStatus(trades, balance, rules);
  const spec = INSTRUMENTS[instrument];

  return (
    <div className="space-y-3">
      <section className="rounded-[24px] border border-line p-4" style={{ background: "var(--surface)" }}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="font-display text-lg">Balance</h3>
            <span className="tag text-[11px]">{PHASE_LABELS[rules.phase]}</span>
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
                aria-pressed={zoom === isZoom}
                onClick={() => onZoomChange(isZoom)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  zoom === isZoom ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <BalanceSvg
          trades={trades}
          bal={balance}
          floorNow={snap.floor}
          tgtNow={rules.startBalance + snap.need}
          start={rules.startBalance}
          zoom={zoom}
        />

        <div className="mt-3 grid grid-cols-3 gap-2 tabular-nums">
          <div>
            <div className="text-[11px] font-semibold text-muted">Now</div>
            <div className="text-sm font-bold">{fmtUsd(balance)}</div>
          </div>
          <div>
            <div className="text-[11px] font-semibold text-muted">Above floor</div>
            <div className="text-sm font-bold">{fmtUsd(snap.buffer)}</div>
          </div>
          <div>
            <div className="text-[11px] font-semibold text-muted">To target</div>
            <div className="text-sm font-bold">{snap.profit >= snap.need ? "Reached" : fmtUsd(snap.need - snap.profit)}</div>
          </div>
        </div>

        <div className="bar mt-3.5" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(prog * 100)}>
          <i style={{ width: `${(prog * 100).toFixed(1)}%`, background: "var(--rose)" }} />
        </div>
        <div className="mt-2 flex justify-between gap-2 text-xs font-semibold tabular-nums">
          <span>
            {(snap.profit < 0 ? "-" : "") + fmtUsd(Math.abs(snap.profit))} of {fmtUsd(snap.need)}
          </span>
          <span className="text-muted">{snap.profit >= snap.need ? "Target reached" : `${fmtUsd(snap.need - snap.profit)} to go`}</span>
        </div>
        <p className="mt-2 text-xs text-muted">{consText}</p>
      </section>

      {rules.phase === "funded" && (
        <FundedPayoutCard
          balance={balance}
          rules={rules}
          status={fundedStatus}
          payoutDraft={payoutDraft}
          onPayoutDraftChange={onPayoutDraftChange}
        />
      )}

      <details className="rounded-[24px] border border-line" style={{ background: "var(--surface)" }}>
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">Drawdown scaling ({PHASE_LABELS[rules.phase]})</summary>
        <div className="space-y-2.5 px-4 pb-4 text-xs text-muted">
          <p>
            Drawdown: <b className="text-fg">{DRAWDOWN_LABELS[rules.drawdownType]}</b> ({fmtUsd(rules.maxLoss)} max loss
            {rules.drawdownType === "static"
              ? `, fixed floor at ${fmtUsd(rules.startBalance - rules.maxLoss)}`
              : `, locks at ${fmtUsd(rules.startBalance)}`}
            ).
          </p>
          {plan.enabled ? (
            <table className="w-full text-xs tabular-nums">
              <thead>
                <tr className="border-b border-line text-left text-muted">
                  <th className="py-1.5 pr-2">Zone</th>
                  <th className="py-1.5 pr-2">Buffer</th>
                  <th className="py-1.5 pr-2">Back up at</th>
                  <th className="py-1.5 text-right">Risk</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-line" style={!hardLocked && tier === "full" ? { background: "var(--surface-2)", fontWeight: 700 } : undefined}>
                  <td className="py-1.5 pr-2 text-fg">Full (1.0x)</td>
                  <td className="py-1.5 pr-2">{fmtUsd(plan.stepDownBelow)}+</td>
                  <td className="py-1.5 pr-2">—</td>
                  <td className="py-1.5 text-right text-fg">{fmtUsd(base)}</td>
                </tr>
                <tr style={!hardLocked && tier === plan.reducedTier ? { background: "var(--surface-2)", fontWeight: 700 } : undefined}>
                  <td className="py-1.5 pr-2 text-fg">
                    {plan.reducedTier === "half" ? "Protective (0.5x)" : "Safety (0.75x)"}
                  </td>
                  <td className="py-1.5 pr-2">Under {fmtUsd(plan.stepDownBelow)}</td>
                  <td className="py-1.5 pr-2">{fmtUsd(plan.stepUpAt)}</td>
                  <td className="py-1.5 text-right text-fg">{fmtUsd(base * plan.riskMultiplier[plan.reducedTier])}</td>
                </tr>
              </tbody>
            </table>
          ) : (
            <p className="text-fg">Flat 1.0x evaluation sizing ({fmtUsd(base)} / trade). Enable Eval Drawdown Buffer in Account settings for optional 0.75x safety scaling.</p>
          )}
        </div>
      </details>

      <details className="rounded-[24px] border border-line" style={{ background: "var(--surface)" }}>
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">Size by stop distance ({spec.symbol})</summary>
        <div className="space-y-2 px-4 pb-4">
          <div className="overflow-x-auto">
            <table className="w-full text-xs tabular-nums">
              <thead>
                <tr className="border-b border-line text-right text-muted">
                  <th className="py-1.5 text-left">Stop</th>
                  <th className="py-1.5">{spec.unitPlural}</th>
                  <th className="py-1.5">Risk</th>
                  <th className="py-1.5">RT Fee</th>
                  <th className="py-1.5">Auto R:R</th>
                </tr>
              </thead>
              <tbody>
                {STOP_TABLE.map((st) => {
                  const rr = st > 20 ? 1.5 : 2;
                  const r = sizeByStop(budget, st, fee, rr, rules, instrument);
                  return (
                    <tr key={st} className="border-b border-line text-right last:border-0">
                      <td className="py-1.5 text-left">{st} pts</td>
                      <td className="py-1.5">{r?.n ?? 0}</td>
                      <td className="py-1.5">{r && r.n ? `-${fmtUsd(r.risk)}` : "-"}</td>
                      <td className="py-1.5 text-muted">{r && r.n ? fmtUsd(r.commission) : "-"}</td>
                      <td className="py-1.5">{r && r.n ? `+${fmtUsd(r.reward)} (${rr}R)` : "-"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </details>
    </div>
  );
}
