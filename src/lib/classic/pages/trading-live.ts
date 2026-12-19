import { todayYMD } from "@/lib/dates";
import { money } from "@/lib/trading/columns";
import {
  PHASE_LABELS,
  PROP_PRESETS,
  accountSnapshot,
  evaluateFundedStatus,
  evaluatePayoutSafety,
  fmtSignedUsd,
  fmtUsd,
  replayStrategyTrades,
  tradeImageIds,
} from "@/lib/trading/mnq";
import type { Account, AccountType } from "@/components/trading/live/useLiveData";
import { esc, escAttr, simpleTextToRichHtml } from "../html";
import { deleteClassicMedia, resolveClassicMediaUrls, uploadClassicImage } from "../media";
import { mnqPrefsForPreset, readMnqPrefsFromExtra, saveServerMnqPrefs } from "../settings";
import { classicRedirect } from "../shell";
import { fBool, fFile, fNum, fNumOrNull, fRaw, fStr, isYm, isYmd, type ClassicContext, type ClassicPageResult } from "../types";
import { buildRulesFromPrefs, handleMnqPost, renderMnqCalculatorSection } from "./trading-mnq";
import {
  renderTradeZellaSection,
  renderTradingCalendarSection,
  renderTradingMetricsSection,
  type ClassicTradeRow,
} from "./trading-tradezella";
import { renderAccountDocsTab } from "./trading-docs";

const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  prop_firm: "Prop Firm",
  demo: "Demo · Forward",
  personal_live: "Personal Live",
};

/* ---------- /goals/finance-trading/live ---------- */

export async function renderLiveHub(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { sb, extra } = ctx;
  const [setRes, accRes] = await Promise.all([
    sb.from("live_settings").select("activated,checklist").maybeSingle(),
    sb.from("prop_accounts").select("*").order("created_at", { ascending: false }),
  ]);

  const activated = Boolean(setRes.data?.activated);
  const accounts = (accRes.data ?? []) as Account[];
  const active = accounts.filter((a) => a.status !== "archived");

  const body = `
    <div class="between mb8">
      <a href="/goals/finance-trading" class="btn btn-sm">&larr; Trading</a>
      <a href="/goals/finance-trading/live/tools" class="btn btn-sm">Tools</a>
    </div>

    <section class="card">
      <div class="card-head">
        <h1>Live Trading</h1>
        <form method="post" action="/classic/goals/finance-trading/live">
          <input type="hidden" name="act" value="toggle_live">
          <input type="hidden" name="on" value="${activated ? "0" : "1"}">
          <button type="submit" class="btn btn-xs ${activated ? "btn-sage" : ""}">${activated ? "Active" : "Locked · Enable"}</button>
        </form>
      </div>

      <details class="mb8">
        <summary>+ Add Prop / Demo Account ($50K / $25K EOD)</summary>
        <form method="post" action="/classic/goals/finance-trading/live" class="mt8">
          <input type="hidden" name="act" value="acc_add">
          <div class="g2">
            <div class="field">
              <label class="lbl">Account Size Preset</label>
              <select name="preset" class="inp">
                <option value="50k">$50K EOD (Default)</option>
                <option value="25k">$25K EOD</option>
              </select>
            </div>
            <div class="field">
              <label class="lbl">Phase</label>
              <select name="phase" class="inp">
                <option value="eval">Evaluation</option>
                <option value="funded">Funded</option>
              </select>
            </div>
          </div>
          <div class="g2">
            <div class="field"><label class="lbl">Firm Name</label><input name="firm_name" required placeholder="Topstep / Tradeify…" class="inp"></div>
            <div class="field"><label class="lbl">Label</label><input name="account_label" placeholder="Eval #1" class="inp"></div>
          </div>
          <div class="field">
            <label class="lbl">Type</label>
            <select name="account_type" class="inp">
              <option value="prop_firm">Prop Firm</option>
              <option value="demo">Demo · Forward</option>
              <option value="personal_live">Personal Live</option>
            </select>
          </div>
          <button type="submit" class="btn btn-primary btn-sm">Create Account</button>
        </form>
      </details>
    </section>

    <section class="card">
      <div class="card-head"><h2>Accounts</h2><span class="tag">${active.length}</span></div>
      ${
        active.length
          ? active
              .map((a) => {
                const prefs = readMnqPrefsFromExtra(extra, `live:${a.id}`);
                const phase = prefs.rules.phase;
                const typeLbl = ACCOUNT_TYPE_LABEL[(a.account_type ?? "prop_firm") as AccountType] ?? "Prop Firm";
                return `<a href="/goals/finance-trading/live/accounts/${encodeURIComponent(a.id)}" class="scrap" style="display:block;color:inherit">
                  <div class="between mb8">
                    <div>
                      <span class="tag">${esc(typeLbl)}</span>
                      <span class="tag ${phase === "funded" ? "tag-good" : "tag-rose"}">${esc(PHASE_LABELS[phase])}</span>
                    </div>
                    <span class="tag">${esc(a.status)}</span>
                  </div>
                  <h3>${esc(a.firm_name)}${a.account_label ? ` · ${esc(a.account_label)}` : ""}</h3>
                  <div class="small muted mt4">
                    ${esc(money(Number(a.starting_balance), a.currency || "USD"))}
                    ${a.profit_target ? ` · Target ${esc(money(Number(a.profit_target), a.currency || "USD"))}` : ""}
                    ${a.max_overall_loss ? ` · Max DD ${esc(money(Number(a.max_overall_loss), a.currency || "USD"))}` : ""}
                  </div>
                </a>`;
              })
              .join("")
          : `<p class="muted small">No prop firm accounts yet.</p>`
      }
    </section>
  `;
  return { title: "Live Trading", body };
}

