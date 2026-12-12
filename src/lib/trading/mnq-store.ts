// Per-strategy & per-account NQ/MNQ Position Sizer settings persisted in user_settings.extra
// (zero DB migration) with instant localStorage fallback across pages and devices.

import { createClient } from "@/lib/supabase/client";
import { invalidateSettings } from "@/lib/willow/settings";
import {
  EOD_50K,
  INSTRUMENTS,
  type AccountPhase,
  type ClcGrade,
  type Direction,
  type DrawdownType,
  type Instrument,
} from "./mnq";

export interface MnqRuleOverrides {
  /** Null means inherit from strategy's starting_balance (or $50,000 if unset). */
  startBalance: number | null;
  /** Null means inherit from strategy's target_pl (or $3,000 if unset). */
  profitTarget: number | null;
  maxLoss: number;
  drawdownType: DrawdownType;
  phase: AccountPhase;
  /** Optional gentle 0.75x step-down in eval phase when buffer < 35% of maxLoss (default OFF). */
  evalDrawdownBuffer: boolean;
  /** Hard daily loss limit ($). 0 disables. */
  dailyLossLimit: number;
  /** Hard daily profit cap ($). 0 disables. */
  dailyProfitCap: number;
  /** Stored as percentage 0..100 (e.g. 40 = 40%, 0 = disabled). */
  consistencyPct: number;
  maxMicros: number;
  maxTradesPerDay: number;
  maxLossesPerDay: number;
  wideStopWarningPts: number;
  fundedBufferTarget: number;
  minPostPayoutBuffer: number;
  qualifyingDayMin: number;
  qualifyingDaysTarget: number;
}

export const DEFAULT_RULE_OVERRIDES: MnqRuleOverrides = {
  startBalance: null,
  profitTarget: null,
  maxLoss: EOD_50K.maxLoss,
  drawdownType: EOD_50K.drawdownType,
  phase: EOD_50K.phase,
  evalDrawdownBuffer: EOD_50K.evalDrawdownBuffer,
  dailyLossLimit: EOD_50K.dailyLossLimit,
  dailyProfitCap: EOD_50K.dailyProfitCap,
  consistencyPct: Math.round(EOD_50K.consistency * 100),
  maxMicros: EOD_50K.maxMicros,
  maxTradesPerDay: EOD_50K.maxTradesPerDay,
  maxLossesPerDay: EOD_50K.maxLossesPerDay,
  wideStopWarningPts: EOD_50K.wideStopWarningPts,
  fundedBufferTarget: EOD_50K.fundedBufferTarget,
  minPostPayoutBuffer: EOD_50K.minPostPayoutBuffer,
  qualifyingDayMin: EOD_50K.qualifyingDayMin,
  qualifyingDaysTarget: EOD_50K.qualifyingDaysTarget,
};

export interface MnqStrategyPrefs {
  dir: Direction;
  instrument: Instrument;
  rr: 1.5 | 2;
  by: "stop" | "target";
  mode: "pts" | "price";
  entry: string;
  stopPts: string;
  stopPrice: string;
  tgtPts: string;
  tgtPrice: string;
  /** Eval-phase base risk ($). */
  baseRisk: string;
  /** Funded-phase base risk ($). */
  fundedBaseRisk: string;
  /** Round-trip commission per MNQ micro ($). */
  fee: string;
  /** Round-trip commission per NQ mini ($). */
  feeNq: string;
  rules: MnqRuleOverrides;
  /** Explicit lockout override switch (default OFF). */
  overrideLockout: boolean;
  /** C-L-C pre-trade checklist & grade. */
  clcContext: boolean;
  clcLocation: boolean;
  clcConfirmation: boolean;
  clcGrade: ClcGrade;
  /** Draft payout amount for Funded Payout Safety Check. */
  payoutDraft: string;
  /** Optional manual overrides when editing balance / high / best directly. */
  balanceOffset: number;
  highOverride: number | null;
  bestOverride: number | null;
  touched: boolean;
  zoom: boolean;
}

