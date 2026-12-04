import { FLEX_50K, type DrawdownType, type Rules } from "./mnq";
import { DEFAULT_RULE_OVERRIDES, type MnqRuleOverrides, type MnqStrategyPrefs } from "./mnq-store";
import type { Account } from "@/components/trading/live/useLiveData";

export const STOP_TABLE = [5, 8, 10, 12, 15, 20, 25, 30, 40, 50] as const;

export function parseNum(v: string): number {
  const n = parseFloat(String(v).replace(/[,$\s%]/g, ""));
  return Number.isFinite(n) ? n : NaN;
}

/** Builds default MNQ rule overrides from a prop firm account's persisted limits. */
export function defaultsForAccount(a: Account): MnqRuleOverrides {
  const maxLoss =
    a.max_overall_loss ??
    (a.max_overall_loss_pct != null ? Math.round((a.max_overall_loss_pct / 100) * a.account_size) : FLEX_50K.maxLoss);
  const dailyLoss =
    a.max_daily_loss ??
    (a.max_daily_loss_pct != null ? Math.round((a.max_daily_loss_pct / 100) * a.account_size) : 0);

  return {
    ...DEFAULT_RULE_OVERRIDES,
    startBalance: a.starting_balance > 0 ? a.starting_balance : a.account_size,
    profitTarget: a.profit_target ?? FLEX_50K.profitTarget,
    maxLoss: Math.max(50, maxLoss),
    drawdownType: a.drawdown_type === "static" ? "static" : "eod_trailing",
    dailyLossLimit: Math.max(0, dailyLoss),
    maxTradesPerDay: a.max_trades_per_day ?? FLEX_50K.maxTradesPerDay,
  };
}

/** Derives unified MNQ Rules strictly from the prop firm account + MNQ fine-tuning prefs. */
export function buildLiveAccountRules(account: Account, prefs: MnqStrategyPrefs): Rules {
  const rp = prefs.rules;
  const startBalance = account.starting_balance > 0 ? account.starting_balance : account.account_size;
  const maxLoss =
    account.max_overall_loss ??
    (account.max_overall_loss_pct != null ? Math.round((account.max_overall_loss_pct / 100) * account.account_size) : rp.maxLoss);
  const dailyLossLimit =
    account.max_daily_loss ??
    (account.max_daily_loss_pct != null ? Math.round((account.max_daily_loss_pct / 100) * account.account_size) : 0);
  const drawdownType: DrawdownType =
    account.drawdown_type === "static"
      ? "static"
      : rp.drawdownType === "intraday_trailing"
        ? "intraday_trailing"
        : "eod_trailing";

  return {
    ...FLEX_50K,
    startBalance,
    profitTarget: account.profit_target ?? FLEX_50K.profitTarget,
    maxLoss: Math.max(50, maxLoss),
    drawdownType,
    dailyLossLimit: Math.max(0, dailyLossLimit),
    consistency: Math.max(0, Math.min(1, rp.consistencyPct / 100)),
    maxMicros: Math.max(1, rp.maxMicros),
    maxTradesPerDay: account.max_trades_per_day ?? rp.maxTradesPerDay,
    maxLossesPerDay: Math.max(0, rp.maxLossesPerDay),
    dailyCapR: Math.max(0, rp.dailyCapR),
  };
}
