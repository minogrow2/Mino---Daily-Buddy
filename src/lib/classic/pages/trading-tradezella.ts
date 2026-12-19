import { daysInMonth, fmtDay, fmtMonth, shiftMonth, todayYMD, weekday } from "@/lib/dates";
import { RESULTS, money, numText, pctText } from "@/lib/trading/columns";
import { dailyStats, equitySeries, summarize, type TradeRow } from "@/lib/trading/metrics";
import { tradeImageIds } from "@/lib/trading/mnq";
import { esc, escAttr, sanitizeRichHtml, stripHtml, svgLineChart } from "../html";

export type ClassicTradeRow = TradeRow & {
  id: string;
  trade_date: string;
  position: number;
  created_at: string;
  screenshot_id: string | null;
  market: string;
  session: string;
  direction: string;
  lot_size: number | null;
  rr: number | null;
  result: string;
  pl: number;
  fee?: number;
  emotion: string;
  explanation: string;
  extra: Record<string, unknown>;
};

export const SETUP_GRADES = ["A+", "B", "Mid", "Force", "F"] as const;
const SESSIONS = ["Asian", "London", "New York", "Sydney", "Custom"];
const DIRECTIONS = ["Buy", "Sell"];
const EMOTIONS = ["Confident", "Neutral", "Hesitant", "Fearful", "Greedy", "Frustrated", "FOMO", "Disciplined", "Other"];

export function normalizeGrade(raw: unknown): (typeof SETUP_GRADES)[number] | null {
  if (raw === "Forced") return "Force";
  if (typeof raw === "string" && (SETUP_GRADES as readonly string[]).includes(raw)) {
    return raw as (typeof SETUP_GRADES)[number];
  }
  return null;
}

function gradeBtnClass(g: string, active: boolean): string {
  if (!active) return "grade-btn";
  if (g === "A+") return "grade-btn on-aplus";
  if (g === "B") return "grade-btn on-b";
  if (g === "Mid") return "grade-btn on-mid";
  if (g === "Force") return "grade-btn on-force";
  return "grade-btn on-f";
}

/**
 * Renders the TradeZella view (BIG photo stage + Prev/Next + Net P&L + aligned trade info +
 * A+/B/Mid/Force/F grade toggle below Emotion + rich notes) for both Backtesting and Live Trading.
 */
