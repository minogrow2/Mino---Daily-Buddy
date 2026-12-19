import { daysInMonth, fmtDay, fmtMonth, shiftMonth, todayYMD, weekday } from "@/lib/dates";
import { CATS, MOODS, moodOf } from "@/lib/willow/constants";
import { coreHabits, hm } from "@/lib/willow/logic";
import type { Activity, DayMood, EventItem, Habit, JournalEntry, MoodPhoto, Task } from "@/lib/willow/types";
import { esc, escAttr, sanitizeRichHtml, simpleTextToRichHtml, stripHtml } from "../html";
import { deleteClassicMedia, resolveClassicMediaUrls, uploadClassicImage } from "../media";
import { classicRedirect, moodIconSvg } from "../shell";
import { fBool, fFile, fNum, fRaw, fStr, isYm, isYmd, type ClassicContext, type ClassicPageResult } from "../types";

export async function renderCalendar(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { sb, searchParams } = ctx;
  const today = todayYMD();
  const dayParam = searchParams.get("day") ?? "";
  const selectedDay = isYmd(dayParam) ? dayParam : today;
  const mParam = searchParams.get("m") ?? "";
  const month = isYm(mParam) ? mParam : selectedDay.slice(0, 7);
  const first = `${month}-01`;
  const last = `${month}-${String(daysInMonth(first)).padStart(2, "0")}`;

  const [mTasks, mEvents, mMoods, mActs, dHabits, dChecks, dPhotos, dJournal] = await Promise.all([
    sb.from("tasks").select("id,day,title,done,priority,sort_order").gte("day", first).lte("day", last).order("sort_order"),
    sb.from("events").select("id,day,title,time_of_day").gte("day", first).lte("day", last),
    sb.from("day_moods").select("day,mood,note,html").gte("day", first).lte("day", last),
    sb.from("activities").select("id,day,category,goal_id,title,minutes,offline,note,checklist,me_key").gte("day", first).lte("day", last),
    sb.from("habits").select("id,title,grp,custom,sort_order").order("sort_order"),
    sb.from("habit_checks").select("habit_id").eq("day", selectedDay),
    sb.from("mood_photos").select("day,media_id,position").eq("day", selectedDay).order("position"),
    sb.from("journal_entries").select("id,day,type,title,body,html,tags,favorite").eq("day", selectedDay).order("created_at", { ascending: false }),
  ]);

  const tasks = (mTasks.data ?? []) as Task[];
  const events = (mEvents.data ?? []) as EventItem[];
  const moods = (mMoods.data ?? []) as DayMood[];
  const acts = (mActs.data ?? []) as Activity[];
  const habits = coreHabits((dHabits.data ?? []) as Habit[]);
  const checkedSet = new Set(((dChecks.data ?? []) as { habit_id: string }[]).map((r) => r.habit_id));
  const photos = (dPhotos.data ?? []) as MoodPhoto[];
  const journals = (dJournal.data ?? []) as JournalEntry[];
  const photoUrls = await resolveClassicMediaUrls(sb, photos.map((p) => p.media_id));

  const taskDays = new Set(tasks.map((t) => t.day));
  const eventDays = new Set(events.map((e) => e.day));
  const moodDays = new Set(moods.filter((m) => m.mood).map((m) => m.day));
  const actDays = new Set(acts.map((a) => a.day));

  const lead = weekday(first);
  const totalDays = daysInMonth(first);
  const prevM = shiftMonth(month, -1);
  const nextM = shiftMonth(month, 1);

  const cellsHtml =
    Array.from({ length: lead }, () => `<span class="cal-cell blank"></span>`).join("") +
    Array.from({ length: totalDays }, (_, i) => {
      const d = `${month}-${String(i + 1).padStart(2, "0")}`;
      const dots =
        (taskDays.has(d) ? '<i class="cal-dot t"></i>' : "") +
        (eventDays.has(d) ? '<i class="cal-dot e"></i>' : "") +
        (moodDays.has(d) ? '<i class="cal-dot m"></i>' : "") +
        (actDays.has(d) ? '<i class="cal-dot a"></i>' : "");
      const cls = `cal-cell${d === today ? " today" : ""}${d === selectedDay ? " selected" : ""}`;
      return `<a href="/calendar?m=${month}&day=${d}" class="${cls}"><span>${i + 1}</span><span class="cal-dots">${dots}</span></a>`;
    }).join("");

  const dayTasks = tasks.filter((t) => t.day === selectedDay);
  const dayEvents = events.filter((e) => e.day === selectedDay);
  const dayActs = acts.filter((a) => a.day === selectedDay);
  const dayMood = moods.find((m) => m.day === selectedDay) ?? null;
  const moodObj = moodOf(dayMood?.mood);

  const body = `
    <section class="card">
      <div class="card-head">
        <h1>${esc(fmtMonth(first))}</h1>
        <div class="row">
          <a href="/calendar?m=${prevM}&day=${selectedDay}" class="btn btn-xs">&larr;</a>
          <a href="/calendar?m=${today.slice(0, 7)}&day=${today}" class="btn btn-xs">Today</a>
          <a href="/calendar?m=${nextM}&day=${selectedDay}" class="btn btn-xs">&rarr;</a>
        </div>
      </div>
      <div class="cal-grid">
        ${["S", "M", "T", "W", "T", "F", "S"].map((d) => `<span class="cal-dow">${d}</span>`).join("")}
        ${cellsHtml}
      </div>
      <div class="row mt8 xs muted">
        <span><i class="cal-dot t"></i> Tasks</span>
        <span><i class="cal-dot e"></i> Events</span>
        <span><i class="cal-dot m"></i> Mood</span>
        <span><i class="cal-dot a"></i> Activity</span>
      </div>
    </section>

    <section class="card">
      <div class="card-head">
        <div>
          <span class="eyebrow">Day Planner</span>
          <h2>${esc(fmtDay(selectedDay, { weekday: "short", month: "long", day: "numeric", year: "numeric" }))}</h2>
        </div>
        ${moodObj ? `<span class="tag tag-rose">${esc(moodObj.label)}</span>` : ""}
      </div>

      <!-- Tasks -->
      <h3 class="mt4 mb8">Tasks (${dayTasks.filter((t) => t.done).length}/${dayTasks.length})</h3>
      <ul class="list">
        ${dayTasks
          .map(
            (t) => `<li class="item${t.done ? " done" : ""}">
              <form method="post" action="/classic/calendar">
                <input type="hidden" name="act" value="task_toggle">
                <input type="hidden" name="day" value="${selectedDay}">
                <input type="hidden" name="id" value="${escAttr(t.id)}">
                <input type="hidden" name="done" value="${t.done ? "0" : "1"}">
                <button type="submit" class="chk-btn${t.done ? " on" : ""}">${t.done ? "&#10003;" : ""}</button>
              </form>
              <span class="item-grow">${esc(t.title)}</span>
              <form method="post" action="/classic/calendar">
                <input type="hidden" name="act" value="task_del">
                <input type="hidden" name="day" value="${selectedDay}">
                <input type="hidden" name="id" value="${escAttr(t.id)}">
                <button type="submit" class="btn btn-ghost btn-xs">&times;</button>
              </form>
            </li>`,
          )
          .join("")}
      </ul>
      <form method="post" action="/classic/calendar" class="row mt8">
        <input type="hidden" name="act" value="task_add">
        <input type="hidden" name="day" value="${selectedDay}">
        <input name="title" type="text" placeholder="Add task for this day…" required class="inp" style="flex:1;min-width:140px">
        <button type="submit" class="btn btn-primary btn-sm">Add</button>
      </form>

      <!-- Events -->
      <h3 class="mt12 mb8">Events (${dayEvents.length})</h3>
      ${
        dayEvents.length
          ? `<ul class="list mb8">${dayEvents
              .map(
                (e) => `<li class="item">
                  <span class="tag tag-rose">${esc(e.time_of_day || "All day")}</span>
                  <span class="item-grow">${esc(e.title)}</span>
                  <form method="post" action="/classic/calendar">
                    <input type="hidden" name="act" value="event_del">
                    <input type="hidden" name="day" value="${selectedDay}">
                    <input type="hidden" name="id" value="${escAttr(e.id)}">
                    <button type="submit" class="btn btn-ghost btn-xs">&times;</button>
                  </form>
                </li>`,
              )
              .join("")}</ul>`
          : ""
      }
      <form method="post" action="/classic/calendar" class="row">
        <input type="hidden" name="act" value="event_add">
        <input type="hidden" name="day" value="${selectedDay}">
        <input name="title" type="text" placeholder="Event title…" required class="inp" style="flex:1;min-width:120px">
        <input name="time" type="time" class="inp" style="width:108px">
        <button type="submit" class="btn btn-sm">Add</button>
      </form>

      <!-- Activities -->
      <h3 class="mt12 mb8">Activities (${dayActs.length})</h3>
      ${
        dayActs.length
          ? `<ul class="list mb8">${dayActs
              .map(
                (a) => `<li class="item">
                  <span class="tag">${esc(CATS[a.category]?.label ?? a.category)}</span>
                  <span class="item-grow">${esc(a.title)}${a.minutes ? ` <span class="muted small">(${hm(a.minutes)})</span>` : ""}</span>
                  <form method="post" action="/classic/calendar">
                    <input type="hidden" name="act" value="act_del">
                    <input type="hidden" name="day" value="${selectedDay}">
                    <input type="hidden" name="id" value="${escAttr(a.id)}">
                    <button type="submit" class="btn btn-ghost btn-xs">&times;</button>
                  </form>
                </li>`,
              )
              .join("")}</ul>`
          : `<p class="muted small mb8">No activities logged.</p>`
      }
      <details>
        <summary>+ Log activity</summary>
        <form method="post" action="/classic/calendar" class="mt8">
          <input type="hidden" name="act" value="act_add">
          <input type="hidden" name="day" value="${selectedDay}">
          <div class="field"><label class="lbl">Title</label><input name="title" required class="inp"></div>
          <div class="g2">
            <div class="field">
              <label class="lbl">Category</label>
              <select name="category" class="inp">
                ${Object.entries(CATS).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join("")}
              </select>
            </div>
            <div class="field"><label class="lbl">Minutes</label><input name="minutes" type="number" min="0" value="30" class="inp"></div>
          </div>
          <button type="submit" class="btn btn-sage btn-sm">Log Activity</button>
        </form>
      </details>

      <!-- Habits for this day -->
      <details class="mt12">
        <summary>Habits (${habits.filter((h) => checkedSet.has(h.id)).length}/${habits.length})</summary>
        <ul class="list mt8">
          ${habits
            .map((h) => {
              const on = checkedSet.has(h.id);
              return `<li class="item${on ? " done" : ""}">
                <form method="post" action="/classic/calendar">
                  <input type="hidden" name="act" value="habit_toggle">
                  <input type="hidden" name="day" value="${selectedDay}">
                  <input type="hidden" name="habit_id" value="${escAttr(h.id)}">
                  <input type="hidden" name="on" value="${on ? "0" : "1"}">
                  <button type="submit" class="chk-btn${on ? " on" : ""}">${on ? "&#10003;" : ""}</button>
                </form>
                <span class="item-grow">${esc(h.title)}</span>
              </li>`;
            })
            .join("")}
        </ul>
      </details>
    </section>

    <!-- Day Mood & Photos -->
    <section class="card">
      <h3 class="mb8">Mood &amp; Photos</h3>
      <div class="mood-grid">
        ${MOODS.map((m) => {
          const on = dayMood?.mood === m.key;
          return `<form method="post" action="/classic/calendar">
            <input type="hidden" name="act" value="mood_set">
            <input type="hidden" name="day" value="${selectedDay}">
            <input type="hidden" name="mood" value="${m.key}">
            <button type="submit" class="mood-btn${on ? " on" : ""}">${moodIconSvg(m.icon, 18)}<span>${esc(m.label)}</span></button>
          </form>`;
        }).join("")}
      </div>
      ${dayMood?.html || dayMood?.note ? `<div class="rt-body mt8">${sanitizeRichHtml(dayMood.html || `<p>${esc(dayMood.note)}</p>`)}</div>` : ""}
      ${
        photos.length
          ? `<div class="photo-grid mt8">${photos
              .map((p) => {
                const url = photoUrls[p.media_id];
                if (!url) return "";
                return `<div class="photo-card">
                  <a href="${escAttr(url)}" target="_blank"><img src="${escAttr(url)}" alt="Day photo"></a>
                  <form method="post" action="/classic/calendar" class="mt4">
                    <input type="hidden" name="act" value="photo_del">
                    <input type="hidden" name="day" value="${selectedDay}">
                    <input type="hidden" name="media_id" value="${escAttr(p.media_id)}">
                    <button type="submit" class="btn btn-xs btn-danger">Remove</button>
                  </form>
                </div>`;
              })
              .join("")}</div>`
          : ""
      }
      <form method="post" action="/classic/calendar" enctype="multipart/form-data" class="mt8">
        <input type="hidden" name="act" value="mood_note">
        <input type="hidden" name="day" value="${selectedDay}">
        <textarea name="note" class="inp" placeholder="Day note…">${esc(stripHtml(dayMood?.html || dayMood?.note || ""))}</textarea>
        <div class="field mt8"><label class="lbl">Add photo</label><input type="file" name="photo" accept="image/*" class="inp"></div>
        <button type="submit" class="btn btn-primary btn-sm">Save</button>
      </form>
    </section>

    ${
      journals.length
        ? `<section class="card">
            <h3 class="mb8">Journal Entries (${journals.length})</h3>
            ${journals
              .map(
                (j) => `<div class="scrap">
                  <strong>${esc(j.title || "Journal")}</strong>
                  <div class="rt-body mt4">${j.html ? sanitizeRichHtml(j.html) : `<p>${esc(j.body)}</p>`}</div>
                </div>`,
              )
              .join("")}
          </section>`
        : ""
    }
  `;

  return { title: "Calendar", body };
}

