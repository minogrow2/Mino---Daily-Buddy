/**
 * NQ/MNQ Position Sizing & Prop Firm Risk Engine (v2 — $50K & $25K EOD).
 *
 * Pure functions only. No React, no DOM, no Supabase, no Date.now() calls inside.
 * Everything that needs "now" takes it as an argument so it is easy to test.
 */

export type AccountPhase = "eval" | "funded";
export type Instrument = "MNQ" | "NQ";
export type Tier = "full" | "caution" | "half" | "stop";
export type Direction = "long" | "short";
export type TradeKind = "trade" | "adjustment";
export type DrawdownType = "eod_trailing" | "intraday_trailing" | "static";
export type ClcGrade = "A+" | "Forced";

export interface InstrumentSpec {
  symbol: Instrument;
  label: string;
  unitSingular: string;
  unitPlural: string;
  pointValue: number;
  tickSize: number;
  defaultFee: number;
}

export const INSTRUMENTS: Record<Instrument, InstrumentSpec> = {
  MNQ: {
    symbol: "MNQ",
    label: "MNQ Micro",
    unitSingular: "micro",
    unitPlural: "micros",
    pointValue: 2,
    tickSize: 0.25,
    defaultFee: 1.2,
  },
  NQ: {
    symbol: "NQ",
    label: "NQ Mini",
    unitSingular: "mini",
    unitPlural: "minis",
    pointValue: 20,
    tickSize: 0.25,
    defaultFee: 4.0,
  },
};

export interface Rules {
  startBalance: number;
  /** Maximum overall loss allowance from peak/start, depending on drawdownType. */
  maxLoss: number;
  drawdownType: DrawdownType;
  /** Account phase: evaluation or funded. */
  phase: AccountPhase;
  /** Optional gentle 0.75x safety step-down in eval phase when buffer < 35% of maxLoss (default OFF). */
  evalDrawdownBuffer: boolean;
  /** Hard daily loss limit ($). 0 disables. */
  dailyLossLimit: number;
  /** Hard daily profit cap ($). 0 disables. */
  dailyProfitCap: number;
  profitTarget: number;
  /** Best day may not exceed this share of total profit (0.4 = 40%). 0 disables the rule. */
  consistency: number;
  maxMicros: number;
  /** Instrument point value (MNQ = $2, NQ = $20). */
  pointValue: number;
  /** MNQ / NQ tick is 0.25 points. */
  tickSize: number;
  /** Self-imposed hard daily guardrails. 0 disables a rule. */
  maxTradesPerDay: number;
  maxLossesPerDay: number;
  /** Warn when stop distance exceeds this many points. */
  wideStopWarningPts: number;
  /** Funded phase targets & payout safety rules. */
  fundedBufferTarget: number;
  minPostPayoutBuffer: number;
  qualifyingDayMin: number;
  qualifyingDaysTarget: number;
}

export const EOD_50K: Rules = {
  startBalance: 50000,
  maxLoss: 2000,
  drawdownType: "eod_trailing",
  phase: "eval",
  evalDrawdownBuffer: false,
  dailyLossLimit: 500,
  dailyProfitCap: 1000,
  profitTarget: 3000,
  consistency: 0.4,
  maxMicros: 30,
  pointValue: 2,
  tickSize: 0.25,
  maxTradesPerDay: 3,
  maxLossesPerDay: 2,
  wideStopWarningPts: 40,
  fundedBufferTarget: 2500,
  minPostPayoutBuffer: 1500,
  qualifyingDayMin: 150,
  qualifyingDaysTarget: 5,
};

export const EOD_25K: Rules = {
  startBalance: 25000,
  maxLoss: 1000,
  drawdownType: "eod_trailing",
  phase: "eval",
  evalDrawdownBuffer: false,
  dailyLossLimit: 250,
  dailyProfitCap: 500,
  profitTarget: 1500,
  consistency: 0.4,
  maxMicros: 20,
  pointValue: 2,
  tickSize: 0.25,
  maxTradesPerDay: 3,
  maxLossesPerDay: 2,
  wideStopWarningPts: 30,
  fundedBufferTarget: 1250,
  minPostPayoutBuffer: 750,
  qualifyingDayMin: 100,
  qualifyingDaysTarget: 5,
};

