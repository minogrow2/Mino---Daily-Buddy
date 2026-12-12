"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Modal, ErrorNote } from "@/components/ui/Modal";
import {
  EOD_50K,
  INSTRUMENTS,
  PHASE_LABELS,
  TIER_NAMES,
  TIER_TITLES,
  accountSnapshot,
  autoRrForStop,
  bufferPlanFor,
  cmeTradingDate,
  evaluateDailyLockout,
  evaluateMiniSwitch,
  fmtCompactUsd,
  fmtPts,
  fmtSignedUsd,
  fmtUsd,
  formatManilaTimestamp,
  presetForBalance,
  replayStrategyTrades,
  round2,
  sizeByStop,
  sizeByTarget,
  type AccountPhase,
  type ClcGrade,
  type Direction,
  type Instrument,
  type PropPreset,
  type ReplayTradeInput,
  type Rules,
  type Tier,
} from "@/lib/trading/mnq";
import {
  DEFAULT_MNQ_PREFS,
  loadRemoteMnqStore,
  readLocalMnqStore,
  saveRemoteMnqStore,
  type MnqRuleOverrides,
  type MnqStoreState,
  type MnqStrategyPrefs,
} from "@/lib/trading/mnq-store";
import { buildLiveAccountRules, defaultPrefsForAccount, parseNum } from "@/lib/trading/mnq-rules";
import { BuddySvg } from "./MnqVisuals";
import { MnqStatsTab } from "./MnqStatsTab";
import { MnqRulesTab } from "./MnqRulesTab";
import type { Account } from "../live/useLiveData";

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

