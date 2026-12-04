"use client";

import {
  DRAWDOWN_LABELS,
  fmtUsd,
  sizeByStop,
  type BufferPlan,
  type ReplayedTrade,
  type Rules,
  type Tier,
} from "@/lib/trading/mnq";
import { STOP_TABLE } from "@/lib/trading/mnq-rules";
import { BalanceSvg } from "./MnqVisuals";

export function MnqStatsTab({
  trades,
  balance,
  snap,
  rules,
  plan,
  tier,
  breached,
  dailyBreached,
  base,
  budget,
  fee,
  zoom,
  prog,
  consText,
  onZoomChange,
}: {
  trades: ReplayedTrade[];
  balance: number;
  snap: { floor: number; need: number; buffer: number; profit: number };
  rules: Rules;
  plan: BufferPlan;
  tier: Tier;
  breached: boolean;
  dailyBreached: boolean;
  base: number;
  budget: number;
  fee: number;
  zoom: boolean;
  prog: number;
  consText: string;
  onZoomChange: (zoom: boolean) => void;
}) {
  return (
    <div className="space-y-3">
      <section className="rounded-[24px] border border-line p-4" style={{ background: "var(--surface)" }}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="font-display text-lg">Balance</h3>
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

      <details className="rounded-[24px] border border-line" style={{ background: "var(--surface)" }}>
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">How the buffer works</summary>
        <div className="space-y-3 px-4 pb-4">
          <ul className="list-disc space-y-1.5 pl-4 text-xs text-muted">
            <li>
              Drawdown is set to <b className="text-fg">{DRAWDOWN_LABELS[rules.drawdownType]}</b> ({fmtUsd(rules.maxLoss)} max loss
              {rules.drawdownType === "static"
                ? `, fixed floor at ${fmtUsd(rules.startBalance - rules.maxLoss)}`
                : `, locks at ${fmtUsd(rules.startBalance)}`}
              ).
            </li>
            <li>Each bullet is one full-size loss. Sage is full size, amber is half, and rose is quarter size.</li>
            <li>Size steps down immediately under a line, and steps back up only after clearing the cushion.</li>
            <li>Under {fmtUsd(plan.stepDownBelow.stop)} of buffer, pause and review your journal.</li>
          </ul>
          <div className="overflow-x-auto">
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
                {(
                  [
                    ["full", "Full", `${fmtUsd(plan.stepDownBelow.half)}+`, "-", 1],
                    ["half", "Half", `${fmtUsd(plan.stepDownBelow.quarter)} – ${fmtUsd(plan.stepDownBelow.half - 1)}`, fmtUsd(plan.stepUpAt.full), 0.5],
                    ["quarter", "Quarter", `${fmtUsd(plan.stepDownBelow.stop)} – ${fmtUsd(plan.stepDownBelow.quarter - 1)}`, fmtUsd(plan.stepUpAt.half), 0.25],
                    ["stop", "Pause", `Under ${fmtUsd(plan.stepDownBelow.stop)}`, fmtUsd(plan.stepUpAt.quarter), 0.25],
                  ] as const
                ).map(([tKey, name, range, upAt, mult]) => (
                  <tr
                    key={tKey}
                    className="border-b border-line last:border-0"
                    style={!breached && !dailyBreached && tier === tKey ? { background: "var(--surface-2)", fontWeight: 700 } : undefined}
                  >
                    <td className="py-1.5 pr-2">{name}</td>
                    <td className="py-1.5 pr-2">{range}</td>
                    <td className="py-1.5 pr-2">{upAt}</td>
                    <td className="py-1.5 text-right">{fmtUsd(base * mult)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </details>

      <details className="rounded-[24px] border border-line" style={{ background: "var(--surface)" }}>
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">Size by stop distance</summary>
        <div className="space-y-2 px-4 pb-4">
          <div className="overflow-x-auto">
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
                  const r1 = sizeByStop(budget, st, fee, 1.5, rules);
                  const r2 = sizeByStop(budget, st, fee, 2, rules);
                  return (
                    <tr key={st} className="border-b border-line text-right last:border-0">
                      <td className="py-1.5 text-left">{st} pts</td>
                      <td className="py-1.5">{r1?.n ?? 0}</td>
                      <td className="py-1.5">{r1 && r1.n ? `-${fmtUsd(r1.risk)}` : "-"}</td>
                      <td className="py-1.5">{r1 && r1.n ? `+${fmtUsd(r1.reward)}` : "-"}</td>
                      <td className="py-1.5">{r2 && r2.n ? `+${fmtUsd(r2.reward)}` : "-"}</td>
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
