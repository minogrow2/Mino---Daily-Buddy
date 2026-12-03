/**
 * MNQ position sizing engine + adjustable prop-firm rules & strategy trade replay.
 *
 * Pure functions only. No React, no DOM, no Supabase, no Date.now() calls inside.
 * Everything that needs "now" takes it as an argument so it is easy to test.
 */

export type Tier = "full" | "half" | "quarter" | "stop";
export type Direction = "long" | "short";
export type TradeKind = "trade" | "adjustment";
export type DrawdownType = "eod_trailing" | "intraday_trailing" | "static";

export interface Rules {
  startBalance: number;
  /** Maximum overall loss allowance from peak/start, depending on drawdownType. */
  maxLoss: number;
  drawdownType: DrawdownType;
  /** Optional daily loss limit ($). 0 means no daily loss limit. */
  dailyLossLimit: number;
  profitTarget: number;
  /** Best day may not exceed this share of total profit (0.4 = 40%). 0 disables the rule. */
  consistency: number;
  maxMicros: number;
  /** MNQ is $2 per index point. */
  pointValue: number;
  /** MNQ tick is 0.25 points. */
  tickSize: number;
  /** Self-imposed discipline rules (not firm rules). 0 disables a rule. */
  maxTradesPerDay: number;
  maxLossesPerDay: number;
  /** Daily profit cap, in multiples of the current risk budget. 0 disables the rule. */
  dailyCapR: number;
}

export const FLEX_50K: Rules = {
  startBalance: 50000,
  maxLoss: 1500,
  drawdownType: "eod_trailing",
  dailyLossLimit: 0,
  profitTarget: 2500,
  consistency: 0.4,
  maxMicros: 30,
  pointValue: 2,
  tickSize: 0.25,
  maxTradesPerDay: 3,
  maxLossesPerDay: 2,
  dailyCapR: 4,
};

export interface PropPreset {
  id: string;
  label: string;
  note: string;
  rules: Rules;
  baseRisk: number;
}

export const PROP_PRESETS: PropPreset[] = [
  {
    id: "25k",
    label: "$25K",
    note: "Target $1.5K · $1K EOD",
    rules: { ...FLEX_50K, startBalance: 25000, profitTarget: 1500, maxLoss: 1000, maxMicros: 20 },
    baseRisk: 50,
  },
  {
    id: "50k",
    label: "$50K Flex",
    note: "Target $2.5K · $1.5K EOD",
    rules: { ...FLEX_50K },
    baseRisk: 75,
  },
  {
    id: "100k",
    label: "$100K",
    note: "Target $6K · $3K EOD",
    rules: { ...FLEX_50K, startBalance: 100000, profitTarget: 6000, maxLoss: 3000, maxMicros: 60 },
    baseRisk: 150,
  },
  {
    id: "150k",
    label: "$150K",
    note: "Target $9K · $4.5K EOD",
    rules: { ...FLEX_50K, startBalance: 150000, profitTarget: 9000, maxLoss: 4500, maxMicros: 90 },
    baseRisk: 225,
  },
];

export const DRAWDOWN_LABELS: Record<DrawdownType, string> = {
  eod_trailing: "EOD Trailing",
  intraday_trailing: "Intraday Trailing",
  static: "Static",
};

export const round2 = (x: number): number => Math.round(x * 100) / 100;
export const roundTick = (x: number, tick = FLEX_50K.tickSize): number => Math.round(x / tick) * tick;

/* ------------------------------------------------------------------ */
/* Buffer plan: the "bullets". Risk steps down as the buffer shrinks.  */
/* ------------------------------------------------------------------ */

export interface BufferPlan {
  /** Step down INTO this tier when buffer falls below the value. */
  stepDownBelow: { half: number; quarter: number; stop: number };
  /** Step back UP into this tier only when buffer reaches the value (down line + cushion). */
  stepUpAt: { full: number; half: number; quarter: number };
  riskMultiplier: Record<Tier, number>;
}

