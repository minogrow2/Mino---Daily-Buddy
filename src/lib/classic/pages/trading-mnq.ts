import { todayYMD } from "@/lib/dates";
import {
  EOD_25K,
  EOD_50K,
  PHASE_LABELS,
  TIER_NAMES,
  accountSnapshot,
  bufferPlanFor,
  cmeTradingDate,
  evaluateDailyLockout,
  evaluateFundedStatus,
  evaluatePayoutSafety,
  fmtSignedUsd,
  fmtUsd,
  formatManilaTimestamp,
  presetForBalance,
  replayStrategyTrades,
  type ReplayTradeInput,
  type Rules,
} from "@/lib/trading/mnq";
import type { MnqStrategyPrefs } from "@/lib/trading/mnq-store";
import { esc, escAttr } from "../html";
import { mnqPrefsForPreset, readMnqPrefsFromExtra, saveServerMnqPrefs } from "../settings";
import { classicRedirect } from "../shell";
import { fBool, fNum, fStr, type ClassicContext, type ClassicPageResult } from "../types";

export function buildRulesFromPrefs(
  prefs: MnqStrategyPrefs,
  fallbackBalance = 50000,
  fallbackTarget = 3000,
): Rules {
  const r = prefs.rules;
  const startBalance = r.startBalance ?? fallbackBalance;
  const is25 = startBalance <= 30000;
  const base = is25 ? EOD_25K : EOD_50K;
  return {
    ...base,
    startBalance,
    profitTarget: r.profitTarget ?? fallbackTarget,
    maxLoss: r.maxLoss > 0 ? r.maxLoss : base.maxLoss,
    drawdownType: r.drawdownType,
    phase: r.phase,
    evalDrawdownBuffer: r.evalDrawdownBuffer,
    dailyLossLimit: r.dailyLossLimit,
    dailyProfitCap: r.dailyProfitCap,
    consistency: Math.max(0, r.consistencyPct) / 100,
    maxMicros: r.maxMicros > 0 ? r.maxMicros : base.maxMicros,
    maxTradesPerDay: r.maxTradesPerDay,
    maxLossesPerDay: r.maxLossesPerDay,
    wideStopWarningPts: r.wideStopWarningPts > 0 ? r.wideStopWarningPts : base.wideStopWarningPts,
    fundedBufferTarget: r.fundedBufferTarget > 0 ? r.fundedBufferTarget : base.fundedBufferTarget,
    minPostPayoutBuffer: r.minPostPayoutBuffer > 0 ? r.minPostPayoutBuffer : base.minPostPayoutBuffer,
    qualifyingDayMin: r.qualifyingDayMin > 0 ? r.qualifyingDayMin : base.qualifyingDayMin,
    qualifyingDaysTarget: r.qualifyingDaysTarget > 0 ? r.qualifyingDaysTarget : base.qualifyingDaysTarget,
  };
}

/**
 * Renders the full v2 NQ / MNQ Position Sizing Calculator card (server-computed account state + live ES5 sizing).
 * Shared by: Backtesting Analytics, Live Account page, and standalone /goals/finance-trading/mnq.
 */