export async function postCalendar(ctx: ClassicContext, fd: FormData): Promise<Response> {
  const { sb, userId, request } = ctx;
  const act = fStr(fd, "act");
  const day = isYmd(fStr(fd, "day")) ? fStr(fd, "day") : todayYMD();
  const dest = `/calendar?m=${day.slice(0, 7)}&day=${day}`;
  const go = (ok?: string, err?: string) => classicRedirect(request.url, dest, { ok, err });

  try {
    if (act === "task_add") {
      const title = fStr(fd, "title");
      if (title) {
        const { data } = await sb.from("tasks").select("sort_order").eq("day", day).order("sort_order", { ascending: false }).limit(1);
        await sb.from("tasks").insert({ id: crypto.randomUUID(), day, title, done: false, priority: false, sort_order: Number(data?.[0]?.sort_order ?? 0) + 1 });
      }
      return go();
    }
    if (act === "task_toggle") {
      await sb.from("tasks").update({ done: fBool(fd, "done") }).eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "task_del") {
      await sb.from("tasks").delete().eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "event_add") {
      const title = fStr(fd, "title");
      if (title) await sb.from("events").insert({ id: crypto.randomUUID(), day, title, time_of_day: fStr(fd, "time") || null });
      return go("Event added");
    }
    if (act === "event_del") {
      await sb.from("events").delete().eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "act_add") {
      const title = fStr(fd, "title");
      const category = fStr(fd, "category") || "personal";
      const minutes = Math.max(0, Math.round(fNum(fd, "minutes", 0)));
      if (title) {
        await sb.from("activities").insert({
          id: crypto.randomUUID(),
          day,
          category,
          title: title.slice(0, 300),
          minutes,
          offline: !!CATS[category]?.offline,
        });
      }
      return go("Activity logged");
    }
    if (act === "act_del") {
      await sb.from("activities").delete().eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "habit_toggle") {
      const habitId = fStr(fd, "habit_id");
      if (fBool(fd, "on")) {
        await sb.from("habit_checks").upsert({ day, habit_id: habitId }, { onConflict: "user_id,day,habit_id", ignoreDuplicates: true });
      } else {
        await sb.from("habit_checks").delete().eq("day", day).eq("habit_id", habitId);
      }
      return go();
    }
    if (act === "mood_set") {
      await sb.from("day_moods").upsert({ day, mood: fStr(fd, "mood") }, { onConflict: "user_id,day" });
      return go();
    }
    if (act === "mood_note") {
      const raw = fRaw(fd, "note");
      await sb.from("day_moods").upsert({ day, html: simpleTextToRichHtml(raw), note: raw.trim() }, { onConflict: "user_id,day" });
      const photo = fFile(fd, "photo");
      if (photo) {
        const mediaId = await uploadClassicImage(sb, userId, photo);
        const { data: ex } = await sb.from("mood_photos").select("position").eq("day", day).order("position", { ascending: false }).limit(1);
        await sb.from("mood_photos").insert({ day, media_id: mediaId, position: Number(ex?.[0]?.position ?? -1) + 1 });
      }
      return go("Saved");
    }
    if (act === "photo_del") {
      const mediaId = fStr(fd, "media_id");
      await sb.from("mood_photos").delete().eq("day", day).eq("media_id", mediaId);
      await deleteClassicMedia(sb, mediaId);
      return go();
    }
  } catch (e) {
    return go(undefined, e instanceof Error ? e.message : "Could not save.");
  }
  return go();
}