/** Backwards-compatible alias for the default 50K EOD preset. */
export const FLEX_50K: Rules = EOD_50K;

export interface PropPreset {
  id: "50k" | "25k";
  label: string;
  note: string;
  rules: Rules;
  evalBaseRisk: number;
  evalRiskOptions: readonly [number, number];
  fundedBaseRisk: number;
  fundedRiskOptions: readonly [number, number];
  evalDailyLossLimit: number;
  fundedDailyLossLimit: number;
  fundedBufferRangeLabel: string;
}

export const PROP_PRESETS: PropPreset[] = [
  {
    id: "50k",
    label: "$50K EOD",
    note: "Target $3K · $2K EOD · DLL $500",
    rules: { ...EOD_50K },
    evalBaseRisk: 200,
    evalRiskOptions: [200, 250],
    fundedBaseRisk: 150,
    fundedRiskOptions: [150, 200],
    evalDailyLossLimit: 500,
    fundedDailyLossLimit: 400,
    fundedBufferRangeLabel: "$2,500–$3,000",
  },
  {
    id: "25k",
    label: "$25K EOD",
    note: "Target $1.5K · $1K EOD · DLL $250",
    rules: { ...EOD_25K },
    evalBaseRisk: 100,
    evalRiskOptions: [100, 125],
    fundedBaseRisk: 75,
    fundedRiskOptions: [75, 100],
    evalDailyLossLimit: 250,
    fundedDailyLossLimit: 200,
    fundedBufferRangeLabel: "$1,250–$1,500",
  },
];

/** Returns the closest matching EOD preset ($25K if startBalance <= 35K, else $50K). */
export function presetForBalance(startBalance: number): PropPreset {
  return startBalance > 0 && startBalance <= 35000 ? PROP_PRESETS[1] : PROP_PRESETS[0];
}

export const DRAWDOWN_LABELS: Record<DrawdownType, string> = {
  eod_trailing: "EOD Trailing",
  intraday_trailing: "Intraday Trailing",
  static: "Static",
};

export const PHASE_LABELS: Record<AccountPhase, string> = {
  eval: "Evaluation",
  funded: "Funded",
};

export const round2 = (x: number): number => Math.round(x * 100) / 100;
export const roundTick = (x: number, tick = EOD_50K.tickSize): number => Math.round(x / tick) * tick;

/* ------------------------------------------------------------------ */
/* Smart Drawdown Scaling (Phase-Aware)                                */
/* ------------------------------------------------------------------ */

export interface BufferPlan {
  /** Whether step-down scaling is enabled for the active phase/config. */
  enabled: boolean;
  /** The reduced tier used when buffer falls below stepDownBelow. */
  reducedTier: "caution" | "half";
  /** Step down into reducedTier when buffer < stepDownBelow. */
  stepDownBelow: number;
  /** Step back up to full when buffer >= stepUpAt (with hysteresis cushion). */
  stepUpAt: number;
  riskMultiplier: Record<Tier, number>;
}

/**
 * Phase-aware buffer scaling:
 * - Eval (default): flat 1.0x (no step-downs).
 * - Eval + evalDrawdownBuffer ON: single gentle 0.75x step-down at < 35% of maxLoss,
 *   stepping back up to 1.0x at >= 42.5% of maxLoss ($700/$850 on 50K; $350/$425 on 25K).
 * - Funded: protective 0.5x step-down at < 50% of maxLoss, stepping back up at >= 57.5% of maxLoss
 *   ($1,000/$1,150 on 50K; $500/$575 on 25K).
 */
