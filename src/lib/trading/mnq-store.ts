// Per-strategy MNQ Position Sizer settings persisted in user_settings.extra (zero DB migration)
// with instant localStorage fallback so inputs stay responsive across pages and devices.

import { createClient } from "@/lib/supabase/client";
import { invalidateSettings } from "@/lib/willow/settings";
import type { Direction } from "./mnq";

export interface MnqStrategyPrefs {
  dir: Direction;
  rr: 1.5 | 2;
  by: "stop" | "target";
  mode: "pts" | "price";
  entry: string;
  stopPts: string;
  stopPrice: string;
  tgtPts: string;
  tgtPrice: string;
  baseRisk: string;
  fee: string;
  /** Optional manual overrides when the user edits balance / high / best directly in Account settings. */
  balanceOffset: number;
  highOverride: number | null;
  bestOverride: number | null;
  touched: boolean;
  zoom: boolean;
}

export const DEFAULT_MNQ_PREFS: MnqStrategyPrefs = {
  dir: "long",
  rr: 2,
  by: "stop",
  mode: "pts",
  entry: "27300.00",
  stopPts: "15",
  stopPrice: "27285.00",
  tgtPts: "30",
  tgtPrice: "27330.00",
  baseRisk: "75",
  fee: "0",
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

const LOCAL_KEY = "willow.mnq.sizer.v1";

function sanitizePrefs(raw: unknown): MnqStrategyPrefs {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...DEFAULT_MNQ_PREFS };
  const o = raw as Record<string, unknown>;
  const str = (k: keyof MnqStrategyPrefs) => (typeof o[k] === "string" ? (o[k] as string) : (DEFAULT_MNQ_PREFS[k] as string));
  return {
    dir: o.dir === "short" ? "short" : "long",
    rr: o.rr === 1.5 ? 1.5 : 2,
    by: o.by === "target" ? "target" : "stop",
    mode: o.mode === "price" ? "price" : "pts",
    entry: str("entry"),
    stopPts: str("stopPts"),
    stopPrice: str("stopPrice"),
    tgtPts: str("tgtPts"),
    tgtPrice: str("tgtPrice"),
    baseRisk: str("baseRisk"),
    fee: str("fee"),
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
  const remote = sanitizeStore((data.extra as Record<string, unknown>).mnqSizer);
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
  extra.mnqSizer = state;
  invalidateSettings();
  await sb.from("user_settings").upsert({ extra }, { onConflict: "user_id" });
}
