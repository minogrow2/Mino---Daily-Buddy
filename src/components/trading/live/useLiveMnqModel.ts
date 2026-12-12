"use client";

import { useMemo } from "react";
import type { Account } from "./useLiveData";
import {
  INSTRUMENTS,
  accountSnapshot,
  bufferPlanFor,
  evaluateDailyLockout,
  evaluateFundedStatus,
  presetForBalance,
  replayStrategyTrades,
  round2,
  type ReplayTradeInput,
  type Tier,
} from "@/lib/trading/mnq";
import { buildLiveAccountRules, parseNum } from "@/lib/trading/mnq-rules";
import type { MnqStrategyPrefs } from "@/lib/trading/mnq-store";
import { countedPL, type TradeRow } from "@/lib/trading/metrics";

/** Shared MNQ/NQ buffer, phase scaling, hard lockouts, consistency shield, and funded payout model for a Live account. */
export function useLiveMnqModel(
  account: Account,
  trades: (TradeRow & ReplayTradeInput & { fee?: number })[],
  prefs: MnqStrategyPrefs,
  nowTs: number,
) {
  const rules = useMemo(() => buildLiveAccountRules(account, prefs), [account, prefs]);
  const preset = useMemo(() => presetForBalance(rules.startBalance), [rules.startBalance]);
  const plan = useMemo(
    () => bufferPlanFor(rules.maxLoss, rules.phase, rules.evalDrawdownBuffer),
    [rules.maxLoss, rules.phase, rules.evalDrawdownBuffer],
  );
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

  const activeBaseStr = rules.phase === "funded" ? prefs.fundedBaseRisk : prefs.baseRisk;
  const baseRaw = parseNum(activeBaseStr);
  const defaultBase = rules.phase === "funded" ? preset.fundedBaseRisk : preset.evalBaseRisk;
  const base = Number.isFinite(baseRaw) && baseRaw > 0 ? baseRaw : defaultBase;

  const feeMnqRaw = parseNum(prefs.fee);
  const feeNqRaw = parseNum(prefs.feeNq);
  const fee = Number.isFinite(feeMnqRaw) && feeMnqRaw >= 0 ? feeMnqRaw : INSTRUMENTS.MNQ.defaultFee;
  const feeNq = Number.isFinite(feeNqRaw) && feeNqRaw >= 0 ? feeNqRaw : INSTRUMENTS.NQ.defaultFee;

  const floating = account.include_floating ? account.unrealized_pl : 0;
  const effectiveBal = round2(replay.balance + floating);
  const snap = useMemo(
    () => accountSnapshot(effectiveBal, replay.high, replay.best, rules),
    [effectiveBal, replay.high, replay.best, rules],
  );

  const todayTrades = useMemo(() => replay.trades.filter((t) => t.date === replay.today), [replay.trades, replay.today]);
  const dayPnl = useMemo(() => round2(todayTrades.reduce((s, t) => s + t.pnl, 0) + floating), [todayTrades, floating]);
  const dayN = todayTrades.length;
  const dayL = todayTrades.filter((t) => t.pnl < 0).length;

  const lockout = useMemo(
    () =>
      evaluateDailyLockout({
        buffer: snap.buffer,
        dayPnl,
        dayTrades: dayN,
        dayLosses: dayL,
        rules,
      }),
    [snap.buffer, dayPnl, dayN, dayL, rules],
  );

  const breached = lockout.code === "floor_breached";
  const dailyBreached = lockout.code === "daily_loss";
  const hardLocked = lockout.locked && (!prefs.overrideLockout || breached);
  const tier: Tier = hardLocked ? "stop" : replay.tier;

  const scaledBase = round2(base * plan.riskMultiplier[replay.tier === "stop" ? "full" : replay.tier]);
  const rawBudget = hardLocked ? 0 : Math.min(scaledBase, Math.max(0, snap.buffer));
  const budget =
    hardLocked
      ? 0
      : lockout.dailyLossLeft !== null && !prefs.overrideLockout
        ? round2(Math.min(rawBudget, lockout.dailyLossLeft))
        : round2(rawBudget);

  const fundedStatus = useMemo(
    () => evaluateFundedStatus(replay.trades, effectiveBal, rules),
    [replay.trades, effectiveBal, rules],
  );

  return {
    rules,
    preset,
    plan,
    netTrades,
    replay,
    snap,
    base,
    fee,
    feeNq,
    effectiveBal,
    todayTrades,
    dayPnl,
    dayN,
    dayL,
    lockout,
    dailyLossUsed: lockout.dailyLossUsed,
    dailyLossLeft: lockout.dailyLossLeft,
    dailyBreached,
    breached,
    hardLocked,
    tier,
    budget,
    fundedStatus,
  };
}
