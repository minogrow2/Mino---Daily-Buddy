import { fmtDay, todayYMD } from "@/lib/dates";
import { ACTIVITY_CATEGORIES, MILESTONE_HORIZONS, safeUrl } from "@/lib/trading/types";
import { hm } from "@/lib/willow/logic";
import { esc, escAttr } from "../html";
import { classicStaticImg } from "../media";
import { classicRedirect } from "../shell";
import { fBool, fNum, fStr, isYmd, type ClassicContext, type ClassicPageResult } from "../types";

const STARTER_ROADMAP: [string, string[]][] = [
  ["Trading Foundations", ["Introduction to financial markets", "Market participants", "Market sessions", "Currency pairs"]],
  ["Technical Analysis", ["Candlestick patterns", "Support and resistance", "Market structure", "Trend analysis"]],
  ["Risk Management", ["Position sizing", "Risk-to-reward ratio", "Stop loss", "Drawdown"]],
];

export async function renderTradingHub(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { sb } = ctx;
  const today = todayYMD();

  const [actsRes, msRes, resRes, topicsRes, subsRes] = await Promise.all([
    sb.from("activities").select("id,day,category,title,minutes,note").eq("goal_id", "trading").order("day", { ascending: false }).limit(25),
    sb.from("milestones").select("id,title,horizon,due_day,done").eq("goal_id", "trading").order("created_at", { ascending: false }),
    sb.from("resources").select("id,title,url").eq("goal_id", "trading").order("created_at"),
    sb.from("roadmap_topics").select("id,title,position,done").order("position"),
    sb.from("roadmap_subtopics").select("id,topic_id,title,position,done").order("position"),
  ]);

  const acts = (actsRes.data ?? []) as { id: string; day: string; category: string; title: string; minutes: number; note: string }[];
  const milestones = (msRes.data ?? []) as { id: string; title: string; horizon: string; due_day: string | null; done: boolean }[];
  const resources = (resRes.data ?? []) as { id: string; title: string; url: string }[];
  const topics = (topicsRes.data ?? []) as { id: string; title: string; position: number; done: boolean }[];
  const subs = (subsRes.data ?? []) as { id: string; topic_id: string; title: string; position: number; done: boolean }[];

  const navCards = [
    { href: "/goals/finance-trading/analytics", title: "Backtesting Analytics", img: "/img/ft/analytics.webp", tag: "TradeZella + MNQ" },
    { href: "/goals/finance-trading/live", title: "Live Trading", img: "/img/ft/live.webp", tag: "Prop Accounts" },
    { href: "/goals/finance-trading/backtesting", title: "Backtesting Logger", img: "/img/ft/logger.webp", tag: "Docs" },
    { href: "/goals/finance-trading/concepts", title: "Trading Concepts", img: "/img/ft/concepts.webp", tag: "Notes" },
  ];

  const body = `
    <div class="between mb8">
      <a href="/goals" class="btn btn-sm">&larr; My Goals</a>
      <a href="/goals/finance-trading/mnq" class="btn btn-primary btn-sm">MNQ Calc</a>
    </div>

    <section class="card">
      <span class="eyebrow">Goal 01</span>
      <h1>Finance Trading</h1>
      <div class="g2 mt12">
        ${navCards
          .map(
            (c) => `<a href="${c.href}" class="goal-tile" style="margin-bottom:0">
              <div class="goal-pic-wrap" style="padding-top:58%">
                <img src="${classicStaticImg(c.img, 384)}" alt="${escAttr(c.title)}">
              </div>
              <div style="padding:8px 9px">
                <div class="xs rose"><strong>${esc(c.tag)}</strong></div>
                <div class="small" style="font-weight:700;margin-top:2px">${esc(c.title)}</div>
              </div>
            </a>`,
          )
          .join("")}
      </div>
    </section>

    <!-- Roadmap -->
    <section class="card">
      <div class="card-head">
        <h2>Trading Roadmap</h2>
        <span class="tag">${topics.filter((t) => t.done).length}/${topics.length}</span>
      </div>
      ${
        topics.length === 0
          ? `<form method="post" action="/classic/goals/finance-trading" class="mb8">
              <input type="hidden" name="act" value="rm_seed">
              <button type="submit" class="btn btn-sage btn-sm">Load Starter Roadmap</button>
            </form>`
          : topics
              .map((t) => {
                const tSubs = subs.filter((s) => s.topic_id === t.id);
                return `<div class="scrap">
                  <div class="between mb8">
                    <form method="post" action="/classic/goals/finance-trading" class="row nowrap" style="flex:1">
                      <input type="hidden" name="act" value="rm_topic_toggle">
                      <input type="hidden" name="id" value="${escAttr(t.id)}">
                      <input type="hidden" name="done" value="${t.done ? "0" : "1"}">
                      <button type="submit" class="chk-btn${t.done ? " on" : ""}">${t.done ? "&#10003;" : ""}</button>
                      <strong style="margin-left:6px">${esc(t.title)}</strong>
                    </form>
                    <form method="post" action="/classic/goals/finance-trading" data-confirm="Delete topic?">
                      <input type="hidden" name="act" value="rm_topic_del">
                      <input type="hidden" name="id" value="${escAttr(t.id)}">
                      <button type="submit" class="btn btn-ghost btn-xs">&times;</button>
                    </form>
                  </div>
                  <ul class="list">
                    ${tSubs
                      .map(
                        (s) => `<li class="item${s.done ? " done" : ""}">
                          <form method="post" action="/classic/goals/finance-trading">
                            <input type="hidden" name="act" value="rm_sub_toggle">
                            <input type="hidden" name="id" value="${escAttr(s.id)}">
                            <input type="hidden" name="topic_id" value="${escAttr(t.id)}">
                            <input type="hidden" name="done" value="${s.done ? "0" : "1"}">
                            <button type="submit" class="chk-btn${s.done ? " on" : ""}" style="width:24px;height:24px;line-height:20px">${s.done ? "&#10003;" : ""}</button>
                          </form>
                          <span class="item-grow small">${esc(s.title)}</span>
                          <form method="post" action="/classic/goals/finance-trading">
                            <input type="hidden" name="act" value="rm_sub_del">
                            <input type="hidden" name="id" value="${escAttr(s.id)}">
                            <button type="submit" class="btn btn-ghost btn-xs">&times;</button>
                          </form>
                        </li>`,
                      )
                      .join("")}
                  </ul>
                  <form method="post" action="/classic/goals/finance-trading" class="row mt8">
                    <input type="hidden" name="act" value="rm_sub_add">
                    <input type="hidden" name="topic_id" value="${escAttr(t.id)}">
                    <input name="title" placeholder="Add subtopic…" required class="inp" style="flex:1;min-width:120px">
                    <button type="submit" class="btn btn-xs">Add</button>
                  </form>
                </div>`;
              })
              .join("")
      }
      <form method="post" action="/classic/goals/finance-trading" class="row mt8">
        <input type="hidden" name="act" value="rm_topic_add">
        <input name="title" placeholder="New roadmap topic…" required class="inp" style="flex:1;min-width:130px">
        <button type="submit" class="btn btn-sm">Add Topic</button>
      </form>
    </section>

    <!-- Milestones -->
    <section class="card">
      <div class="card-head"><h2>Milestones</h2><span class="tag">${milestones.filter((m) => m.done).length}/${milestones.length}</span></div>
      <ul class="list mb8">
        ${milestones.length ? milestones.map((m) => `<li class="item${m.done ? " done" : ""}">
          <form method="post" action="/classic/goals/finance-trading">
            <input type="hidden" name="act" value="ms_toggle">
            <input type="hidden" name="id" value="${escAttr(m.id)}">
            <input type="hidden" name="done" value="${m.done ? "0" : "1"}">
            <button type="submit" class="chk-btn${m.done ? " on" : ""}">${m.done ? "&#10003;" : ""}</button>
          </form>
          <div class="item-grow"><div>${esc(m.title)}</div><div class="xs muted">${esc(m.horizon)}${m.due_day ? ` · ${esc(fmtDay(m.due_day))}` : ""}</div></div>
          <form method="post" action="/classic/goals/finance-trading"><input type="hidden" name="act" value="ms_del"><input type="hidden" name="id" value="${escAttr(m.id)}"><button type="submit" class="btn btn-ghost btn-xs">&times;</button></form>
        </li>`).join("") : `<li class="item muted small">No milestones yet.</li>`}
      </ul>
      <details>
        <summary>+ Add milestone</summary>
        <form method="post" action="/classic/goals/finance-trading" class="mt8">
          <input type="hidden" name="act" value="ms_add">
          <div class="field"><label class="lbl">Title</label><input name="title" required class="inp"></div>
          <div class="g2">
            <div class="field"><label class="lbl">Horizon</label><select name="horizon" class="inp">${MILESTONE_HORIZONS.map((h) => `<option value="${escAttr(h)}">${esc(h)}</option>`).join("")}</select></div>
            <div class="field"><label class="lbl">Due</label><input name="due_day" type="date" class="inp"></div>
          </div>
          <button type="submit" class="btn btn-primary btn-sm">Add</button>
        </form>
      </details>
    </section>

    <!-- Trading Activity Log -->
    <section class="card">
      <div class="card-head"><h2>Activity Log</h2><span class="tag">${acts.length}</span></div>
      <details class="mb8">
        <summary>+ Log trading study / session</summary>
        <form method="post" action="/classic/goals/finance-trading" class="mt8">
          <input type="hidden" name="act" value="act_add">
          <div class="field"><label class="lbl">What did you do?</label><input name="title" required class="inp"></div>
          <div class="g3">
            <div class="field"><label class="lbl">Category</label><select name="category" class="inp">${ACTIVITY_CATEGORIES.map((c) => `<option value="${escAttr(c)}">${esc(c)}</option>`).join("")}</select></div>
            <div class="field"><label class="lbl">Date</label><input name="day" type="date" value="${today}" class="inp"></div>
            <div class="field"><label class="lbl">Min</label><input name="minutes" type="number" min="0" value="45" class="inp"></div>
          </div>
          <button type="submit" class="btn btn-sage btn-sm">Log</button>
        </form>
      </details>
      <ul class="list">
        ${acts.slice(0, 12).map((a) => `<li class="item">
          <span class="xs muted" style="width:62px">${esc(fmtDay(a.day, { month: "short", day: "numeric" }))}</span>
          <span class="item-grow">${esc(a.title)}${a.minutes ? ` <span class="xs muted">(${hm(a.minutes)})</span>` : ""}</span>
          <form method="post" action="/classic/goals/finance-trading"><input type="hidden" name="act" value="act_del"><input type="hidden" name="id" value="${escAttr(a.id)}"><button type="submit" class="btn btn-ghost btn-xs">&times;</button></form>
        </li>`).join("")}
      </ul>
    </section>

    <!-- Resources -->
    <section class="card">
      <div class="card-head"><h2>Resources</h2><span class="tag">${resources.length}</span></div>
      <ul class="list mb8">
        ${resources.length ? resources.map((r) => {
          const href = safeUrl(r.url);
          return `<li class="item"><span class="item-grow">${href ? `<a href="${escAttr(href)}" target="_blank" rel="noopener noreferrer">${esc(r.title)} &nearr;</a>` : esc(r.title)}</span><form method="post" action="/classic/goals/finance-trading"><input type="hidden" name="act" value="res_del"><input type="hidden" name="id" value="${escAttr(r.id)}"><button type="submit" class="btn btn-ghost btn-xs">&times;</button></form></li>`;
        }).join("") : `<li class="item muted small">No resources saved.</li>`}
      </ul>
      <details>
        <summary>+ Add link</summary>
        <form method="post" action="/classic/goals/finance-trading" class="mt8">
          <input type="hidden" name="act" value="res_add">
          <div class="field"><label class="lbl">Title</label><input name="title" required class="inp"></div>
          <div class="field"><label class="lbl">URL</label><input name="url" type="url" required placeholder="https://…" class="inp"></div>
          <button type="submit" class="btn btn-sm">Add</button>
        </form>
      </details>
    </section>
  `;

  return { title: "Finance Trading", body };
}