/** Scales the plan to the account's max loss. For 1500: down at 1000/600/400, up at 1100/700/500. */
export function bufferPlanFor(maxLoss: number): BufferPlan {
  const safeMax = Math.max(100, maxLoss);
  const half = Math.round((safeMax * 2) / 3);
  const quarter = Math.round(safeMax * 0.4);
  const stop = Math.round((safeMax * 4) / 15);
  const cushion = Math.max(25, Math.round(safeMax / 15));
  return {
    stepDownBelow: { half, quarter, stop },
    stepUpAt: { full: half + cushion, half: quarter + cushion, quarter: stop + cushion },
    // "stop" means pause is advised. If the trader trades anyway, stay at quarter size.
    riskMultiplier: { full: 1, half: 0.5, quarter: 0.25, stop: 0.25 },
  };
}

export const TIER_ORDER: Tier[] = ["full", "half", "quarter", "stop"];
export const TIER_NAMES: Record<Tier, string> = { full: "Full size", half: "Half size", quarter: "Quarter size", stop: "Pause" };
export const TIER_TITLES: Record<Tier, string> = { full: "Full size", half: "Half size", quarter: "Quarter size", stop: "Pause advised" };

/**
 * Hysteresis: size steps down the moment buffer drops under a line, but steps back up
 * only once buffer clears the line by the cushion. Prevents flip-flopping between sizes.
 */
export function tierWithMemory(buffer: number, prev: Tier, plan: BufferPlan): Tier {
  let idx = TIER_ORDER.indexOf(prev);
  if (idx < 0) idx = 0;
  while (idx < 3) {
    const next = TIER_ORDER[idx + 1] as "half" | "quarter" | "stop";
    if (buffer < plan.stepDownBelow[next]) idx += 1;
    else break;
  }
  while (idx > 0) {
    const up = TIER_ORDER[idx - 1] as "full" | "half" | "quarter";
    if (buffer >= plan.stepUpAt[up]) idx -= 1;
    else break;
  }
  return TIER_ORDER[idx];
}

export interface AccountSnapshot {
  floor: number;
  buffer: number;
  profit: number;
  need: number;
  share: number | null;
}

export function accountSnapshot(balance: number, high: number, best: number, rules: Rules = FLEX_50K): AccountSnapshot {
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

export interface SizeOutcome {
  n: number;
  capped: boolean;
  stop: number;
  tgt: number;
  risk: number;
  reward: number;
  oneRisk: number;
}

export function sizeByStop(budget: number, stopPts: number, fee: number, rr: number, rules: Rules = FLEX_50K): SizeOutcome | null {
  const stop = roundTick(stopPts, rules.tickSize);
  if (!(stop > 0)) return null;
  const perC = stop * rules.pointValue + fee;
  if (!(perC > 0)) return null;
  let n = Math.floor(budget / perC + 1e-9);
  const capped = n > rules.maxMicros;
  n = Math.min(n, rules.maxMicros);
  const tgt = roundTick(stop * rr, rules.tickSize);
  const risk = round2(n * perC);
  const reward = round2(n * tgt * rules.pointValue - n * fee);
  return { n, capped, stop, tgt, risk, reward, oneRisk: round2(perC) };
}

/** Size from a target distance: the stop is the target divided by the reward to risk. */
export function sizeByTarget(budget: number, tgtPts: number, fee: number, rr: number, rules: Rules = FLEX_50K): SizeOutcome | null {
  const tgt = roundTick(tgtPts, rules.tickSize);
  if (!(tgt > 0)) return null;
  const stop = roundTick(tgt / rr, rules.tickSize);
  if (!(stop > 0)) return null;
  const s = sizeByStop(budget, stop, fee, rr, rules);
  if (!s) return null;
  return {
    ...s,
    tgt,
    reward: round2(s.n * tgt * rules.pointValue - s.n * fee),
  };
}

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
 * Replays a strategy's logged backtest trades chronologically to derive:
 * - Current balance
 * - Highest closing/intraday peak balance (respecting drawdownType)
 * - Best day profit (for closed days strictly before `today`)
 * - Current tier with hysteresis memory
 * - Per-trade balance / floor / target curve for the MNQ balance chart
 */
export function replayStrategyTrades(
  rows: ReplayTradeInput[],
  rules: Rules,
  nowTs: number,
  overrides?: { balanceOffset?: number; highFloor?: number; bestFloor?: number },
): ReplaySummary {
  const plan = bufferPlanFor(rules.maxLoss);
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
      tier = after.buffer <= 0 ? "stop" : tierWithMemory(after.buffer, tier, plan);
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
      tier = eod.buffer <= 0 ? "stop" : tierWithMemory(eod.buffer, tier, plan);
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
