import { todayYMD } from "@/lib/dates";
import { money } from "@/lib/trading/columns";
import { summarize } from "@/lib/trading/metrics";
import { EOD_25K, EOD_50K, tradeImageIds } from "@/lib/trading/mnq";
import { esc, simpleTextToRichHtml } from "../html";
import { deleteClassicMedia, resolveClassicMediaUrls, uploadClassicImage } from "../media";
import { mnqPrefsForPreset, readMnqPrefsFromExtra, saveServerMnqPrefs } from "../settings";
import { classicRedirect } from "../shell";
import { fFile, fNum, fNumOrNull, fRaw, fStr, isYm, isYmd, type ClassicContext, type ClassicPageResult } from "../types";
import { buildRulesFromPrefs, handleMnqPost, renderMnqCalculatorSection } from "./trading-mnq";
import {
  renderTradeZellaSection,
  renderTradingCalendarSection,
  renderTradingMetricsSection,
  type ClassicTradeRow,
} from "./trading-tradezella";

type StrategyRow = {
  id: string;
  name: string;
  market: string;
  starting_balance: number;
  target_pl: number | null;
  currency: string;
  status: string;
};

export async function renderTradingAnalytics(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { sb, extra, searchParams } = ctx;
  const today = todayYMD();
  const stratParam = searchParams.get("s") ?? "";
  const tab = searchParams.get("tab") ?? "trades";
  const tradeParam = searchParams.get("trade") ?? null;
  const resFilter = searchParams.get("res") ?? "";
  const gradeFilter = searchParams.get("grade") ?? "";
  const mParam = searchParams.get("m") ?? "";
  const month = isYm(mParam) ? mParam : today.slice(0, 7);

  const [stratsRes, tradesRes] = await Promise.all([
    sb.from("strategies").select("id,name,market,starting_balance,target_pl,currency,status").order("created_at"),
    sb.from("backtest_trades").select("*").order("trade_date").order("position"),
  ]);

  const allStrats = (stratsRes.data ?? []) as StrategyRow[];
  const activeStrats = allStrats.filter((s) => s.status === "active");
  const list = activeStrats.length ? activeStrats : allStrats;
  const sel = list.find((s) => s.id === stratParam) ?? list[0] ?? null;
  const allTrades = (tradesRes.data ?? []) as ClassicTradeRow[];
  const mine = sel ? allTrades.filter((t) => (t as unknown as { strategy_id?: string }).strategy_id === sel.id) : [];

  const headerHtml = `
    <div class="between mb8">
      <a href="/goals/finance-trading" class="btn btn-sm">&larr; Trading</a>
      <a href="/goals/finance-trading/backtesting" class="btn btn-sm">Logger Docs</a>
    </div>

    <section class="card">
      <div class="card-head">
        <h1>Backtesting Analytics</h1>
        <span class="tag">${list.length} strategies</span>
      </div>
      ${
        list.length
          ? `<div class="tabs">
              ${list.map((s) => `<a href="/goals/finance-trading/analytics?s=${encodeURIComponent(s.id)}&tab=${encodeURIComponent(tab)}" class="tab${sel?.id === s.id ? " active" : ""}">${esc(s.name)}</a>`).join("")}
            </div>`
          : `<p class="muted small mb8">Create your first backtesting strategy below.</p>`
      }
      <details>
        <summary>+ New Strategy ($50K / $25K EOD)</summary>
        <form method="post" action="/classic/goals/finance-trading/analytics" class="mt8">
          <input type="hidden" name="act" value="strat_add">
          <div class="field"><label class="lbl">Strategy Name</label><input name="name" required placeholder="e.g. NY Open Orderflow" class="inp"></div>
          <div class="g2">
            <div class="field">
              <label class="lbl">Preset</label>
              <select name="preset" class="inp">
                <option value="50k">$50K EOD (Default)</option>
                <option value="25k">$25K EOD</option>
              </select>
            </div>
            <div class="field"><label class="lbl">Market</label><input name="market" value="MNQ" class="inp"></div>
          </div>
          <button type="submit" class="btn btn-primary btn-sm">Create Strategy</button>
        </form>
      </details>
    </section>
  `;

  if (!sel) return { title: "Backtesting Analytics", body: headerHtml };

  const baseQ = `/goals/finance-trading/analytics?s=${encodeURIComponent(sel.id)}`;
  const postAction = `/classic/goals/finance-trading/analytics?s=${encodeURIComponent(sel.id)}&tab=${encodeURIComponent(tab)}`;
  const currency = sel.currency || "USD";
  const startBal = Number(sel.starting_balance) || 50000;

  const tabsHtml = `
    <div class="tabs">
      <a href="${baseQ}&tab=trades" class="tab${tab === "trades" ? " active" : ""}">TradeZella</a>
      <a href="${baseQ}&tab=mnq" class="tab${tab === "mnq" ? " active" : ""}">MNQ Calc</a>
      <a href="${baseQ}&tab=calendar" class="tab${tab === "calendar" ? " active" : ""}">Calendar</a>
      <a href="${baseQ}&tab=analytics" class="tab${tab === "analytics" ? " active" : ""}">Analytics</a>
      <a href="${baseQ}&tab=compare" class="tab${tab === "compare" ? " active" : ""}">Compare</a>
    </div>
  `;

  let mainSection = "";
  if (tab === "mnq") {
    const prefs = readMnqPrefsFromExtra(extra, sel.id);
    const rules = buildRulesFromPrefs(prefs, startBal, Number(sel.target_pl) || (startBal <= 30000 ? 1500 : 3000));
    mainSection = renderMnqCalculatorSection({
      title: sel.name,
      storeKey: sel.id,
      prefs,
      rules,
      trades: mine,
      postAction,
      logTarget: { scope: "backtest", id: sel.id },
    });
  } else if (tab === "calendar") {
    mainSection = renderTradingCalendarSection({
      rows: mine,
      currency,
      month,
      baseUrl: `${baseQ}&tab=calendar`,
    });
  } else if (tab === "analytics") {
    mainSection = renderTradingMetricsSection({
      rows: mine,
      startingBalance: startBal,
      currency,
    });
  } else if (tab === "compare") {
    mainSection = `
      <section class="card">
        <h2 class="mb8">Strategy Comparison</h2>
        <div class="tbl-wrap">
          <table class="simple">
            <thead><tr><th>Strategy</th><th>Trades</th><th>WR</th><th>Net P/L</th></tr></thead>
            <tbody>
              ${list
                .map((s) => {
                  const rows = allTrades.filter((t) => (t as unknown as { strategy_id?: string }).strategy_id === s.id);
                  const sm = summarize(rows, Number(s.starting_balance) || 50000);
                  return `<tr>
                    <td><a href="/goals/finance-trading/analytics?s=${encodeURIComponent(s.id)}"><strong>${esc(s.name)}</strong></a></td>
                    <td class="num">${sm.total}</td>
                    <td class="num">${sm.winRate !== null ? `${sm.winRate.toFixed(0)}%` : "—"}</td>
                    <td class="num ${sm.netPL >= 0 ? "good" : "bad"}">${sm.netPL >= 0 ? "+" : ""}${esc(money(sm.netPL, s.currency || "USD"))}</td>
                  </tr>`;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      </section>
    `;
  } else {
    const mediaIds = mine.flatMap((t) => tradeImageIds(t));
    const urls = await resolveClassicMediaUrls(sb, mediaIds);
    mainSection = renderTradeZellaSection({
      scope: "backtest",
      label: sel.name,
      currency,
      startingBalance: startBal,
      rows: mine,
      selectedId: tradeParam,
      urls,
      baseUrl: `${baseQ}&tab=trades`,
      postAction,
      resultFilter: resFilter,
      gradeFilter,
    });
  }

  return {
    title: `${sel.name} · Backtesting`,
    body: headerHtml + tabsHtml + mainSection,
  };
}