export function bufferPlanFor(maxLoss: number, phase: AccountPhase = "eval", evalDrawdownBuffer = false): BufferPlan {
  const safeMax = Math.max(100, maxLoss);
  if (phase === "funded") {
    const down = Math.round(safeMax * 0.5);
    const cushion = Math.max(50, Math.round(safeMax * 0.075));
    return {
      enabled: true,
      reducedTier: "half",
      stepDownBelow: down,
      stepUpAt: down + cushion,
      riskMultiplier: { full: 1, caution: 0.75, half: 0.5, stop: 0 },
    };
  }
  if (evalDrawdownBuffer) {
    const down = Math.round(safeMax * 0.35);
    const up = Math.round(safeMax * 0.425);
    return {
      enabled: true,
      reducedTier: "caution",
      stepDownBelow: down,
      stepUpAt: Math.max(down + 25, up),
      riskMultiplier: { full: 1, caution: 0.75, half: 0.5, stop: 0 },
    };
  }
  return {
    enabled: false,
    reducedTier: "caution",
    stepDownBelow: 0,
    stepUpAt: 0,
    riskMultiplier: { full: 1, caution: 0.75, half: 0.5, stop: 0 },
  };
}

export const TIER_NAMES: Record<Tier, string> = {
  full: "Full size (1.0x)",
  caution: "Safety buffer (0.75x)",
  half: "Protective (0.5x)",
  stop: "Locked out",
};

export const TIER_TITLES: Record<Tier, string> = {
  full: "Full size",
  caution: "0.75x Safety",
  half: "Half size",
  stop: "Locked out",
};

/** Hysteresis transition for phase-aware drawdown scaling. */
export function tierWithMemory(buffer: number, prev: Tier, plan: BufferPlan): Tier {
  if (buffer <= 0) return "stop";
  if (!plan.enabled) return "full";
  const reduced = plan.reducedTier;
  if (prev === "full") {
    return buffer < plan.stepDownBelow ? reduced : "full";
  }
  // If previously reduced or stopped, require clearing the cushion to return to full.
  return buffer >= plan.stepUpAt ? "full" : reduced;
}

export interface AccountSnapshot {
  floor: number;
  buffer: number;
  profit: number;
  need: number;
  share: number | null;
}

export function accountSnapshot(balance: number, high: number, best: number, rules: Rules = EOD_50K): AccountSnapshot {
  const floor =
    rules.drawdownType === "static"
      ? rules.startBalance - rules.maxLoss
      : Math.min(rules.startBalance, high - rules.maxLoss);
  const profit = round2(balance - rules.startBalance);
  const consistencyNeed = rules.consistency > 0 && best > 0 ? best / rules.consistency : 0;
  const need = Math.max(rules.profitTarget, consistencyNeed);
  return {
    floor: round2(floor),
    buffer: round2(balance - floor),
    profit,
    need: round2(need),
    share: profit > 0 ? best / profit : null,
  };
}

/* ------------------------------------------------------------------ */
/* Hard Daily Lockouts & Intraday Consistency Shield                   */
/* ------------------------------------------------------------------ */

export type LockoutCode = "floor_breached" | "daily_loss" | "max_losses" | "max_trades" | "daily_profit_cap";

export interface DailyLockoutStatus {
  locked: boolean;
  code: LockoutCode | null;
  reason: string | null;
  effectiveDailyProfitCeiling: number | null;
  remainingDailyProfitRoom: number | null;
  dailyLossUsed: number;
  dailyLossLeft: number | null;
}

/**
 * Computes hard daily lockouts and intraday consistency ceiling:
 * - Effective daily profit ceiling = min(dailyProfitCap, profitTarget * consistency)
 * - Hard lockout on: floor breached, daily loss limit, 2 losses, 3 trades, or daily profit cap.
 */