export async function postLiveHub(ctx: ClassicContext, fd: FormData): Promise<Response> {
  const { sb, request } = ctx;
  const act = fStr(fd, "act");
  const go = (dest = "/goals/finance-trading/live", ok?: string, err?: string) => classicRedirect(request.url, dest, { ok, err });

  try {
    if (act === "toggle_live") {
      const on = fBool(fd, "on");
      await sb.from("live_settings").upsert({ activated: on, activated_at: on ? new Date().toISOString() : null }, { onConflict: "user_id" });
      return go();
    }
    if (act === "acc_add") {
      const firm = fStr(fd, "firm_name");
      const preset = fStr(fd, "preset") === "25k" ? "25k" : "50k";
      const phase = fStr(fd, "phase") === "funded" ? "funded" : "eval";
      const presetObj = preset === "25k" ? PROP_PRESETS[1] : PROP_PRESETS[0];
      const p = presetObj.rules;
      const dll = phase === "funded" ? presetObj.fundedDailyLossLimit : presetObj.evalDailyLossLimit;
      if (firm) {
        const { data, error } = await sb
          .from("prop_accounts")
          .insert({
            firm_name: firm,
            account_label: fStr(fd, "account_label"),
            account_type: fStr(fd, "account_type") || "prop_firm",
            currency: "USD",
            account_size: p.startBalance,
            starting_balance: p.startBalance,
            max_daily_loss: dll,
            max_overall_loss: p.maxLoss,
            drawdown_type: "trailing",
            daily_loss_basis: "account_size",
            include_floating: false,
            include_fees: true,
            profit_target: p.profitTarget,
            max_trades_per_day: p.maxTradesPerDay,
            status: "active",
          })
          .select("id")
          .single();
        if (error) throw new Error(error.message);
        if (data?.id) {
          await saveServerMnqPrefs(sb, `live:${data.id}`, mnqPrefsForPreset(preset, phase));
          return go(`/goals/finance-trading/live/accounts/${encodeURIComponent(String(data.id))}`, "Account created");
        }
      }
      return go();
    }
  } catch (e) {
    return go("/goals/finance-trading/live", undefined, e instanceof Error ? e.message : "Could not save.");
  }
  return go();
}

/* ---------- /goals/finance-trading/live/accounts/[accountId] ---------- */

