import { fmtDay, fmtMonth, todayYMD } from "@/lib/dates";
import { php, savingsSummary, type SavingsEntry, type SavingsKind } from "@/lib/willow/savings";
import { esc, escAttr } from "../html";
import { classicRedirect } from "../shell";
import { fNum, fStr, isYmd, type ClassicContext, type ClassicPageResult } from "../types";

export async function renderSavings(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { sb, settings } = ctx;
  const today = todayYMD();
  const { data } = await sb
    .from("savings_entries")
    .select("id,day,kind,amount,note")
    .order("day", { ascending: false })
    .order("created_at", { ascending: false });

  const entries = (data ?? []) as SavingsEntry[];
  const sum = savingsSummary(entries, today, settings.savingsTarget);

  const body = `
    <section class="card">
      <div class="card-head">
        <h1>Savings</h1>
        <span class="tag tag-good">${esc(php(sum.balance))}</span>
      </div>
      <div class="g2 mb8">
        <div class="stat">
          <div class="stat-v">${esc(php(sum.saved))}</div>
          <div class="stat-k">Saved this week</div>
        </div>
        <div class="stat">
          <div class="stat-v">${esc(php(sum.target))}</div>
          <div class="stat-k">Weekly target</div>
        </div>
      </div>
      <div class="bar good-bar"><i style="width:${sum.progress}%"></i></div>
      <div class="xs muted mt4">${sum.progress}% of weekly target${sum.remaining > 0 ? ` · ${esc(php(sum.remaining))} to go` : " · Target reached!"}</div>
    </section>

    <section class="card">
      <h2 class="mb8">Add Entry</h2>
      <form method="post" action="/classic/savings">
        <input type="hidden" name="act" value="add">
        <div class="g2">
          <div class="field">
            <label class="lbl">Type</label>
            <select name="kind" class="inp">
              <option value="deposit">Deposit (+)</option>
              <option value="withdrawal">Withdrawal (−)</option>
            </select>
          </div>
          <div class="field">
            <label class="lbl">Amount (₱)</label>
            <input name="amount" type="number" min="1" step="1" required class="inp">
          </div>
        </div>
        <div class="g2">
          <div class="field"><label class="lbl">Date</label><input name="day" type="date" value="${today}" class="inp"></div>
          <div class="field"><label class="lbl">Note</label><input name="note" placeholder="Optional note…" class="inp"></div>
        </div>
        <button type="submit" class="btn btn-primary btn-sm">Save Entry</button>
      </form>
    </section>

    <section class="card">
      <h2 class="mb8">Monthly Summary</h2>
      <div class="tbl-wrap">
        <table class="simple">
          <thead><tr><th>Month</th><th>In</th><th>Out</th><th>Net</th></tr></thead>
          <tbody>
            ${sum.months
              .map(
                (m) => `<tr>
                  <td>${esc(fmtMonth(m.month).slice(0, 8))}</td>
                  <td class="num good">${esc(php(m.dep))}</td>
                  <td class="num bad">${esc(php(m.wd))}</td>
                  <td class="num"><strong>${esc(php(m.net))}</strong></td>
                </tr>`,
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <div class="card-head"><h2>History</h2><span class="tag">${entries.length}</span></div>
      <ul class="list">
        ${
          entries.length
            ? entries
                .slice(0, 60)
                .map(
                  (e) => `<li class="item">
                    <div class="item-grow">
                      <div><strong class="${e.kind === "deposit" ? "good" : "bad"}">${e.kind === "deposit" ? "+" : "−"}${esc(php(e.amount))}</strong>${e.note ? ` · ${esc(e.note)}` : ""}</div>
                      <div class="xs muted">${esc(fmtDay(e.day))}</div>
                    </div>
                    <form method="post" action="/classic/savings" data-confirm="Delete this entry?">
                      <input type="hidden" name="act" value="del">
                      <input type="hidden" name="id" value="${escAttr(e.id)}">
                      <button type="submit" class="btn btn-ghost btn-xs">&times;</button>
                    </form>
                  </li>`,
                )
                .join("")
            : `<li class="item muted small">No savings entries yet.</li>`
        }
      </ul>
    </section>
  `;

  return { title: "Savings", body };
}

export async function postSavings(ctx: ClassicContext, fd: FormData): Promise<Response> {
  const { sb, request } = ctx;
  const act = fStr(fd, "act");
  const go = (ok?: string, err?: string) => classicRedirect(request.url, "/savings", { ok, err });
  try {
    if (act === "add") {
      const amount = Math.round(fNum(fd, "amount", 0));
      const kind: SavingsKind = fStr(fd, "kind") === "withdrawal" ? "withdrawal" : "deposit";
      const day = isYmd(fStr(fd, "day")) ? fStr(fd, "day") : todayYMD();
      if (amount > 0) {
        const { error } = await sb.from("savings_entries").insert({
          id: crypto.randomUUID(),
          day,
          kind,
          amount,
          note: fStr(fd, "note"),
        });
        if (error) throw new Error(error.message);
      }
      return go("Savings entry saved");
    }
    if (act === "del") {
      await sb.from("savings_entries").delete().eq("id", fStr(fd, "id"));
      return go();
    }
  } catch (e) {
    return go(undefined, e instanceof Error ? e.message : "Could not save.");
  }
  return go();
}
