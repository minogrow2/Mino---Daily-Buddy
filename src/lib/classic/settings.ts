import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_SETTINGS,
  type Colours,
  type Scenes,
  type ThemeMode,
  type WillowSettings,
} from "@/lib/willow/settings";
import {
  DEFAULT_MNQ_PREFS,
  DEFAULT_RULE_OVERRIDES,
  type MnqStrategyPrefs,
} from "@/lib/trading/mnq-store";
import { PROP_PRESETS } from "@/lib/trading/mnq";

const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export async function loadServerSettings(sb: SupabaseClient): Promise<{
  settings: WillowSettings;
  extra: Record<string, unknown>;
  moneyActive: boolean;
}> {
  const { data } = await sb
    .from("user_settings")
    .select("theme,scenes,chat_journal,money_active,extra")
    .maybeSingle();

  if (!data) {
    return { settings: DEFAULT_SETTINGS, extra: {}, moneyActive: false };
  }

  const extra = isObj(data.extra) ? data.extra : {};
  const rawColours = isObj(extra.colors) ? extra.colors : {};
  const colours: Colours = {};
  for (const g of ["big", "small", "main"] as const) {
    if (isHex(rawColours[g])) colours[g] = rawColours[g].toLowerCase();
  }
  const scenes: Scenes = {};
  if (isObj(data.scenes)) {
    for (const [k, v] of Object.entries(data.scenes)) {
      if (typeof v === "string") scenes[k] = v;
    }
  }

  const settings: WillowSettings = {
    name: typeof extra.name === "string" ? extra.name : "",
    theme: data.theme === "light" || data.theme === "dark" ? (data.theme as ThemeMode) : "system",
    colours,
    savingsTarget: typeof extra.savingsTarget === "number" ? extra.savingsTarget : 1000,
    scenes: isObj(data.scenes) ? scenes : DEFAULT_SETTINGS.scenes,
    chatJournal: !!data.chat_journal,
  };
  return { settings, extra, moneyActive: !!data.money_active };
}

export async function mergeServerExtra(
  sb: SupabaseClient,
  change: (extra: Record<string, unknown>) => void,
): Promise<void> {
  const { data, error } = await sb.from("user_settings").select("extra").maybeSingle();
  if (error) throw new Error(error.message);
  const extra: Record<string, unknown> = { ...(isObj(data?.extra) ? data.extra : {}) };
  change(extra);
  const up = await sb.from("user_settings").upsert({ extra }, { onConflict: "user_id" });
  if (up.error) throw new Error(up.error.message);
}

/** Reads per-strategy / per-account MNQ v2 preferences from user_settings.extra.mnqSizerV2. */
export function readMnqPrefsFromExtra(
  extra: Record<string, unknown>,
  key: string,
): MnqStrategyPrefs {
  const map = isObj(extra.mnqSizerV2) ? (extra.mnqSizerV2 as Record<string, unknown>) : {};
  const raw = isObj(map[key]) ? (map[key] as Partial<MnqStrategyPrefs>) : null;
  if (!raw) return { ...DEFAULT_MNQ_PREFS, rules: { ...DEFAULT_RULE_OVERRIDES } };
  return {
    ...DEFAULT_MNQ_PREFS,
    ...raw,
    rules: {
      ...DEFAULT_RULE_OVERRIDES,
      ...(isObj(raw.rules) ? raw.rules : {}),
    },
  };
}

/** Saves per-strategy / per-account MNQ v2 preferences into user_settings.extra.mnqSizerV2. */
export async function saveServerMnqPrefs(
  sb: SupabaseClient,
  key: string,
  prefs: MnqStrategyPrefs,
): Promise<void> {
  await mergeServerExtra(sb, (extra) => {
    const existing = isObj(extra.mnqSizerV2) ? { ...(extra.mnqSizerV2 as Record<string, unknown>) } : {};
    existing[key] = prefs;
    extra.mnqSizerV2 = existing;
  });
}

/** Builds initial MNQ v2 prefs synced with a newly created 50K/25K Eval/Funded Live Account. */
export function mnqPrefsForPreset(
  preset: "50k" | "25k",
  phase: "eval" | "funded",
  overrides?: Partial<{
    startBalance: number;
    profitTarget: number;
    maxLoss: number;
    dailyLossLimit: number;
    dailyProfitCap: number;
    consistencyPct: number;
    maxMicros: number;
    drawdownType: "eod_trailing" | "static" | "intraday_trailing";
  }>,
): MnqStrategyPrefs {
  const presetObj = preset === "25k" ? PROP_PRESETS[1] : PROP_PRESETS[0];
  const p = presetObj.rules;
  const dll =
    overrides?.dailyLossLimit !== undefined
      ? overrides.dailyLossLimit
      : phase === "funded"
        ? presetObj.fundedDailyLossLimit
        : presetObj.evalDailyLossLimit;
  return {
    ...DEFAULT_MNQ_PREFS,
    baseRisk: String(presetObj.evalBaseRisk),
    fundedBaseRisk: String(presetObj.fundedBaseRisk),
    rules: {
      ...DEFAULT_RULE_OVERRIDES,
      startBalance: overrides?.startBalance ?? p.startBalance,
      profitTarget: overrides?.profitTarget ?? p.profitTarget,
      maxLoss: overrides?.maxLoss ?? p.maxLoss,
      drawdownType: overrides?.drawdownType ?? p.drawdownType,
      phase,
      evalDrawdownBuffer: false,
      dailyLossLimit: dll,
      dailyProfitCap: overrides?.dailyProfitCap ?? p.dailyProfitCap,
      consistencyPct: overrides?.consistencyPct ?? Math.round(p.consistency * 100),
      maxMicros: overrides?.maxMicros ?? p.maxMicros,
      maxTradesPerDay: p.maxTradesPerDay,
      maxLossesPerDay: p.maxLossesPerDay,
      wideStopWarningPts: p.wideStopWarningPts,
      fundedBufferTarget: p.fundedBufferTarget,
      minPostPayoutBuffer: p.minPostPayoutBuffer,
      qualifyingDayMin: p.qualifyingDayMin,
      qualifyingDaysTarget: p.qualifyingDaysTarget,
    },
  };
}