export function evaluateDailyLockout(params: {
  buffer: number;
  dayPnl: number;
  dayTrades: number;
  dayLosses: number;
  rules: Rules;
}): DailyLockoutStatus {
  const { buffer, dayPnl, dayTrades, dayLosses, rules } = params;
  const dailyLossUsed = round2(Math.max(0, -dayPnl));
  const dailyLossLeft = rules.dailyLossLimit > 0 ? round2(Math.max(0, rules.dailyLossLimit - dailyLossUsed)) : null;

  const consistencyCeiling =
    rules.consistency > 0 && rules.profitTarget > 0 ? round2(rules.profitTarget * rules.consistency) : null;
  const capCandidates = [
    rules.dailyProfitCap > 0 ? rules.dailyProfitCap : null,
    consistencyCeiling,
  ].filter((v): v is number => v !== null && v > 0);
  const effectiveDailyProfitCeiling = capCandidates.length ? round2(Math.min(...capCandidates)) : null;
  const remainingDailyProfitRoom =
    effectiveDailyProfitCeiling !== null ? round2(Math.max(0, effectiveDailyProfitCeiling - Math.max(0, dayPnl))) : null;

  if (buffer <= 0) {
    return {
      locked: true,
      code: "floor_breached",
      reason: "Account drawdown floor reached — trading locked.",
      effectiveDailyProfitCeiling,
      remainingDailyProfitRoom,
      dailyLossUsed,
      dailyLossLeft,
    };
  }
  if (rules.dailyLossLimit > 0 && dailyLossUsed >= rules.dailyLossLimit) {
    return {
      locked: true,
      code: "daily_loss",
      reason: `Daily loss limit (${fmtUsd(rules.dailyLossLimit)}) reached — stop for today.`,
      effectiveDailyProfitCeiling,
      remainingDailyProfitRoom,
      dailyLossUsed,
      dailyLossLeft,
    };
  }
  if (rules.maxLossesPerDay > 0 && dayLosses >= rules.maxLossesPerDay) {
    return {
      locked: true,
      code: "max_losses",
      reason: `Max losses per day (${rules.maxLossesPerDay}) reached — hard lockout.`,
      effectiveDailyProfitCeiling,
      remainingDailyProfitRoom,
      dailyLossUsed,
      dailyLossLeft,
    };
  }
  if (rules.maxTradesPerDay > 0 && dayTrades >= rules.maxTradesPerDay) {
    return {
      locked: true,
      code: "max_trades",
      reason: `Max trades per day (${rules.maxTradesPerDay}) reached — hard lockout.`,
      effectiveDailyProfitCeiling,
      remainingDailyProfitRoom,
      dailyLossUsed,
      dailyLossLeft,
    };
  }
  if (effectiveDailyProfitCeiling !== null && dayPnl >= effectiveDailyProfitCeiling) {
    return {
      locked: true,
      code: "daily_profit_cap",
      reason: "Daily profit cap reached — protect consistency rule.",
      effectiveDailyProfitCeiling,
      remainingDailyProfitRoom,
      dailyLossUsed,
      dailyLossLeft,
    };
  }

  return {
    locked: false,
    code: null,
    reason: null,
    effectiveDailyProfitCeiling,
    remainingDailyProfitRoom,
    dailyLossUsed,
    dailyLossLeft,
  };
}

/* ------------------------------------------------------------------ */
/* Position Sizing (MNQ & NQ Mini + Commission Switch)                 */
/* ------------------------------------------------------------------ */

export interface SizeOutcome {
  n: number;
  capped: boolean;
  stop: number;
  tgt: number;
  risk: number;
  reward: number;
  commission: number;
  oneRisk: number;
  instrument: Instrument;
}

export function sizeByStop(
  budget: number,
  stopPts: number,
  fee: number,
  rr: number,
  rules: Rules = EOD_50K,
  instrument: Instrument = "MNQ",
): SizeOutcome | null {
  const spec = INSTRUMENTS[instrument];
  const stop = roundTick(stopPts, spec.tickSize);
  if (!(stop > 0)) return null;
  const perC = stop * spec.pointValue + fee;
  if (!(perC > 0)) return null;
  const maxContracts = instrument === "NQ" ? Math.max(1, Math.floor(rules.maxMicros / 10)) : rules.maxMicros;
  let n = Math.floor(budget / perC + 1e-9);
  const capped = n > maxContracts;
  n = Math.min(n, maxContracts);
  const tgt = roundTick(stop * rr, spec.tickSize);
  const commission = round2(n * fee);
  const risk = round2(n * perC);
  const reward = round2(n * tgt * spec.pointValue - commission);
  return { n, capped, stop, tgt, risk, reward, commission, oneRisk: round2(perC), instrument };
}