export async function renderLiveAccount(ctx: ClassicContext, accountId: string): Promise<ClassicPageResult> {
  const { sb, extra, searchParams } = ctx;
  const today = todayYMD();
  const tab = searchParams.get("tab") ?? "trades";
  const tradeParam = searchParams.get("trade") ?? null;
  const resFilter = searchParams.get("res") ?? "";
  const gradeFilter = searchParams.get("grade") ?? "";
  const mParam = searchParams.get("m") ?? "";
  const month = isYm(mParam) ? mParam : today.slice(0, 7);

  const [accRes, tradesRes] = await Promise.all([
    sb.from("prop_accounts").select("*").eq("id", accountId).maybeSingle(),
    sb.from("live_trades").select("*").eq("account_id", accountId).order("trade_date").order("position"),
  ]);

  if (!accRes.data) {
    return {
      title: "Account not found",
      body: `<div class="card"><p class="muted">Account not found.</p><a href="/goals/finance-trading/live" class="btn mt8">&larr; Live Trading</a></div>`,
    };
  }

  const acc = accRes.data as Account;
  const rows = (tradesRes.data ?? []) as ClassicTradeRow[];
  const storeKey = `live:${acc.id}`;
  const prefs = readMnqPrefsFromExtra(extra, storeKey);
  const startBal = Number(acc.starting_balance) || 50000;
  const rules = buildRulesFromPrefs(prefs, startBal, Number(acc.profit_target) || (startBal <= 30000 ? 1500 : 3000));
  const currency = acc.currency || "USD";

  const baseUrl = `/goals/finance-trading/live/accounts/${encodeURIComponent(acc.id)}`;
  const postAction = `/classic/goals/finance-trading/live/accounts/${encodeURIComponent(acc.id)}?tab=${encodeURIComponent(tab)}`;
  const accTitle = `${acc.firm_name}${acc.account_label ? ` · ${acc.account_label}` : ""}`;

  const headerHtml = `
    <div class="mb8"><a href="/goals/finance-trading/live" class="btn btn-xs">&larr; Live Trading</a></div>
    <section class="card">
      <div class="row mb4">
        <span class="tag">${esc(ACCOUNT_TYPE_LABEL[(acc.account_type ?? "prop_firm") as AccountType] ?? "Prop Firm")}</span>
        <span class="tag ${rules.phase === "funded" ? "tag-good" : "tag-rose"}">${esc(PHASE_LABELS[rules.phase])}</span>
        <span class="tag">${esc(money(startBal, currency))}</span>
      </div>
      <h1>${esc(accTitle)}</h1>
    </section>

    <div class="tabs">
      <a href="${baseUrl}?tab=trades" class="tab${tab === "trades" ? " active" : ""}">TradeZella</a>
      <a href="${baseUrl}?tab=mnq" class="tab${tab === "mnq" ? " active" : ""}">MNQ Calc</a>
      <a href="${baseUrl}?tab=stats" class="tab${tab === "stats" ? " active" : ""}">Stats &amp; Risk</a>
      <a href="${baseUrl}?tab=calendar" class="tab${tab === "calendar" ? " active" : ""}">Calendar</a>
      <a href="${baseUrl}?tab=docs" class="tab${tab === "docs" ? " active" : ""}">Docs Logger</a>
    </div>
  `;

  let bodySection = "";
  if (tab === "mnq") {
    bodySection = renderMnqCalculatorSection({
      title: accTitle,
      storeKey,
      prefs,
      rules,
      trades: rows,
      postAction,
      logTarget: { scope: "live", id: acc.id },
    });
  } else if (tab === "calendar") {
    bodySection = renderTradingCalendarSection({
      rows,
      currency,
      month,
      baseUrl: `${baseUrl}?tab=calendar`,
    });
  } else if (tab === "stats") {
    const replay = replayStrategyTrades(rows, rules, Date.now());
    const snap = accountSnapshot(replay.balance, replay.high, replay.best, rules);
    const fundedStatus = evaluateFundedStatus(replay.trades, replay.balance, rules);
    const payoutDraft = Number(prefs.payoutDraft) || (startBal <= 30000 ? 500 : 1000);
    const payoutSafety = evaluatePayoutSafety(replay.balance, payoutDraft, rules);

    bodySection =
      renderTradingMetricsSection({ rows, startingBalance: startBal, currency }) +
      `<section class="card">
        <div class="card-head">
          <h2>Account Risk &amp; Phase</h2>
          <span class="tag ${rules.phase === "funded" ? "tag-good" : "tag-rose"}">${esc(PHASE_LABELS[rules.phase])}</span>
        </div>
        <div class="g2 mb8">
          <div class="stat"><div class="stat-v">${esc(fmtUsd(replay.balance))}</div><div class="stat-k">Current Balance</div></div>
          <div class="stat"><div class="stat-v ${snap.buffer < rules.maxLoss * 0.35 ? "bad" : "good"}">${esc(fmtUsd(snap.buffer))}</div><div class="stat-k">Remaining Buffer</div></div>
          <div class="stat"><div class="stat-v">${esc(fmtUsd(snap.floor))}</div><div class="stat-k">Drawdown Floor</div></div>
          <div class="stat"><div class="stat-v">${esc(fmtSignedUsd(snap.profit))}</div><div class="stat-k">Target ${esc(fmtUsd(rules.profitTarget))}</div></div>
        </div>
        ${
          rules.phase === "eval"
            ? `<form method="post" action="${escAttr(postAction)}" data-confirm="Graduate this account to Funded mode? This updates risk & daily limits to Funded defaults.">
                <input type="hidden" name="act" value="graduate_funded">
                <button type="submit" class="btn btn-sage btn-block">Graduate to Funded Mode</button>
              </form>`
            : `<div class="scrap">
                <div class="between mb8">
                  <strong>Funded Payout Safety Check</strong>
                  <span class="tag ${payoutSafety.safe ? "tag-good" : "tag-bad"}">${payoutSafety.safe ? "Safe" : "Unsafe"}</span>
                </div>
                <div class="small">Qualifying winning days (&ge; $${rules.qualifyingDayMin}): <strong>${fundedStatus.qualifyingDays}/${rules.qualifyingDaysTarget}</strong></div>
                <div class="small mt4">Buffer target: <strong>${esc(fmtUsd(fundedStatus.bufferAboveStart))} / ${esc(fmtUsd(rules.fundedBufferTarget))}</strong></div>
                <div class="small mt4 ${payoutSafety.safe ? "good" : "bad"}">Post-$${payoutDraft} payout buffer: <strong>${esc(fmtUsd(payoutSafety.postPayoutBuffer))}</strong> (min $${rules.minPostPayoutBuffer})</div>
              </div>`
        }
      </section>`;
  } else if (tab === "docs") {
    bodySection = await renderAccountDocsTab(ctx, acc.id, accTitle);
  } else {
    const mediaIds = rows.flatMap((t) => tradeImageIds(t));
    const urls = await resolveClassicMediaUrls(sb, mediaIds);
    bodySection = renderTradeZellaSection({
      scope: "live",
      label: accTitle,
      currency,
      startingBalance: startBal,
      rows,
      selectedId: tradeParam,
      urls,
      baseUrl: `${baseUrl}?tab=trades`,
      postAction,
      resultFilter: resFilter,
      gradeFilter,
      liveDocUrl: (t) => {
        const pid = typeof t.extra?.doc_page_id === "string" ? t.extra.doc_page_id : "";
        return `${baseUrl}?tab=docs${pid ? `&page=${encodeURIComponent(pid)}` : ""}`;
      },
    });
  }

  return { title: accTitle, body: headerHtml + bodySection };
}

