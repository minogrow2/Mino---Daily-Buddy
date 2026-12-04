"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Modal, ErrorNote } from "@/components/ui/Modal";
import {
  DRAWDOWN_LABELS,
  FLEX_50K,
  PROP_PRESETS,
  TIER_NAMES,
  TIER_ORDER,
  TIER_TITLES,
  accountSnapshot,
  bufferPlanFor,
  cmeTradingDate,
  fmtCompactUsd,
  fmtPts,
  fmtSignedUsd,
  fmtUsd,
  replayStrategyTrades,
  round2,
  sizeByStop,
  sizeByTarget,
  type Direction,
  type DrawdownType,
  type PropPreset,
  type ReplayTradeInput,
  type ReplayedTrade,
  type Rules,
  type Tier,
} from "@/lib/trading/mnq";
import {
  DEFAULT_MNQ_PREFS,
  DEFAULT_RULE_OVERRIDES,
  loadRemoteMnqStore,
  readLocalMnqStore,
  saveRemoteMnqStore,
  type MnqRuleOverrides,
  type MnqStoreState,
  type MnqStrategyPrefs,
} from "@/lib/trading/mnq-store";

import type { Account } from "../live/useLiveData";
import { buildLiveAccountRules } from "../live/LiveStatsAndRisk";

export type MnqStrategyOption = {
  id: string;
  name: string;
  starting_balance: number;
  target_pl: number | null;
  currency: string;
};

type LiveTradeLite = ReplayTradeInput & { account_id: string; fee?: number | null };

type Props = {
  mode?: "backtest" | "live";
  onClose: () => void;
  strategies?: MnqStrategyOption[];
  trades?: (ReplayTradeInput & { strategy_id?: string; account_id?: string; fee?: number | null })[];
  activeStrategyId?: string | null;
  onSelectStrategy?: (id: string) => void;
  liveAccounts?: Account[];
  activeAccountId?: string | null;
  onSelectAccount?: (id: string) => void;
  onTradesChanged?: () => Promise<void> | void;
  showAnalyticsLink?: boolean;
  onOpenCalendar?: () => void;
  onOpenRules?: () => void;
};

type CalcTab = "size" | "log" | "stats" | "rules";

const STOP_TABLE = [5, 8, 10, 12, 15, 20, 25, 30, 40, 50];
const nowMs = () => Date.now();

function parseNum(v: string): number {
  const n = parseFloat(String(v).replace(/[,$\s%]/g, ""));
  return Number.isFinite(n) ? n : NaN;
}