/** Size from a target distance: the stop is the target divided by the reward to risk. */
export function sizeByTarget(
  budget: number,
  tgtPts: number,
  fee: number,
  rr: number,
  rules: Rules = EOD_50K,
  instrument: Instrument = "MNQ",
): SizeOutcome | null {
  const spec = INSTRUMENTS[instrument];
  const tgt = roundTick(tgtPts, spec.tickSize);
  if (!(tgt > 0)) return null;
  const stop = roundTick(tgt / rr, spec.tickSize);
  if (!(stop > 0)) return null;
  const s = sizeByStop(budget, stop, fee, rr, rules, instrument);
  if (!s) return null;
  return {
    ...s,
    tgt,
    reward: round2(s.n * tgt * spec.pointValue - s.commission),
  };
}

/** Auto-select R:R by stop distance: <= 20 pts -> 2.0R, > 20 pts -> 1.5R. */
export function autoRrForStop(stopPts: number): 1.5 | 2 {
  return Number.isFinite(stopPts) && stopPts > 20 ? 1.5 : 2;
}

export interface MiniSwitchRecommendation {
  eligible: boolean;
  mnqMicros: number;
  nqRisk: number;
  mnqCommission: number;
  nqCommission: number;
  savingsPct: number;
}

/**
 * Micro-to-Mini Commission Switch (50K / budget >= $200 only):
 * Eligible when budget >= $200, stopPts <= 12.5, calculated MNQ micros >= 8,
 * and 1 NQ Mini risk (stopPts * $20 + feeNq) <= budget.
 */
export function evaluateMiniSwitch(params: {
  startBalance: number;
  budget: number;
  stopPts: number;
  feeMnq: number;
  feeNq: number;
  rules: Rules;
}): MiniSwitchRecommendation {
  const { startBalance, budget, stopPts, feeMnq, feeNq, rules } = params;
  const off: MiniSwitchRecommendation = { eligible: false, mnqMicros: 0, nqRisk: 0, mnqCommission: 0, nqCommission: feeNq, savingsPct: 0 };
  // Never show on $25K or whenever budget < $200
  if (startBalance <= 35000 || budget < 200 || !(stopPts > 0) || stopPts > 12.5) return off;
  const stop = roundTick(stopPts, INSTRUMENTS.MNQ.tickSize);
  const mnqPer = stop * INSTRUMENTS.MNQ.pointValue + feeMnq;
  const mnqMicros = Math.min(rules.maxMicros, Math.floor(budget / mnqPer + 1e-9));
  const nqRisk = round2(stop * INSTRUMENTS.NQ.pointValue + feeNq);
  if (mnqMicros < 8 || nqRisk > budget) return off;
  const mnqCommission = round2(mnqMicros * feeMnq);
  const savingsPct = mnqCommission > 0 ? Math.round(((mnqCommission - feeNq) / mnqCommission) * 100) : 0;
  return {
    eligible: true,
    mnqMicros,
    nqRisk,
    mnqCommission,
    nqCommission: feeNq,
    savingsPct: Math.max(0, savingsPct),
  };
}

/* ------------------------------------------------------------------ */
/* Funded Payout & Qualifying Days Tracker                             */
/* ------------------------------------------------------------------ */

export interface FundedPayoutStatus {
  qualifyingDays: number;
  qualifyingDaysTarget: number;
  qualifyingDayMin: number;
  bufferAboveStart: number;
  fundedBufferTarget: number;
  lockedFloor: number;
  minPostPayoutBuffer: number;
}