export async function postTradingHub(ctx: ClassicContext, fd: FormData): Promise<Response> {
  const { sb, request } = ctx;
  const act = fStr(fd, "act");
  const today = todayYMD();
  const go = (ok?: string, err?: string) => classicRedirect(request.url, "/goals/finance-trading", { ok, err });

  try {
    if (act === "rm_seed") {
      for (let i = 0; i < STARTER_ROADMAP.length; i++) {
        const [title, items] = STARTER_ROADMAP[i];
        const { data } = await sb.from("roadmap_topics").insert({ title, position: i }).select("id").single();
        if (data?.id) {
          await sb.from("roadmap_subtopics").insert(items.map((t, j) => ({ topic_id: data.id, title: t, position: j })));
        }
      }
      return go("Roadmap created");
    }
    if (act === "rm_topic_add") {
      const title = fStr(fd, "title");
      if (title) {
        const { data } = await sb.from("roadmap_topics").select("position").order("position", { ascending: false }).limit(1);
        await sb.from("roadmap_topics").insert({ title, position: Number(data?.[0]?.position ?? -1) + 1 });
      }
      return go();
    }
    if (act === "rm_topic_toggle") {
      const id = fStr(fd, "id");
      const done = fBool(fd, "done");
      await sb.from("roadmap_topics").update({ done }).eq("id", id);
      await sb.from("roadmap_subtopics").update({ done }).eq("topic_id", id);
      return go();
    }
    if (act === "rm_topic_del") {
      await sb.from("roadmap_topics").delete().eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "rm_sub_add") {
      const topicId = fStr(fd, "topic_id");
      const title = fStr(fd, "title");
      if (topicId && title) {
        const { data } = await sb.from("roadmap_subtopics").select("position").eq("topic_id", topicId).order("position", { ascending: false }).limit(1);
        await sb.from("roadmap_subtopics").insert({ topic_id: topicId, title, position: Number(data?.[0]?.position ?? -1) + 1 });
        await sb.from("roadmap_topics").update({ done: false }).eq("id", topicId);
      }
      return go();
    }
    if (act === "rm_sub_toggle") {
      const id = fStr(fd, "id");
      const topicId = fStr(fd, "topic_id");
      const done = fBool(fd, "done");
      await sb.from("roadmap_subtopics").update({ done }).eq("id", id);
      const { data: allSubs } = await sb.from("roadmap_subtopics").select("done").eq("topic_id", topicId);
      if (allSubs?.length) {
        await sb.from("roadmap_topics").update({ done: allSubs.every((s) => !!s.done) }).eq("id", topicId);
      }
      return go();
    }
    if (act === "rm_sub_del") {
      await sb.from("roadmap_subtopics").delete().eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "ms_add") {
      const title = fStr(fd, "title");
      const due = fStr(fd, "due_day");
      if (title) {
        await sb.from("milestones").insert({
          id: crypto.randomUUID(),
          goal_id: "trading",
          title,
          horizon: fStr(fd, "horizon") || "Weekly",
          due_day: isYmd(due) ? due : null,
          done: false,
        });
      }
      return go("Milestone added");
    }
    if (act === "ms_toggle") {
      await sb.from("milestones").update({ done: fBool(fd, "done") }).eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "ms_del") {
      await sb.from("milestones").delete().eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "act_add") {
      const title = fStr(fd, "title");
      const day = isYmd(fStr(fd, "day")) ? fStr(fd, "day") : today;
      if (title) {
        await sb.from("activities").insert({
          id: crypto.randomUUID(),
          day,
          category: "trading",
          goal_id: "trading",
          title: `${fStr(fd, "category") ? `[${fStr(fd, "category")}] ` : ""}${title}`.slice(0, 300),
          minutes: Math.max(0, Math.round(fNum(fd, "minutes", 0))),
          offline: false,
        });
      }
      return go("Activity logged");
    }
    if (act === "act_del") {
      await sb.from("activities").delete().eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "res_add") {
      const title = fStr(fd, "title");
      const url = safeUrl(fStr(fd, "url"));
      if (title && url) await sb.from("resources").insert({ id: crypto.randomUUID(), goal_id: "trading", title, url });
      return go("Resource added");
    }
    if (act === "res_del") {
      await sb.from("resources").delete().eq("id", fStr(fd, "id"));
      return go();
    }
  } catch (e) {
    return go(undefined, e instanceof Error ? e.message : "Could not save.");
  }
  return go();
}