export const DEFAULT_MNQ_PREFS: MnqStrategyPrefs = {
  dir: "long",
  instrument: "MNQ",
  rr: 2,
  by: "stop",
  mode: "pts",
  entry: "27300.00",
  stopPts: "15",
  stopPrice: "27285.00",
  tgtPts: "30",
  tgtPrice: "27330.00",
  baseRisk: "200",
  fundedBaseRisk: "150",
  fee: String(INSTRUMENTS.MNQ.defaultFee.toFixed(2)),
  feeNq: String(INSTRUMENTS.NQ.defaultFee.toFixed(2)),
  rules: { ...DEFAULT_RULE_OVERRIDES },
  overrideLockout: false,
  clcContext: false,
  clcLocation: false,
  clcConfirmation: false,
  clcGrade: "A+",
  payoutDraft: "1000",
  balanceOffset: 0,
  highOverride: null,
  bestOverride: null,
  touched: false,
  zoom: false,
};

export interface MnqStoreState {
  byStrategy: Record<string, MnqStrategyPrefs>;
  lastStrategyId: string | null;
}

const LOCAL_KEY = "willow.mnq.sizer.v2";

function sanitizeRules(raw: unknown): MnqRuleOverrides {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...DEFAULT_RULE_OVERRIDES };
  const o = raw as Record<string, unknown>;
  const posNum = (k: keyof MnqRuleOverrides, fallback: number, min = 0) =>
    typeof o[k] === "number" && Number.isFinite(o[k]) && (o[k] as number) >= min ? (o[k] as number) : fallback;
  const optPosNum = (k: "startBalance" | "profitTarget") =>
    typeof o[k] === "number" && Number.isFinite(o[k]) && (o[k] as number) > 0 ? (o[k] as number) : null;
  const dd: DrawdownType =
    o.drawdownType === "intraday_trailing" || o.drawdownType === "static" ? o.drawdownType : "eod_trailing";
  const phase: AccountPhase = o.phase === "funded" ? "funded" : "eval";
  return {
    startBalance: optPosNum("startBalance"),
    profitTarget: optPosNum("profitTarget"),
    maxLoss: posNum("maxLoss", DEFAULT_RULE_OVERRIDES.maxLoss, 50),
    drawdownType: dd,
    phase,
    evalDrawdownBuffer: !!o.evalDrawdownBuffer,
    dailyLossLimit: posNum("dailyLossLimit", DEFAULT_RULE_OVERRIDES.dailyLossLimit, 0),
    dailyProfitCap: posNum("dailyProfitCap", DEFAULT_RULE_OVERRIDES.dailyProfitCap, 0),
    consistencyPct: Math.min(100, posNum("consistencyPct", DEFAULT_RULE_OVERRIDES.consistencyPct, 0)),
    maxMicros: Math.max(1, Math.round(posNum("maxMicros", DEFAULT_RULE_OVERRIDES.maxMicros, 1))),
    maxTradesPerDay: Math.round(posNum("maxTradesPerDay", DEFAULT_RULE_OVERRIDES.maxTradesPerDay, 0)),
    maxLossesPerDay: Math.round(posNum("maxLossesPerDay", DEFAULT_RULE_OVERRIDES.maxLossesPerDay, 0)),
    wideStopWarningPts: posNum("wideStopWarningPts", DEFAULT_RULE_OVERRIDES.wideStopWarningPts, 1),
    fundedBufferTarget: posNum("fundedBufferTarget", DEFAULT_RULE_OVERRIDES.fundedBufferTarget, 0),
    minPostPayoutBuffer: posNum("minPostPayoutBuffer", DEFAULT_RULE_OVERRIDES.minPostPayoutBuffer, 0),
    qualifyingDayMin: posNum("qualifyingDayMin", DEFAULT_RULE_OVERRIDES.qualifyingDayMin, 0),
    qualifyingDaysTarget: Math.max(1, Math.round(posNum("qualifyingDaysTarget", DEFAULT_RULE_OVERRIDES.qualifyingDaysTarget, 1))),
  };
}