export function renderMnqCalculatorSection(params: {
  title: string;
  storeKey: string;
  prefs: MnqStrategyPrefs;
  rules: Rules;
  trades: ReplayTradeInput[];
  postAction: string;
  logTarget: { scope: "backtest" | "live"; id: string } | null;
  backHref?: string;
}): string {
  const { title, storeKey, prefs, rules, trades, postAction, logTarget } = params;
  const nowTs = Date.now();
  const replay = replayStrategyTrades(trades, rules, nowTs, {
    balanceOffset: prefs.balanceOffset || 0,
    highFloor: prefs.highOverride ?? undefined,
    bestFloor: prefs.bestOverride ?? undefined,
  });
  const snap = accountSnapshot(replay.balance, replay.high, replay.best, rules);
  const plan = bufferPlanFor(rules.maxLoss, rules.phase, rules.evalDrawdownBuffer);
  const tierMult = plan.riskMultiplier[replay.tier];

  const cmeToday = cmeTradingDate(nowTs);
  const todayList = replay.trades.filter((t) => t.date === cmeToday);
  const dayPnl = todayList.reduce((s, t) => s + t.pnl, 0);
  const dayTrades = todayList.length;
  const dayLosses = todayList.filter((t) => t.pnl < 0).length;

  const lockout = evaluateDailyLockout({
    buffer: snap.buffer,
    dayPnl,
    dayTrades,
    dayLosses,
    rules,
  });

  const presetDef = presetForBalance(rules.startBalance);
  const is25 = presetDef.id === "25k";
  const evalRiskVal = Number(prefs.baseRisk) || presetDef.evalBaseRisk;
  const fundedRiskVal = Number(prefs.fundedBaseRisk) || presetDef.fundedBaseRisk;
  const quickRisks = rules.phase === "funded" ? presetDef.fundedRiskOptions : presetDef.evalRiskOptions;
  const defaultRisk = rules.phase === "funded" ? fundedRiskVal : evalRiskVal;

  const fundedStatus = rules.phase === "funded" ? evaluateFundedStatus(replay.trades, replay.balance, rules) : null;
  const payoutDraft = Number(prefs.payoutDraft) || (is25 ? 500 : 1000);
  const payoutSafety = rules.phase === "funded" ? evaluatePayoutSafety(replay.balance, payoutDraft, rules) : null;

  const calcStateJson = JSON.stringify({
    tierMult,
    buffer: snap.buffer,
    dllLeft: lockout.dailyLossLeft,
    locked: lockout.locked,
    maxMicros: rules.maxMicros,
    wideStopWarningPts: rules.wideStopWarningPts,
    defaultRisk,
  });

  return `
    <section class="card" id="mnq-calc" data-state="${escAttr(calcStateJson)}">
      <div class="card-head">
        <div>
          <span class="eyebrow">NQ / MNQ Risk Engine v2</span>
          <h2>${esc(title)}</h2>
        </div>
        <span class="tag ${rules.phase === "funded" ? "tag-good" : "tag-rose"}">${esc(PHASE_LABELS[rules.phase])}</span>
      </div>

      <!-- Account Snapshot -->
      <div class="g2 mb8">
        <div class="stat">
          <div class="stat-v">${esc(fmtUsd(replay.balance))}</div>
          <div class="stat-k">Balance (${esc(fmtSignedUsd(snap.profit))})</div>
        </div>
        <div class="stat">
          <div class="stat-v ${snap.buffer < rules.maxLoss * 0.35 ? "bad" : "good"}">${esc(fmtUsd(snap.buffer))}</div>
          <div class="stat-k">Buffer · Floor ${esc(fmtUsd(snap.floor))}</div>
        </div>
        <div class="stat">
          <div class="stat-v">${esc(TIER_NAMES[replay.tier])} (${tierMult}x)</div>
          <div class="stat-k">Today: ${dayTrades}/${rules.maxTradesPerDay}t · ${dayLosses}/${rules.maxLossesPerDay}L</div>
        </div>
        <div class="stat">
          <div class="stat-v">${lockout.remainingDailyProfitRoom !== null ? esc(fmtUsd(lockout.remainingDailyProfitRoom)) : "—"}</div>
          <div class="stat-k">Daily profit room · Today ${esc(fmtSignedUsd(dayPnl))}</div>
        </div>
      </div>

      ${
        lockout.locked
          ? `<div class="mnq-banner mnq-lock">
              <strong>HARD LOCKOUT:</strong> ${esc(lockout.reason ?? "Trading locked for today.")}
              <label class="row mt4" style="font-weight:600">
                <input type="checkbox" id="mnq-override"${prefs.overrideLockout ? " checked" : ""}>
                <span class="xs">Override lockout (calculate anyway)</span>
              </label>
            </div>`
          : ""
      }

      <div id="mnq-wide-warn" class="mnq-banner mnq-warn" style="display:none">
        Stop too wide (&gt; ${rules.wideStopWarningPts} pts) for early orderflow entry — wait for a cleaner level or skip.
      </div>
      <div id="mnq-mini-tip" class="mnq-banner mnq-tip" style="display:none">
        <span id="mnq-mini-tip-txt"></span>
        <div class="mt4"><button type="button" id="mnq-switch-nq" class="btn btn-sage btn-xs">Switch to 1 NQ Mini</button></div>
      </div>

      <!-- Live Sized Output Card -->
      <div class="mnq-out">
        <div class="between">
          <div>
            <span class="eyebrow">Position Size</span>
            <div class="mnq-big" id="mnq-out-qty">0 MNQ</div>
          </div>
          <div style="text-align:right">
            <div class="xs muted">Budget <strong id="mnq-out-budget">$0.00</strong></div>
            <div class="xs bad mt4">Risk <strong id="mnq-out-risk">$0.00</strong></div>
            <div class="xs good mt4">Reward <strong id="mnq-out-reward">$0.00</strong></div>
          </div>
        </div>
        <div class="g2 mt8 xs muted" style="border-top:1px solid var(--line);padding-top:7px">
          <div>SL: <strong id="mnq-out-stop">—</strong></div>
          <div>TP: <strong id="mnq-out-tgt">—</strong></div>
          <div>Est. Fee: <strong id="mnq-out-fee">$0.00</strong></div>
          <div>Net R:R: <strong id="mnq-out-rr">—</strong></div>
        </div>
        <p class="xs muted mt8">Use pre-set OCO bracket. Move SL to BE only at +1R or clear opposing absorption.</p>
      </div>

      <!-- Interactive Sizing Controls (instant ES5) -->
      <div class="g3">
        <div class="field">
          <label class="lbl">Side</label>
          <select id="mnq-dir" class="inp">
            <option value="long"${prefs.dir === "long" ? " selected" : ""}>Long</option>
            <option value="short"${prefs.dir === "short" ? " selected" : ""}>Short</option>
          </select>
        </div>
        <div class="field">
          <label class="lbl">Contract</label>
          <select id="mnq-inst" class="inp">
            <option value="MNQ"${prefs.instrument === "MNQ" ? " selected" : ""}>MNQ ($2/pt)</option>
            <option value="NQ"${prefs.instrument === "NQ" ? " selected" : ""}>NQ ($20/pt)</option>
          </select>
        </div>
        <div class="field">
          <label class="lbl">Target R:R</label>
          <select id="mnq-rr" class="inp">
            <option value="2"${prefs.rr === 2 ? " selected" : ""}>2.0R</option>
            <option value="1.5"${prefs.rr === 1.5 ? " selected" : ""}>1.5R</option>
          </select>
        </div>
      </div>

      <div class="g2">
        <div class="field">
          <label class="lbl">Entry Mode</label>
          <select id="mnq-mode" class="inp">
            <option value="pts"${prefs.mode === "pts" ? " selected" : ""}>Stop in Points</option>
            <option value="price"${prefs.mode === "price" ? " selected" : ""}>Stop by Price</option>
          </select>
        </div>
        <div class="field">
          <label class="lbl">Entry Price</label>
          <input id="mnq-entry" type="number" step="0.25" value="${escAttr(prefs.entry)}" class="inp">
        </div>
      </div>

      <div class="g2">
        <div class="field" id="mnq-stop-pts-wrap"${prefs.mode === "price" ? ' style="display:none"' : ""}>
          <label class="lbl">Stop (pts)</label>
          <input id="mnq-stop-pts" type="number" step="0.25" min="0.25" value="${escAttr(prefs.stopPts)}" class="inp">
        </div>
        <div class="field" id="mnq-stop-price-wrap"${prefs.mode === "price" ? "" : ' style="display:none"'}>
          <label class="lbl">Stop Price</label>
          <input id="mnq-stop-price" type="number" step="0.25" value="${escAttr(prefs.stopPrice)}" class="inp">
        </div>
        <div class="field">
          <label class="lbl">Base Risk ($)</label>
          <input id="mnq-base-risk" type="number" step="5" min="10" value="${defaultRisk}" class="inp">
        </div>
      </div>

      <div class="row mb8">
        <span class="xs muted">Quick risk:</span>
        ${quickRisks.map((r) => `<button type="button" class="btn btn-xs" data-risk-pick="${r}">$${r}</button>`).join("")}
      </div>

      <div class="g2">
        <div class="field"><label class="lbl">MNQ Fee RT ($)</label><input id="mnq-fee-mnq" type="number" step="0.05" value="${escAttr(prefs.fee)}" class="inp"></div>
        <div class="field"><label class="lbl">NQ Fee RT ($)</label><input id="mnq-fee-nq" type="number" step="0.05" value="${escAttr(prefs.feeNq)}" class="inp"></div>
      </div>

      ${
        fundedStatus && payoutSafety
          ? `<div class="scrap mt8">
              <div class="between mb8">
                <strong>Funded Payout &amp; Buffer Tracker</strong>
                <span class="tag ${payoutSafety.safe ? "tag-good" : "tag-bad"}">${payoutSafety.safe ? "Safe" : "Below Buffer"}</span>
              </div>
              <div class="small">Qualifying days (&ge; $${rules.qualifyingDayMin}): <strong>${fundedStatus.qualifyingDays}/${rules.qualifyingDaysTarget}</strong></div>
              <div class="small mt4">Buffer target: <strong>${esc(fmtUsd(fundedStatus.bufferAboveStart))} / ${esc(fmtUsd(rules.fundedBufferTarget))}</strong></div>
              <div class="small mt4 ${payoutSafety.safe ? "good" : "bad"}">After $${payoutDraft} payout &rarr; Post-payout buffer: <strong>${esc(fmtUsd(payoutSafety.postPayoutBuffer))}</strong> (min $${rules.minPostPayoutBuffer})</div>
            </div>`
          : ""
      }

      <!-- Quick Log Trade into backtest_trades / live_trades -->
      ${
        logTarget
          ? `<details class="mt8">
              <summary>+ Log this sized trade</summary>
              <form method="post" action="${escAttr(postAction)}" class="mt8">
                <input type="hidden" name="act" value="mnq_log_trade">
                <input type="hidden" name="scope" value="${logTarget.scope}">
                <input type="hidden" name="target_id" value="${escAttr(logTarget.id)}">
                <input type="hidden" id="mnq-log-qty" name="lot_size" value="0">
                <input type="hidden" id="mnq-log-rr" name="rr" value="2">
                <input type="hidden" id="mnq-log-dir" name="direction" value="Buy">
                <input type="hidden" id="mnq-log-mkt" name="market" value="MNQ">
                <input type="hidden" id="mnq-log-fee" name="fee" value="0">
                <input type="hidden" id="mnq-log-risk" value="0">
                <input type="hidden" id="mnq-log-reward" value="0">
                <div class="g2">
                  <div class="field">
                    <label class="lbl">Result</label>
                    <select id="mnq-log-result" name="result" class="inp">
                      <option value="Win">Win</option>
                      <option value="Loss">Loss</option>
                      <option value="Breakeven">Breakeven</option>
                    </select>
                  </div>
                  <div class="field">
                    <label class="lbl">Realized P/L ($)</label>
                    <input id="mnq-log-pl" name="pl" type="number" step="0.01" required class="inp" placeholder="e.g. 380 or -200">
                  </div>
                </div>
                <div class="g2">
                  <div class="field"><label class="lbl">Date</label><input name="trade_date" type="date" value="${todayYMD()}" class="inp"></div>
                  <div class="field">
                    <label class="lbl">Session</label>
                    <select name="session" class="inp">
                      <option value="New York">New York</option>
                      <option value="London">London</option>
                      <option value="Asian">Asian</option>
                      <option value="Sydney">Sydney</option>
                    </select>
                  </div>
                </div>
                <button type="submit" class="btn btn-primary btn-sm">Log Trade to ${logTarget.scope === "live" ? "Account" : "Strategy"}</button>
              </form>
            </details>`
          : ""
      }

      <!-- Account Presets & Rules Editor (synced to mnqSizerV2) -->
      <details class="mt12">
        <summary>Account Preset &amp; Risk Rules ($50K / $25K EOD)</summary>
        <div class="row mt8">
          <form method="post" action="${escAttr(postAction)}">
            <input type="hidden" name="act" value="mnq_preset">
            <input type="hidden" name="store_key" value="${escAttr(storeKey)}">
            <input type="hidden" name="preset" value="50k">
            <input type="hidden" name="phase" value="${rules.phase}">
            <button type="submit" class="btn btn-xs${!is25 ? " btn-primary" : ""}">$50K EOD</button>
          </form>
          <form method="post" action="${escAttr(postAction)}">
            <input type="hidden" name="act" value="mnq_preset">
            <input type="hidden" name="store_key" value="${escAttr(storeKey)}">
            <input type="hidden" name="preset" value="25k">
            <input type="hidden" name="phase" value="${rules.phase}">
            <button type="submit" class="btn btn-xs${is25 ? " btn-primary" : ""}">$25K EOD</button>
          </form>
        </div>
        <form method="post" action="${escAttr(postAction)}" class="mt8">
          <input type="hidden" name="act" value="mnq_save_rules">
          <input type="hidden" name="store_key" value="${escAttr(storeKey)}">
          <div class="g2">
            <div class="field">
              <label class="lbl">Phase</label>
              <select name="phase" class="inp">
                <option value="eval"${rules.phase === "eval" ? " selected" : ""}>Evaluation</option>
                <option value="funded"${rules.phase === "funded" ? " selected" : ""}>Funded</option>
              </select>
            </div>
            <div class="field">
              <label class="lbl">Drawdown</label>
              <select name="drawdownType" class="inp">
                <option value="eod_trailing"${rules.drawdownType === "eod_trailing" ? " selected" : ""}>EOD Trailing</option>
                <option value="static"${rules.drawdownType === "static" ? " selected" : ""}>Static</option>
                <option value="intraday_trailing"${rules.drawdownType === "intraday_trailing" ? " selected" : ""}>Intraday Trailing</option>
              </select>
            </div>
          </div>
          <div class="g2">
            <div class="field"><label class="lbl">Start Balance ($)</label><input name="startBalance" type="number" value="${rules.startBalance}" class="inp"></div>
            <div class="field"><label class="lbl">Profit Target ($)</label><input name="profitTarget" type="number" value="${rules.profitTarget}" class="inp"></div>
            <div class="field"><label class="lbl">Max Loss ($)</label><input name="maxLoss" type="number" value="${rules.maxLoss}" class="inp"></div>
            <div class="field"><label class="lbl">Daily Loss Limit ($)</label><input name="dailyLossLimit" type="number" value="${rules.dailyLossLimit}" class="inp"></div>
            <div class="field"><label class="lbl">Daily Profit Cap ($)</label><input name="dailyProfitCap" type="number" value="${rules.dailyProfitCap}" class="inp"></div>
            <div class="field"><label class="lbl">Consistency (%)</label><input name="consistencyPct" type="number" value="${Math.round(rules.consistency * 100)}" class="inp"></div>
            <div class="field"><label class="lbl">Eval Base Risk ($)</label><input name="evalBaseRisk" type="number" value="${evalRiskVal}" class="inp"></div>
            <div class="field"><label class="lbl">Funded Base Risk ($)</label><input name="fundedBaseRisk" type="number" value="${fundedRiskVal}" class="inp"></div>
          </div>
          <div class="field">
            <label class="row">
              <input type="checkbox" name="evalDrawdownBuffer" value="1"${rules.evalDrawdownBuffer ? " checked" : ""}>
              <span class="xs">Enable optional 0.75x eval drawdown buffer (&lt; 35% buffer)</span>
            </label>
          </div>
          <button type="submit" class="btn btn-sage btn-sm">Save Rules</button>
        </form>
      </details>
    </section>
  `;
}

