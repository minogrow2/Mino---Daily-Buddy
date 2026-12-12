"use client";

import { useMemo } from "react";
import type { Account } from "./useLiveData";
import { useLiveMnqModel } from "./useLiveMnqModel";
import {
  DRAWDOWN_LABELS,
  PHASE_LABELS,
  TIER_NAMES,
  TIER_TITLES,
  fmtPts,
  fmtSignedUsd,
  fmtUsd,
  sizeByStop,
  type ReplayTradeInput,
} from "@/lib/trading/mnq";
import { STOP_TABLE } from "@/lib/trading/mnq-rules";
import type { MnqStrategyPrefs } from "@/lib/trading/mnq-store";
import { monthlyTotals, sessionStats, summarize, type TradeRow } from "@/lib/trading/metrics";
import { money, numText } from "@/lib/trading/columns";
import { MonthlyChart, SessionChart } from "../analytics/Charts";
import { BalanceSvg, BuddySvg, type BuddyMood } from "../mnq/MnqVisuals";
import { FundedPayoutCard } from "../mnq/FundedPayoutCard";

/** Account Statistics powered by the v2 NQ/MNQ risk engine, phase scaling, consistency shield, and funded payout tracker. */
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
    m.hardLocked
      ? "var(--rose)"
      : m.tier === "full"
        ? "var(--good)"
        : m.tier === "caution"
          ? "var(--warn)"
          : "var(--rose)";
  const buddyMood: BuddyMood =
    m.hardLocked ? "sleepy" : m.tier === "full" ? "happy" : m.tier === "caution" ? "calm" : "worried";

  const unit = Math.max(m.base, m.rules.maxLoss / 40);
  const bulletCount = Math.ceil(m.rules.maxLoss / unit);
  const filledBullets = Math.min(bulletCount, Math.max(0, Math.floor(m.snap.buffer / unit + 1e-9)));

  const stepLines: string[] = [];
  if (!m.hardLocked && m.plan.enabled) {
    if (m.tier === "full") {
      stepLines.push(
        `Step down → ${TIER_NAMES[m.plan.reducedTier]} in ${fmtUsd(Math.max(0, m.snap.buffer - m.plan.stepDownBelow))} (under ${fmtUsd(m.plan.stepDownBelow)})`,
      );
    } else {
      stepLines.push(
        `Back to Full (1.0x) at ${fmtUsd(m.plan.stepUpAt)} buffer (${fmtUsd(Math.max(0, m.plan.stepUpAt - m.snap.buffer))} to go)`,
      );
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
        : `${consPctLabel}% consistency: keep best day under ${fmtUsd(m.rules.profitTarget * m.rules.consistency)} for ${fmtUsd(m.rules.profitTarget)} target.`;

  const pf = sum.profitFactor === "infinite" ? "∞" : sum.profitFactor === null ? "—" : numText(sum.profitFactor);

  return (
    <div className="space-y-4">
      {m.lockout.locked && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-xs font-semibold"
          style={{
            background: "color-mix(in srgb, var(--rose) 18%, var(--surface))",
            color: "var(--rose)",
            border: "1px solid color-mix(in srgb, var(--rose) 35%, var(--line))",
          }}
        >
          <span>HARD LOCKOUT: {m.lockout.reason}</span>
          {!m.breached && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-[11px] font-semibold text-fg">
              <input
                type="checkbox"
                className="h-3.5 w-3.5 accent-[var(--rose)]"
                checked={prefs.overrideLockout}
                onChange={(e) => onUpdatePrefs({ overrideLockout: e.target.checked })}
              />
              Override lockout
            </label>
          )}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <section
          className="glass flex flex-col justify-between rounded-[26px] p-5"
          style={{
            background: `color-mix(in srgb, ${tierColor} 13%, var(--surface))`,
            borderColor: `color-mix(in srgb, ${tierColor} 30%, var(--line))`,
          }}
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3.5">
              <BuddySvg mood={buddyMood} color={tierColor} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-display text-2xl leading-tight" style={{ color: tierColor }}>
                    {m.hardLocked ? "Locked out" : TIER_TITLES[m.tier]}
                  </span>
                  <span className="tag text-[10px]">{PHASE_LABELS[m.rules.phase]}</span>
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

            {m.lockout.remainingDailyProfitRoom !== null && m.lockout.effectiveDailyProfitCeiling !== null && (
              <div className="rounded-2xl bg-surface/85 px-3 py-2 text-xs tabular-nums">
                <span className="text-muted">Daily profit room left: </span>
                <b style={{ color: m.lockout.remainingDailyProfitRoom <= 0 ? "var(--rose)" : "var(--good)" }}>
                  {fmtUsd(m.lockout.remainingDailyProfitRoom)}
                </b>
                <span className="text-muted"> / {fmtUsd(m.lockout.effectiveDailyProfitCeiling)} cap</span>
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs text-muted">
                <span>Bullets remaining</span>
                <span className="font-semibold text-fg tabular-nums">
                  {filledBullets} / {bulletCount}
                </span>
              </div>
              <div className="flex flex-wrap gap-1" role="img" aria-label={`${filledBullets} of ${bulletCount} bullets left`}>
                {Array.from({ length: bulletCount }, (_, idx) => {
                  const i = idx + 1;
                  const lv = i * unit;
                  const on = i <= filledBullets;
                  const zColor =
                    m.plan.enabled && lv <= m.plan.stepDownBelow
                      ? m.plan.reducedTier === "half"
                        ? "var(--rose)"
                        : "var(--warn)"
                      : "var(--good)";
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
              Open NQ / MNQ Sizer
            </button>
            <button type="button" className="btn btn-sm" onClick={onOpenCalendar}>
              Calendar →
            </button>
          </div>
        </section>

        <section className="glass rounded-[26px] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-xl">Balance curve</h3>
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

          <BalanceSvg
            wide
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

      {/* Funded Payout & Buffer Tracker (shown in funded phase) */}
      {m.rules.phase === "funded" && (
        <FundedPayoutCard
          balance={m.effectiveBal}
          rules={m.rules}
          status={m.fundedStatus}
          payoutDraft={prefs.payoutDraft}
          onPayoutDraftChange={(v) => onUpdatePrefs({ payoutDraft: v })}
        />
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="Current Balance" value={money(m.effectiveBal, account.currency)} sub={`Start ${money(m.rules.startBalance, account.currency)}`} />
        <Kpi
          label="Net P/L"
          value={`${sum.netPL > 0 ? "+" : ""}${money(sum.netPL, account.currency)}`}
          sub={`${sum.total} trades · ${sum.wins}W ${sum.losses}L`}
          tone={sum.netPL > 0 ? "good" : sum.netPL < 0 ? "bad" : undefined}
        />
        <Kpi label="Win Rate" value={sum.winRate === null ? "—" : `${sum.winRate.toFixed(1)}%`} sub={`Profit factor ${pf}`} />
        <Kpi label="Avg R:R" value={numText(sum.avgRR)} sub={`Best day ${fmtUsd(m.replay.best)}`} />
      </div>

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

      <div className="grid gap-3 lg:grid-cols-2">
        <details className="glass rounded-[22px]">
          <summary className="cursor-pointer px-5 py-3.5 text-sm font-semibold">Drawdown scaling ({PHASE_LABELS[m.rules.phase]})</summary>
          <div className="px-5 pb-4 text-xs text-muted">
            {m.plan.enabled ? (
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
                  <tr className="border-b border-line" style={!m.hardLocked && m.tier === "full" ? { background: "var(--surface-2)", fontWeight: 700 } : undefined}>
                    <td className="py-1.5 pr-2 text-fg">Full (1.0x)</td>
                    <td className="py-1.5 pr-2">{fmtUsd(m.plan.stepDownBelow)}+</td>
                    <td className="py-1.5 pr-2">—</td>
                    <td className="py-1.5 text-right text-fg">{fmtUsd(m.base)}</td>
                  </tr>
                  <tr style={!m.hardLocked && m.tier === m.plan.reducedTier ? { background: "var(--surface-2)", fontWeight: 700 } : undefined}>
                    <td className="py-1.5 pr-2 text-fg">{m.plan.reducedTier === "half" ? "Protective (0.5x)" : "Safety (0.75x)"}</td>
                    <td className="py-1.5 pr-2">Under {fmtUsd(m.plan.stepDownBelow)}</td>
                    <td className="py-1.5 pr-2">{fmtUsd(m.plan.stepUpAt)}</td>
                    <td className="py-1.5 text-right text-fg">{fmtUsd(m.base * m.plan.riskMultiplier[m.plan.reducedTier])}</td>
                  </tr>
                </tbody>
              </table>
            ) : (
              <p className="text-fg">Flat 1.0x evaluation sizing ({fmtUsd(m.base)} / trade). Enable Eval Drawdown Buffer in Risk &amp; Rules for optional 0.75x scaling.</p>
            )}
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
                  <th className="py-1.5">RT Fee</th>
                  <th className="py-1.5">Auto R:R</th>
                </tr>
              </thead>
              <tbody>
                {STOP_TABLE.map((st) => {
                  const rr = st > 20 ? 1.5 : 2;
                  const r = sizeByStop(m.budget, st, m.fee, rr, m.rules, "MNQ");
                  return (
                    <tr key={st} className="border-b border-line text-right last:border-0">
                      <td className="py-1.5 text-left">{fmtPts(st)} pts</td>
                      <td className="py-1.5">{r?.n ?? 0}</td>
                      <td className="py-1.5">{r && r.n ? `-${fmtUsd(r.risk)}` : "—"}</td>
                      <td className="py-1.5 text-muted">{r && r.n ? fmtUsd(r.commission) : "—"}</td>
                      <td className="py-1.5">{r && r.n ? `+${fmtUsd(r.reward)} (${rr}R)` : "—"}</td>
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
