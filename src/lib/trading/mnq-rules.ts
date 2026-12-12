import {
  EOD_50K,
  presetForBalance,
  type AccountPhase,
  type DrawdownType,
  type Rules,
} from "./mnq";
import { DEFAULT_MNQ_PREFS, DEFAULT_RULE_OVERRIDES, type MnqRuleOverrides, type MnqStrategyPrefs } from "./mnq-store";
import type { Account } from "@/components/trading/live/useLiveData";

export const STOP_TABLE = [5, 8, 10, 12, 15, 20, 25, 30, 40, 50] as const;

export function parseNum(v: string): number {
  const n = parseFloat(String(v).replace(/[,$\s%]/g, ""));
  return Number.isFinite(n) ? n : NaN;
}

/** Builds default MNQ rule overrides from a prop firm account's persisted limits & size ($25K vs $50K). */
export function defaultsForAccount(a: Account): MnqRuleOverrides {
  const startBalance = a.starting_balance > 0 ? a.starting_balance : a.account_size;
  const preset = presetForBalance(startBalance);
  const maxLoss =
    a.max_overall_loss ??
    (a.max_overall_loss_pct != null ? Math.round((a.max_overall_loss_pct / 100) * a.account_size) : preset.rules.maxLoss);
  const dailyLoss =
    a.max_daily_loss ??
    (a.max_daily_loss_pct != null ? Math.round((a.max_daily_loss_pct / 100) * a.account_size) : preset.evalDailyLossLimit);

  return {
    ...DEFAULT_RULE_OVERRIDES,
    startBalance,
    profitTarget: a.profit_target ?? preset.rules.profitTarget,
    maxLoss: Math.max(50, maxLoss),
    drawdownType: a.drawdown_type === "static" ? "static" : "eod_trailing",
    phase: "eval",
    evalDrawdownBuffer: false,
    dailyLossLimit: Math.max(0, dailyLoss),
    dailyProfitCap: preset.rules.dailyProfitCap,
    consistencyPct: Math.round(preset.rules.consistency * 100),
    maxMicros: preset.rules.maxMicros,
    maxTradesPerDay: a.max_trades_per_day ?? preset.rules.maxTradesPerDay,
    maxLossesPerDay: preset.rules.maxLossesPerDay,
    wideStopWarningPts: preset.rules.wideStopWarningPts,
    fundedBufferTarget: preset.rules.fundedBufferTarget,
    minPostPayoutBuffer: preset.rules.minPostPayoutBuffer,
    qualifyingDayMin: preset.rules.qualifyingDayMin,
    qualifyingDaysTarget: preset.rules.qualifyingDaysTarget,
  };
}

/** Builds complete default MnqStrategyPrefs scaled to a live account's $25K or $50K preset. */
export function defaultPrefsForAccount(a: Account): MnqStrategyPrefs {
  const startBalance = a.starting_balance > 0 ? a.starting_balance : a.account_size;
  const preset = presetForBalance(startBalance);
  return {
    ...DEFAULT_MNQ_PREFS,
    baseRisk: String(preset.evalBaseRisk),
    fundedBaseRisk: String(preset.fundedBaseRisk),
    rules: defaultsForAccount(a),
  };
}

/** Derives unified MNQ Rules strictly from the prop firm account + MNQ fine-tuning prefs. */
export function buildLiveAccountRules(account: Account, prefs: MnqStrategyPrefs): Rules {
  const rp = prefs.rules;
  const startBalance = account.starting_balance > 0 ? account.starting_balance : account.account_size;
  const preset = presetForBalance(startBalance);
  const phase: AccountPhase = rp.phase === "funded" ? "funded" : "eval";

  const maxLoss =
    account.max_overall_loss ??
    (account.max_overall_loss_pct != null ? Math.round((account.max_overall_loss_pct / 100) * account.account_size) : rp.maxLoss);
  const dailyLossLimit =
    account.max_daily_loss ??
    (account.max_daily_loss_pct != null
      ? Math.round((account.max_daily_loss_pct / 100) * account.account_size)
      : rp.dailyLossLimit);
  const drawdownType: DrawdownType =
    account.drawdown_type === "static"
      ? "static"
      : rp.drawdownType === "intraday_trailing"
        ? "intraday_trailing"
        : "eod_trailing";

  return {
    ...EOD_50K,
    startBalance,
    profitTarget: account.profit_target ?? preset.rules.profitTarget,
    maxLoss: Math.max(50, maxLoss),
    drawdownType,
    phase,
    evalDrawdownBuffer: !!rp.evalDrawdownBuffer,
    dailyLossLimit: Math.max(0, dailyLossLimit),
    dailyProfitCap: Math.max(0, rp.dailyProfitCap),
    consistency: Math.max(0, Math.min(1, rp.consistencyPct / 100)),
    maxMicros: Math.max(1, rp.maxMicros),
    maxTradesPerDay: account.max_trades_per_day ?? rp.maxTradesPerDay,
    maxLossesPerDay: Math.max(0, rp.maxLossesPerDay),
    wideStopWarningPts: Math.max(1, rp.wideStopWarningPts || preset.rules.wideStopWarningPts),
    fundedBufferTarget: Math.max(0, rp.fundedBufferTarget),
    minPostPayoutBuffer: Math.max(0, rp.minPostPayoutBuffer),
    qualifyingDayMin: Math.max(0, rp.qualifyingDayMin),
    qualifyingDaysTarget: Math.max(1, rp.qualifyingDaysTarget),
  };
}