function defaultsForAccount(a: Account): MnqRuleOverrides {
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

export function MnqCalculatorModal({
  mode = "backtest",
  onClose,
  strategies: propStrategies,
  trades: propTrades,
  activeStrategyId,
  onSelectStrategy,
  liveAccounts: propLiveAccounts,
  activeAccountId,
  onSelectAccount,
  onTradesChanged,
  showAnalyticsLink = false,
  onOpenCalendar,
  onOpenRules,
}: Props) {
  const isLive = mode === "live";
  const sb = useMemo(() => createClient(), []);
  const [loadedStrategies, setLoadedStrategies] = useState<MnqStrategyOption[] | null>(propStrategies ?? null);
  const [loadedAccounts, setLoadedAccounts] = useState<Account[] | null>(propLiveAccounts ?? null);
  const [loadedTrades, setLoadedTrades] = useState<
    (ReplayTradeInput & { strategy_id?: string; account_id?: string; fee?: number | null })[] | null
  >(propTrades ?? null);
  const [store, setStore] = useState<MnqStoreState>(() => readLocalMnqStore());
  const [chosenId, setChosenId] = useState<string | null>((isLive ? activeAccountId : activeStrategyId) ?? null);
  const [tab, setTab] = useState<CalcTab>("size");
  const [customPnl, setCustomPnl] = useState("");
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");
  const [resetArmed, setResetArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowTs, setNowTs] = useState(() => nowMs());
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const armTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const strategies = useMemo(() => propStrategies ?? loadedStrategies ?? [], [propStrategies, loadedStrategies]);
  const liveAccounts = useMemo(() => propLiveAccounts ?? loadedAccounts ?? [], [propLiveAccounts, loadedAccounts]);
  const allTrades = useMemo(() => propTrades ?? loadedTrades ?? [], [propTrades, loadedTrades]);

  const fetchStandalone = useCallback(async () => {
    if (isLive) {
      if (propLiveAccounts && propTrades) return;
      const [aRes, tRes] = await Promise.all([
        sb.from("prop_accounts").select("*").neq("status", "archived").order("created_at"),
        sb.from("live_trades").select("id,account_id,trade_date,position,created_at,pl,fee,extra").order("trade_date").order("position"),
      ]);
      if (aRes.error) setError(aRes.error.message);
      else {
        setLoadedAccounts(
          (aRes.data ?? []).map((raw) => {
            const r = raw as Record<string, unknown>;
            return {
              ...(r as unknown as Account),
              account_size: Number(r.account_size ?? 0),
              starting_balance: Number(r.starting_balance ?? 0),
              max_daily_loss: r.max_daily_loss != null ? Number(r.max_daily_loss) : null,
              max_daily_loss_pct: r.max_daily_loss_pct != null ? Number(r.max_daily_loss_pct) : null,
              max_overall_loss: r.max_overall_loss != null ? Number(r.max_overall_loss) : null,
              max_overall_loss_pct: r.max_overall_loss_pct != null ? Number(r.max_overall_loss_pct) : null,
              profit_target: r.profit_target != null ? Number(r.profit_target) : null,
              unrealized_pl: Number(r.unrealized_pl ?? 0),
            };
          }),
        );
      }
      if (tRes.error) setError(tRes.error.message);
      else {
        setLoadedTrades(
          (tRes.data ?? []).map(
            (r): LiveTradeLite => ({
              id: String(r.id),
              account_id: String(r.account_id),
              trade_date: String(r.trade_date),
              position: Number(r.position ?? 0),
              created_at: String(r.created_at ?? ""),
              pl: Number(r.pl ?? 0),
              fee: r.fee != null ? Number(r.fee) : 0,
              extra: (r.extra as Record<string, unknown> | null) ?? null,
            }),
          ),
        );
      }
      return;
    }

    if (propStrategies && propTrades) return;
    const [sRes, tRes] = await Promise.all([
      sb.from("strategies").select("id,name,starting_balance,target_pl,currency,status").eq("status", "active").order("created_at"),
      sb.from("backtest_trades").select("id,strategy_id,trade_date,position,created_at,pl,extra").order("trade_date").order("position"),
    ]);
    if (sRes.error) setError(sRes.error.message);
    else {
      setLoadedStrategies(
        (sRes.data ?? []).map((r) => ({
          id: String(r.id),
          name: String(r.name),
          starting_balance: Number(r.starting_balance ?? 0),
          target_pl: r.target_pl != null ? Number(r.target_pl) : null,
          currency: String(r.currency ?? "USD"),
        })),
      );
    }
    if (tRes.error) setError(tRes.error.message);
    else {
      setLoadedTrades(
        (tRes.data ?? []).map((r) => ({
          id: String(r.id),
          strategy_id: String(r.strategy_id),
          trade_date: String(r.trade_date),
          position: Number(r.position ?? 0),
          created_at: String(r.created_at ?? ""),
          pl: Number(r.pl ?? 0),
          extra: (r.extra as Record<string, unknown> | null) ?? null,
        })),
      );
    }
  }, [isLive, propLiveAccounts, propStrategies, propTrades, sb]);

  useEffect(() => {
    let alive = true;
    void Promise.resolve().then(() => {
      if (alive) void fetchStandalone();
    });
    void loadRemoteMnqStore().then((remote) => {
      if (!alive) return;
      setStore(remote);
      setChosenId((cur) => cur ?? (isLive ? activeAccountId : activeStrategyId) ?? (!isLive ? remote.lastStrategyId : null));
    });
    const onFocus = () => setNowTs(nowMs());
    window.addEventListener("focus", onFocus);
    return () => {
      alive = false;
      window.removeEventListener("focus", onFocus);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (armTimer.current) clearTimeout(armTimer.current);
    };
  }, [activeAccountId, activeStrategyId, fetchStandalone, isLive]);

  const strategy = useMemo(() => {
    if (isLive) return null;
    const id = chosenId ?? activeStrategyId ?? store.lastStrategyId;
    return strategies.find((s) => s.id === id) ?? strategies[0] ?? null;
  }, [isLive, strategies, chosenId, activeStrategyId, store.lastStrategyId]);

  const liveAccount = useMemo(() => {
    if (!isLive) return null;
    const id = chosenId ?? activeAccountId;
    return liveAccounts.find((a) => a.id === id) ?? liveAccounts[0] ?? null;
  }, [isLive, liveAccounts, chosenId, activeAccountId]);

  const hasTarget = isLive ? !!liveAccount : !!strategy;
  const prefKey = isLive ? (liveAccount ? `live:${liveAccount.id}` : "__live_default__") : (strategy?.id ?? "__default__");
  const savedPrefs = store.byStrategy[prefKey];
  const defaultPrefsForTarget = useMemo<MnqStrategyPrefs>(() => {
    if (isLive && liveAccount) {
      return {
        ...DEFAULT_MNQ_PREFS,
        rules: defaultsForAccount(liveAccount),
      };
    }
    return DEFAULT_MNQ_PREFS;
  }, [isLive, liveAccount]);

  const prefs: MnqStrategyPrefs = savedPrefs ?? defaultPrefsForTarget;
  const rulePrefs: MnqRuleOverrides = savedPrefs?.rules ?? defaultPrefsForTarget.rules;

  const persistStore = useCallback((next: MnqStoreState) => {
    setStore(next);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void saveRemoteMnqStore(next);
    }, 350);
  }, []);

  const updatePrefs = useCallback(
    (patch: Partial<MnqStrategyPrefs>) => {
      const cur = store.byStrategy[prefKey] ?? defaultPrefsForTarget;
      const next: MnqStoreState = {
        lastStrategyId: !isLive ? (strategy?.id ?? store.lastStrategyId) : store.lastStrategyId,
        byStrategy: {
          ...store.byStrategy,
          [prefKey]: { ...cur, ...patch },
        },
      };
      persistStore(next);
    },
    [defaultPrefsForTarget, isLive, persistStore, prefKey, store, strategy],
  );

  const updateRules = useCallback(
    (patch: Partial<MnqRuleOverrides>) => {
      updatePrefs({ rules: { ...rulePrefs, ...patch } });
    },
    [rulePrefs, updatePrefs],
  );

  function applyPreset(p: PropPreset) {
    updatePrefs({
      baseRisk: String(p.baseRisk),
      balanceOffset: 0,
      highOverride: null,
      bestOverride: null,
      rules: {
        startBalance: p.rules.startBalance,
        profitTarget: p.rules.profitTarget,
        maxLoss: p.rules.maxLoss,
        drawdownType: p.rules.drawdownType,
        dailyLossLimit: p.rules.dailyLossLimit,
        consistencyPct: Math.round(p.rules.consistency * 100),
        maxMicros: p.rules.maxMicros,
        maxTradesPerDay: p.rules.maxTradesPerDay,
        maxLossesPerDay: p.rules.maxLossesPerDay,
        dailyCapR: p.rules.dailyCapR,
      },
    });
  }

  const strategyTrades = useMemo(() => {
    if (isLive) {
      if (!liveAccount) return [];
      const includeFees = liveAccount.include_fees;
      return allTrades
        .filter((t) => t.account_id === liveAccount.id)
        .map((t) => ({
          ...t,
          pl: round2(Number(t.pl ?? 0) - (includeFees ? Number(t.fee ?? 0) : 0)),
        }));
    }
    return strategy ? allTrades.filter((t) => t.strategy_id === strategy.id) : [];
  }, [allTrades, isLive, liveAccount, strategy]);

  const rules: Rules = useMemo(() => {
    if (isLive && liveAccount) return buildLiveAccountRules(liveAccount, prefs);
    const startBalance =
      rulePrefs.startBalance ??
      (strategy && strategy.starting_balance > 0 ? strategy.starting_balance : FLEX_50K.startBalance);
    const profitTarget =
      rulePrefs.profitTarget ??
      (strategy && strategy.target_pl && strategy.target_pl > 0 ? strategy.target_pl : FLEX_50K.profitTarget);
    return {
      ...FLEX_50K,
      startBalance,
      profitTarget,
      maxLoss: Math.max(50, rulePrefs.maxLoss),
      drawdownType: rulePrefs.drawdownType,
      dailyLossLimit: Math.max(0, rulePrefs.dailyLossLimit),
      consistency: Math.max(0, Math.min(1, rulePrefs.consistencyPct / 100)),
      maxMicros: Math.max(1, rulePrefs.maxMicros),
      maxTradesPerDay: Math.max(0, rulePrefs.maxTradesPerDay),
      maxLossesPerDay: Math.max(0, rulePrefs.maxLossesPerDay),
      dailyCapR: Math.max(0, rulePrefs.dailyCapR),
    };
  }, [isLive, liveAccount, prefs, rulePrefs, strategy]);

  const plan = useMemo(() => bufferPlanFor(rules.maxLoss), [rules.maxLoss]);

  const replay = useMemo(
    () =>
      replayStrategyTrades(strategyTrades, rules, nowTs, {
        balanceOffset: prefs.balanceOffset,
        highFloor: prefs.highOverride ?? undefined,
        bestFloor: prefs.bestOverride ?? undefined,
      }),
    [strategyTrades, rules, nowTs, prefs.balanceOffset, prefs.highOverride, prefs.bestOverride],
  );

  const baseRiskRaw = parseNum(prefs.baseRisk);
  const feeRaw = parseNum(prefs.fee);
  const fee = Number.isFinite(feeRaw) && feeRaw >= 0 ? feeRaw : 0;
  const baseValid = Number.isFinite(baseRiskRaw) && baseRiskRaw > 0;
  const base = baseValid ? baseRiskRaw : 75;

  const snap = useMemo(
    () => accountSnapshot(replay.balance, replay.high, replay.best, rules),
    [replay.balance, replay.high, replay.best, rules],
  );

  const today = replay.today;
  const todayTrades = useMemo(() => replay.trades.filter((t) => t.date === today), [replay.trades, today]);
  const dayPnl = useMemo(() => round2(todayTrades.reduce((s, t) => s + t.pnl, 0)), [todayTrades]);
  const dayN = todayTrades.length;
  const dayL = todayTrades.filter((t) => t.pnl < 0).length;

  const dailyLossUsed = Math.max(0, -dayPnl);
  const dailyLossLeft = rules.dailyLossLimit > 0 ? round2(Math.max(0, rules.dailyLossLimit - dailyLossUsed)) : null;
  const dailyBreached = rules.dailyLossLimit > 0 && dailyLossUsed >= rules.dailyLossLimit;

  const breached = snap.buffer <= 0;
  const tier: Tier = breached || dailyBreached ? "stop" : replay.tier;
  const rawBudget = breached || dailyBreached ? 0 : round2(base * plan.riskMultiplier[tier]);
  const budget = dailyLossLeft !== null ? Math.min(rawBudget, dailyLossLeft) : rawBudget;

  const capAmt = rules.dailyCapR > 0 ? round2(rules.dailyCapR * (rawBudget || base * 0.25)) : 0;
  const stopReason: "daily_breach" | "cap" | "loss" | "trades" | null = dailyBreached
    ? "daily_breach"
    : rules.dailyCapR > 0 && dayPnl >= capAmt
      ? "cap"
      : rules.maxLossesPerDay > 0 && dayL >= rules.maxLossesPerDay
        ? "loss"
        : rules.maxTradesPerDay > 0 && dayN >= rules.maxTradesPerDay
          ? "trades"
          : null;

  // Sizing calculation
  const entry = parseNum(prefs.entry);
  const byT = prefs.by === "target";
  const word = byT ? "target" : "stop";
  const tradeMsgs: Array<{ tone: "warn" | "info"; text: string }> = [];
  let pts = NaN;
  if (prefs.mode === "price") {
    const sp = parseNum(byT ? prefs.tgtPrice : prefs.stopPrice);
    if (Number.isFinite(entry) && Number.isFinite(sp)) {
      const above = byT ? prefs.dir === "long" : prefs.dir !== "long";
      const wrong = above ? sp <= entry : sp >= entry;
      if (wrong) tradeMsgs.push({ tone: "warn", text: `For a ${prefs.dir}, the ${word} must be ${above ? "above" : "below"} your entry.` });
      else pts = Math.abs(entry - sp);
    }
  } else {
    pts = parseNum(byT ? prefs.tgtPts : prefs.stopPts);
  }

  const altRr: 1.5 | 2 = prefs.rr === 2 ? 1.5 : 2;
  const sizeFn = byT ? sizeByTarget : sizeByStop;
  const sOn = pts > 0 && !breached && !dailyBreached && baseValid ? sizeFn(budget, pts, fee, prefs.rr, rules) : null;
  const sAlt = pts > 0 && !breached && !dailyBreached && baseValid ? sizeFn(budget, pts, fee, altRr, rules) : null;
  const ok = !!sOn && sOn.n >= 1;

  if (sOn && !ok) {
    tradeMsgs.push({
      tone: "warn",
      text: `One micro risks ${fmtUsd(sOn.oneRisk)}, which is over your ${fmtUsd(budget)} budget. Skip this trade or find a tighter stop.`,
    });
  }
  if (ok && sOn) {
    if (byT) {
      const real = sOn.tgt / sOn.stop;
      if (Math.abs(real - prefs.rr) > 0.005) {
        tradeMsgs.push({
          tone: "info",
          text: `Stop rounded to ${fmtPts(sOn.stop)} pts, so your real reward to risk is ${(Math.round(real * 100) / 100).toFixed(2)} : 1.`,
        });
      }
    } else if (Math.abs(sOn.stop - pts) > 1e-9) {
      tradeMsgs.push({ tone: "info", text: `Stop rounded to the nearest tick: ${fmtPts(sOn.stop)} pts.` });
    }
    if (dailyLossLeft !== null && rawBudget > dailyLossLeft) {
      tradeMsgs.push({ tone: "info", text: `Risk trimmed to ${fmtUsd(dailyLossLeft)} so this trade cannot cross your daily loss limit.` });
    }
  }

  const isLong = prefs.dir === "long";
  const stopPriceStr = ok && sOn && Number.isFinite(entry) ? (isLong ? entry - sOn.stop : entry + sOn.stop).toFixed(2) : null;
  const tgtPriceStr = ok && sOn && Number.isFinite(entry) ? (isLong ? entry + sOn.tgt : entry - sOn.tgt).toFixed(2) : null;
  const copyText =
    ok && sOn
      ? stopPriceStr && tgtPriceStr
        ? `${sOn.n} MNQ · stop ${stopPriceStr} · target ${tgtPriceStr}`
        : `${sOn.n} MNQ · stop ${fmtPts(sOn.stop)} pts · target ${fmtPts(sOn.tgt)} pts`
      : "";

  const altText =
    ok && sAlt && sAlt.n >= 1
      ? byT
        ? `At ${altRr}:1 with this target: stop ${fmtPts(sAlt.stop)} pts, ${sAlt.n} ${sAlt.n === 1 ? "micro" : "micros"}, ${fmtSignedUsd(sAlt.reward)}.`
        : `At ${altRr}:1 you would use ${sAlt.n} ${sAlt.n === 1 ? "micro" : "micros"}, target ${fmtPts(sAlt.tgt)} pts, ${fmtSignedUsd(sAlt.reward)}.`
      : "";

  function switchSetBy(nextBy: "stop" | "target") {
    if (prefs.by === nextBy) return;
    const patch: Partial<MnqStrategyPrefs> = { by: nextBy };
    if (ok && sOn) {
      const hasE = Number.isFinite(entry);
      if (nextBy === "target") {
        patch.tgtPts = String(round2(sOn.tgt));
        if (hasE) patch.tgtPrice = (isLong ? entry + sOn.tgt : entry - sOn.tgt).toFixed(2);
      } else {
        patch.stopPts = String(round2(sOn.stop));
        if (hasE) patch.stopPrice = (isLong ? entry - sOn.stop : entry + sOn.stop).toFixed(2);
      }
    }
    updatePrefs(patch);
  }

  async function logTradeToStrategy(pnl: number, fromSetup: boolean) {
    if (!hasTarget) {
      setError(
        isLive
          ? "Create a Live Trading account first so trades can be saved."
          : "Create a strategy in Backtesting Analytics first so trades can be saved.",
      );
      return;
    }
    if (!Number.isFinite(pnl)) return;
    setBusy(true);
    setError(null);
    try {
      const now = nowMs();
      setNowTs(now);
      const tradeDate = cmeTradingDate(now);
      const cleanPnl = round2(pnl);
      const result = cleanPnl > 0 ? "Win" : cleanPnl < 0 ? "Loss" : "Breakeven";
      const mnqMeta: Record<string, unknown> = { source: "mnq_sizer", ts: now, tier, fee };
      if (fromSetup && ok && sOn) {
        mnqMeta.entry = Number.isFinite(entry) ? entry : null;
        mnqMeta.stopPts = sOn.stop;
        mnqMeta.tgtPts = sOn.tgt;
        mnqMeta.stopPrice = stopPriceStr ? Number(stopPriceStr) : null;
        mnqMeta.tgtPrice = tgtPriceStr ? Number(tgtPriceStr) : null;
        mnqMeta.plannedRisk = sOn.risk;
        mnqMeta.plannedReward = sOn.reward;
        mnqMeta.plannedRR = prefs.rr;
      }

      if (isLive && liveAccount) {
        const totalFee = fromSetup && ok && sOn && fee > 0 ? round2(sOn.n * fee) : 0;
        // If the account subtracts fees in countedPL, store gross pl + totalFee so net matches the calculator exactly.
        const storedPl = liveAccount.include_fees && totalFee > 0 ? round2(cleanPnl + totalFee) : cleanPnl;
        const stopVal = stopPriceStr ? Number(stopPriceStr) : null;
        const tgtVal = tgtPriceStr ? Number(tgtPriceStr) : null;
        const { error: err } = await sb.from("live_trades").insert({
          account_id: liveAccount.id,
          trade_date: tradeDate,
          position: strategyTrades.length,
          market: "MNQ",
          direction: fromSetup ? (prefs.dir === "long" ? "Buy" : "Sell") : "",
          lot_size: fromSetup && ok && sOn ? sOn.n : null,
          stop_loss: fromSetup && stopVal && stopVal > 0 ? stopVal : null,
          take_profit: fromSetup && tgtVal && tgtVal > 0 ? tgtVal : null,
          rr: fromSetup && ok ? prefs.rr : null,
          result,
          pl: storedPl,
          fee: totalFee,
          extra: { mnq: mnqMeta },
        });
        if (err) throw new Error(err.message);
      } else if (strategy) {
        const { error: err } = await sb.from("backtest_trades").insert({
          strategy_id: strategy.id,
          trade_date: tradeDate,
          position: strategyTrades.length,
          market: "MNQ",
          direction: fromSetup ? (prefs.dir === "long" ? "Buy" : "Sell") : "",
          lot_size: fromSetup && ok && sOn ? sOn.n : null,
          rr: fromSetup && ok ? prefs.rr : null,
          result,
          pl: cleanPnl,
          extra: { mnq: mnqMeta },
        });
        if (err) throw new Error(err.message);
      }
      if (onTradesChanged) await onTradesChanged();
      else await fetchStandalone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not log the trade.");
    } finally {
      setBusy(false);
    }
  }

  const lastTrade = replay.trades[replay.trades.length - 1] ?? null;
  const canUndo = !!lastTrade && lastTrade.date === today;

  async function undoLast() {
    if (!canUndo || !lastTrade) return;
    setBusy(true);
    setError(null);
    try {
      const table = isLive ? "live_trades" : "backtest_trades";
      const { error: err } = await sb.from(table).delete().eq("id", lastTrade.id);
      if (err) throw new Error(err.message);
      if (onTradesChanged) await onTradesChanged();
      else await fetchStandalone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not undo the last trade.");
    } finally {
      setBusy(false);
    }
  }

  function handleCopy() {
    if (!copyText) return;
    const finish = (good: boolean) => {
      setCopied(good ? "ok" : "fail");
      setTimeout(() => setCopied("idle"), 1400);
    };
    try {
      void navigator.clipboard.writeText(copyText).then(
        () => finish(true),
        () => finish(false),
      );
    } catch {
      finish(false);
    }
  }

  function handleResetTap() {
    if (resetArmed) {
      if (armTimer.current) clearTimeout(armTimer.current);
      setResetArmed(false);
      updatePrefs({ ...defaultPrefsForTarget, rules: { ...defaultPrefsForTarget.rules } });
      return;
    }
    setResetArmed(true);
    armTimer.current = setTimeout(() => setResetArmed(false), 3500);
  }

  // Bullets calculation scaled dynamically to rules.maxLoss
  const unit = Math.max(base, rules.maxLoss / 40);
  const bulletCount = Math.ceil(rules.maxLoss / unit);
  const filledBullets = Math.min(bulletCount, Math.max(0, Math.floor(snap.buffer / unit + 1e-9)));

  const tierIdx = TIER_ORDER.indexOf(tier);
  const stepLines: string[] = [];
  if (!breached && !dailyBreached) {
    if (tierIdx < 3) {
      const nextT = TIER_ORDER[tierIdx + 1] as "half" | "quarter" | "stop";
      const dn = plan.stepDownBelow[nextT];
      stepLines.push(`Step down → ${TIER_NAMES[nextT]} in ${fmtUsd(Math.max(0, snap.buffer - dn))} (under ${fmtUsd(dn)})`);
    }
    if (tierIdx > 0) {
      const prevT = TIER_ORDER[tierIdx - 1] as "full" | "half" | "quarter";
      const up = plan.stepUpAt[prevT];
      stepLines.push(`Back to ${TIER_NAMES[prevT]} at ${fmtUsd(up)} buffer (${fmtUsd(Math.max(0, up - snap.buffer))} to go)`);
    }
  }

  const banners: Array<{ tone: "warn" | "cap" | "info"; text: string }> = [];
  if (breached) {
    banners.push({ tone: "warn", text: "Balance is at or under the max loss floor. This account would be breached." });
  } else if (dailyBreached) {
    banners.push({ tone: "warn", text: `Daily loss limit (${fmtUsd(rules.dailyLossLimit)}) reached. Done for today.` });
  } else {
    if (stopReason === "cap") banners.push({ tone: "cap", text: "Daily profit cap reached. Lock it in and close the chart." });
    if (stopReason === "loss") banners.push({ tone: "info", text: `${rules.maxLossesPerDay} losses in. That is the plan working. Done for today.` });
    if (stopReason === "trades") banners.push({ tone: "info", text: `${rules.maxTradesPerDay} trades taken. Done for today.` });
    if (tier === "stop") {
      banners.push({
        tone: "warn",
        text: `Buffer is under ${fmtUsd(plan.stepDownBelow.stop)}. Pause and review your journal. If you trade anyway, stay at quarter size.`,
      });
    }
  }

  const tradesNet = round2(strategyTrades.reduce((s, t) => s + (Number.isFinite(Number(t.pl)) ? Number(t.pl) : 0), 0));
  const tierColor =
    tier === "full" ? "var(--good)" : tier === "half" ? "var(--warn)" : tier === "quarter" ? "var(--rose)" : "var(--muted)";
  const buddyMood: "happy" | "calm" | "worried" | "sleepy" =
    stopReason ? "sleepy" : tier === "full" ? "happy" : tier === "half" ? "calm" : "worried";

  const prog = snap.need > 0 ? Math.max(0, Math.min(1, snap.profit / snap.need)) : 0;
  const consPctLabel = Math.round(rules.consistency * 100);
  const consText =
    rules.consistency <= 0
      ? "Consistency rule is turned off for this account."
      : snap.share !== null && replay.best > 0
        ? `Best day ${fmtUsd(replay.best)} is ${Math.round(snap.share * 100)}% of profit.${
            snap.share > rules.consistency
              ? ` Fits the ${consPctLabel}% rule once total profit passes ${fmtUsd(replay.best / rules.consistency)}. Target: ${fmtUsd(snap.need)}.`
              : ` Under the ${consPctLabel}% limit.`
          }`
        : `${consPctLabel}% consistency rule: keep your best day under ${fmtUsd(rules.profitTarget * rules.consistency)} for a ${fmtUsd(rules.profitTarget)} target.`;

  const summaryPill = `${fmtCompactUsd(rules.startBalance)} · ${fmtCompactUsd(rules.maxLoss)} ${
    rules.drawdownType === "static" ? "Static" : rules.drawdownType === "intraday_trailing" ? "Intraday" : "EOD"
  } · Goal ${fmtCompactUsd(rules.profitTarget)}`;

  return (
    <Modal title="MNQ Position Sizer" eyebrow="MNQ · $2 / point" onClose={onClose} wide>
      <div className="space-y-3.5">
        {/* Slim Strategy / Account + Rule Pill Bar */}
        <div className="flex flex-wrap items-center gap-2">
          {isLive ? (
            liveAccounts.length > 0 ? (
              <select
                aria-label="Live account"
                className="w-auto min-w-36 flex-1 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-xs font-semibold text-fg outline-none focus:border-[var(--rose)]"
                value={liveAccount?.id ?? ""}
                onChange={(e) => {
                  setChosenId(e.target.value);
                  onSelectAccount?.(e.target.value);
                }}
              >
                {liveAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.firm_name}
                    {a.account_label ? ` · ${a.account_label}` : ""}
                  </option>
                ))}
              </select>
            ) : (
              <span className="flex-1 text-xs text-muted">No live account yet</span>
            )
          ) : strategies.length > 0 ? (
            <select
              aria-label="Strategy"
              className="w-auto min-w-36 flex-1 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-xs font-semibold text-fg outline-none focus:border-[var(--rose)]"
              value={strategy?.id ?? ""}
              onChange={(e) => {
                setChosenId(e.target.value);
                onSelectStrategy?.(e.target.value);
                persistStore({ ...store, lastStrategyId: e.target.value });
              }}
            >
              {strategies.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          ) : (
            <span className="flex-1 text-xs text-muted">No strategy yet</span>
          )}

          <button
            type="button"
            onClick={() => {
              if (isLive && onOpenRules) {
                onOpenRules();
                onClose();
              } else if (!isLive) {
                setTab("rules");
              }
            }}
            title={isLive ? "Edit rules in Account Risk & Rules" : "Edit account size, target, max loss, and firm rules"}
            className="rounded-full border border-line bg-surface-2 px-3 py-1.5 text-xs font-semibold text-muted transition hover:border-[var(--rose)] hover:text-fg"
          >
            {summaryPill} {isLive && !onOpenRules ? "" : "✎"}
          </button>

          {showAnalyticsLink && (
            <Link href="/goals/finance-trading/analytics" onClick={onClose} className="btn btn-sage btn-sm">
              Analytics →
            </Link>
          )}
          {!showAnalyticsLink && onOpenCalendar && (
            <button type="button" className="btn btn-sm" onClick={() => { onOpenCalendar(); onClose(); }}>
              Calendar →
            </button>
          )}
        </div>

        <ErrorNote error={error} />

        {/* Tabs: Live mode keeps only Size & Log (Stats & Rules live on the Account page); Backtest keeps all 4 */}
        <nav className="flex gap-1 rounded-full p-1" style={{ background: "var(--surface-2)" }} role="tablist" aria-label="Calculator sections">
          {(isLive
            ? ([
                ["size", "Size"],
                ["log", "Log"],
              ] as const)
            : ([
                ["size", "Size"],
                ["log", "Log"],
                ["stats", "Stats"],
                ["rules", "Account"],
              ] as const)
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`flex-1 rounded-full py-1.5 text-xs font-bold transition sm:text-sm ${
                tab === id ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* Cute Persistent Buffer Card (hidden on Account/Rules tab for breathing room) */}
        {tab !== "rules" && (
          <section
            className="rounded-[24px] p-4 transition-colors"
            style={{
              background: `color-mix(in srgb, ${tierColor} 14%, var(--surface))`,
              border: `1px solid color-mix(in srgb, ${tierColor} 28%, var(--line))`,
            }}
          >
            <div className="flex items-center gap-3.5">
              <BuddySvg mood={buddyMood} color={tierColor} />
              <div className="min-w-0 flex-1">
                <div className="font-display text-xl leading-tight" style={{ color: tierColor }}>
                  {!baseValid ? "Set your risk" : breached ? "Floor reached" : dailyBreached ? "Daily limit hit" : TIER_TITLES[tier]}
                </div>
                <div className="mt-0.5 text-xs text-muted">
                  Buffer <b className="text-fg">{fmtUsd(snap.buffer)}</b> · floor {fmtUsd(snap.floor)}
                  {dailyLossLeft !== null && <> · daily left <b className="text-fg">{fmtUsd(dailyLossLeft)}</b></>}
                </div>
              </div>
              <div className="text-right">
                <div className="font-display text-2xl leading-none text-fg tabular-nums">{fmtUsd(budget)}</div>
                <div className="mt-0.5 text-[11px] text-muted">risk / trade</div>
              </div>
            </div>

            <div className="mt-3.5 flex flex-wrap gap-1" role="img" aria-label={`${filledBullets} of ${bulletCount} bullets left, each worth ${fmtUsd(unit)}`}>
              {Array.from({ length: bulletCount }, (_, idx) => {
                const i = idx + 1;
                const lv = i * unit;
                const on = i <= filledBullets;
                const zColor = lv > plan.stepDownBelow.half ? "var(--good)" : lv > plan.stepDownBelow.quarter ? "var(--warn)" : "var(--rose)";
                return (
                  <i
                    key={i}
                    className="block h-3.5 w-2 rounded-t-full rounded-b-sm transition-colors"
                    style={{ background: on ? zColor : "color-mix(in srgb, var(--fg) 10%, transparent)" }}
                  />
                );
              })}
            </div>

            {stepLines.length > 0 && (
              <div className="mt-2.5 space-y-0.5 text-[11px] text-muted">
                {stepLines.map((l) => (
                  <div key={l}>{l}</div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Discipline & Buffer Banners */}
        {tab !== "rules" && banners.length > 0 && (
          <div className="space-y-1.5" aria-live="polite">
            {banners.map((b, i) => (
              <div
                key={i}
                className="rounded-2xl px-3.5 py-2 text-xs font-semibold"
                style={{
                  background:
                    b.tone === "cap"
                      ? "color-mix(in srgb, var(--good) 20%, var(--surface))"
                      : b.tone === "warn"
                        ? "color-mix(in srgb, var(--rose) 18%, var(--surface))"
                        : "var(--surface-2)",
                  color: b.tone === "cap" ? "var(--good)" : b.tone === "warn" ? "var(--rose)" : "var(--fg)",
                }}
              >
                {b.text}
              </div>
            ))}
          </div>
        )}

        {/* TAB 1: SIZE */}
        {tab === "size" && (
          <section className="rounded-[24px] border border-line p-4" style={{ background: "var(--surface)" }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SegGroup
                label="Direction"
                value={prefs.dir}
                options={[
                  { value: "long", label: "Long" },
                  { value: "short", label: "Short" },
                ]}
                onChange={(v) => updatePrefs({ dir: v as Direction })}
              />
              <SegGroup
                label="Reward to risk"
                value={String(prefs.rr)}
                options={[
                  { value: "1.5", label: "1.5 : 1" },
                  { value: "2", label: "2 : 1" },
                ]}
                onChange={(v) => updatePrefs({ rr: v === "1.5" ? 1.5 : 2 })}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-muted">Set by</span>
              <SegGroup
                label="Set the trade by"
                value={prefs.by}
                options={[
                  { value: "stop", label: "Stop" },
                  { value: "target", label: "Target" },
                ]}
                onChange={(v) => switchSetBy(v as "stop" | "target")}
              />
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="mnq-entry">Entry price</label>
                <input
                  id="mnq-entry"
                  className="input tabular-nums"
                  type="text"
                  inputMode="decimal"
                  value={prefs.entry}
                  onChange={(e) => updatePrefs({ entry: e.target.value, touched: true })}
                />
              </div>

              {!byT && prefs.mode === "pts" && (
                <div>
                  <div className="mb-1 flex items-baseline justify-between gap-2">
                    <label className="text-xs text-muted" htmlFor="mnq-stopPts">Stop, points</label>
                    <button type="button" className="text-xs font-semibold text-rose hover:underline" onClick={() => updatePrefs({ mode: "price" })}>
                      use price
                    </button>
                  </div>
                  <input
                    id="mnq-stopPts"
                    className="input tabular-nums"
                    type="text"
                    inputMode="decimal"
                    value={prefs.stopPts}
                    onChange={(e) => updatePrefs({ stopPts: e.target.value, touched: true })}
                  />
                </div>
              )}

              {!byT && prefs.mode === "price" && (
                <div>
                  <div className="mb-1 flex items-baseline justify-between gap-2">
                    <label className="text-xs text-muted" htmlFor="mnq-stopPrice">Stop, price</label>
                    <button type="button" className="text-xs font-semibold text-rose hover:underline" onClick={() => updatePrefs({ mode: "pts" })}>
                      use points
                    </button>
                  </div>
                  <input
                    id="mnq-stopPrice"
                    className="input tabular-nums"
                    type="text"
                    inputMode="decimal"
                    value={prefs.stopPrice}
                    onChange={(e) => updatePrefs({ stopPrice: e.target.value, touched: true })}
                  />
                </div>
              )}

              {byT && prefs.mode === "pts" && (
                <div>
                  <div className="mb-1 flex items-baseline justify-between gap-2">
                    <label className="text-xs text-muted" htmlFor="mnq-tgtPts">Target, points</label>
                    <button type="button" className="text-xs font-semibold text-rose hover:underline" onClick={() => updatePrefs({ mode: "price" })}>
                      use price
                    </button>
                  </div>
                  <input
                    id="mnq-tgtPts"
                    className="input tabular-nums"
                    type="text"
                    inputMode="decimal"
                    value={prefs.tgtPts}
                    onChange={(e) => updatePrefs({ tgtPts: e.target.value, touched: true })}
                  />
                </div>
              )}

              {byT && prefs.mode === "price" && (
                <div>
                  <div className="mb-1 flex items-baseline justify-between gap-2">
                    <label className="text-xs text-muted" htmlFor="mnq-tgtPrice">Target, price</label>
                    <button type="button" className="text-xs font-semibold text-rose hover:underline" onClick={() => updatePrefs({ mode: "pts" })}>
                      use points
                    </button>
                  </div>
                  <input
                    id="mnq-tgtPrice"
                    className="input tabular-nums"
                    type="text"
                    inputMode="decimal"
                    value={prefs.tgtPrice}
                    onChange={(e) => updatePrefs({ tgtPrice: e.target.value, touched: true })}
                  />
                </div>
              )}

              {!prefs.touched && (
                <p className="col-span-2 text-xs text-muted">Example trade loaded. Replace it with yours.</p>
              )}
            </div>

            {tradeMsgs.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {tradeMsgs.map((m, i) => (
                  <div
                    key={i}
                    className="rounded-xl px-3 py-2 text-xs font-semibold"
                    style={{
                      background: m.tone === "warn" ? "color-mix(in srgb, var(--rose) 18%, var(--surface))" : "var(--surface-2)",
                      color: m.tone === "warn" ? "var(--rose)" : "var(--fg)",
                    }}
                  >
                    {m.text}
                  </div>
                ))}
              </div>
            )}

            <div className={stopReason && ok ? "opacity-45 transition-opacity" : "transition-opacity"}>
              <div className="mt-5 flex items-end justify-between gap-4">
                <div className="font-display text-6xl leading-none tabular-nums" style={{ color: "var(--rose)" }}>
                  {ok && sOn ? sOn.n : 0}
                  <small className="ml-2 font-sans text-sm font-semibold text-muted">micros</small>
                </div>
                <div className="flex gap-5 tabular-nums">
                  <div className="text-right">
                    <div className="text-[11px] font-semibold text-muted">Risk</div>
                    <div className="text-lg font-bold" style={{ color: "var(--rose)" }}>
                      {ok && sOn ? `-${fmtUsd(sOn.risk)}` : "-"}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] font-semibold text-muted">Reward</div>
                    <div className="text-lg font-bold" style={{ color: "var(--good)" }}>
                      {ok && sOn ? `+${fmtUsd(sOn.reward)}` : "-"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 tabular-nums">
                <div
                  className="rounded-2xl p-3.5"
                  style={{
                    background: "color-mix(in srgb, var(--rose) 14%, var(--surface))",
                    boxShadow: !byT ? "inset 0 0 0 2px var(--rose)" : undefined,
                  }}
                >
                  <div className="text-[11px] font-bold tracking-widest uppercase" style={{ color: "var(--rose)" }}>Stop</div>
                  <div className="font-display my-1 truncate text-2xl sm:text-3xl">
                    {ok && sOn ? (stopPriceStr ?? `${fmtPts(sOn.stop)} pts`) : "-"}
                  </div>
                  <div className="text-xs font-semibold" style={{ color: "var(--rose)" }}>
                    {ok && sOn ? `${fmtPts(sOn.stop)} pts · -${fmtUsd(sOn.risk)}` : ""}
                  </div>
                </div>
                <div
                  className="rounded-2xl p-3.5"
                  style={{
                    background: "color-mix(in srgb, var(--good) 16%, var(--surface))",
                    boxShadow: byT ? "inset 0 0 0 2px var(--good)" : undefined,
                  }}
                >
                  <div className="text-[11px] font-bold tracking-widest uppercase" style={{ color: "var(--good)" }}>Target</div>
                  <div className="font-display my-1 truncate text-2xl sm:text-3xl">
                    {ok && sOn ? (tgtPriceStr ?? `${fmtPts(sOn.tgt)} pts`) : "-"}
                  </div>
                  <div className="text-xs font-semibold" style={{ color: "var(--good)" }}>
                    {ok && sOn ? `${fmtPts(sOn.tgt)} pts · +${fmtUsd(sOn.reward)}` : ""}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-muted">{altText}</span>
              <button type="button" className="font-semibold text-rose hover:underline disabled:opacity-40" disabled={!copyText} onClick={handleCopy}>
                {copied === "ok" ? "Copied ✓" : copied === "fail" ? "Copy failed" : "Copy order"}
              </button>
            </div>
          </section>
        )}

        {/* TAB 2: LOG */}
        {tab === "log" && (
          <div className="space-y-3.5">
            <section className="rounded-[24px] border border-line p-4" style={{ background: "var(--surface)" }}>
              <h3 className="font-display text-lg">Log a result</h3>
              <p className="mt-0.5 text-xs text-muted">
                {ok && sOn
                  ? `From Size tab: ${sOn.n} ${sOn.n === 1 ? "micro" : "micros"}, stop ${fmtPts(sOn.stop)} pts, target ${fmtPts(sOn.tgt)} pts.`
                  : "Set up a trade on the Size tab, or log any amount below."}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3 tabular-nums">
                <button
                  type="button"
                  disabled={!ok || busy || !hasTarget}
                  onClick={() => sOn && void logTradeToStrategy(sOn.reward, true)}
                  className="flex flex-col items-center gap-0.5 rounded-2xl px-3 py-4 font-display text-xl transition hover:scale-[1.01] disabled:opacity-40"
                  style={{ background: "color-mix(in srgb, var(--good) 20%, var(--surface))", color: "var(--good)" }}
                >
                  <small className="font-sans text-[11px] font-bold tracking-widest uppercase">Win</small>
                  <span>{ok && sOn ? fmtSignedUsd(sOn.reward) : "-"}</span>
                </button>
                <button
                  type="button"
                  disabled={!ok || busy || !hasTarget}
                  onClick={() => sOn && void logTradeToStrategy(-sOn.risk, true)}
                  className="flex flex-col items-center gap-0.5 rounded-2xl px-3 py-4 font-display text-xl transition hover:scale-[1.01] disabled:opacity-40"
                  style={{ background: "color-mix(in srgb, var(--rose) 18%, var(--surface))", color: "var(--rose)" }}
                >
                  <small className="font-sans text-[11px] font-bold tracking-widest uppercase">Loss</small>
                  <span>{ok && sOn ? fmtSignedUsd(-sOn.risk) : "-"}</span>
                </button>
              </div>

              <div className="mt-3 flex gap-2">
                <input
                  className="input flex-1 tabular-nums"
                  type="text"
                  inputMode="decimal"
                  placeholder="Other P&L, e.g. -42"
                  aria-label="Other profit or loss in dollars"
                  value={customPnl}
                  onChange={(e) => setCustomPnl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const v = parseNum(customPnl);
                      if (Number.isFinite(v)) {
                        setCustomPnl("");
                        void logTradeToStrategy(v, false);
                      }
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn btn-sage"
                  disabled={busy || !hasTarget || !Number.isFinite(parseNum(customPnl))}
                  onClick={() => {
                    const v = parseNum(customPnl);
                    if (!Number.isFinite(v)) return;
                    setCustomPnl("");
                    void logTradeToStrategy(v, false);
                  }}
                >
                  Log
                </button>
              </div>

              <div className="mt-2.5 flex min-h-5 items-center justify-between gap-2 text-xs">
                <span className="text-muted">{canUndo && lastTrade ? `Last: ${fmtSignedUsd(lastTrade.pnl)}` : ""}</span>
                {canUndo && (
                  <button type="button" className="font-semibold text-rose hover:underline disabled:opacity-40" disabled={busy} onClick={() => void undoLast()}>
                    Undo last
                  </button>
                )}
              </div>
            </section>

            <section className="rounded-[24px] border border-line p-4" style={{ background: "var(--surface)" }}>
              <h3 className="font-display text-lg">Today</h3>
              <div className="mt-2.5 grid grid-cols-3 gap-2.5 tabular-nums">
                <div className="rounded-2xl p-2.5" style={{ background: "var(--surface-2)" }}>
                  <div className="text-[11px] font-semibold text-muted">Trades</div>
                  <div className="font-display text-xl">{rules.maxTradesPerDay > 0 ? `${dayN} / ${rules.maxTradesPerDay}` : dayN}</div>
                </div>
                <div className="rounded-2xl p-2.5" style={{ background: "var(--surface-2)" }}>
                  <div className="text-[11px] font-semibold text-muted">Losses</div>
                  <div className="font-display text-xl">{rules.maxLossesPerDay > 0 ? `${dayL} / ${rules.maxLossesPerDay}` : dayL}</div>
                </div>
                <div className="rounded-2xl p-2.5" style={{ background: "var(--surface-2)" }}>
                  <div className="text-[11px] font-semibold text-muted">Day P&amp;L</div>
                  <div className="font-display text-xl" style={{ color: dayPnl > 0 ? "var(--good)" : dayPnl < 0 ? "var(--rose)" : undefined }}>
                    {dayPnl === 0 ? "$0" : fmtSignedUsd(dayPnl)}
                  </div>
                </div>
              </div>
              <p className="mt-2.5 text-xs text-muted">
                {[
                  rules.maxLossesPerDay > 0 ? `${rules.maxLossesPerDay} losses` : null,
                  rules.maxTradesPerDay > 0 ? `${rules.maxTradesPerDay} trades` : null,
                  rules.dailyCapR > 0 ? `${fmtSignedUsd(capAmt)} (${rules.dailyCapR}R)` : null,
                  rules.dailyLossLimit > 0 ? `-${fmtUsd(rules.dailyLossLimit)} daily limit` : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || "No daily caps set"}
              </p>

              {todayTrades.length > 0 && (
                <div className="mt-2.5 divide-y divide-line">
                  {todayTrades.map((t) => (
                    <div key={t.id} className="flex justify-between py-2 text-sm font-semibold tabular-nums">
                      <span className="text-muted">
                        {new Date(t.ts).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                      </span>
                      <span style={{ color: t.pnl >= 0 ? "var(--good)" : "var(--rose)" }}>{fmtSignedUsd(t.pnl)}</span>
                    </div>
                  ))}
                </div>
              )}

              <p className="mt-2.5 text-[11px] text-muted">
                Session closes automatically at 5:00 PM CT (7:00 AM Manila/Singapore).
              </p>
            </section>
          </div>
        )}

        {/* TAB 3: STATS */}
        {tab === "stats" && (
          <div className="space-y-3">
            <section className="rounded-[24px] border border-line p-4" style={{ background: "var(--surface)" }}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="font-display text-lg">Balance</h3>
                <SegGroup
                  label="Chart range"
                  value={prefs.zoom ? "fit" : "full"}
                  options={[
                    { value: "full", label: "Full" },
                    { value: "fit", label: "Zoom" },
                  ]}
                  onChange={(v) => updatePrefs({ zoom: v === "fit" })}
                />
              </div>

              <BalanceSvg
                trades={replay.trades}
                bal={replay.balance}
                floorNow={snap.floor}
                tgtNow={rules.startBalance + snap.need}
                start={rules.startBalance}
                zoom={prefs.zoom}
              />

              <div className="mt-3 grid grid-cols-3 gap-2 tabular-nums">
                <div>
                  <div className="text-[11px] font-semibold text-muted">Now</div>
                  <div className="text-sm font-bold">{fmtUsd(replay.balance)}</div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-muted">Above floor</div>
                  <div className="text-sm font-bold">{fmtUsd(snap.buffer)}</div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-muted">To target</div>
                  <div className="text-sm font-bold">{snap.profit >= snap.need ? "Reached" : fmtUsd(snap.need - snap.profit)}</div>
                </div>
              </div>

              <div className="bar mt-3.5" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(prog * 100)}>
                <i style={{ width: `${(prog * 100).toFixed(1)}%`, background: "var(--rose)" }} />
              </div>
              <div className="mt-2 flex justify-between gap-2 text-xs font-semibold tabular-nums">
                <span>
                  {(snap.profit < 0 ? "-" : "") + fmtUsd(Math.abs(snap.profit))} of {fmtUsd(snap.need)}
                </span>
                <span className="text-muted">{snap.profit >= snap.need ? "Target reached" : `${fmtUsd(snap.need - snap.profit)} to go`}</span>
              </div>
              <p className="mt-2 text-xs text-muted">{consText}</p>
            </section>

            <details className="rounded-[24px] border border-line" style={{ background: "var(--surface)" }}>
              <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">How the buffer works</summary>
              <div className="space-y-3 px-4 pb-4">
                <ul className="list-disc space-y-1.5 pl-4 text-xs text-muted">
                  <li>
                    Drawdown is set to <b className="text-fg">{DRAWDOWN_LABELS[rules.drawdownType]}</b> ({fmtUsd(rules.maxLoss)} max loss
                    {rules.drawdownType === "static"
                      ? `, fixed floor at ${fmtUsd(rules.startBalance - rules.maxLoss)}`
                      : `, locks at ${fmtUsd(rules.startBalance)}`}
                    ).
                  </li>
                  <li>Each bullet is one full-size loss. Sage is full size, amber is half, and rose is quarter size.</li>
                  <li>Size steps down immediately under a line, and steps back up only after clearing the cushion.</li>
                  <li>Under {fmtUsd(plan.stepDownBelow.stop)} of buffer, pause and review your journal.</li>
                </ul>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-line text-left text-muted">
                        <th className="py-1.5 pr-2">Zone</th>
                        <th className="py-1.5 pr-2">Buffer</th>
                        <th className="py-1.5 pr-2">Back up at</th>
                        <th className="py-1.5 text-right">Risk</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(
                        [
                          ["full", "Full", `${fmtUsd(plan.stepDownBelow.half)}+`, "-", 1],
                          ["half", "Half", `${fmtUsd(plan.stepDownBelow.quarter)} – ${fmtUsd(plan.stepDownBelow.half - 1)}`, fmtUsd(plan.stepUpAt.full), 0.5],
                          ["quarter", "Quarter", `${fmtUsd(plan.stepDownBelow.stop)} – ${fmtUsd(plan.stepDownBelow.quarter - 1)}`, fmtUsd(plan.stepUpAt.half), 0.25],
                          ["stop", "Pause", `Under ${fmtUsd(plan.stepDownBelow.stop)}`, fmtUsd(plan.stepUpAt.quarter), 0.25],
                        ] as const
                      ).map(([tKey, name, range, upAt, mult]) => (
                        <tr
                          key={tKey}
                          className="border-b border-line last:border-0"
                          style={!breached && !dailyBreached && tier === tKey ? { background: "var(--surface-2)", fontWeight: 700 } : undefined}
                        >
                          <td className="py-1.5 pr-2">{name}</td>
                          <td className="py-1.5 pr-2">{range}</td>
                          <td className="py-1.5 pr-2">{upAt}</td>
                          <td className="py-1.5 text-right">{fmtUsd(base * mult)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </details>

            <details className="rounded-[24px] border border-line" style={{ background: "var(--surface)" }}>
              <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">Size by stop distance</summary>
              <div className="space-y-2 px-4 pb-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-line text-right text-muted">
                        <th className="py-1.5 text-left">Stop</th>
                        <th className="py-1.5">Micros</th>
                        <th className="py-1.5">Risk</th>
                        <th className="py-1.5">1.5 : 1</th>
                        <th className="py-1.5">2 : 1</th>
                      </tr>
                    </thead>
                    <tbody>
                      {STOP_TABLE.map((st) => {
                        const r1 = sizeByStop(budget, st, fee, 1.5, rules);
                        const r2 = sizeByStop(budget, st, fee, 2, rules);
                        return (
                          <tr key={st} className="border-b border-line text-right last:border-0">
                            <td className="py-1.5 text-left">{st} pts</td>
                            <td className="py-1.5">{r1?.n ?? 0}</td>
                            <td className="py-1.5">{r1 && r1.n ? `-${fmtUsd(r1.risk)}` : "-"}</td>
                            <td className="py-1.5">{r1 && r1.n ? `+${fmtUsd(r1.reward)}` : "-"}</td>
                            <td className="py-1.5">{r2 && r2.n ? `+${fmtUsd(r2.reward)}` : "-"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </details>
          </div>
        )}

        {/* TAB 4: ADJUSTABLE PROP-FIRM ACCOUNT & RULES */}
        {tab === "rules" && (
          <div className="space-y-3.5">
            {/* Quick Account Presets */}
            <section className="rounded-[24px] border border-line p-4" style={{ background: "var(--surface)" }}>
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h3 className="font-display text-base">Quick account presets</h3>
                <span className="text-[11px] text-muted">Tap to fill, then tweak freely</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {PROP_PRESETS.map((p) => {
                  const isMatch =
                    rules.startBalance === p.rules.startBalance &&
                    rules.profitTarget === p.rules.profitTarget &&
                    rules.maxLoss === p.rules.maxLoss;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPreset(p)}
                      className={`rounded-2xl border p-2.5 text-left transition ${
                        isMatch ? "border-[var(--rose)] shadow-sm" : "border-line hover:border-[var(--sage)]"
                      }`}
                      style={{ background: isMatch ? "color-mix(in srgb, var(--rose) 12%, var(--surface))" : "var(--surface-2)" }}
                    >
                      <div className="font-display text-base leading-tight text-fg">{p.label}</div>
                      <div className="mt-0.5 text-[10px] leading-snug text-muted">{p.note}</div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Prop Firm Rules */}
            <section className="space-y-3 rounded-[24px] border border-line p-4" style={{ background: "var(--surface)" }}>
              <h3 className="font-display text-base">Prop firm rules</h3>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="r-start">Account size ($)</label>
                  <input
                    id="r-start"
                    key={`start-${rules.startBalance}`}
                    className="input tabular-nums"
                    type="text"
                    inputMode="decimal"
                    defaultValue={String(rules.startBalance)}
                    onBlur={(e) => {
                      const v = parseNum(e.target.value);
                      updateRules({ startBalance: Number.isFinite(v) && v > 0 ? v : null });
                    }}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="r-target">Profit target ($)</label>
                  <input
                    id="r-target"
                    key={`tgt-${rules.profitTarget}`}
                    className="input tabular-nums"
                    type="text"
                    inputMode="decimal"
                    defaultValue={String(rules.profitTarget)}
                    onBlur={(e) => {
                      const v = parseNum(e.target.value);
                      updateRules({ profitTarget: Number.isFinite(v) && v > 0 ? v : null });
                    }}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="r-mll">Max loss limit ($)</label>
                  <input
                    id="r-mll"
                    key={`mll-${rules.maxLoss}`}
                    className="input tabular-nums"
                    type="text"
                    inputMode="decimal"
                    defaultValue={String(rules.maxLoss)}
                    onBlur={(e) => {
                      const v = parseNum(e.target.value);
                      if (Number.isFinite(v) && v >= 50) updateRules({ maxLoss: v });
                    }}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="r-dll">Daily loss limit ($)</label>
                  <input
                    id="r-dll"
                    key={`dll-${rules.dailyLossLimit}`}
                    className="input tabular-nums"
                    type="text"
                    inputMode="decimal"
                    placeholder="0 = none"
                    defaultValue={rules.dailyLossLimit ? String(rules.dailyLossLimit) : "0"}
                    onBlur={(e) => {
                      const v = parseNum(e.target.value);
                      updateRules({ dailyLossLimit: Number.isFinite(v) && v >= 0 ? v : 0 });
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="label">Drawdown type</div>
                <div className="grid grid-cols-3 gap-1.5 rounded-2xl p-1" style={{ background: "var(--surface-2)" }}>
                  {(
                    [
                      ["eod_trailing", "EOD Trailing"],
                      ["intraday_trailing", "Intraday"],
                      ["static", "Static"],
                    ] as const
                  ).map(([val, lbl]) => {
                    const active = rules.drawdownType === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        aria-pressed={active}
                        onClick={() => updateRules({ drawdownType: val as DrawdownType })}
                        className={`rounded-xl py-1.5 text-xs font-semibold transition ${
                          active ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"
                        }`}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="r-cons">Consistency rule (%)</label>
                  <input
                    id="r-cons"
                    key={`cons-${rulePrefs.consistencyPct}`}
                    className="input tabular-nums"
                    type="text"
                    inputMode="decimal"
                    placeholder="0 = off"
                    defaultValue={String(rulePrefs.consistencyPct)}
                    onBlur={(e) => {
                      const v = parseNum(e.target.value);
                      updateRules({ consistencyPct: Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 0 });
                    }}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="r-micros">Max micros</label>
                  <input
                    id="r-micros"
                    key={`micros-${rules.maxMicros}`}
                    className="input tabular-nums"
                    type="text"
                    inputMode="numeric"
                    defaultValue={String(rules.maxMicros)}
                    onBlur={(e) => {
                      const v = parseNum(e.target.value);
                      if (Number.isFinite(v) && v >= 1) updateRules({ maxMicros: Math.round(v) });
                    }}
                  />
                </div>
              </div>
            </section>

            {/* Sizing & Personal Discipline */}
            <section className="space-y-3 rounded-[24px] border border-line p-4" style={{ background: "var(--surface)" }}>
              <h3 className="font-display text-base">Risk &amp; daily discipline</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="mnq-base">Full-size risk ($)</label>
                  <input
                    id="mnq-base"
                    className="input tabular-nums"
                    type="text"
                    inputMode="decimal"
                    value={prefs.baseRisk}
                    onChange={(e) => updatePrefs({ baseRisk: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="mnq-fee">Fee / micro RT ($)</label>
                  <input
                    id="mnq-fee"
                    className="input tabular-nums"
                    type="text"
                    inputMode="decimal"
                    value={prefs.fee}
                    onChange={(e) => updatePrefs({ fee: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="label" htmlFor="r-maxt">Max trades</label>
                  <input
                    id="r-maxt"
                    key={`maxt-${rules.maxTradesPerDay}`}
                    className="input tabular-nums"
                    type="text"
                    inputMode="numeric"
                    defaultValue={String(rules.maxTradesPerDay)}
                    onBlur={(e) => {
                      const v = parseNum(e.target.value);
                      updateRules({ maxTradesPerDay: Number.isFinite(v) && v >= 0 ? Math.round(v) : 0 });
                    }}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="r-maxl">Max losses</label>
                  <input
                    id="r-maxl"
                    key={`maxl-${rules.maxLossesPerDay}`}
                    className="input tabular-nums"
                    type="text"
                    inputMode="numeric"
                    defaultValue={String(rules.maxLossesPerDay)}
                    onBlur={(e) => {
                      const v = parseNum(e.target.value);
                      updateRules({ maxLossesPerDay: Number.isFinite(v) && v >= 0 ? Math.round(v) : 0 });
                    }}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="r-capr">Profit cap (R)</label>
                  <input
                    id="r-capr"
                    key={`capr-${rules.dailyCapR}`}
                    className="input tabular-nums"
                    type="text"
                    inputMode="decimal"
                    defaultValue={String(rules.dailyCapR)}
                    onBlur={(e) => {
                      const v = parseNum(e.target.value);
                      updateRules({ dailyCapR: Number.isFinite(v) && v >= 0 ? v : 0 });
                    }}
                  />
                </div>
              </div>
              <p className="text-[11px] text-muted">Enter 0 for any limit you want turned off. Buffer zones and bullets rescale automatically to your Max Loss.</p>
            </section>

            {/* Manual Balance Sync (collapsed by default so UI stays uncluttered) */}
            <details className="rounded-[24px] border border-line" style={{ background: "var(--surface)" }}>
              <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">Balance sync &amp; reset</summary>
              <div className="space-y-3 px-4 pb-4">
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="label" htmlFor="mnq-bal">Current bal</label>
                    <input
                      id="mnq-bal"
                      key={`bal-${replay.balance}`}
                      className="input tabular-nums"
                      type="text"
                      inputMode="decimal"
                      defaultValue={String(replay.balance)}
                      onBlur={(e) => {
                        const v = parseNum(e.target.value);
                        if (Number.isFinite(v)) {
                          updatePrefs({ balanceOffset: round2(v - (rules.startBalance + tradesNet)) });
                        }
                      }}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="mnq-high">Peak bal</label>
                    <input
                      id="mnq-high"
                      key={`high-${replay.high}`}
                      className="input tabular-nums"
                      type="text"
                      inputMode="decimal"
                      defaultValue={String(replay.high)}
                      onBlur={(e) => {
                        const v = parseNum(e.target.value);
                        updatePrefs({ highOverride: Number.isFinite(v) ? v : null });
                      }}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="mnq-best">Best day</label>
                    <input
                      id="mnq-best"
                      key={`best-${replay.best}`}
                      className="input tabular-nums"
                      type="text"
                      inputMode="decimal"
                      defaultValue={String(replay.best)}
                      onBlur={(e) => {
                        const v = parseNum(e.target.value);
                        updatePrefs({ bestOverride: Number.isFinite(v) && v >= 0 ? v : null });
                      }}
                    />
                  </div>
                </div>
                <p className="text-[11px] text-muted">
                  Synced automatically from this strategy’s trades. Resetting restores default calculator rules without deleting logged trades.
                </p>
                <button type="button" className={resetArmed ? "btn btn-primary btn-sm" : "btn btn-sm"} onClick={handleResetTap}>
                  {resetArmed ? "Tap again to reset rules" : "Reset calculator settings"}
                </button>
              </div>
            </details>
          </div>
        )}
      </div>
    </Modal>
  );
}

function SegGroup({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="inline-flex rounded-full p-0.5" style={{ background: "var(--surface-2)" }} role="group" aria-label={label}>
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${active ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function BuddySvg({ mood, color }: { mood: "happy" | "calm" | "worried" | "sleepy"; color: string }) {
  return (
    <svg className="h-14 w-13 flex-none" viewBox="0 0 56 60" aria-hidden="true">
      <path d="M10 52 V26 Q10 4 28 4 Q46 4 46 26 V52 Q46 56 42 56 H14 Q10 56 10 52 Z" fill={color} />
      <rect x="10" y="44" width="36" height="7" fill="var(--fg)" opacity="0.1" />
      <circle cx="16.5" cy="33" r="3" fill="var(--rose)" opacity="0.45" />
      <circle cx="39.5" cy="33" r="3" fill="var(--rose)" opacity="0.45" />
      <g stroke="var(--fg)" strokeWidth="1.9" strokeLinecap="round" fill="none">
        {mood === "happy" && (
          <>
            <circle cx="21" cy="27" r="2.6" fill="var(--fg)" stroke="none" />
            <circle cx="35" cy="27" r="2.6" fill="var(--fg)" stroke="none" />
            <path d="M23 34 Q28 39 33 34" />
          </>
        )}
        {mood === "calm" && (
          <>
            <circle cx="21" cy="27" r="2.6" fill="var(--fg)" stroke="none" />
            <circle cx="35" cy="27" r="2.6" fill="var(--fg)" stroke="none" />
            <path d="M24 35 Q28 36.5 32 35" />
          </>
        )}
        {mood === "worried" && (
          <>
            <circle cx="21" cy="27" r="2.6" fill="var(--fg)" stroke="none" />
            <circle cx="35" cy="27" r="2.6" fill="var(--fg)" stroke="none" />
            <path d="M24 37 Q28 33.5 32 37" />
          </>
        )}
        {mood === "sleepy" && (
          <>
            <path d="M18.5 28 Q21 30.5 23.5 28" />
            <path d="M32.5 28 Q35 30.5 37.5 28" />
            <path d="M24 34.5 Q28 37.5 32 34.5" />
          </>
        )}
      </g>
    </svg>
  );
}

function BalanceSvg({
  trades,
  bal,
  floorNow,
  tgtNow,
  start,
  zoom,
}: {
  trades: ReplayedTrade[];
  bal: number;
  floorNow: number;
  tgtNow: number;
  start: number;
  zoom: boolean;
}) {
  const W = 400;
  const H = 224;
  const L = 10;
  const R = 74;
  const T = 18;
  const B = 26;
  const pw = W - L - R;
  const ph = H - T - B;
  const n = trades.length;
  const bals: number[] = [];
  const fl: number[] = [];
  const tg: number[] = [];
  if (n) {
    bals.push(round2(trades[0].bal - trades[0].pnl));
    trades.forEach((t) => {
      bals.push(t.bal);
      fl.push(t.floor);
      tg.push(t.target);
    });
  } else {
    bals.push(bal);
  }
  const xMax = Math.max(n, 10);
  let lo: number;
  let hi: number;
  if (zoom) {
    const all = [...bals, bal];
    const bl = Math.min(...all);
    const bh = Math.max(...all);
    const pad = Math.max(80, Math.max(bh - bl, 300) * 0.3);
    lo = bl - pad;
    hi = bh + pad;
  } else {
    const aLo = Math.min(...bals, ...fl, floorNow, start);
    const aHi = Math.max(...bals, ...tg, tgtNow, start);
    const p = Math.max(100, (aHi - aLo) * 0.08);
    lo = aLo - p;
    hi = aHi + p;
  }

  const X = (i: number) => L + (pw * i) / xMax;
  const Y = (v: number) => T + ph * (1 - (v - lo) / (hi - lo));

  const stepPath = (levels: number[], cur: number) => {
    const pts: [number, number][] = [];
    for (let i = 1; i <= n; i++) {
      pts.push([i - 1, levels[i - 1]]);
      pts.push([i, levels[i - 1]]);
    }
    pts.push([n, cur]);
    pts.push([xMax, cur]);
    return pts.map((q, k) => `${k ? "L" : "M"}${X(q[0]).toFixed(1)} ${Y(q[1]).toFixed(1)}`).join(" ");
  };

  const floorPath = stepPath(fl, floorNow);
  const tgtPath = stepPath(tg, tgtNow);
  const zonePath = `${floorPath} L${X(xMax).toFixed(1)} ${T + ph} L${X(0).toFixed(1)} ${T + ph} Z`;
  const curvePath = bals.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(" ");

  const lx = W - R + 8;
  const rawLabels: [number, string, string][] = [
    [tgtNow, "Target", "var(--good)"],
    [start, "Start", "var(--muted)"],
    [floorNow, "Limit", "var(--rose)"],
  ];
  const labels: { y: number; nm: string; val: string; color: string }[] = [];
  let topCount = 0;
  let botCount = 0;
  for (const [v, name, color] of rawLabels) {
    let y: number;
    let nm = name;
    if (v >= lo && v <= hi) y = Y(v) - 2;
    else if (v > hi) {
      y = T + 10 + topCount * 28;
      nm = `↑ ${name}`;
      topCount += 1;
    } else {
      y = T + ph - 16 - botCount * 28;
      nm = `↓ ${name}`;
      botCount += 1;
    }
    labels.push({ y, nm, val: fmtUsd(v), color });
  }

  const last = bals[bals.length - 1];
  const ex = X(n);
  const ey = Y(last);
  const right = n / xMax > 0.7;

  return (
    <svg className="block h-auto w-full" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Balance after each logged trade, with start, loss limit and target lines">
      <defs>
        <clipPath id="mnq-chart-cp">
          <rect x={L} y={T} width={pw} height={ph} />
        </clipPath>
      </defs>
      <g clipPath="url(#mnq-chart-cp)">
        <path d={zonePath} fill="var(--rose)" opacity="0.1" />
        {start >= lo && start <= hi && (
          <path d={`M${L} ${Y(start).toFixed(1)} H${W - R}`} fill="none" stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="3 5" />
        )}
        <path d={tgtPath} fill="none" stroke="var(--good)" strokeWidth="2" strokeDasharray="7 5" />
        <path d={floorPath} fill="none" stroke="var(--rose)" strokeWidth="2" />
        {n > 0 && <path d={curvePath} fill="none" stroke="var(--sage-deep)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />}
        {n > 0 &&
          n <= 60 &&
          bals.slice(1).map((v, idx) => (
            <circle key={idx} cx={X(idx + 1).toFixed(1)} cy={Y(v).toFixed(1)} r="3" fill="var(--sage-deep)">
              <title>{`Trade ${idx + 1}: ${fmtUsd(v)}`}</title>
            </circle>
          ))}
      </g>
      {labels.map((lb) => (
        <text key={lb.nm} x={lx} y={lb.y.toFixed(1)} fill={lb.color} fontSize="11" fontWeight="700">
          <tspan x={lx}>{lb.nm}</tspan>
          <tspan x={lx} dy="12">{lb.val}</tspan>
        </text>
      ))}
      <circle cx={ex.toFixed(1)} cy={ey.toFixed(1)} r="5" fill="var(--sage-deep)" stroke="var(--surface)" strokeWidth="2.5" />
      <text
        x={(right ? ex - 9 : ex + 9).toFixed(1)}
        y={Math.max(T + 8, ey - 10).toFixed(1)}
        textAnchor={right ? "end" : "start"}
        fill="var(--fg)"
        fontSize="11.5"
        fontWeight="700"
      >
        {fmtUsd(last)}
      </text>
      <text x={L} y={H - 6} fill="var(--muted)" fontSize="11" fontWeight="600">Start</text>
      <text x={W - R} y={H - 6} textAnchor="end" fill="var(--muted)" fontSize="11" fontWeight="600">Trade {xMax}</text>
    </svg>
  );
}