export function renderTradeZellaSection(params: {
  scope: "backtest" | "live";
  label: string;
  currency: string;
  startingBalance: number;
  rows: ClassicTradeRow[];
  selectedId: string | null;
  urls: Record<string, string>;
  baseUrl: string;
  postAction: string;
  resultFilter: string;
  gradeFilter: string;
  liveDocUrl?: (trade: ClassicTradeRow) => string;
}): string {
  const { scope, label, currency, startingBalance, rows, selectedId, urls, baseUrl, postAction, resultFilter, gradeFilter, liveDocUrl } = params;
  const sep = baseUrl.includes("?") ? "&" : "?";

  const pctMap = new Map<string, number | null>(
    equitySeries(rows, startingBalance).map((p) => [p.trade_id, p.pctChange]),
  );

  const filtered = rows
    .filter((r) => !resultFilter || r.result === resultFilter)
    .filter((r) => !gradeFilter || normalizeGrade(r.extra?.clcGrade) === gradeFilter)
    .slice()
    .reverse(); // newest first for mobile picking

  const sel = (selectedId ? filtered.find((r) => r.id === selectedId) : null) ?? filtered[0] ?? null;

  const filterBar = `
    <section class="card">
      <div class="between mb8">
        <strong>Trades (${filtered.length})</strong>
        <form method="post" action="${escAttr(postAction)}">
          <input type="hidden" name="act" value="trade_add">
          <button type="submit" class="btn btn-primary btn-xs">+ Add Trade</button>
        </form>
      </div>
      <div class="tabs" style="margin-bottom:6px">
        <a href="${escAttr(baseUrl)}" class="tab${!resultFilter && !gradeFilter ? " active" : ""}">All</a>
        ${RESULTS.map((r) => `<a href="${escAttr(`${baseUrl}${sep}res=${encodeURIComponent(r)}`)}" class="tab${resultFilter === r ? " active" : ""}">${esc(r)}</a>`).join("")}
        ${SETUP_GRADES.map((g) => `<a href="${escAttr(`${baseUrl}${sep}grade=${encodeURIComponent(g)}`)}" class="tab${gradeFilter === g ? " active" : ""}">${esc(g)}</a>`).join("")}
      </div>
      ${
        filtered.length
          ? `<div class="tabs" style="margin-bottom:0">
              ${filtered
                .slice(0, 40)
                .map((r) => {
                  const active = sel?.id === r.id;
                  const plTxt = `${r.pl >= 0 ? "+" : ""}${money(r.pl, currency)}`;
                  return `<a href="${escAttr(`${baseUrl}${sep}trade=${encodeURIComponent(r.id)}`)}" class="tab${active ? " active" : ""}">${esc(fmtDay(r.trade_date, { month: "short", day: "numeric" }))} · ${esc(r.market || "Trade")} (${esc(plTxt)})</a>`;
                })
                .join("")}
            </div>`
          : `<p class="muted small">No trades logged yet.</p>`
      }
    </section>
  `;

  if (!sel) return filterBar;

  const imgIds = tradeImageIds(sel);
  const imgUrls = imgIds.map((id) => urls[id]).filter(Boolean);
  const curGrade = normalizeGrade(sel.extra?.clcGrade);
  const entryTimePH = typeof sel.extra?.entryTimePH === "string" ? sel.extra.entryTimePH : "";
  const pctVal = pctMap.get(sel.id) ?? null;

  const photoStageHtml = imgUrls.length
    ? `<div class="tz-stage" data-photo-stage data-photos="${escAttr(JSON.stringify(imgUrls))}">
        <a href="${escAttr(imgUrls[0])}" target="_blank" data-photo-open>
          <img src="${escAttr(imgUrls[0])}" alt="Trade screenshot">
        </a>
        <div class="tz-photo-nav">
          ${imgUrls.length > 1 ? `<button type="button" class="btn btn-xs" data-photo-prev>&larr; Prev</button>` : `<span></span>`}
          <span data-photo-count>1 / ${imgUrls.length}</span>
          ${imgUrls.length > 1 ? `<button type="button" class="btn btn-xs" data-photo-next>Next &rarr;</button>` : `<a href="${escAttr(imgUrls[0])}" target="_blank" class="btn btn-xs">Full</a>`}
        </div>
      </div>`
    : `<div class="card soft mb8" style="text-align:center;padding:24px 12px">
        <p class="small muted">No trade screenshot attached yet.</p>
      </div>`;

  const tradeCard = `
    <section class="card">
      ${photoStageHtml}

      <!-- Net P&L header (no 5-star rating) -->
      <div class="between mb8">
        <div>
          <span class="tag">${esc(label)}</span>
          ${entryTimePH ? ` <span class="tag tag-butter">${esc(entryTimePH)}</span>` : ""}
          <div style="font-size:24px;font-weight:800;margin-top:4px" class="num ${sel.pl > 0 ? "good" : sel.pl < 0 ? "bad" : ""}">
            ${sel.pl > 0 ? "+" : ""}${esc(money(sel.pl, currency))}
          </div>
          <div class="xs muted">${esc(fmtDay(sel.trade_date))}${pctVal !== null ? ` · ${esc(pctText(pctVal))}` : ""}</div>
        </div>
        <form method="post" action="${escAttr(postAction)}" data-confirm="Delete this trade?">
          <input type="hidden" name="act" value="trade_del">
          <input type="hidden" name="id" value="${escAttr(sel.id)}">
          <button type="submit" class="btn btn-xs btn-danger">Delete</button>
        </form>
      </div>

      <!-- Editable Side Info (all aligned) -->
      <form method="post" action="${escAttr(postAction)}" class="mt8">
        <input type="hidden" name="act" value="trade_update">
        <input type="hidden" name="id" value="${escAttr(sel.id)}">
        <div class="tz-info-row">
          <span class="tz-info-k">Date</span>
          <input name="trade_date" type="date" value="${escAttr(sel.trade_date)}" class="inp" style="flex:1;padding:5px 8px">
        </div>
        <div class="tz-info-row">
          <span class="tz-info-k">Market</span>
          <input name="market" type="text" value="${escAttr(sel.market)}" placeholder="MNQ" class="inp" style="flex:1;padding:5px 8px">
        </div>
        <div class="tz-info-row">
          <span class="tz-info-k">Session</span>
          <select name="session" class="inp" style="flex:1;padding:5px 8px">
            <option value="">—</option>
            ${SESSIONS.map((s) => `<option value="${s}"${sel.session === s ? " selected" : ""}>${s}</option>`).join("")}
          </select>
        </div>
        <div class="tz-info-row">
          <span class="tz-info-k">Direction</span>
          <select name="direction" class="inp" style="flex:1;padding:5px 8px">
            <option value="">—</option>
            ${DIRECTIONS.map((d) => `<option value="${d}"${sel.direction === d ? " selected" : ""}>${d}</option>`).join("")}
          </select>
        </div>
        <div class="tz-info-row">
          <span class="tz-info-k">${scope === "live" ? "Quantity" : "Lot Size"}</span>
          <input name="lot_size" type="number" step="0.01" value="${sel.lot_size ?? ""}" class="inp" style="flex:1;padding:5px 8px">
        </div>
        <div class="tz-info-row">
          <span class="tz-info-k">R:R</span>
          <input name="rr" type="number" step="0.1" value="${sel.rr ?? ""}" class="inp" style="flex:1;padding:5px 8px">
        </div>
        <div class="tz-info-row">
          <span class="tz-info-k">Result</span>
          <select name="result" class="inp" style="flex:1;padding:5px 8px">
            <option value="">—</option>
            ${RESULTS.map((r) => `<option value="${r}"${sel.result === r ? " selected" : ""}>${r}</option>`).join("")}
          </select>
        </div>
        <div class="tz-info-row">
          <span class="tz-info-k">P/L (${esc(currency)})</span>
          <input name="pl" type="number" step="0.01" value="${sel.pl}" class="inp" style="flex:1;padding:5px 8px">
        </div>
        <div class="tz-info-row">
          <span class="tz-info-k">Emotion</span>
          <select name="emotion" class="inp" style="flex:1;padding:5px 8px">
            <option value="">—</option>
            ${EMOTIONS.map((e) => `<option value="${e}"${sel.emotion === e ? " selected" : ""}>${e}</option>`).join("")}
          </select>
        </div>
        <button type="submit" class="btn btn-primary btn-block mt8">Save Trade Details</button>
      </form>

      <!-- Grade 5-option toggle right BELOW Emotion -->
      <div class="mt12" style="padding-top:10px;border-top:1px solid var(--line)">
        <div class="between">
          <span class="lbl" style="margin:0">Grade</span>
          <span class="xs muted">${curGrade ? `Selected: ${curGrade} (tap again to clear)` : "Tap to grade"}</span>
        </div>
        <div class="grade-bar">
          ${SETUP_GRADES.map((g) => {
            const on = curGrade === g;
            return `<form method="post" action="${escAttr(postAction)}">
              <input type="hidden" name="act" value="trade_grade">
              <input type="hidden" name="id" value="${escAttr(sel.id)}">
              <input type="hidden" name="grade" value="${on ? "" : g}">
              <button type="submit" class="${gradeBtnClass(g, on)}">${esc(g)}</button>
            </form>`;
          }).join("")}
        </div>
      </div>

      <!-- Photo Upload / Manage -->
      <details class="mt12">
        <summary>+ Add or manage screenshots (${imgUrls.length})</summary>
        <form method="post" action="${escAttr(postAction)}" enctype="multipart/form-data" class="mt8">
          <input type="hidden" name="act" value="trade_photo_add">
          <input type="hidden" name="id" value="${escAttr(sel.id)}">
          <input type="file" name="photo" accept="image/*" required class="inp">
          <button type="submit" class="btn btn-sage btn-sm mt8">Upload Screenshot</button>
        </form>
        ${
          imgIds.length
            ? `<div class="photo-grid mt8">${imgIds
                .map((mid) => {
                  const u = urls[mid];
                  if (!u) return "";
                  return `<div class="photo-card">
                    <a href="${escAttr(u)}" target="_blank"><img src="${escAttr(u)}" alt="Screenshot"></a>
                    <form method="post" action="${escAttr(postAction)}" class="mt4">
                      <input type="hidden" name="act" value="trade_photo_del">
                      <input type="hidden" name="id" value="${escAttr(sel.id)}">
                      <input type="hidden" name="media_id" value="${escAttr(mid)}">
                      <button type="submit" class="btn btn-xs btn-danger">Remove</button>
                    </form>
                  </div>`;
                })
                .join("")}</div>`
            : ""
        }
      </details>

      <!-- Rich Notes / Docs Link -->
      <div class="mt12" style="padding-top:10px;border-top:1px solid var(--line)">
        <div class="between mb8">
          <h3>Notes &amp; Breakdown</h3>
          ${liveDocUrl ? `<a href="${escAttr(liveDocUrl(sel))}" class="btn btn-xs btn-soft">View Docs Page &rarr;</a>` : ""}
        </div>
        ${sel.explanation ? `<div class="rt-body mb8">${sanitizeRichHtml(sel.explanation.includes("<") ? sel.explanation : `<p>${esc(sel.explanation).replace(/\n/g, "<br>")}</p>`)}</div>` : `<p class="muted small mb8">No notes yet.</p>`}
        <details>
          <summary>Edit notes</summary>
          <form method="post" action="${escAttr(postAction)}" class="mt8">
            <input type="hidden" name="act" value="trade_notes">
            <input type="hidden" name="id" value="${escAttr(sel.id)}">
            <textarea name="explanation" class="inp" style="min-height:110px">${esc(stripHtml(sel.explanation))}</textarea>
            <button type="submit" class="btn btn-primary btn-sm mt8">Save Notes</button>
          </form>
        </details>
      </div>
    </section>
  `;

  return filterBar + tradeCard;
}