/** Handles MNQ preset / rules save / trade logging POSTs shared across trading routes. */
export async function handleMnqPost(
  ctx: ClassicContext,
  fd: FormData,
  redirectPath: string,
): Promise<Response | null> {
  const { sb, extra, request } = ctx;
  const act = fStr(fd, "act");
  const go = (ok?: string, err?: string) => classicRedirect(request.url, redirectPath, { ok, err });

  if (act === "mnq_preset") {
    const key = fStr(fd, "store_key") || "standalone";
    const preset = fStr(fd, "preset") === "25k" ? "25k" : "50k";
    const phase = fStr(fd, "phase") === "funded" ? "funded" : "eval";
    await saveServerMnqPrefs(sb, key, mnqPrefsForPreset(preset, phase));
    return go(`Applied $${preset === "25k" ? "25K" : "50K"} EOD preset`);
  }

  if (act === "mnq_save_rules") {
    const key = fStr(fd, "store_key") || "standalone";
    const prev = readMnqPrefsFromExtra(extra, key);
    const phase = fStr(fd, "phase") === "funded" ? "funded" : "eval";
    const dd = fStr(fd, "drawdownType");
    const drawdownType = dd === "static" || dd === "intraday_trailing" ? dd : "eod_trailing";
    const next: MnqStrategyPrefs = {
      ...prev,
      baseRisk: String(Math.max(10, fNum(fd, "evalBaseRisk", 200))),
      fundedBaseRisk: String(Math.max(10, fNum(fd, "fundedBaseRisk", 150))),
      rules: {
        ...prev.rules,
        phase,
        drawdownType,
        startBalance: fNum(fd, "startBalance", 50000),
        profitTarget: fNum(fd, "profitTarget", 3000),
        maxLoss: fNum(fd, "maxLoss", 2000),
        dailyLossLimit: fNum(fd, "dailyLossLimit", 500),
        dailyProfitCap: fNum(fd, "dailyProfitCap", 1000),
        consistencyPct: fNum(fd, "consistencyPct", 40),
        evalDrawdownBuffer: fBool(fd, "evalDrawdownBuffer"),
      },
    };
    await saveServerMnqPrefs(sb, key, next);
    return go("Risk rules saved");
  }

  if (act === "mnq_log_trade") {
    const scope = fStr(fd, "scope") === "live" ? "live" : "backtest";
    const targetId = fStr(fd, "target_id");
    if (!targetId) return go(undefined, "Missing strategy/account.");
    const table = scope === "live" ? "live_trades" : "backtest_trades";
    const fk = scope === "live" ? "account_id" : "strategy_id";
    const { data: ex } = await sb.from(table).select("position").eq(fk, targetId).order("position", { ascending: false }).limit(1);
    const pos = Number(ex?.[0]?.position ?? -1) + 1;
    const nowTs = Date.now();
    const row: Record<string, unknown> = {
      [fk]: targetId,
      trade_date: fStr(fd, "trade_date") || todayYMD(),
      position: pos,
      market: fStr(fd, "market") || "MNQ",
      session: fStr(fd, "session") || "New York",
      direction: fStr(fd, "direction") || "Buy",
      lot_size: fNum(fd, "lot_size", 0),
      rr: fNum(fd, "rr", 2),
      result: fStr(fd, "result") || "Win",
      pl: fNum(fd, "pl", 0),
      extra: {
        entryTimePH: formatManilaTimestamp(nowTs),
        mnq: { ts: nowTs },
      },
    };
    if (scope === "live") row.fee = fNum(fd, "fee", 0);
    const { error } = await sb.from(table).insert(row);
    if (error) return go(undefined, error.message);
    return go("Trade logged");
  }

  return null;
}