export async function postLiveAccount(ctx: ClassicContext, accountId: string, fd: FormData): Promise<Response> {
  const { sb, userId, extra, request, searchParams } = ctx;
  const act = fStr(fd, "act");
  const tab = searchParams.get("tab") ?? "trades";
  const baseUrl = `/goals/finance-trading/live/accounts/${encodeURIComponent(accountId)}`;
  const defaultDest = `${baseUrl}?tab=${encodeURIComponent(tab)}`;

  const mnqRes = await handleMnqPost(ctx, fd, defaultDest);
  if (mnqRes) return mnqRes;

  const go = (dest = defaultDest, ok?: string, err?: string) => classicRedirect(request.url, dest, { ok, err });

  try {
    if (act === "graduate_funded") {
      const storeKey = `live:${accountId}`;
      const prev = readMnqPrefsFromExtra(extra, storeKey);
      const startBal = prev.rules.startBalance ?? 50000;
      const presetObj = startBal <= 30000 ? PROP_PRESETS[1] : PROP_PRESETS[0];
      await saveServerMnqPrefs(sb, storeKey, {
        ...prev,
        rules: {
          ...prev.rules,
          phase: "funded",
          dailyLossLimit: presetObj.fundedDailyLossLimit,
        },
      });
      await sb.from("prop_accounts").update({ max_daily_loss: presetObj.fundedDailyLossLimit }).eq("id", accountId);
      return go(`${baseUrl}?tab=stats`, "Graduated to Funded phase!");
    }
    if (act === "trade_add") {
      const { data: ex } = await sb.from("live_trades").select("position").eq("account_id", accountId).order("position", { ascending: false }).limit(1);
      const { data, error } = await sb
        .from("live_trades")
        .insert({ account_id: accountId, trade_date: todayYMD(), position: Number(ex?.[0]?.position ?? -1) + 1 })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      return go(`${baseUrl}?tab=trades&trade=${encodeURIComponent(String(data?.id ?? ""))}`, "Trade added");
    }
    if (act === "trade_update") {
      const id = fStr(fd, "id");
      const td = fStr(fd, "trade_date");
      await sb
        .from("live_trades")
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
      return go(`${baseUrl}?tab=trades&trade=${encodeURIComponent(id)}`, "Trade updated");
    }
    if (act === "trade_grade") {
      const id = fStr(fd, "id");
      const grade = fStr(fd, "grade");
      const { data } = await sb.from("live_trades").select("extra").eq("id", id).maybeSingle();
      const ex = { ...((data?.extra as Record<string, unknown> | null) ?? {}) };
      if (grade) ex.clcGrade = grade;
      else delete ex.clcGrade;
      await sb.from("live_trades").update({ extra: ex }).eq("id", id);
      return go(`${baseUrl}?tab=trades&trade=${encodeURIComponent(id)}`);
    }
    if (act === "trade_notes") {
      const id = fStr(fd, "id");
      await sb.from("live_trades").update({ explanation: simpleTextToRichHtml(fRaw(fd, "explanation")) }).eq("id", id);
      return go(`${baseUrl}?tab=trades&trade=${encodeURIComponent(id)}`, "Notes saved");
    }
    if (act === "trade_photo_add") {
      const id = fStr(fd, "id");
      const file = fFile(fd, "photo");
      if (id && file) {
        const mediaId = await uploadClassicImage(sb, userId, file);
        const { data } = await sb.from("live_trades").select("screenshot_id,extra").eq("id", id).maybeSingle();
        const curIds = tradeImageIds({
          screenshot_id: (data?.screenshot_id as string | null) ?? null,
          extra: (data?.extra as Record<string, unknown> | null) ?? null,
        });
        const nextIds = [...curIds, mediaId];
        const ex = { ...((data?.extra as Record<string, unknown> | null) ?? {}), photos: nextIds };
        await sb.from("live_trades").update({ screenshot_id: nextIds[0] ?? null, extra: ex }).eq("id", id);
      }
      return go(`${baseUrl}?tab=trades&trade=${encodeURIComponent(id)}`, "Screenshot added");
    }
    if (act === "trade_photo_del") {
      const id = fStr(fd, "id");
      const mid = fStr(fd, "media_id");
      const { data } = await sb.from("live_trades").select("screenshot_id,extra").eq("id", id).maybeSingle();
      const curIds = tradeImageIds({
        screenshot_id: (data?.screenshot_id as string | null) ?? null,
        extra: (data?.extra as Record<string, unknown> | null) ?? null,
      }).filter((x) => x !== mid);
      const ex = { ...((data?.extra as Record<string, unknown> | null) ?? {}), photos: curIds };
      await sb.from("live_trades").update({ screenshot_id: curIds[0] ?? null, extra: ex }).eq("id", id);
      await deleteClassicMedia(sb, mid);
      return go(`${baseUrl}?tab=trades&trade=${encodeURIComponent(id)}`);
    }
    if (act === "trade_del") {
      await sb.from("live_trades").delete().eq("id", fStr(fd, "id"));
      return go(`${baseUrl}?tab=trades`, "Trade deleted");
    }
    if (act === "acc_daily_page_add") {
      const accTitle = fStr(fd, "acc_title") || "Account";
      const title = fStr(fd, "title") || `${todayYMD()} Analysis`;
      const text = fRaw(fd, "text");
      const { data: exDoc } = await sb
        .from("trading_documents")
        .select("id")
        .eq("kind", "live_log")
        .eq("account_id", accountId)
        .eq("archived", false)
        .order("created_at")
        .limit(1);
      let docId = exDoc?.[0]?.id ? String(exDoc[0].id) : "";
      if (!docId) {
        const { data: created, error } = await sb
          .from("trading_documents")
          .insert({
            kind: "live_log",
            account_id: accountId,
            title: `${accTitle} — Daily Trade Log`.slice(0, 200),
            description: "",
          })
          .select("id")
          .single();
        if (error || !created) throw new Error(error?.message ?? "Could not create daily log doc.");
        docId = String(created.id);
      }
      const { data: exP } = await sb
        .from("trading_document_pages")
        .select("position")
        .eq("document_id", docId)
        .order("position", { ascending: false })
        .limit(1);
      const blocks = text.trim()
        ? [
            { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: title }] },
            ...text
              .trim()
              .split(/\n+/)
              .map((line) => ({ type: "paragraph", content: [{ type: "text", text: line }] })),
          ]
        : [{ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: title }] }];
      const { data: page, error: pErr } = await sb
        .from("trading_document_pages")
        .insert({
          document_id: docId,
          position: Number(exP?.[0]?.position ?? -1) + 1,
          title,
          page_date: todayYMD(),
          content: { type: "doc", content: blocks },
        })
        .select("id")
        .single();
      if (pErr) throw new Error(pErr.message);
      return go(`${baseUrl}?tab=docs&page=${encodeURIComponent(String(page?.id ?? ""))}`, "Daily page added");
    }
    if (act === "acc_general_doc_add") {
      const title = fStr(fd, "title");
      if (title) {
        const { data: created, error } = await sb
          .from("trading_documents")
          .insert({ kind: "live_note", account_id: accountId, title, description: "" })
          .select("id")
          .single();
        if (error || !created) throw new Error(error?.message ?? "Could not create journal doc.");
        await sb.from("trading_document_pages").insert({
          document_id: created.id,
          position: 0,
          title: "Page 1",
          page_date: todayYMD(),
          content: { type: "doc", content: [{ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: title }] }] },
        });
        return go(`/goals/finance-trading/backtesting/${encodeURIComponent(String(created.id))}`, "Journal doc created");
      }
      return go(`${baseUrl}?tab=docs`);
    }
  } catch (e) {
    return go(defaultDest, undefined, e instanceof Error ? e.message : "Could not save.");
  }
  return go();
}