const nowMs = () => Date.now();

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
    if (isLive && liveAccount) return defaultPrefsForAccount(liveAccount);
    if (strategy && strategy.starting_balance > 0) {
      const p = presetForBalance(strategy.starting_balance);
      return {
        ...DEFAULT_MNQ_PREFS,
        baseRisk: String(p.evalBaseRisk),
        fundedBaseRisk: String(p.fundedBaseRisk),
        rules: {
          ...DEFAULT_MNQ_PREFS.rules,
          maxLoss: p.rules.maxLoss,
          dailyLossLimit: p.evalDailyLossLimit,
          dailyProfitCap: p.rules.dailyProfitCap,
          maxMicros: p.rules.maxMicros,
          wideStopWarningPts: p.rules.wideStopWarningPts,
          fundedBufferTarget: p.rules.fundedBufferTarget,
          minPostPayoutBuffer: p.rules.minPostPayoutBuffer,
          qualifyingDayMin: p.rules.qualifyingDayMin,
          qualifyingDaysTarget: p.rules.qualifyingDaysTarget,
        },
      };
    }
    return DEFAULT_MNQ_PREFS;
  }, [isLive, liveAccount, strategy]);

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
      (strategy && strategy.starting_balance > 0 ? strategy.starting_balance : EOD_50K.startBalance);
    const preset = presetForBalance(startBalance);
    const profitTarget =
      rulePrefs.profitTarget ??
      (strategy && strategy.target_pl && strategy.target_pl > 0 ? strategy.target_pl : preset.rules.profitTarget);
    return {
      ...preset.rules,
      startBalance,
      profitTarget,
      maxLoss: Math.max(50, rulePrefs.maxLoss),
      drawdownType: rulePrefs.drawdownType,
      phase: rulePrefs.phase,
      evalDrawdownBuffer: !!rulePrefs.evalDrawdownBuffer,
      dailyLossLimit: Math.max(0, rulePrefs.dailyLossLimit),
      dailyProfitCap: Math.max(0, rulePrefs.dailyProfitCap),
      consistency: Math.max(0, Math.min(1, rulePrefs.consistencyPct / 100)),
      maxMicros: Math.max(1, rulePrefs.maxMicros),
      maxTradesPerDay: Math.max(0, rulePrefs.maxTradesPerDay),
      maxLossesPerDay: Math.max(0, rulePrefs.maxLossesPerDay),
      wideStopWarningPts: Math.max(1, rulePrefs.wideStopWarningPts || preset.rules.wideStopWarningPts),
      fundedBufferTarget: Math.max(0, rulePrefs.fundedBufferTarget),
      minPostPayoutBuffer: Math.max(0, rulePrefs.minPostPayoutBuffer),
      qualifyingDayMin: Math.max(0, rulePrefs.qualifyingDayMin),
      qualifyingDaysTarget: Math.max(1, rulePrefs.qualifyingDaysTarget),
    };
  }, [isLive, liveAccount, prefs, rulePrefs, strategy]);

  const preset = useMemo(() => presetForBalance(rules.startBalance), [rules.startBalance]);

  function applyPreset(p: PropPreset) {
    const isFunded = rulePrefs.phase === "funded";
    updatePrefs({
      baseRisk: String(p.evalBaseRisk),
      fundedBaseRisk: String(p.fundedBaseRisk),
      instrument: p.id === "25k" ? "MNQ" : prefs.instrument,
      balanceOffset: 0,
      highOverride: null,
      bestOverride: null,
      rules: {
        startBalance: p.rules.startBalance,
        profitTarget: p.rules.profitTarget,
        maxLoss: p.rules.maxLoss,
        drawdownType: p.rules.drawdownType,
        phase: rulePrefs.phase,
        evalDrawdownBuffer: rulePrefs.evalDrawdownBuffer,
        dailyLossLimit: isFunded ? p.fundedDailyLossLimit : p.evalDailyLossLimit,
        dailyProfitCap: p.rules.dailyProfitCap,
        consistencyPct: Math.round(p.rules.consistency * 100),
        maxMicros: p.rules.maxMicros,
        maxTradesPerDay: p.rules.maxTradesPerDay,
        maxLossesPerDay: p.rules.maxLossesPerDay,
        wideStopWarningPts: p.rules.wideStopWarningPts,
        fundedBufferTarget: p.rules.fundedBufferTarget,
        minPostPayoutBuffer: p.rules.minPostPayoutBuffer,
        qualifyingDayMin: p.rules.qualifyingDayMin,
        qualifyingDaysTarget: p.rules.qualifyingDaysTarget,
      },
    });
  }

  function switchPhase(nextPhase: AccountPhase) {
    if (rulePrefs.phase === nextPhase) return;
    const nextDll =
      rulePrefs.dailyLossLimit === preset.evalDailyLossLimit || rulePrefs.dailyLossLimit === preset.fundedDailyLossLimit
        ? nextPhase === "funded"
          ? preset.fundedDailyLossLimit
          : preset.evalDailyLossLimit
        : rulePrefs.dailyLossLimit;
    updateRules({ phase: nextPhase, dailyLossLimit: nextDll });
  }

  const plan = useMemo(
    () => bufferPlanFor(rules.maxLoss, rules.phase, rules.evalDrawdownBuffer),
    [rules.maxLoss, rules.phase, rules.evalDrawdownBuffer],
  );

  const replay = useMemo(
    () =>
      replayStrategyTrades(strategyTrades, rules, nowTs, {
        balanceOffset: prefs.balanceOffset,
        highFloor: prefs.highOverride ?? undefined,
        bestFloor: prefs.bestOverride ?? undefined,
      }),
    [strategyTrades, rules, nowTs, prefs.balanceOffset, prefs.highOverride, prefs.bestOverride],
  );

  const activeBaseStr = rules.phase === "funded" ? prefs.fundedBaseRisk : prefs.baseRisk;
  const baseRiskRaw = parseNum(activeBaseStr);
  const baseValid = Number.isFinite(baseRiskRaw) && baseRiskRaw > 0;
  const base = baseValid ? baseRiskRaw : rules.phase === "funded" ? preset.fundedBaseRisk : preset.evalBaseRisk;

  const feeMnqRaw = parseNum(prefs.fee);
  const feeNqRaw = parseNum(prefs.feeNq);
  const feeMnq = Number.isFinite(feeMnqRaw) && feeMnqRaw >= 0 ? feeMnqRaw : INSTRUMENTS.MNQ.defaultFee;
  const feeNq = Number.isFinite(feeNqRaw) && feeNqRaw >= 0 ? feeNqRaw : INSTRUMENTS.NQ.defaultFee;

  const floating = isLive && liveAccount?.include_floating ? liveAccount.unrealized_pl : 0;
  const effectiveBal = round2(replay.balance + floating);

  const snap = useMemo(
    () => accountSnapshot(effectiveBal, replay.high, replay.best, rules),
    [effectiveBal, replay.high, replay.best, rules],
  );

  const today = replay.today;
  const todayTrades = useMemo(() => replay.trades.filter((t) => t.date === today), [replay.trades, today]);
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

  // Sizing inputs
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

  const effectiveStopPts = byT ? (pts > 0 ? pts / prefs.rr : NaN) : pts;

  // Smart Micro-to-Mini Commission Switch (50K / budget >= $200 only)
  const miniSwitch = useMemo(
    () =>
      evaluateMiniSwitch({
        startBalance: rules.startBalance,
        budget,
        stopPts: effectiveStopPts,
        feeMnq,
        feeNq,
        rules,
      }),
    [rules, budget, effectiveStopPts, feeMnq, feeNq],
  );

  // Strictly MNQ on $25K or whenever budget < $200
  const allowNq = rules.startBalance > 35000 && budget >= 200;
  const activeInstrument: Instrument = allowNq ? prefs.instrument : "MNQ";
  const activeSpec = INSTRUMENTS[activeInstrument];
  const activeFee = activeInstrument === "NQ" ? feeNq : feeMnq;

  const altRr: 1.5 | 2 = prefs.rr === 2 ? 1.5 : 2;
  const sizeFn = byT ? sizeByTarget : sizeByStop;
  const sOn = pts > 0 && !hardLocked && baseValid ? sizeFn(budget, pts, activeFee, prefs.rr, rules, activeInstrument) : null;
  const sAlt = pts > 0 && !hardLocked && baseValid ? sizeFn(budget, pts, activeFee, altRr, rules, activeInstrument) : null;
  const ok = !!sOn && sOn.n >= 1;

  const isWideStop = Number.isFinite(effectiveStopPts) && effectiveStopPts > rules.wideStopWarningPts;

  if (isWideStop) {
    tradeMsgs.push({
      tone: "warn",
      text: "Stop too wide for early orderflow entry — wait for a cleaner level or skip.",
    });
  }

  if (sOn && !ok) {
    tradeMsgs.push({
      tone: "warn",
      text: `One ${activeSpec.unitSingular} risks ${fmtUsd(sOn.oneRisk)}, which is over your ${fmtUsd(budget)} budget. Skip this trade or find a tighter stop.`,
    });
  }
  if (ok && sOn) {
    if (byT) {
      const real = sOn.tgt / sOn.stop;
      if (Math.abs(real - prefs.rr) > 0.005) {
        tradeMsgs.push({
          tone: "info",
          text: `Stop rounded to ${fmtPts(sOn.stop)} pts, so real R:R is ${(Math.round(real * 100) / 100).toFixed(2)} : 1.`,
        });
      }
    } else if (Math.abs(sOn.stop - pts) > 1e-9) {
      tradeMsgs.push({ tone: "info", text: `Stop rounded to nearest tick: ${fmtPts(sOn.stop)} pts.` });
    }
    if (lockout.dailyLossLeft !== null && !prefs.overrideLockout && rawBudget > lockout.dailyLossLeft) {
      tradeMsgs.push({ tone: "info", text: `Risk trimmed to ${fmtUsd(lockout.dailyLossLeft)} to stay inside your daily loss limit.` });
    }
  }

  const isLong = prefs.dir === "long";
  const stopPriceStr = ok && sOn && Number.isFinite(entry) ? (isLong ? entry - sOn.stop : entry + sOn.stop).toFixed(2) : null;
  const tgtPriceStr = ok && sOn && Number.isFinite(entry) ? (isLong ? entry + sOn.tgt : entry - sOn.tgt).toFixed(2) : null;
  const copyText =
    ok && sOn
      ? stopPriceStr && tgtPriceStr
        ? `${sOn.n} ${activeSpec.symbol} · stop ${stopPriceStr} · target ${tgtPriceStr}`
        : `${sOn.n} ${activeSpec.symbol} · stop ${fmtPts(sOn.stop)} pts · target ${fmtPts(sOn.tgt)} pts`
      : "";

  const altText =
    ok && sAlt && sAlt.n >= 1
      ? byT
        ? `At ${altRr}:1: stop ${fmtPts(sAlt.stop)} pts, ${sAlt.n} ${sAlt.n === 1 ? activeSpec.unitSingular : activeSpec.unitPlural}, ${fmtSignedUsd(sAlt.reward)}.`
        : `At ${altRr}:1: ${sAlt.n} ${sAlt.n === 1 ? activeSpec.unitSingular : activeSpec.unitPlural}, target ${fmtPts(sAlt.tgt)} pts, ${fmtSignedUsd(sAlt.reward)}.`
      : "";

  function onStopPtsChange(val: string) {
    const parsed = parseNum(val);
    const patch: Partial<MnqStrategyPrefs> = { stopPts: val, touched: true };
    if (Number.isFinite(parsed) && parsed > 0) {
      patch.rr = autoRrForStop(parsed);
    }
    updatePrefs(patch);
  }

  function onStopPriceChange(val: string) {
    const sp = parseNum(val);
    const patch: Partial<MnqStrategyPrefs> = { stopPrice: val, touched: true };
    if (Number.isFinite(entry) && Number.isFinite(sp)) {
      const dist = Math.abs(entry - sp);
      if (dist > 0) patch.rr = autoRrForStop(dist);
    }
    updatePrefs(patch);
  }

  function onEntryChange(val: string) {
    const nextEntry = parseNum(val);
    const patch: Partial<MnqStrategyPrefs> = { entry: val, touched: true };
    if (!byT && prefs.mode === "price") {
      const sp = parseNum(prefs.stopPrice);
      if (Number.isFinite(nextEntry) && Number.isFinite(sp)) {
        const dist = Math.abs(nextEntry - sp);
        if (dist > 0) patch.rr = autoRrForStop(dist);
      }
    }
    updatePrefs(patch);
  }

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
      const entryTimePH = formatManilaTimestamp(now);
      const cleanPnl = round2(pnl);
      const result = cleanPnl > 0 ? "Win" : cleanPnl < 0 ? "Loss" : "Breakeven";
      const totalFee = fromSetup && ok && sOn && activeFee > 0 ? sOn.commission : 0;

      const clcPayload = {
        context: prefs.clcContext,
        location: prefs.clcLocation,
        confirmation: prefs.clcConfirmation,
      };

      const mnqMeta: Record<string, unknown> = {
        source: "mnq_sizer",
        ts: now,
        entryTimePH,
        phase: rules.phase,
        instrument: activeInstrument,
        tier,
        fee: activeFee,
        commission: totalFee,
        clcGrade: prefs.clcGrade,
        clc: clcPayload,
      };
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

      const extraPayload: Record<string, unknown> = {
        mnq: mnqMeta,
        entryTimePH,
        clcGrade: prefs.clcGrade,
        clc: clcPayload,
      };

      if (isLive && liveAccount) {
        // If the account subtracts fees in countedPL, store gross pl + totalFee so net matches the calculator exactly.
        const storedPl = liveAccount.include_fees && totalFee > 0 ? round2(cleanPnl + totalFee) : cleanPnl;
        const stopVal = stopPriceStr ? Number(stopPriceStr) : null;
        const tgtVal = tgtPriceStr ? Number(tgtPriceStr) : null;
        const { error: err } = await sb.from("live_trades").insert({
          account_id: liveAccount.id,
          trade_date: tradeDate,
          position: strategyTrades.length,
          market: activeInstrument,
          direction: fromSetup ? (prefs.dir === "long" ? "Buy" : "Sell") : "",
          lot_size: fromSetup && ok && sOn ? sOn.n : null,
          stop_loss: fromSetup && stopVal && stopVal > 0 ? stopVal : null,
          take_profit: fromSetup && tgtVal && tgtVal > 0 ? tgtVal : null,
          rr: fromSetup && ok ? prefs.rr : null,
          result,
          pl: storedPl,
          fee: totalFee,
          extra: extraPayload,
        });
        if (err) throw new Error(err.message);
      } else if (strategy) {
        const { error: err } = await sb.from("backtest_trades").insert({
          strategy_id: strategy.id,
          trade_date: tradeDate,
          position: strategyTrades.length,
          market: activeInstrument,
          direction: fromSetup ? (prefs.dir === "long" ? "Buy" : "Sell") : "",
          lot_size: fromSetup && ok && sOn ? sOn.n : null,
          rr: fromSetup && ok ? prefs.rr : null,
          result,
          pl: cleanPnl,
          extra: extraPayload,
        });
        if (err) throw new Error(err.message);
      }
      await Promise.all([onTradesChanged?.(), fetchStandalone()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not log trade.");
    } finally {
      setBusy(false);
    }
  }

  async function undoLast() {
    const last = replay.trades[replay.trades.length - 1];
    if (!last || last.date !== today) return;
    setBusy(true);
    setError(null);
    try {
      const table = isLive ? "live_trades" : "backtest_trades";
      const { error: err } = await sb.from(table).delete().eq("id", last.id);
      if (err) throw new Error(err.message);
      await Promise.all([onTradesChanged?.(), fetchStandalone()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not undo trade.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy() {
    if (!copyText) return;
    try {
      await navigator.clipboard.writeText(copyText);
      setCopied("ok");
    } catch {
      setCopied("fail");
    }
    setTimeout(() => setCopied("idle"), 1500);
  }

  function handleResetTap() {
    if (!resetArmed) {
      setResetArmed(true);
      if (armTimer.current) clearTimeout(armTimer.current);
      armTimer.current = setTimeout(() => setResetArmed(false), 3000);
      return;
    }
    setResetArmed(false);
    if (armTimer.current) clearTimeout(armTimer.current);
    updatePrefs({
      ...defaultPrefsForTarget,
      rules: { ...defaultPrefsForTarget.rules },
    });
  }

  const tierColor =
    hardLocked
      ? "var(--rose)"
      : tier === "full"
        ? "var(--good)"
        : tier === "caution"
          ? "var(--warn)"
          : "var(--rose)";
  const buddyMood: "happy" | "calm" | "worried" | "sleepy" =
    hardLocked ? "sleepy" : tier === "full" ? "happy" : tier === "caution" ? "calm" : "worried";

  const unit = Math.max(base, rules.maxLoss / 40);
  const bulletCount = Math.ceil(rules.maxLoss / unit);
  const filledBullets = Math.min(bulletCount, Math.max(0, Math.floor(snap.buffer / unit + 1e-9)));

  const stepLines: string[] = [];
  if (!hardLocked && plan.enabled) {
    if (tier === "full") {
      stepLines.push(
        `Step down → ${TIER_NAMES[plan.reducedTier]} in ${fmtUsd(Math.max(0, snap.buffer - plan.stepDownBelow))} (under ${fmtUsd(plan.stepDownBelow)})`,
      );
    } else {
      stepLines.push(
        `Back to Full (1.0x) at ${fmtUsd(plan.stepUpAt)} buffer (${fmtUsd(Math.max(0, plan.stepUpAt - snap.buffer))} to go)`,
      );
    }
  }

  const lastTrade = replay.trades[replay.trades.length - 1];
  const canUndo = !!lastTrade && lastTrade.date === today;

  const prog = snap.need > 0 ? Math.max(0, Math.min(1, snap.profit / snap.need)) : 0;
  const consPctLabel = Math.round(rules.consistency * 100);
  const consText =
    rules.consistency <= 0
      ? "Consistency rule is off for this account."
      : snap.share !== null && replay.best > 0
        ? `Best day ${fmtUsd(replay.best)} is ${Math.round(snap.share * 100)}% of total profit.${
            snap.share > rules.consistency
              ? ` Fits the ${consPctLabel}% rule once profit reaches ${fmtUsd(replay.best / rules.consistency)}.`
              : ` Under the ${consPctLabel}% limit.`
          }`
        : `${consPctLabel}% consistency: keep best day under ${fmtUsd(rules.profitTarget * rules.consistency)} for ${fmtUsd(rules.profitTarget)} target.`;

  const tradesNet = useMemo(() => round2(strategyTrades.reduce((s, t) => s + Number(t.pl ?? 0), 0)), [strategyTrades]);
  const quickRiskOptions = rules.phase === "funded" ? preset.fundedRiskOptions : preset.evalRiskOptions;

  return (
    <Modal title="NQ / MNQ Position Sizer" onClose={onClose} wide>
      <div className="space-y-3.5">
        {/* Account / Strategy + Phase Pill Header */}
        <div className="flex flex-wrap items-center gap-2">
          {isLive ? (
            liveAccounts.length > 0 ? (
              <select
                aria-label="Active live account"
                className="input max-w-52 py-1.5 text-sm font-medium"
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
              aria-label="Active strategy"
              className="input max-w-48 py-1.5 text-sm font-medium"
              value={strategy?.id ?? ""}
              onChange={(e) => {
                setChosenId(e.target.value);
                onSelectStrategy?.(e.target.value);
              }}
            >
              {strategies.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="flex-1 text-xs text-muted">No strategy yet</span>
          )}

          {/* Phase Toggle (Eval | Funded) */}
          <SegGroup
            label="Account phase"
            value={rules.phase}
            options={[
              { value: "eval", label: "Eval" },
              { value: "funded", label: "Funded" },
            ]}
            onChange={(v) => switchPhase(v as AccountPhase)}
          />

          <button
            type="button"
            onClick={() => {
              if (isLive && onOpenRules) {
                onOpenRules();
                onClose();
              } else {
                setTab("rules");
              }
            }}
            className="rounded-full border border-line bg-surface-2 px-3 py-1.5 text-xs font-semibold text-muted transition hover:border-[var(--rose)] hover:text-fg"
            title="Edit account size, profit target & prop firm rules"
          >
            {fmtCompactUsd(rules.startBalance)} · Tgt {fmtCompactUsd(rules.profitTarget)} · DD {fmtCompactUsd(rules.maxLoss)} ✎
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

        {/* Tabs */}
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

        {/* Persistent Buffer + Consistency Room Card */}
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
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-xl leading-tight" style={{ color: tierColor }}>
                    {!baseValid ? "Set your risk" : hardLocked ? "Locked out" : TIER_TITLES[tier]}
                  </span>
                  <span className="tag text-[10px]">{PHASE_LABELS[rules.phase]}</span>
                </div>
                <div className="mt-0.5 text-xs text-muted tabular-nums">
                  Buffer <b className="text-fg">{fmtUsd(snap.buffer)}</b> · floor {fmtUsd(snap.floor)}
                  {lockout.dailyLossLeft !== null && <> · DLL left <b className="text-fg">{fmtUsd(lockout.dailyLossLeft)}</b></>}
                </div>
                {lockout.remainingDailyProfitRoom !== null && lockout.effectiveDailyProfitCeiling !== null && (
                  <div className="mt-0.5 text-xs text-muted tabular-nums">
                    Daily profit room left:{" "}
                    <b style={{ color: lockout.remainingDailyProfitRoom <= 0 ? "var(--rose)" : "var(--good)" }}>
                      {fmtUsd(lockout.remainingDailyProfitRoom)}
                    </b>{" "}
                    / {fmtUsd(lockout.effectiveDailyProfitCeiling)} cap
                  </div>
                )}
              </div>
              <div className="text-right">
                <div className="font-display text-2xl leading-none text-fg tabular-nums">{fmtUsd(budget)}</div>
                <div className="mt-0.5 text-[11px] text-muted">risk / trade</div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1" role="img" aria-label={`${filledBullets} of ${bulletCount} bullets left`}>
              {Array.from({ length: bulletCount }, (_, idx) => {
                const i = idx + 1;
                const lv = i * unit;
                const on = i <= filledBullets;
                const zColor =
                  plan.enabled && lv <= plan.stepDownBelow
                    ? plan.reducedTier === "half"
                      ? "var(--rose)"
                      : "var(--warn)"
                    : "var(--good)";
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
              <div className="mt-2 space-y-0.5 text-[11px] text-muted">
                {stepLines.map((l) => (
                  <div key={l}>{l}</div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Hard Lockout Banner + Explicit Override Toggle */}
        {tab !== "rules" && lockout.locked && (
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs font-semibold"
            style={{
              background: "color-mix(in srgb, var(--rose) 18%, var(--surface))",
              color: "var(--rose)",
              border: "1px solid color-mix(in srgb, var(--rose) 35%, var(--line))",
            }}
            aria-live="polite"
          >
            <span>HARD LOCKOUT: {lockout.reason}</span>
            {!breached && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-[11px] font-semibold text-fg">
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5 accent-[var(--rose)]"
                  checked={prefs.overrideLockout}
                  onChange={(e) => updatePrefs({ overrideLockout: e.target.checked })}
                />
                Override lockout
              </label>
            )}
          </div>
        )}

        {/* TAB 1: SIZE */}
        {tab === "size" && (
          <section className="rounded-[24px] border border-line p-4 space-y-3.5" style={{ background: "var(--surface)" }}>
            {/* Quick Risk Buttons + Direction + Auto R:R */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-muted">Risk:</span>
                {quickRiskOptions.map((amt) => {
                  const active = parseNum(activeBaseStr) === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() =>
                        rules.phase === "funded"
                          ? updatePrefs({ fundedBaseRisk: String(amt) })
                          : updatePrefs({ baseRisk: String(amt) })
                      }
                      className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                        active ? "bg-[var(--rose)] text-white shadow-sm" : "bg-surface-2 text-muted hover:text-fg"
                      }`}
                    >
                      ${amt}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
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
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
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

              {allowNq && (
                <SegGroup
                  label="Instrument"
                  value={activeInstrument}
                  options={[
                    { value: "MNQ", label: "MNQ" },
                    { value: "NQ", label: "NQ Mini" },
                  ]}
                  onChange={(v) => updatePrefs({ instrument: v as Instrument })}
                />
              )}
            </div>

            {/* Entry & Stop / Target Inputs */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="mnq-entry">Entry price</label>
                <input
                  id="mnq-entry"
                  className="input tabular-nums"
                  type="text"
                  inputMode="decimal"
                  value={prefs.entry}
                  onChange={(e) => onEntryChange(e.target.value)}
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
                    onChange={(e) => onStopPtsChange(e.target.value)}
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
                    onChange={(e) => onStopPriceChange(e.target.value)}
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
            </div>

            {/* Smart Micro-to-Mini Commission Switch Banner (50K / budget >= $200 only) */}
            {miniSwitch.eligible && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs font-semibold"
                style={{
                  background: "color-mix(in srgb, var(--good) 16%, var(--surface))",
                  border: "1px solid color-mix(in srgb, var(--good) 32%, var(--line))",
                }}
              >
                <span className="text-fg">
                  {activeInstrument === "MNQ"
                    ? `Tight stop detected — switch to 1 NQ Mini instead of ${miniSwitch.mnqMicros} MNQ to save ~${miniSwitch.savingsPct || 60}% in commissions.`
                    : `Using 1 NQ Mini (${fmtUsd(miniSwitch.nqCommission)} RT vs ${fmtUsd(miniSwitch.mnqCommission)} for ${miniSwitch.mnqMicros} MNQ).`}
                </span>
                <button
                  type="button"
                  onClick={() => updatePrefs({ instrument: activeInstrument === "MNQ" ? "NQ" : "MNQ" })}
                  className="btn btn-sage btn-sm shrink-0"
                >
                  {activeInstrument === "MNQ" ? "Switch to 1 NQ Mini" : "Use MNQ"}
                </button>
              </div>
            )}

            {/* Warnings & Rounding Messages */}
            {tradeMsgs.length > 0 && (
              <div className="space-y-1.5">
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

            {/* Output Card */}
            <div className={hardLocked ? "opacity-45 transition-opacity" : "transition-opacity"}>
              <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
                <div className="font-display text-6xl leading-none tabular-nums" style={{ color: "var(--rose)" }}>
                  {ok && sOn ? sOn.n : 0}
                  <small className="ml-2 font-sans text-sm font-semibold text-muted">
                    {activeSpec.symbol} {ok && sOn && sOn.n === 1 ? activeSpec.unitSingular : activeSpec.unitPlural}
                  </small>
                </div>
                <div className="flex gap-4 tabular-nums">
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
                  <div className="text-right">
                    <div className="text-[11px] font-semibold text-muted">RT Fee</div>
                    <div className="text-lg font-bold text-muted">
                      {ok && sOn ? fmtUsd(sOn.commission) : "-"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-3.5 grid grid-cols-2 gap-3 tabular-nums">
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

              {/* Execution Reminder */}
              <div className="mt-3 rounded-xl px-3 py-2 text-[11px] font-medium text-muted" style={{ background: "var(--surface-2)" }}>
                Use pre-set OCO bracket. Move SL to BE only at +1R or clear opposing absorption.
              </div>
            </div>

            {/* C-L-C Pre-Trade Checklist + Grade */}
            <div className="rounded-2xl border border-line p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                  <span className="text-muted">C-L-C:</span>
                  {(
                    [
                      ["clcContext", "Context"],
                      ["clcLocation", "Location"],
                      ["clcConfirmation", "Confirmation"],
                    ] as const
                  ).map(([k, label]) => (
                    <label key={k} className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 accent-[var(--sage-deep)]"
                        checked={prefs[k]}
                        onChange={(e) => updatePrefs({ [k]: e.target.checked })}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
                <SegGroup
                  label="Setup grade"
                  value={prefs.clcGrade}
                  options={[
                    { value: "A+", label: "A+" },
                    { value: "Forced", label: "Forced" },
                  ]}
                  onChange={(v) => updatePrefs({ clcGrade: v as ClcGrade })}
                />
              </div>
              {!prefs.clcConfirmation && (
                <p className="text-[11px] font-semibold" style={{ color: "var(--warn)" }}>
                  Confirmation is unchecked — wait for orderflow confirmation before entering.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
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
            <section className="rounded-[24px] border border-line p-4 space-y-3" style={{ background: "var(--surface)" }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg">Log a result</h3>
                  <p className="mt-0.5 text-xs text-muted">
                    {ok && sOn
                      ? `${sOn.n} ${activeSpec.symbol}, stop ${fmtPts(sOn.stop)} pts, target ${fmtPts(sOn.tgt)} pts · ${prefs.clcGrade}`
                      : "Set up a trade on the Size tab, or log any amount below."}
                  </p>
                </div>
                <SegGroup
                  label="Setup grade"
                  value={prefs.clcGrade}
                  options={[
                    { value: "A+", label: "A+" },
                    { value: "Forced", label: "Forced" },
                  ]}
                  onChange={(v) => updatePrefs({ clcGrade: v as ClcGrade })}
                />
              </div>

              {!prefs.clcConfirmation && (
                <div className="rounded-xl px-3 py-1.5 text-[11px] font-semibold" style={{ background: "color-mix(in srgb, var(--warn) 18%, var(--surface))", color: "var(--warn)" }}>
                  C-L-C Confirmation unchecked — grade as Forced if entered early.
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 tabular-nums">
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

              <div className="flex gap-2">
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

              <div className="flex min-h-5 items-center justify-between gap-2 text-xs">
                <span className="text-muted">
                  {canUndo && lastTrade ? `Last: ${fmtSignedUsd(lastTrade.pnl)}` : `Logs with PH time (${formatManilaTimestamp(nowTs)})`}
                </span>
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
              <p className="mt-2.5 text-xs text-muted tabular-nums">
                {[
                  rules.maxLossesPerDay > 0 ? `${rules.maxLossesPerDay} losses lockout` : null,
                  rules.maxTradesPerDay > 0 ? `${rules.maxTradesPerDay} trades lockout` : null,
                  lockout.effectiveDailyProfitCeiling !== null ? `+${fmtUsd(lockout.effectiveDailyProfitCeiling)} profit cap` : null,
                  rules.dailyLossLimit > 0 ? `-${fmtUsd(rules.dailyLossLimit)} DLL` : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || "No daily caps set"}
              </p>

              {todayTrades.length > 0 && (
                <div className="mt-2.5 divide-y divide-line">
                  {todayTrades.map((t) => (
                    <div key={t.id} className="flex justify-between py-2 text-sm font-semibold tabular-nums">
                      <span className="text-muted">
                        {formatManilaTimestamp(t.ts)}
                      </span>
                      <span style={{ color: t.pnl >= 0 ? "var(--good)" : "var(--rose)" }}>{fmtSignedUsd(t.pnl)}</span>
                    </div>
                  ))}
                </div>
              )}

              <p className="mt-2.5 text-[11px] text-muted">
                Session closes automatically at 5:00 PM CT (7:00 AM Manila).
              </p>
            </section>
          </div>
        )}

        {/* TAB 3: STATS */}
        {tab === "stats" && (
          <MnqStatsTab
            trades={replay.trades}
            balance={effectiveBal}
            snap={snap}
            rules={rules}
            plan={plan}
            tier={tier}
            hardLocked={hardLocked}
            base={base}
            budget={budget}
            fee={activeFee}
            instrument={activeInstrument}
            zoom={prefs.zoom}
            prog={prog}
            consText={consText}
            payoutDraft={prefs.payoutDraft}
            onPayoutDraftChange={(v) => updatePrefs({ payoutDraft: v })}
            onZoomChange={(z) => updatePrefs({ zoom: z })}
          />
        )}

        {/* TAB 4: ACCOUNT & RULES */}
        {tab === "rules" && (
          <MnqRulesTab
            rules={rules}
            rulePrefs={rulePrefs}
            prefs={prefs}
            balance={effectiveBal}
            high={replay.high}
            best={replay.best}
            tradesNet={tradesNet}
            resetArmed={resetArmed}
            onApplyPreset={applyPreset}
            onSwitchPhase={switchPhase}
            onUpdateRules={updateRules}
            onUpdatePrefs={updatePrefs}
            onResetTap={handleResetTap}
          />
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