export function evaluateFundedStatus(trades: ReplayedTrade[], balance: number, rules: Rules): FundedPayoutStatus {
  const byDay = new Map<string, number>();
  for (const t of trades) {
    byDay.set(t.date, round2((byDay.get(t.date) ?? 0) + t.pnl));
  }
  let qualifyingDays = 0;
  for (const dayNet of byDay.values()) {
    if (dayNet >= rules.qualifyingDayMin) qualifyingDays += 1;
  }
  return {
    qualifyingDays,
    qualifyingDaysTarget: rules.qualifyingDaysTarget,
    qualifyingDayMin: rules.qualifyingDayMin,
    bufferAboveStart: round2(Math.max(0, balance - rules.startBalance)),
    fundedBufferTarget: rules.fundedBufferTarget,
    lockedFloor: round2(rules.startBalance + 100),
    minPostPayoutBuffer: rules.minPostPayoutBuffer,
  };
}

export function evaluatePayoutSafety(balance: number, payout: number, rules: Rules) {
  const lockedFloor = round2(rules.startBalance + 100);
  const postPayoutBalance = round2(balance - Math.max(0, payout));
  const postPayoutBuffer = round2(postPayoutBalance - lockedFloor);
  const safe = postPayoutBuffer >= rules.minPostPayoutBuffer;
  const maxSafePayout = round2(Math.max(0, balance - lockedFloor - rules.minPostPayoutBuffer));
  return { lockedFloor, postPayoutBalance, postPayoutBuffer, safe, maxSafePayout };
}

/* ------------------------------------------------------------------ */
/* CME Session Date & Asia/Manila Entry Timestamp                      */
/* ------------------------------------------------------------------ */

/** CME trading day: 5:00 PM CT starts the next date's session. */
export function cmeTradingDate(ts: number): string {
  try {
    const f = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Chicago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    });
    const o: Record<string, string> = {};
    f.formatToParts(new Date(ts)).forEach((p) => {
      o[p.type] = p.value;
    });
    const dt = new Date(Date.UTC(Number(o.year), Number(o.month) - 1, Number(o.day)));
    if (Number(o.hour) >= 17) dt.setUTCDate(dt.getUTCDate() + 1);
    return dt.toISOString().slice(0, 10);
  } catch {
    return new Date(ts - 7 * 3600000).toISOString().slice(0, 10);
  }
}

/** Formats an Asia/Manila timestamp for trade journaling (e.g., "2026-12-12 22:35 PH"). */
export function formatManilaTimestamp(ts: number): string {
  try {
    const f = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Manila",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    const o: Record<string, string> = {};
    f.formatToParts(new Date(ts)).forEach((p) => {
      o[p.type] = p.value;
    });
    return `${o.year}-${o.month}-${o.day} ${o.hour}:${o.minute} PH`;
  } catch {
    return new Date(ts + 8 * 3600000).toISOString().slice(0, 16).replace("T", " ") + " PH";
  }
}

/* ------------------------------------------------------------------ */
/* Chronological Trade Replay                                          */
/* ------------------------------------------------------------------ */

export interface ReplayTradeInput {
  id: string;
  trade_date: string;
  position?: number;
  created_at?: string;
  pl: number;
  extra?: Record<string, unknown> | null;
}

export interface ReplayedTrade {
  id: string;
  ts: number;
  date: string;
  pnl: number;
  bal: number;
  floor: number;
  target: number;
  tierAfter: Tier;
}

export interface ReplaySummary {
  trades: ReplayedTrade[];
  balance: number;
  high: number;
  best: number;
  tier: Tier;
  today: string;
}

/**
 * Replays logged trades chronologically to derive:
 * - Current balance
 * - Highest closing/intraday peak balance (respecting drawdownType)
 * - Best day profit (for closed days strictly before `today`)
 * - Current phase-aware tier with hysteresis memory
 * - Per-trade balance / floor / target curve for the balance chart
 */
