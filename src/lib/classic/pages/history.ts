import { fmtDay } from "@/lib/dates";
import { CATS, moodOf } from "@/lib/willow/constants";
import { hm, level } from "@/lib/willow/logic";
import { esc, escAttr, sanitizeRichHtml } from "../html";
import { resolveClassicMediaUrls } from "../media";
import { classicRedirect } from "../shell";
import { fBool, fStr, isYmd, type ClassicContext, type ClassicPageResult } from "../types";

export async function renderHistory(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { sb, searchParams } = ctx;
  const openDayParam = searchParams.get("day") ?? "";
  const openDay = isYmd(openDayParam) ? openDayParam : null;
  const showAll = searchParams.get("all") === "1";

  const [moodsRes, pinsRes, jRes, aRes, cRes, sRes] = await Promise.all([
    sb.from("day_moods").select("day,mood").order("day", { ascending: false }).limit(200),
    sb.from("day_pins").select("day"),
    sb.from("journal_entries").select("day").order("day", { ascending: false }).limit(200),
    sb.from("activities").select("day").order("day", { ascending: false }).limit(400),
    sb.from("habit_checks").select("day").order("day", { ascending: false }).limit(500),
    sb.from("screen_days").select("day,total_minutes").order("day", { ascending: false }).limit(200),
  ]);

  const pinSet = new Set(((pinsRes.data ?? []) as { day: string }[]).map((p) => p.day));
  const moodMap = new Map<string, string | null>();
  for (const m of (moodsRes.data ?? []) as { day: string; mood: string | null }[]) moodMap.set(m.day, m.mood);
  const screenMap = new Map<string, number>();
  for (const s of (sRes.data ?? []) as { day: string; total_minutes: number }[]) screenMap.set(s.day, s.total_minutes);

  const scoreMap = new Map<string, number>();
  const bump = (d: string) => scoreMap.set(d, (scoreMap.get(d) ?? 0) + 1);
  for (const r of (jRes.data ?? []) as { day: string }[]) bump(r.day);
  for (const r of (aRes.data ?? []) as { day: string }[]) bump(r.day);
  for (const r of (cRes.data ?? []) as { day: string }[]) bump(r.day);

  const allDays = Array.from(new Set([...scoreMap.keys(), ...moodMap.keys(), ...screenMap.keys()])).sort((a, b) =>
    a < b ? 1 : -1,
  );
  const pinned = allDays.filter((d) => pinSet.has(d));
  const rest = allDays.filter((d) => !pinSet.has(d));
  const shown = showAll ? rest : rest.slice(0, 24);

  let detailHtml = "";
  if (openDay) {
    const [dm, dp, dj, da, dt, dc, dh, ds] = await Promise.all([
      sb.from("day_moods").select("mood,html,note").eq("day", openDay).maybeSingle(),
      sb.from("mood_photos").select("media_id").eq("day", openDay).order("position"),
      sb.from("journal_entries").select("title,body,html").eq("day", openDay),
      sb.from("activities").select("title,category,minutes").eq("day", openDay),
      sb.from("tasks").select("title,done").eq("day", openDay),
      sb.from("habit_checks").select("habit_id").eq("day", openDay),
      sb.from("habits").select("id,title").order("sort_order"),
      sb.from("screen_days").select("total_minutes,social_minutes").eq("day", openDay).maybeSingle(),
    ]);
    const pIds = ((dp.data ?? []) as { media_id: string }[]).map((p) => p.media_id);
    const urls = await resolveClassicMediaUrls(sb, pIds);
    const hMap = new Map(((dh.data ?? []) as { id: string; title: string }[]).map((h) => [h.id, h.title]));
    const checkedNames = ((dc.data ?? []) as { habit_id: string }[]).map((c) => hMap.get(c.habit_id)).filter(Boolean) as string[];
    const dMood = dm.data as { mood: string | null; html: string; note: string } | null;
    const dScreen = ds.data as { total_minutes: number; social_minutes: number } | null;

    detailHtml = `
      <section class="card soft">
        <div class="card-head">
          <div>
            <span class="eyebrow">Day Record</span>
            <h2>${esc(fmtDay(openDay, { weekday: "short", month: "long", day: "numeric", year: "numeric" }))}</h2>
          </div>
          <div class="row">
            <a href="/calendar?day=${openDay}" class="btn btn-xs">Edit in Calendar</a>
            <a href="/history" class="btn btn-xs">Close</a>
          </div>
        </div>
        <div class="row mb8">
          ${moodOf(dMood?.mood) ? `<span class="tag tag-rose">${esc(moodOf(dMood?.mood)!.label)}</span>` : ""}
          ${dScreen ? `<span class="tag">Screen ${esc(hm(dScreen.total_minutes))}</span>` : ""}
          <span class="tag tag-good">${checkedNames.length} habits</span>
        </div>
        ${dMood?.html || dMood?.note ? `<div class="rt-body mb8">${sanitizeRichHtml(dMood.html || `<p>${esc(dMood.note)}</p>`)}</div>` : ""}
        ${pIds.length ? `<div class="photo-grid mb8">${pIds.map((id) => (urls[id] ? `<a href="${escAttr(urls[id])}" target="_blank"><img src="${escAttr(urls[id])}" alt="Photo" style="border-radius:8px;max-height:150px;width:100%;object-fit:cover"></a>` : "")).join("")}</div>` : ""}
        ${(dt.data ?? []).length ? `<h3 class="mt8">Tasks</h3><ul class="list">${(dt.data as { title: string; done: boolean }[]).map((t) => `<li class="item${t.done ? " done" : ""}"><span>${t.done ? "&#10003;" : "&#9675;"}</span><span class="item-grow">${esc(t.title)}</span></li>`).join("")}</ul>` : ""}
        ${(da.data ?? []).length ? `<h3 class="mt8">Activities</h3><ul class="list">${(da.data as { title: string; category: string; minutes: number }[]).map((a) => `<li class="item"><span class="tag">${esc(CATS[a.category]?.label ?? a.category)}</span><span class="item-grow">${esc(a.title)}${a.minutes ? ` (${hm(a.minutes)})` : ""}</span></li>`).join("")}</ul>` : ""}
        ${checkedNames.length ? `<h3 class="mt8">Habits Done</h3><div class="row mt4">${checkedNames.map((n) => `<span class="tag tag-good">${esc(n)}</span>`).join("")}</div>` : ""}
        ${(dj.data ?? []).length ? `<h3 class="mt8">Journal</h3>${(dj.data as { title: string; body: string; html: string | null }[]).map((j) => `<div class="scrap mt4"><strong>${esc(j.title || "Entry")}</strong><div class="rt-body mt4">${j.html ? sanitizeRichHtml(j.html) : `<p>${esc(j.body)}</p>`}</div></div>`).join("")}` : ""}
      </section>
    `;
  }

  const renderRow = (day: string) => {
    const score = scoreMap.get(day) ?? 0;
    const lv = level(score);
    const mo = moodOf(moodMap.get(day));
    const sc = screenMap.get(day);
    const isPin = pinSet.has(day);
    return `<div class="scrap${isPin ? " pinned" : ""}">
      <div class="between">
        <a href="/history?day=${day}">
          <strong>${esc(fmtDay(day, { weekday: "short", month: "short", day: "numeric", year: "numeric" }))}</strong>
        </a>
        <form method="post" action="/classic/history">
          <input type="hidden" name="act" value="pin">
          <input type="hidden" name="day" value="${day}">
          <input type="hidden" name="on" value="${isPin ? "0" : "1"}">
          <button type="submit" class="btn btn-xs${isPin ? " btn-primary" : ""}">${isPin ? "Pinned" : "Pin"}</button>
        </form>
      </div>
      <div class="row mt8">
        <span class="tag">Activity Lv.${lv} (${score})</span>
        ${mo ? `<span class="tag tag-rose">${esc(mo.label)}</span>` : ""}
        ${sc !== undefined ? `<span class="tag">Screen ${esc(hm(sc))}</span>` : ""}
      </div>
    </div>`;
  };

  const body = `
    ${detailHtml}
    <section class="card">
      <div class="card-head"><h1>History</h1><span class="tag">${allDays.length} days</span></div>
      ${pinned.length ? `<span class="eyebrow">Pinned Days</span>${pinned.map(renderRow).join("")}` : ""}
      <span class="eyebrow mt8">Timeline</span>
      ${shown.length ? shown.map(renderRow).join("") : `<p class="muted small">No logged days yet.</p>`}
      ${!showAll && rest.length > shown.length ? `<a href="/history?all=1" class="btn btn-block mt8">Show ${rest.length - shown.length} older days</a>` : ""}
    </section>
  `;
  return { title: "History", body };
}

export async function postHistory(ctx: ClassicContext, fd: FormData): Promise<Response> {
  const { sb, request } = ctx;
  const day = fStr(fd, "day");
  if (fStr(fd, "act") === "pin" && isYmd(day)) {
    if (fBool(fd, "on")) await sb.from("day_pins").upsert({ day }, { onConflict: "user_id,day", ignoreDuplicates: true });
    else await sb.from("day_pins").delete().eq("day", day);
  }
  return classicRedirect(request.url, "/history");
}
