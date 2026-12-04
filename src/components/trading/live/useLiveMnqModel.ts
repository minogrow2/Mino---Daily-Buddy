"use client";

import { useMemo } from "react";
import type { Account } from "./useLiveData";
import {
  accountSnapshot,
  bufferPlanFor,
  replayStrategyTrades,
  round2,
  type ReplayTradeInput,
  type Tier,
} from "@/lib/trading/mnq";
import { buildLiveAccountRules, parseNum } from "@/lib/trading/mnq-rules";
import type { MnqStrategyPrefs } from "@/lib/trading/mnq-store";
import { countedPL, type TradeRow } from "@/lib/trading/metrics";

/** Shared MNQ buffer, drawdown, daily limit, and risk-budget model for a Live Trading account. */
export function useLiveMnqModel(
  account: Account,
  trades: (TradeRow & ReplayTradeInput & { fee?: number })[],
  prefs: MnqStrategyPrefs,
  nowTs: number,
) {
  const rules = useMemo(() => buildLiveAccountRules(account, prefs), [account, prefs]);
  const plan = useMemo(() => bufferPlanFor(rules.maxLoss), [rules.maxLoss]);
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

  const baseRaw = parseNum(prefs.baseRisk);
  const feeRaw = parseNum(prefs.fee);
  const base = Number.isFinite(baseRaw) && baseRaw > 0 ? baseRaw : 75;
  const fee = Number.isFinite(feeRaw) && feeRaw >= 0 ? feeRaw : 0;

  const floating = account.include_floating ? account.unrealized_pl : 0;
  const effectiveBal = round2(replay.balance + floating);
  const snap = useMemo(() => accountSnapshot(effectiveBal, replay.high, replay.best, rules), [effectiveBal, replay.high, replay.best, rules]);

  const todayTrades = useMemo(() => replay.trades.filter((t) => t.date === replay.today), [replay.trades, replay.today]);
  const dayPnl = useMemo(() => round2(todayTrades.reduce((s, t) => s + t.pnl, 0) + floating), [todayTrades, floating]);
  const dayN = todayTrades.length;
  const dayL = todayTrades.filter((t) => t.pnl < 0).length;
  const dailyLossUsed = Math.max(0, -dayPnl);
  const dailyLossLeft = rules.dailyLossLimit > 0 ? round2(Math.max(0, rules.dailyLossLimit - dailyLossUsed)) : null;
  const dailyBreached = rules.dailyLossLimit > 0 && dailyLossUsed >= rules.dailyLossLimit;

  const breached = snap.buffer <= 0;
  const tier: Tier = breached || dailyBreached ? "stop" : replay.tier;
  const rawBudget = breached || dailyBreached ? 0 : round2(base * plan.riskMultiplier[tier]);
  const budget = dailyLossLeft !== null ? Math.min(rawBudget, dailyLossLeft) : rawBudget;

  return {
    rules,
    plan,
    netTrades,
    replay,
    snap,
    base,
    fee,
    effectiveBal,
    todayTrades,
    dayPnl,
    dayN,
    dayL,
    dailyLossUsed,
    dailyLossLeft,
    dailyBreached,
    breached,
    tier,
    budget,
  };
}