/** Standalone MNQ Calculator route (/goals/finance-trading/mnq) linked from Backtesting Logger & Trading Hub. */
export async function renderStandaloneMnq(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { sb, extra, searchParams } = ctx;
  const stratId = searchParams.get("s") ?? "";
  const accId = searchParams.get("a") ?? "";

  const [stratsRes, accsRes] = await Promise.all([
    sb.from("strategies").select("id,name,starting_balance,target_pl").eq("status", "active").order("created_at"),
    sb.from("prop_accounts").select("id,firm_name,account_label,starting_balance,profit_target").eq("status", "active").order("created_at"),
  ]);
  const strats = (stratsRes.data ?? []) as { id: string; name: string; starting_balance: number; target_pl: number | null }[];
  const accs = (accsRes.data ?? []) as { id: string; firm_name: string; account_label: string; starting_balance: number; profit_target: number | null }[];

  let storeKey = "standalone";
  let title = "MNQ Position Calculator";
  let trades: ReplayTradeInput[] = [];
  let startBal = 50000;
  let targetPl = 3000;
  let logTarget: { scope: "backtest" | "live"; id: string } | null = null;

  if (accId) {
    const a = accs.find((x) => x.id === accId);
    if (a) {
      storeKey = `live:${a.id}`;
      title = `${a.firm_name} ${a.account_label}`.trim();
      startBal = Number(a.starting_balance) || 50000;
      targetPl = Number(a.profit_target) || 3000;
      logTarget = { scope: "live", id: a.id };
      const { data } = await sb.from("live_trades").select("id,trade_date,position,created_at,pl,extra").eq("account_id", a.id);
      trades = (data ?? []) as ReplayTradeInput[];
    }
  } else if (stratId || strats[0]) {
    const s = strats.find((x) => x.id === stratId) ?? strats[0];
    if (s) {
      storeKey = s.id;
      title = s.name;
      startBal = Number(s.starting_balance) || 50000;
      targetPl = Number(s.target_pl) || 3000;
      logTarget = { scope: "backtest", id: s.id };
      const { data } = await sb.from("backtest_trades").select("id,trade_date,position,created_at,pl,extra").eq("strategy_id", s.id);
      trades = (data ?? []) as ReplayTradeInput[];
    }
  }

  const prefs = readMnqPrefsFromExtra(extra, storeKey);
  const rules = buildRulesFromPrefs(prefs, startBal, targetPl);

  const switcherHtml = `
    <div class="between mb8">
      <a href="/goals/finance-trading" class="btn btn-sm">&larr; Trading</a>
      <a href="/goals/finance-trading/analytics" class="btn btn-sm">Analytics</a>
    </div>
    <section class="card">
      <span class="eyebrow">Connected Account / Strategy</span>
      <div class="tabs mt4" style="margin-bottom:0">
        ${strats.map((s) => `<a href="/goals/finance-trading/mnq?s=${encodeURIComponent(s.id)}" class="tab${storeKey === s.id ? " active" : ""}">${esc(s.name)}</a>`).join("")}
        ${accs.map((a) => `<a href="/goals/finance-trading/mnq?a=${encodeURIComponent(a.id)}" class="tab${storeKey === `live:${a.id}` ? " active" : ""}">Live: ${esc(a.firm_name)}</a>`).join("")}
      </div>
    </section>
  `;

  const body =
    switcherHtml +
    renderMnqCalculatorSection({
      title,
      storeKey,
      prefs,
      rules,
      trades,
      postAction: `/classic/goals/finance-trading/mnq${accId ? `?a=${encodeURIComponent(accId)}` : stratId ? `?s=${encodeURIComponent(stratId)}` : ""}`,
      logTarget,
    });

  return { title: "MNQ Calculator", body };
}
