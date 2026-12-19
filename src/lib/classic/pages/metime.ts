import { fmtDay, todayYMD } from "@/lib/dates";
import { CATS, ME_TIME } from "@/lib/willow/constants";
import { BUCKET_CATS, type BucketRow, type OfflineRow } from "@/lib/willow/metime";
import { hm } from "@/lib/willow/logic";
import { esc, escAttr } from "../html";
import { classicRedirect } from "../shell";
import { fBool, fStr, type ClassicContext, type ClassicPageResult } from "../types";

export async function renderMeTime(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { sb, searchParams } = ctx;
  const today = todayYMD();
  const catFilter = searchParams.get("cat") ?? "";

  const [offRes, bucketRes] = await Promise.all([
    sb.from("activities").select("id,day,title,minutes,category,me_key").eq("offline", true).order("day", { ascending: false }).limit(80),
    sb.from("bucket_items").select("id,title,category,note,done,done_day").order("created_at"),
  ]);

  const offline = (offRes.data ?? []) as OfflineRow[];
  const bucket = (bucketRes.data ?? []) as BucketRow[];
  const todayKeys = new Set(offline.filter((o) => o.day === today && o.me_key).map((o) => o.me_key));
  const filteredBucket = catFilter ? bucket.filter((b) => b.category === catFilter) : bucket;
  const doneCount = bucket.filter((b) => b.done).length;

  const body = `
    <section class="card">
      <div class="card-head">
        <h1>Me Time</h1>
        <span class="tag tag-good">${offline.length} offline moments</span>
      </div>
      <div class="me-grid">
        ${ME_TIME.map((m) => {
          const on = todayKeys.has(m.key);
          return `<form method="post" action="/classic/metime">
            <input type="hidden" name="act" value="me_toggle">
            <input type="hidden" name="key" value="${m.key}">
            <input type="hidden" name="on" value="${on ? "0" : "1"}">
            <button type="submit" class="me-chip${on ? " on" : ""}"><span>${esc(m.label)}</span><span>${on ? "&#10003;" : "+"}</span></button>
          </form>`;
        }).join("")}
      </div>
    </section>

    <section class="card">
      <div class="card-head">
        <h2>Bucket List</h2>
        <span class="tag tag-butter">${doneCount}/${bucket.length} done</span>
      </div>
      <div class="tabs">
        <a href="/metime" class="tab${!catFilter ? " active" : ""}">All</a>
        ${BUCKET_CATS.map((c) => `<a href="/metime?cat=${encodeURIComponent(c)}" class="tab${catFilter === c ? " active" : ""}">${esc(c)}</a>`).join("")}
      </div>

      <details class="mb8">
        <summary>+ Add bucket list idea</summary>
        <form method="post" action="/classic/metime" class="mt8">
          <input type="hidden" name="act" value="bucket_add">
          <div class="field"><label class="lbl">Idea</label><input name="title" required class="inp"></div>
          <div class="field">
            <label class="lbl">Category</label>
            <select name="category" class="inp">
              ${BUCKET_CATS.map((c) => `<option value="${escAttr(c)}">${esc(c)}</option>`).join("")}
            </select>
          </div>
          <div class="field"><label class="lbl">Note (optional)</label><input name="note" class="inp"></div>
          <button type="submit" class="btn btn-primary btn-sm">Add</button>
        </form>
      </details>

      <ul class="list">
        ${
          filteredBucket.length
            ? filteredBucket
                .map(
                  (b) => `<li class="item${b.done ? " done" : ""}">
                    <form method="post" action="/classic/metime">
                      <input type="hidden" name="act" value="bucket_toggle">
                      <input type="hidden" name="id" value="${escAttr(b.id)}">
                      <input type="hidden" name="done" value="${b.done ? "0" : "1"}">
                      <button type="submit" class="chk-btn${b.done ? " on" : ""}">${b.done ? "&#10003;" : ""}</button>
                    </form>
                    <div class="item-grow">
                      <div>${esc(b.title)}</div>
                      <div class="xs muted">${esc(b.category)}${b.note ? ` · ${esc(b.note)}` : ""}${b.done_day ? ` · Done ${esc(fmtDay(b.done_day))}` : ""}</div>
                    </div>
                    <form method="post" action="/classic/metime" data-confirm="Delete this bucket list item?">
                      <input type="hidden" name="act" value="bucket_del">
                      <input type="hidden" name="id" value="${escAttr(b.id)}">
                      <button type="submit" class="btn btn-ghost btn-xs">&times;</button>
                    </form>
                  </li>`,
                )
                .join("")
            : `<li class="item muted small">No items yet.</li>`
        }
      </ul>
    </section>

    <section class="card">
      <h2 class="mb8">Recent Offline Time</h2>
      <ul class="list">
        ${
          offline.length
            ? offline
                .slice(0, 25)
                .map(
                  (o) => `<li class="item">
                    <span class="xs muted" style="width:68px">${esc(fmtDay(o.day, { month: "short", day: "numeric" }))}</span>
                    <span class="item-grow">${esc(o.title)}${o.minutes ? ` <span class="xs muted">(${hm(o.minutes)})</span>` : ""}</span>
                  </li>`,
                )
                .join("")
            : `<li class="item muted small">Nothing logged yet.</li>`
        }
      </ul>
    </section>
  `;

  return { title: "Me Time", body };
}

export async function postMeTime(ctx: ClassicContext, fd: FormData): Promise<Response> {
  const { sb, request } = ctx;
  const act = fStr(fd, "act");
  const today = todayYMD();
  const go = (ok?: string, err?: string) => classicRedirect(request.url, "/metime", { ok, err });

  try {
    if (act === "me_toggle") {
      const key = fStr(fd, "key");
      if (fBool(fd, "on")) {
        const item = ME_TIME.find((m) => m.key === key);
        if (item) {
          await sb.from("activities").insert({
            id: crypto.randomUUID(),
            day: today,
            category: item.category,
            title: item.label,
            minutes: 0,
            offline: !!CATS[item.category]?.offline,
            me_key: key,
          });
        }
      } else {
        await sb.from("activities").delete().eq("day", today).eq("me_key", key);
      }
      return go();
    }
    if (act === "bucket_add") {
      const title = fStr(fd, "title");
      if (title) {
        await sb.from("bucket_items").insert({
          id: crypto.randomUUID(),
          title,
          category: fStr(fd, "category") || "Experiences",
          note: fStr(fd, "note"),
          done: false,
          done_day: null,
        });
      }
      return go("Added to bucket list");
    }
    if (act === "bucket_toggle") {
      const done = fBool(fd, "done");
      await sb.from("bucket_items").update({ done, done_day: done ? today : null }).eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "bucket_del") {
      await sb.from("bucket_items").delete().eq("id", fStr(fd, "id"));
      return go();
    }
  } catch (e) {
    return go(undefined, e instanceof Error ? e.message : "Could not save.");
  }
  return go();
}