/* ---------- /goals/finance-trading/live/tools ---------- */

export async function renderLiveTools(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { sb } = ctx;
  const { data } = await sb.from("live_settings").select("checklist").maybeSingle();
  const checklist = Array.isArray(data?.checklist) ? (data.checklist as string[]) : [];

  const body = `
    <div class="between mb8">
      <a href="/goals/finance-trading/live" class="btn btn-sm">&larr; Live Trading</a>
      <a href="/goals/finance-trading/mnq" class="btn btn-primary btn-sm">Open MNQ Calc</a>
    </div>
    <section class="card">
      <h1 class="mb8">Pre-Trade Checklist</h1>
      <ul class="list mb8">
        ${checklist.length ? checklist.map((item, idx) => `<li class="item">
          <span class="item-grow">${esc(item)}</span>
          <form method="post" action="/classic/goals/finance-trading/live/tools">
            <input type="hidden" name="act" value="chk_del">
            <input type="hidden" name="idx" value="${idx}">
            <button type="submit" class="btn btn-ghost btn-xs">&times;</button>
          </form>
        </li>`).join("") : `<li class="item muted small">No checklist rules yet.</li>`}
      </ul>
      <form method="post" action="/classic/goals/finance-trading/live/tools" class="row">
        <input type="hidden" name="act" value="chk_add">
        <input name="item" required placeholder="Add pre-trade rule…" class="inp" style="flex:1;min-width:140px">
        <button type="submit" class="btn btn-primary btn-sm">Add</button>
      </form>
    </section>
  `;
  return { title: "Live Tools", body };
}

export async function postLiveTools(ctx: ClassicContext, fd: FormData): Promise<Response> {
  const { sb, request } = ctx;
  const act = fStr(fd, "act");
  const { data } = await sb.from("live_settings").select("checklist").maybeSingle();
  const list = Array.isArray(data?.checklist) ? [...(data.checklist as string[])] : [];
  if (act === "chk_add") {
    const item = fStr(fd, "item");
    if (item) list.push(item);
  } else if (act === "chk_del") {
    const idx = Math.round(fNum(fd, "idx", -1));
    if (idx >= 0 && idx < list.length) list.splice(idx, 1);
  }
  await sb.from("live_settings").upsert({ checklist: list }, { onConflict: "user_id" });
  return classicRedirect(request.url, "/goals/finance-trading/live/tools");
}