function sanitizePrefs(raw: unknown): MnqStrategyPrefs {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_MNQ_PREFS, rules: { ...DEFAULT_RULE_OVERRIDES } };
  }
  const o = raw as Record<string, unknown>;
  const str = (k: keyof MnqStrategyPrefs) =>
    typeof o[k] === "string" ? (o[k] as string) : (DEFAULT_MNQ_PREFS[k] as string);
  return {
    dir: o.dir === "short" ? "short" : "long",
    instrument: o.instrument === "NQ" ? "NQ" : "MNQ",
    rr: o.rr === 1.5 ? 1.5 : 2,
    by: o.by === "target" ? "target" : "stop",
    mode: o.mode === "price" ? "price" : "pts",
    entry: str("entry"),
    stopPts: str("stopPts"),
    stopPrice: str("stopPrice"),
    tgtPts: str("tgtPts"),
    tgtPrice: str("tgtPrice"),
    baseRisk: str("baseRisk"),
    fundedBaseRisk: str("fundedBaseRisk"),
    fee: str("fee"),
    feeNq: str("feeNq"),
    rules: sanitizeRules(o.rules),
    overrideLockout: !!o.overrideLockout,
    clcContext: !!o.clcContext,
    clcLocation: !!o.clcLocation,
    clcConfirmation: !!o.clcConfirmation,
    clcGrade: o.clcGrade === "Forced" ? "Forced" : "A+",
    payoutDraft: str("payoutDraft"),
    balanceOffset: typeof o.balanceOffset === "number" && Number.isFinite(o.balanceOffset) ? o.balanceOffset : 0,
    highOverride: typeof o.highOverride === "number" && Number.isFinite(o.highOverride) ? o.highOverride : null,
    bestOverride: typeof o.bestOverride === "number" && Number.isFinite(o.bestOverride) ? o.bestOverride : null,
    touched: !!o.touched,
    zoom: !!o.zoom,
  };
}

function sanitizeStore(raw: unknown): MnqStoreState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { byStrategy: {}, lastStrategyId: null };
  const o = raw as Record<string, unknown>;
  const byStrategy: Record<string, MnqStrategyPrefs> = {};
  if (o.byStrategy && typeof o.byStrategy === "object" && !Array.isArray(o.byStrategy)) {
    for (const [k, v] of Object.entries(o.byStrategy as Record<string, unknown>)) {
      byStrategy[k] = sanitizePrefs(v);
    }
  }
  return {
    byStrategy,
    lastStrategyId: typeof o.lastStrategyId === "string" ? o.lastStrategyId : null,
  };
}

export function readLocalMnqStore(): MnqStoreState {
  try {
    return sanitizeStore(JSON.parse(window.localStorage.getItem(LOCAL_KEY) || "null"));
  } catch {
    return { byStrategy: {}, lastStrategyId: null };
  }
}

export function writeLocalMnqStore(state: MnqStoreState): void {
  try {
    window.localStorage.setItem(LOCAL_KEY, JSON.stringify(state));
  } catch {
    // Storage full or unavailable
  }
}

export async function loadRemoteMnqStore(): Promise<MnqStoreState> {
  const sb = createClient();
  const { data, error } = await sb.from("user_settings").select("extra").maybeSingle();
  if (error || !data?.extra || typeof data.extra !== "object") return readLocalMnqStore();
  const remote = sanitizeStore((data.extra as Record<string, unknown>).mnqSizerV2);
  const local = readLocalMnqStore();
  const merged: MnqStoreState = {
    byStrategy: { ...local.byStrategy, ...remote.byStrategy },
    lastStrategyId: remote.lastStrategyId ?? local.lastStrategyId,
  };
  writeLocalMnqStore(merged);
  return merged;
}

export async function saveRemoteMnqStore(state: MnqStoreState): Promise<void> {
  writeLocalMnqStore(state);
  const sb = createClient();
  const { data, error } = await sb.from("user_settings").select("extra").maybeSingle();
  if (error) return;
  const extra: Record<string, unknown> = { ...((data?.extra as Record<string, unknown> | null) ?? {}) };
  extra.mnqSizerV2 = state;
  invalidateSettings();
  await sb.from("user_settings").upsert({ extra }, { onConflict: "user_id" });
}