/** Monthly P&L Trading Calendar */
export function renderTradingCalendarSection(params: {
  rows: ClassicTradeRow[];
  currency: string;
  month: string;
  baseUrl: string;
}): string {
  const { rows, currency, month, baseUrl } = params;
  const sep = baseUrl.includes("?") ? "&" : "?";
  const today = todayYMD();
  const first = `${month}-01`;
  const lead = weekday(first);
  const total = daysInMonth(first);
  const prevM = shiftMonth(month, -1);
  const nextM = shiftMonth(month, 1);
  const daily = dailyStats(rows);

  let monthNet = 0;
  let monthTrades = 0;
  for (const [d, st] of Object.entries(daily)) {
    if (d.startsWith(month)) {
      monthNet += st.net;
      monthTrades += st.count;
    }
  }

  const cells =
    Array.from({ length: lead }, () => `<span class="cal-cell blank"></span>`).join("") +
    Array.from({ length: total }, (_, i) => {
      const d = `${month}-${String(i + 1).padStart(2, "0")}`;
      const st = daily[d];
      const cls = `cal-cell${d === today ? " today" : ""}${st ? (st.net > 0 ? " pnl-pos" : st.net < 0 ? " pnl-neg" : "") : ""}`;
      const shortPnl = st ? `${st.net >= 0 ? "+" : "-"}${Math.round(Math.abs(st.net))}` : "";
      return `<div class="${cls}">
        <span class="xs">${i + 1}</span>
        ${shortPnl ? `<span style="font-size:9px;font-weight:700">${esc(shortPnl)}</span>` : ""}
      </div>`;
    }).join("");

  return `
    <section class="card">
      <div class="card-head">
        <div>
          <h2>${esc(fmtMonth(first))}</h2>
          <div class="xs ${monthNet >= 0 ? "good" : "bad"}"><strong>${monthNet >= 0 ? "+" : ""}${esc(money(monthNet, currency))}</strong> · ${monthTrades} trades</div>
        </div>
        <div class="row">
          <a href="${escAttr(`${baseUrl}${sep}m=${prevM}`)}" class="btn btn-xs">&larr;</a>
          <a href="${escAttr(`${baseUrl}${sep}m=${nextM}`)}" class="btn btn-xs">&rarr;</a>
        </div>
      </div>
      <div class="cal-grid">
        ${["S", "M", "T", "W", "T", "F", "S"].map((d) => `<span class="cal-dow">${d}</span>`).join("")}
        ${cells}
      </div>
    </section>
  `;
}