export async function postTradingAnalytics(ctx: ClassicContext, fd: FormData): Promise<Response> {
  const { sb, userId, request, searchParams } = ctx;
  const act = fStr(fd, "act");
  const stratId = searchParams.get("s") ?? "";
  const tab = searchParams.get("tab") ?? "trades";
  const baseDest = `/goals/finance-trading/analytics${stratId ? `?s=${encodeURIComponent(stratId)}&tab=${encodeURIComponent(tab)}` : ""}`;

  // Shared MNQ post actions
  const mnqRes = await handleMnqPost(ctx, fd, baseDest);
  if (mnqRes) return mnqRes;

  const go = (dest = baseDest, ok?: string, err?: string) => classicRedirect(request.url, dest, { ok, err });

  try {
    if (act === "strat_add") {
      const name = fStr(fd, "name");
      const preset = fStr(fd, "preset") === "25k" ? "25k" : "50k";
      const p = preset === "25k" ? EOD_25K : EOD_50K;
      if (name) {
        const { data, error } = await sb
          .from("strategies")
          .insert({
            name,
            market: fStr(fd, "market") || "MNQ",
            starting_balance: p.startBalance,
            target_pl: p.profitTarget,
            currency: "USD",
            status: "active",
          })
          .select("id")
          .single();
        if (error) throw new Error(error.message);
        if (data?.id) {
          await saveServerMnqPrefs(sb, String(data.id), mnqPrefsForPreset(preset, "eval"));
          return go(`/goals/finance-trading/analytics?s=${encodeURIComponent(String(data.id))}&tab=trades`, "Strategy created");
        }
      }
      return go();
    }
    if (act === "trade_add" && stratId) {
      const { data: ex } = await sb.from("backtest_trades").select("position").eq("strategy_id", stratId).order("position", { ascending: false }).limit(1);
      const { data, error } = await sb
        .from("backtest_trades")
        .insert({ strategy_id: stratId, trade_date: todayYMD(), position: Number(ex?.[0]?.position ?? -1) + 1 })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      return go(`/goals/finance-trading/analytics?s=${encodeURIComponent(stratId)}&tab=trades&trade=${encodeURIComponent(String(data?.id ?? ""))}`, "Trade added");
    }
    if (act === "trade_update") {
      const id = fStr(fd, "id");
      const td = fStr(fd, "trade_date");
      const { error } = await sb
        .from("backtest_trades")
        .update({
          trade_date: isYmd(td) ? td : todayYMD(),
          market: fStr(fd, "market"),
          session: fStr(fd, "session"),
          direction: fStr(fd, "direction"),
          lot_size: fNumOrNull(fd, "lot_size"),
          rr: fNumOrNull(fd, "rr"),
          result: fStr(fd, "result"),
          pl: fNum(fd, "pl", 0),
          emotion: fStr(fd, "emotion"),
        })
        .eq("id", id);
      if (error) throw new Error(error.message);
      return go(`/goals/finance-trading/analytics?s=${encodeURIComponent(stratId)}&tab=trades&trade=${encodeURIComponent(id)}`, "Trade updated");
    }
    if (act === "trade_grade") {
      const id = fStr(fd, "id");
      const grade = fStr(fd, "grade");
      const { data } = await sb.from("backtest_trades").select("extra").eq("id", id).maybeSingle();
      const ex = { ...((data?.extra as Record<string, unknown> | null) ?? {}) };
      if (grade) ex.clcGrade = grade;
      else delete ex.clcGrade;
      await sb.from("backtest_trades").update({ extra: ex }).eq("id", id);
      return go(`/goals/finance-trading/analytics?s=${encodeURIComponent(stratId)}&tab=trades&trade=${encodeURIComponent(id)}`);
    }
    if (act === "trade_notes") {
      const id = fStr(fd, "id");
      const raw = fRaw(fd, "explanation");
      await sb.from("backtest_trades").update({ explanation: simpleTextToRichHtml(raw) }).eq("id", id);
      return go(`/goals/finance-trading/analytics?s=${encodeURIComponent(stratId)}&tab=trades&trade=${encodeURIComponent(id)}`, "Notes saved");
    }
    if (act === "trade_photo_add") {
      const id = fStr(fd, "id");
      const file = fFile(fd, "photo");
      if (id && file) {
        const mediaId = await uploadClassicImage(sb, userId, file);
        const { data } = await sb.from("backtest_trades").select("screenshot_id,extra").eq("id", id).maybeSingle();
        const curIds = tradeImageIds({
          screenshot_id: (data?.screenshot_id as string | null) ?? null,
          extra: (data?.extra as Record<string, unknown> | null) ?? null,
        });
        const nextIds = [...curIds, mediaId];
        const ex = { ...((data?.extra as Record<string, unknown> | null) ?? {}), photos: nextIds };
        await sb.from("backtest_trades").update({ screenshot_id: nextIds[0] ?? null, extra: ex }).eq("id", id);
      }
      return go(`/goals/finance-trading/analytics?s=${encodeURIComponent(stratId)}&tab=trades&trade=${encodeURIComponent(id)}`, "Screenshot added");
    }
    if (act === "trade_photo_del") {
      const id = fStr(fd, "id");
      const mid = fStr(fd, "media_id");
      const { data } = await sb.from("backtest_trades").select("screenshot_id,extra").eq("id", id).maybeSingle();
      const curIds = tradeImageIds({
        screenshot_id: (data?.screenshot_id as string | null) ?? null,
        extra: (data?.extra as Record<string, unknown> | null) ?? null,
      }).filter((x) => x !== mid);
      const ex = { ...((data?.extra as Record<string, unknown> | null) ?? {}), photos: curIds };
      await sb.from("backtest_trades").update({ screenshot_id: curIds[0] ?? null, extra: ex }).eq("id", id);
      await deleteClassicMedia(sb, mid);
      return go(`/goals/finance-trading/analytics?s=${encodeURIComponent(stratId)}&tab=trades&trade=${encodeURIComponent(id)}`);
    }
    if (act === "trade_del") {
      await sb.from("backtest_trades").delete().eq("id", fStr(fd, "id"));
      return go(`/goals/finance-trading/analytics?s=${encodeURIComponent(stratId)}&tab=trades`, "Trade deleted");
    }
  } catch (e) {
    return go(baseDest, undefined, e instanceof Error ? e.message : "Could not save.");
  }
  return go();
}