export function replayStrategyTrades(
  rows: ReplayTradeInput[],
  rules: Rules,
  nowTs: number,
  overrides?: { balanceOffset?: number; highFloor?: number; bestFloor?: number },
): ReplaySummary {
  const plan = bufferPlanFor(rules.maxLoss, rules.phase, rules.evalDrawdownBuffer);
  const today = cmeTradingDate(nowTs);
  const ordered = [...rows].sort(
    (a, b) =>
      a.trade_date.localeCompare(b.trade_date) ||
      (a.position ?? 0) - (b.position ?? 0) ||
      (a.created_at ?? "").localeCompare(b.created_at ?? ""),
  );

  let bal = round2(rules.startBalance + (overrides?.balanceOffset ?? 0));
  let high = Math.max(rules.startBalance, overrides?.highFloor ?? rules.startBalance);
  let best = Math.max(0, overrides?.bestFloor ?? 0);
  let tier: Tier = "full";
  const out: ReplayedTrade[] = [];

  let i = 0;
  while (i < ordered.length) {
    const day = ordered[i].trade_date;
    let dayPnl = 0;
    while (i < ordered.length && ordered[i].trade_date === day) {
      const r = ordered[i];
      const pnl = Number.isFinite(Number(r.pl)) ? round2(Number(r.pl)) : 0;
      const before = accountSnapshot(bal, high, best, rules);
      bal = round2(bal + pnl);
      dayPnl = round2(dayPnl + pnl);
      if (rules.drawdownType === "intraday_trailing") {
        high = Math.max(high, bal);
      }
      const after = accountSnapshot(bal, high, best, rules);
      tier = tierWithMemory(after.buffer, tier, plan);
      const mnqMeta = r.extra && typeof r.extra === "object" ? (r.extra.mnq as Record<string, unknown> | undefined) : undefined;
      const rawTs = typeof mnqMeta?.ts === "number" ? mnqMeta.ts : r.created_at ? Date.parse(r.created_at) : nowTs;
      out.push({
        id: r.id,
        ts: Number.isFinite(rawTs) ? rawTs : nowTs,
        date: day,
        pnl,
        bal,
        floor: before.floor,
        target: round2(rules.startBalance + before.need),
        tierAfter: tier,
      });
      i += 1;
    }
    if (day < today) {
      if (rules.drawdownType === "eod_trailing") {
        high = Math.max(high, bal);
      }
      if (dayPnl > 0) best = Math.max(best, dayPnl);
      const eod = accountSnapshot(bal, high, best, rules);
      tier = tierWithMemory(eod.buffer, tier, plan);
    }
  }

  return { trades: out, balance: bal, high: round2(high), best: round2(best), tier, today };
}

/* ---------- Formatting helpers ---------- */

export function fmtUsd(x: number): string {
  const neg = x < 0;
  const a = Math.abs(x);
  const s = a.toLocaleString("en-US", {
    minimumFractionDigits: a % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return (neg ? "-$" : "$") + s;
}

export function fmtCompactUsd(x: number): string {
  const a = Math.abs(x);
  const sign = x < 0 ? "-" : "";
  if (a >= 1000) {
    const k = a / 1000;
    return `${sign}$${Number.isInteger(k) ? k : round2(k)}K`;
  }
  return fmtUsd(x);
}

export function fmtSignedUsd(x: number): string {
  return (x < 0 ? "-" : "+") + fmtUsd(Math.abs(x));
}

export function fmtPts(x: number): string {
  return String(round2(x));
}

/* ---------- Multi-screenshot helpers (stored in screenshot_id + extra.screenshot_ids) ---------- */

export function tradeImageIds(row: { screenshot_id?: string | null; extra?: Record<string, unknown> | null }): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  if (typeof row.screenshot_id === "string" && row.screenshot_id) {
    seen.add(row.screenshot_id);
    out.push(row.screenshot_id);
  }
  const extraIds = row.extra && typeof row.extra === "object" ? row.extra.screenshot_ids : undefined;
  if (Array.isArray(extraIds)) {
    for (const id of extraIds) {
      if (typeof id === "string" && id && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }
  return out;
}