/** Trading Analytics KPIs + SVG Equity Curve */
export function renderTradingMetricsSection(params: {
  rows: ClassicTradeRow[];
  startingBalance: number;
  currency: string;
}): string {
  const { rows, startingBalance, currency } = params;
  const sum = summarize(rows, startingBalance);
  const series = equitySeries(rows, startingBalance);
  const pts = [
    { label: "Start", value: startingBalance },
    ...series.map((p, i) => ({ label: `#${i + 1}`, value: p.equity })),
  ];
  const pfTxt = sum.profitFactor === "infinite" ? "∞" : numText(sum.profitFactor);

  return `
    <section class="card">
      <h2 class="mb8">Performance Summary</h2>
      <div class="g2 mb8">
        <div class="stat">
          <div class="stat-v ${sum.netPL >= 0 ? "good" : "bad"}">${sum.netPL >= 0 ? "+" : ""}${esc(money(sum.netPL, currency))}</div>
          <div class="stat-k">Net P/L (${sum.total} trades)</div>
        </div>
        <div class="stat">
          <div class="stat-v">${sum.winRate !== null ? `${sum.winRate.toFixed(1)}%` : "—"}</div>
          <div class="stat-k">Win Rate (${sum.wins}W / ${sum.losses}L)</div>
        </div>
        <div class="stat">
          <div class="stat-v">${esc(pfTxt)}</div>
          <div class="stat-k">Profit Factor</div>
        </div>
        <div class="stat">
          <div class="stat-v">${sum.avgRR !== null ? `${sum.avgRR.toFixed(2)}R` : "—"}</div>
          <div class="stat-k">Avg R:R · Growth ${esc(pctText(sum.growthPct))}</div>
        </div>
      </div>
      <h3 class="mt8 mb8">Equity Curve</h3>
      ${svgLineChart(pts, { height: 140, stroke: sum.netPL >= 0 ? "#3F6B50" : "#B3261E", baseline: startingBalance, prefix: currency === "USD" ? "$" : "" })}
    </section>
  `;
}
