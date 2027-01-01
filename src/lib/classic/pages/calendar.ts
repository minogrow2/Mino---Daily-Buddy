import { addDays, daysInMonth, fmtDay, fmtMonth, shiftMonth, todayYMD, weekday } from "@/lib/dates";
import { JOURNAL_TYPES, typeLabel } from "@/lib/journal";
import { CATS, ME_TIME, MOODS, MOOD_NOTES, moodOf } from "@/lib/willow/constants";
import { scoreFn } from "@/lib/willow/heat";
import { coreHabits, goalName, hm, level, weekStart } from "@/lib/willow/logic";
import type { Activity, DayMood, EventItem, Habit, JournalEntry, MoodPhoto, Task } from "@/lib/willow/types";
import { esc, escAttr, sanitizeRichHtml, simpleTextToRichHtml, stripHtml } from "../html";
import { deleteClassicMedia, resolveClassicMediaUrls, uploadClassicImage } from "../media";
import { classicRedirect, moodIconSvg } from "../shell";
import { fBool, fFile, fNum, fRaw, fStr, isYm, isYmd, type ClassicContext, type ClassicPageResult } from "../types";

function parseYear(raw: string | null, fallback: number): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 2000 && n <= 2100 ? n : fallback;
}

function calHref(opts: { mode: "year" | "month"; m: string; y: number; day: string }): string {
  return `/calendar?mode=${opts.mode}&m=${opts.m}&y=${opts.y}&day=${opts.day}`;
}

function calHidden(opts: { mode: "year" | "month"; m: string; y: number; day: string }): string {
  return `<input type="hidden" name="mode" value="${opts.mode}"><input type="hidden" name="m" value="${opts.m}"><input type="hidden" name="y" value="${opts.y}"><input type="hidden" name="day" value="${opts.day}">`;
}

export async function renderCalendar(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { sb, searchParams } = ctx;
  const today = todayYMD();
  const thisYear = Number(today.slice(0, 4));
  const mode: "year" | "month" = searchParams.get("mode") === "year" ? "year" : "month";
  const dayParam = searchParams.get("day") ?? "";
  const selectedDay = isYmd(dayParam) ? dayParam : today;
  const mParam = searchParams.get("m") ?? "";
  const month = isYm(mParam) ? mParam : selectedDay.slice(0, 7);
  const viewYear = parseYear(searchParams.get("y"), Number(month.slice(0, 4)));

  const yrFrom = `${viewYear}-01-01`;
  const yrTo = `${viewYear}-12-31`;
  const navState = { mode, m: month, y: viewYear, day: selectedDay };
  const hiddenState = calHidden(navState);

  const [
    yrActsRes,
    yrChecksRes,
    yrJournalRes,
    yrTechRes,
    yrPrioRes,
    dTasksRes,
    dEventsRes,
    dMoodRes,
    dActsRes,
    dHabitsRes,
    dChecksRes,
    dPhotosRes,
    dJournalRes,
    dSleepRes,
  ] = await Promise.all([
    sb.from("activities").select("day").gte("day", yrFrom).lte("day", yrTo),
    sb.from("habit_checks").select("day").gte("day", yrFrom).lte("day", yrTo),
    sb.from("journal_entries").select("day").gte("day", yrFrom).lte("day", yrTo),
    sb.from("project_logs").select("day").gte("day", yrFrom).lte("day", yrTo),
    sb.from("tasks").select("day").eq("priority", true).eq("done", true).eq("demo", false).gte("day", yrFrom).lte("day", yrTo),
    sb.from("tasks").select("id,day,title,done,priority,sort_order").eq("day", selectedDay).order("sort_order"),
    sb.from("events").select("id,day,title,time_of_day").eq("day", selectedDay),
    sb.from("day_moods").select("day,mood,note,html").eq("day", selectedDay).maybeSingle(),
    sb.from("activities").select("id,day,category,goal_id,title,minutes,offline,note,checklist,me_key").eq("day", selectedDay),
    sb.from("habits").select("id,title,grp,custom,sort_order").order("sort_order"),
    sb.from("habit_checks").select("habit_id").eq("day", selectedDay),
    sb.from("mood_photos").select("day,media_id,position").eq("day", selectedDay).order("position"),
    sb.from("journal_entries").select("id,day,type,title,body,html,tags,favorite").eq("day", selectedDay).order("created_at", { ascending: false }),
    sb.from("sleep_entries").select("day,minutes,note").eq("day", selectedDay).maybeSingle(),
  ]);

  const scoreOf = scoreFn({
    activityDays: (yrActsRes.data ?? []).map((r) => String(r.day)),
    checkDays: (yrChecksRes.data ?? []).map((r) => String(r.day)),
    journalDays: (yrJournalRes.data ?? []).map((r) => String(r.day)),
    techDays: (yrTechRes.data ?? []).map((r) => String(r.day)),
    priorityDays: (yrPrioRes.data ?? []).map((r) => String(r.day)),
  });

  const dayTasks = (dTasksRes.data ?? []) as Task[];
  const dayEvents = (dEventsRes.data ?? []) as EventItem[];
  const dayMood = (dMoodRes.data ?? null) as DayMood | null;
  const dayActs = (dActsRes.data ?? []) as Activity[];
  const allHabits = (dHabitsRes.data ?? []) as Habit[];
  const core = coreHabits(allHabits);
  const glowHabits = allHabits.filter((h) => h.grp === "glow");
  const checkedSet = new Set(((dChecksRes.data ?? []) as { habit_id: string }[]).map((r) => r.habit_id));
  const photos = (dPhotosRes.data ?? []) as MoodPhoto[];
  const journals = (dJournalRes.data ?? []) as JournalEntry[];
  const daySleep = (dSleepRes.data ?? null) as { day: string; minutes: number; note: string } | null;
  const photoUrls = await resolveClassicMediaUrls(
    sb,
    photos.map((p) => p.media_id),
  );

  const manualActs = dayActs.filter((a) => !a.me_key);
  const meKeys = new Set(dayActs.filter((a) => a.me_key).map((a) => a.me_key));
  const moodObj = moodOf(dayMood?.mood);
  const moodHint = dayMood?.mood ? MOOD_NOTES[dayMood.mood] : null;

  // Day summary chips (exact parity with DayPanel.tsx)
  const dayScore = dayActs.length + checkedSet.size + journals.length;
  const coreDone = core.filter((h) => checkedSet.has(h.id)).length;
  const learnMin = dayActs.filter((a) => CATS[a.category]?.learn).reduce((s, a) => s + a.minutes, 0);
  const workedGoals = Array.from(
    new Set(dayActs.map((a) => a.goal_id).filter((g): g is string => !!g)),
  )
    .map((g) => goalName(g))
    .filter(Boolean);
  const summaryChips = [
    `${dayScore} ${dayScore === 1 ? "thing" : "things"} logged`,
    `${coreDone} of ${core.length} habits`,
    learnMin ? `${hm(learnMin)} learning` : "No learning time",
    workedGoals.length ? workedGoals.join(", ") : "No goal work",
  ];

  // Build Year or Month grid
  let calGridHtml = "";
  let calNavHtml = "";
  if (mode === "year") {
    const jan1 = `${viewYear}-01-01`;
    const dec31 = `${viewYear}-12-31`;
    const gridDays: string[] = [];
    for (let cur = weekStart(jan1); cur <= addDays(weekStart(dec31), 6); cur = addDays(cur, 1)) {
      gridDays.push(cur);
    }
    const cols = Math.ceil(gridDays.length / 7);
    const rowsHtml = Array.from({ length: 7 }, (_, rowIdx) => {
      const tds = Array.from({ length: cols }, (_, colIdx) => {
        const d = gridDays[colIdx * 7 + rowIdx];
        if (!d || d < jan1 || d > dec31) return `<td></td>`;
        const lv = level(scoreOf(d));
        const cls = `heat-c${lv ? ` l${lv}` : ""}${d === today ? " today" : ""}${d === selectedDay ? " selected" : ""}${d > today ? " future" : ""}`;
        const href = calHref({ mode: "year", m: d.slice(0, 7), y: viewYear, day: d });
        return `<td><a href="${href}" data-pick-day="1" class="${cls}" title="${d}"></a></td>`;
      }).join("");
      return `<tr>${tds}</tr>`;
    }).join("");

    calGridHtml = `<div class="heat-scroll"><table class="heat-tbl"><tbody>${rowsHtml}</tbody></table></div>`;
    calNavHtml = `
      <div class="between mt8">
        <a href="${calHref({ mode: "year", m: `${viewYear - 1}-01`, y: viewYear - 1, day: selectedDay })}" class="btn btn-xs">&larr; ${viewYear - 1}</a>
        <strong>${viewYear}</strong>
        ${
          viewYear < thisYear
            ? `<a href="${calHref({ mode: "year", m: `${viewYear + 1}-01`, y: viewYear + 1, day: selectedDay })}" class="btn btn-xs">${viewYear + 1} &rarr;</a>`
            : `<a href="${calHref({ mode: "year", m: today.slice(0, 7), y: thisYear, day: today })}" class="btn btn-xs">Today</a>`
        }
      </div>
    `;
  } else {
    const first = `${month}-01`;
    const lead = (weekday(first) + 6) % 7; // Mon..Sun matching modern CalendarView
    const totalDays = daysInMonth(first);
    const prevM = shiftMonth(month, -1);
    const nextM = shiftMonth(month, 1);

    const cellsHtml =
      Array.from({ length: lead }, () => `<span class="cal-cell blank"></span>`).join("") +
      Array.from({ length: totalDays }, (_, i) => {
        const d = `${month}-${String(i + 1).padStart(2, "0")}`;
        const lv = level(scoreOf(d));
        const cls = `cal-cell${lv ? ` l${lv}` : ""}${d === today ? " today" : ""}${d === selectedDay ? " selected" : ""}`;
        const href = calHref({ mode: "month", m: month, y: Number(month.slice(0, 4)), day: d });
        return `<a href="${href}" data-pick-day="1" class="${cls}"><span>${i + 1}</span></a>`;
      }).join("");

    calGridHtml = `
      <div class="cal-grid">
        ${["M", "T", "W", "T", "F", "S", "S"].map((d) => `<span class="cal-dow">${d}</span>`).join("")}
        ${cellsHtml}
      </div>
    `;
    calNavHtml = `
      <div class="between mt8">
        <a href="${calHref({ mode: "month", m: prevM, y: Number(prevM.slice(0, 4)), day: selectedDay })}" class="btn btn-xs">&larr; Prev</a>
        <strong>${esc(fmtMonth(first))}</strong>
        <div class="row" style="margin-bottom:0">
          <a href="${calHref({ mode: "month", m: today.slice(0, 7), y: thisYear, day: today })}" class="btn btn-xs" style="margin-bottom:0">Today</a>
          <a href="${calHref({ mode: "month", m: nextM, y: Number(nextM.slice(0, 4)), day: selectedDay })}" class="btn btn-xs" style="margin-bottom:0">Next &rarr;</a>
        </div>
      </div>
    `;
  }

  const legendHtml = `
    <div class="cal-legend">
      <span>Less</span>
      <i style="background:var(--hp0)"></i>
      <i style="background:var(--hp1)"></i>
      <i style="background:var(--hp2)"></i>
      <i style="background:var(--hp3)"></i>
      <i style="background:var(--hp4)"></i>
      <span>More</span>
    </div>
  `;

  const body = `
    <section class="card">
      <div class="card-head">
        <div>
          <span class="eyebrow">Activity intensity</span>
          <h1>Calendar</h1>
        </div>
        <div class="row" style="margin-bottom:0">
          <a href="${calHref({ mode: "year", m: month, y: viewYear, day: selectedDay })}" class="btn btn-xs${mode === "year" ? " btn-primary" : ""}" style="margin-bottom:0">Year</a>
          <a href="${calHref({ mode: "month", m: month, y: Number(month.slice(0, 4)), day: selectedDay })}" class="btn btn-xs${mode === "month" ? " btn-primary" : ""}" style="margin-bottom:0">Month</a>
        </div>
      </div>
      ${calGridHtml}
      ${legendHtml}
      ${calNavHtml}
    </section>

    <!-- Day Header + Summary Chips -->
    <section class="card" id="day-panel">
      <div class="card-head">
        <div>
          <span class="eyebrow">${selectedDay === today ? "Today's page" : "Day page"}</span>
          <h2>${esc(fmtDay(selectedDay, { weekday: "short", month: "long", day: "numeric", year: "numeric" }))}</h2>
        </div>
        ${moodObj ? `<span class="tag tag-rose">${esc(moodObj.label)}</span>` : ""}
      </div>
      <div class="day-chips" style="margin-bottom:0">
        ${summaryChips.map((s) => `<span class="day-chip">${esc(s)}</span>`).join("")}
      </div>
    </section>

    <!-- Mood & Explanation (before Daily Checklist, matching modern Calendar) -->
    <section class="card">
      <div class="card-head">
        <h3>Mood</h3>
        ${moodObj ? `<span class="tag tag-rose">${esc(moodObj.label)}</span>` : ""}
      </div>
      <div class="mood-grid">
        ${MOODS.map((m) => {
          const on = dayMood?.mood === m.key;
          const longCls = m.label.length >= 11 ? " mood-long" : "";
          return `<form method="post" action="/classic/calendar">
            <input type="hidden" name="act" value="mood_set">
            ${hiddenState}
            <input type="hidden" name="mood" value="${m.key}">
            <button type="submit" class="mood-btn${on ? " on" : ""}${longCls}">${moodIconSvg(m.icon, 18)}<span>${esc(m.label)}</span></button>
          </form>`;
        }).join("")}
      </div>
      ${moodHint ? `<p class="xs rose mt8">${esc(moodHint)}</p>` : ""}
      ${dayMood?.html || dayMood?.note ? `<div class="rt-body mt8">${sanitizeRichHtml(dayMood.html || `<p>${esc(dayMood.note)}</p>`)}</div>` : ""}
      <form method="post" action="/classic/calendar" class="mt8">
        <input type="hidden" name="act" value="mood_note">
        ${hiddenState}
        <textarea name="note" class="inp" placeholder="What is behind this mood?">${esc(stripHtml(dayMood?.html || dayMood?.note || ""))}</textarea>
        <div class="mt8"><button type="submit" class="btn btn-primary btn-sm">Save Note</button></div>
      </form>
    </section>

    <!-- Photos -->
    <section class="card">
      <div class="card-head">
        <h3>Photos</h3>
        ${photos.length ? `<span class="tag">${photos.length}</span>` : ""}
      </div>
      ${
        photos.length
          ? `<div class="photo-grid mb8">${photos
              .map((p) => {
                const url = photoUrls[p.media_id];
                if (!url) return "";
                return `<div class="photo-card">
                  <a href="${escAttr(url)}" target="_blank"><img src="${escAttr(url)}" alt="Day photo"></a>
                  <form method="post" action="/classic/calendar" class="mt4" data-confirm="Remove this photo?">
                    <input type="hidden" name="act" value="photo_del">
                    ${hiddenState}
                    <input type="hidden" name="media_id" value="${escAttr(p.media_id)}">
                    <button type="submit" class="btn btn-xs btn-danger">Remove</button>
                  </form>
                </div>`;
              })
              .join("")}</div>`
          : `<p class="muted small mb8">No photo for this day yet.</p>`
      }
      <details>
        <summary>+ Add photo</summary>
        <form method="post" action="/classic/calendar" enctype="multipart/form-data" class="mt8">
          <input type="hidden" name="act" value="photo_add">
          ${hiddenState}
          <input type="file" name="photo" accept="image/*" required class="inp">
          <div class="mt8"><button type="submit" class="btn btn-primary btn-sm">Upload Photo</button></div>
        </form>
      </details>
    </section>

    <!-- Daily Checklist (separate card) -->
    <section class="card">
      <div class="card-head">
        <h3>Daily Checklist</h3>
        <span class="tag tag-good">${coreDone}/${core.length}</span>
      </div>
      ${
        core.length
          ? `<ul class="list">${core
              .map((h) => {
                const on = checkedSet.has(h.id);
                return `<li class="item${on ? " done" : ""}">
                  <form method="post" action="/classic/calendar">
                    <input type="hidden" name="act" value="habit_toggle">
                    ${hiddenState}
                    <input type="hidden" name="habit_id" value="${escAttr(h.id)}">
                    <input type="hidden" name="on" value="${on ? "0" : "1"}">
                    <button type="submit" class="chk-btn${on ? " on" : ""}" aria-label="Toggle ${escAttr(h.title)}">${on ? "&#10003;" : ""}</button>
                  </form>
                  <span class="item-grow">${esc(h.title)}</span>
                </li>`;
              })
              .join("")}</ul>`
          : `<p class="muted small">No habits yet.</p>`
      }
    </section>

    ${
      glowHabits.length
        ? `<!-- Self Care (separate card) -->
          <section class="card">
            <div class="card-head">
              <h3>Self Care</h3>
              <span class="tag tag-rose">${glowHabits.filter((h) => checkedSet.has(h.id)).length}/${glowHabits.length}</span>
            </div>
            <ul class="list">${glowHabits
              .map((h) => {
                const on = checkedSet.has(h.id);
                return `<li class="item${on ? " done" : ""}">
                  <form method="post" action="/classic/calendar">
                    <input type="hidden" name="act" value="habit_toggle">
                    ${hiddenState}
                    <input type="hidden" name="habit_id" value="${escAttr(h.id)}">
                    <input type="hidden" name="on" value="${on ? "0" : "1"}">
                    <button type="submit" class="chk-btn${on ? " on" : ""}" aria-label="Toggle ${escAttr(h.title)}">${on ? "&#10003;" : ""}</button>
                  </form>
                  <span class="item-grow">${esc(h.title)}</span>
                </li>`;
              })
              .join("")}</ul>
          </section>`
        : ""
    }

    <!-- Me Time (separate card) -->
    <section class="card">
      <div class="card-head">
        <h3>Me Time</h3>
        <span class="tag">${meKeys.size}/${ME_TIME.length}</span>
      </div>
      <div class="me-grid">
        ${ME_TIME.map((m) => {
          const on = meKeys.has(m.key);
          return `<form method="post" action="/classic/calendar">
            <input type="hidden" name="act" value="me_toggle">
            ${hiddenState}
            <input type="hidden" name="key" value="${m.key}">
            <input type="hidden" name="on" value="${on ? "0" : "1"}">
            <button type="submit" class="me-chip${on ? " on" : ""}"><span>${esc(m.label)}</span><span>${on ? "&#10003;" : "+"}</span></button>
          </form>`;
        }).join("")}
      </div>
    </section>

    <!-- Tasks (separate card) -->
    <section class="card">
      <div class="card-head">
        <h3>Tasks</h3>
        <span class="tag">${dayTasks.filter((t) => t.done).length}/${dayTasks.length}</span>
      </div>
      ${
        dayTasks.length
          ? `<ul class="list">${dayTasks
              .map(
                (t) => `<li class="item${t.done ? " done" : ""}">
                  <form method="post" action="/classic/calendar">
                    <input type="hidden" name="act" value="task_toggle">
                    ${hiddenState}
                    <input type="hidden" name="id" value="${escAttr(t.id)}">
                    <input type="hidden" name="done" value="${t.done ? "0" : "1"}">
                    <button type="submit" class="chk-btn${t.done ? " on" : ""}" aria-label="Toggle task">${t.done ? "&#10003;" : ""}</button>
                  </form>
                  <span class="item-grow">${esc(t.title)}</span>
                  <form method="post" action="/classic/calendar">
                    <input type="hidden" name="act" value="task_star">
                    ${hiddenState}
                    <input type="hidden" name="id" value="${escAttr(t.id)}">
                    <input type="hidden" name="priority" value="${t.priority ? "0" : "1"}">
                    <button type="submit" class="star-btn${t.priority ? " on" : ""}" aria-label="Priority">${t.priority ? "&#9733;" : "&#9734;"}</button>
                  </form>
                  <form method="post" action="/classic/calendar">
                    <input type="hidden" name="act" value="task_del">
                    ${hiddenState}
                    <input type="hidden" name="id" value="${escAttr(t.id)}">
                    <button type="submit" class="btn btn-ghost btn-xs" aria-label="Delete">&times;</button>
                  </form>
                </li>`,
              )
              .join("")}</ul>`
          : `<p class="muted small">No tasks on this day.</p>`
      }
      <form method="post" action="/classic/calendar" class="row mt8">
        <input type="hidden" name="act" value="task_add">
        ${hiddenState}
        <input name="title" type="text" placeholder="Add task for this day…" required class="inp" style="flex:1;min-width:130px">
        <button type="submit" class="btn btn-primary btn-sm">Add</button>
      </form>
    </section>

    <!-- Events (separate card) -->
    <section class="card">
      <div class="card-head">
        <h3>Events</h3>
        <span class="tag">${dayEvents.length}</span>
      </div>
      ${
        dayEvents.length
          ? `<ul class="list mb8">${dayEvents
              .map(
                (e) => `<li class="item">
                  <span class="tag tag-rose">${esc(e.time_of_day || "All day")}</span>
                  <span class="item-grow">${esc(e.title)}</span>
                  <form method="post" action="/classic/calendar">
                    <input type="hidden" name="act" value="event_del">
                    ${hiddenState}
                    <input type="hidden" name="id" value="${escAttr(e.id)}">
                    <button type="submit" class="btn btn-ghost btn-xs">&times;</button>
                  </form>
                </li>`,
              )
              .join("")}</ul>`
          : ""
      }
      <form method="post" action="/classic/calendar" class="stack">
        <input type="hidden" name="act" value="event_add">
        ${hiddenState}
        <input name="title" type="text" placeholder="Event title…" required class="inp">
        <div class="row">
          <input name="time" type="time" class="inp" style="flex:1;min-width:120px">
          <button type="submit" class="btn btn-sm">Add Event</button>
        </div>
      </form>
    </section>

    <!-- Activities (separate card) -->
    <section class="card">
      <div class="card-head">
        <h3>Activities</h3>
        <span class="tag">${manualActs.length}</span>
      </div>
      ${
        manualActs.length
          ? `<ul class="list mb8">${manualActs
              .map(
                (a) => `<li class="item">
                  <span class="tag">${esc(CATS[a.category]?.label ?? a.category)}</span>
                  <span class="item-grow">${esc(a.title)}${a.minutes ? ` <span class="muted xs">(${hm(a.minutes)})</span>` : ""}</span>
                  <form method="post" action="/classic/calendar">
                    <input type="hidden" name="act" value="act_del">
                    ${hiddenState}
                    <input type="hidden" name="id" value="${escAttr(a.id)}">
                    <button type="submit" class="btn btn-ghost btn-xs">&times;</button>
                  </form>
                </li>`,
              )
              .join("")}</ul>`
          : `<p class="muted small mb8">Nothing logged yet.</p>`
      }
      <details>
        <summary>+ Log activity</summary>
        <form method="post" action="/classic/calendar" class="mt8">
          <input type="hidden" name="act" value="act_add">
          ${hiddenState}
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
    </section>

    <!-- Journal -->
    <section class="card">
      <div class="card-head">
        <h3>Journal</h3>
        <span class="tag">${journals.length}</span>
      </div>
      ${
        journals.length
          ? journals
              .map(
                (j) => `<div class="scrap">
                  <div class="between mb4">
                    <div>
                      <strong>${esc(j.title || "Entry")}</strong>
                      <span class="tag tag-rose">${esc(typeLabel(j.type))}</span>
                    </div>
                    <div class="row" style="margin-bottom:0">
                      <a href="/journal?edit=${encodeURIComponent(j.id)}" class="btn btn-xs" style="margin-bottom:0">Edit</a>
                      <form method="post" action="/classic/calendar" data-confirm="Delete this journal entry?">
                        <input type="hidden" name="act" value="journal_del">
                        ${hiddenState}
                        <input type="hidden" name="id" value="${escAttr(j.id)}">
                        <button type="submit" class="btn btn-xs btn-danger" style="margin-bottom:0">&times;</button>
                      </form>
                    </div>
                  </div>
                  <div class="rt-body mt4">${j.html ? sanitizeRichHtml(j.html) : `<p>${esc(j.body).replace(/\n/g, "<br>")}</p>`}</div>
                </div>`,
              )
              .join("")
          : `<p class="muted small mb8">No journal entry yet.</p>`
      }
      <details>
        <summary>+ Add journal entry</summary>
        <form method="post" action="/classic/calendar" class="mt8">
          <input type="hidden" name="act" value="journal_add">
          ${hiddenState}
          <div class="field">
            <label class="lbl">Type</label>
            <select name="type" class="inp">
              ${JOURNAL_TYPES.map(([k, lbl]) => `<option value="${k}">${esc(lbl)}</option>`).join("")}
            </select>
          </div>
          <div class="field"><label class="lbl">Title</label><input name="title" placeholder="Entry title…" class="inp"></div>
          <div class="field"><label class="lbl">Entry</label><textarea name="body" required class="inp" placeholder="Write your thoughts…"></textarea></div>
          <button type="submit" class="btn btn-primary btn-sm">Save Entry</button>
        </form>
      </details>
    </section>

    <!-- Sleep -->
    <section class="card">
      <div class="card-head">
        <h3>Sleep</h3>
        ${daySleep ? `<span class="tag">${esc(hm(daySleep.minutes))}</span>` : ""}
      </div>
      ${
        daySleep
          ? `<p class="small mb8"><strong>${esc(hm(daySleep.minutes))}</strong>${daySleep.note ? ` · ${esc(daySleep.note)}` : ""}</p>`
          : `<p class="muted small mb8">Not logged yet.</p>`
      }
      <details>
        <summary>${daySleep ? "Edit sleep" : "+ Log sleep"}</summary>
        <form method="post" action="/classic/calendar" class="mt8">
          <input type="hidden" name="act" value="sleep_save">
          ${hiddenState}
          <div class="g2">
            <div class="field"><label class="lbl">Hours</label><input name="hours" type="number" min="0" max="24" value="${daySleep ? Math.floor(daySleep.minutes / 60) : 7}" required class="inp"></div>
            <div class="field"><label class="lbl">Minutes</label><input name="mins" type="number" min="0" max="59" value="${daySleep ? daySleep.minutes % 60 : 30}" class="inp"></div>
          </div>
          <div class="field"><label class="lbl">Note</label><input name="note" value="${escAttr(daySleep?.note ?? "")}" placeholder="How did you sleep?" class="inp"></div>
          <button type="submit" class="btn btn-primary btn-sm">Save Sleep</button>
        </form>
        ${
          daySleep
            ? `<form method="post" action="/classic/calendar" class="mt8" data-confirm="Remove sleep entry for this day?">
                <input type="hidden" name="act" value="sleep_del">
                ${hiddenState}
                <button type="submit" class="btn btn-xs btn-danger">Remove</button>
              </form>`
            : ""
        }
      </details>
    </section>
  `;

  return { title: "Calendar", body };
}

export async function postCalendar(ctx: ClassicContext, fd: FormData): Promise<Response> {
  const { sb, userId, request } = ctx;
  const act = fStr(fd, "act");
  const day = isYmd(fStr(fd, "day")) ? fStr(fd, "day") : todayYMD();
  const mode: "year" | "month" = fStr(fd, "mode") === "year" ? "year" : "month";
  const m = isYm(fStr(fd, "m")) ? fStr(fd, "m") : day.slice(0, 7);
  const y = parseYear(fStr(fd, "y") || null, Number(m.slice(0, 4)));
  const dest = calHref({ mode, m, y, day });
  const go = (ok?: string, err?: string) => classicRedirect(request.url, dest, { ok, err });

  try {
    if (act === "task_add") {
      const title = fStr(fd, "title");
      if (title) {
        const { data } = await sb.from("tasks").select("sort_order").eq("day", day).order("sort_order", { ascending: false }).limit(1);
        const { error } = await sb.from("tasks").insert({ id: crypto.randomUUID(), day, title, done: false, priority: false, sort_order: Number(data?.[0]?.sort_order ?? 0) + 1 });
        if (error) throw new Error(error.message);
      }
      return go();
    }
    if (act === "task_toggle") {
      const { error } = await sb.from("tasks").update({ done: fBool(fd, "done") }).eq("id", fStr(fd, "id"));
      if (error) throw new Error(error.message);
      return go();
    }
    if (act === "task_star") {
      const priority = fBool(fd, "priority");
      if (priority) {
        const { data } = await sb.from("tasks").select("id").eq("day", day).eq("priority", true);
        if ((data?.length ?? 0) >= 3) {
          return go(undefined, "You can star up to 3 priorities per day.");
        }
      }
      const { error } = await sb.from("tasks").update({ priority }).eq("id", fStr(fd, "id"));
      if (error) throw new Error(error.message);
      return go();
    }
    if (act === "task_del") {
      await sb.from("tasks").delete().eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "event_add") {
      const title = fStr(fd, "title");
      if (title) {
        const { error } = await sb.from("events").insert({ id: crypto.randomUUID(), day, title, time_of_day: fStr(fd, "time") || null });
        if (error) throw new Error(error.message);
      }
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
        const { error } = await sb.from("activities").insert({
          id: crypto.randomUUID(),
          day,
          category,
          title: title.slice(0, 300),
          minutes,
          offline: !!CATS[category]?.offline,
        });
        if (error) throw new Error(error.message);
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
        const { error } = await sb.from("habit_checks").upsert({ day, habit_id: habitId }, { onConflict: "user_id,day,habit_id", ignoreDuplicates: true });
        if (error) throw new Error(error.message);
      } else {
        const { error } = await sb.from("habit_checks").delete().eq("day", day).eq("habit_id", habitId);
        if (error) throw new Error(error.message);
      }
      return go();
    }
    if (act === "me_toggle") {
      const key = fStr(fd, "key");
      if (fBool(fd, "on")) {
        const item = ME_TIME.find((it) => it.key === key);
        if (item) {
          const { error } = await sb.from("activities").insert({
            id: crypto.randomUUID(),
            day,
            category: item.category,
            title: item.label,
            minutes: 0,
            offline: !!CATS[item.category]?.offline,
            me_key: key,
          });
          if (error) throw new Error(error.message);
        }
      } else {
        const { error } = await sb.from("activities").delete().eq("day", day).eq("me_key", key);
        if (error) throw new Error(error.message);
      }
      return go();
    }
    if (act === "mood_set") {
      const { error } = await sb.from("day_moods").upsert({ day, mood: fStr(fd, "mood") }, { onConflict: "user_id,day" });
      if (error) throw new Error(error.message);
      return go();
    }
    if (act === "mood_note") {
      const raw = fRaw(fd, "note");
      const { error } = await sb.from("day_moods").upsert({ day, html: simpleTextToRichHtml(raw), note: raw.trim() }, { onConflict: "user_id,day" });
      if (error) throw new Error(error.message);
      return go("Note saved");
    }
    if (act === "photo_add") {
      const photo = fFile(fd, "photo");
      if (photo) {
        const mediaId = await uploadClassicImage(sb, userId, photo);
        const { data: ex } = await sb.from("mood_photos").select("position").eq("day", day).order("position", { ascending: false }).limit(1);
        await sb.from("mood_photos").insert({ day, media_id: mediaId, position: Number(ex?.[0]?.position ?? -1) + 1 });
        return go("Photo uploaded");
      }
      return go();
    }
    if (act === "photo_del") {
      const mediaId = fStr(fd, "media_id");
      await sb.from("mood_photos").delete().eq("day", day).eq("media_id", mediaId);
      await deleteClassicMedia(sb, mediaId);
      return go();
    }
    if (act === "journal_add") {
      const bodyText = fRaw(fd, "body").trim();
      if (bodyText) {
        const { error } = await sb.from("journal_entries").insert({
          id: crypto.randomUUID(),
          day,
          type: fStr(fd, "type") || "daily",
          title: fStr(fd, "title").slice(0, 300),
          body: bodyText,
          html: simpleTextToRichHtml(bodyText),
          tags: [],
          favorite: false,
        });
        if (error) throw new Error(error.message);
      }
      return go("Journal entry saved");
    }
    if (act === "journal_del") {
      await sb.from("journal_entries").delete().eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "sleep_save") {
      const hours = Math.max(0, Math.min(24, Math.floor(fNum(fd, "hours", 0))));
      const mins = Math.max(0, Math.min(59, Math.floor(fNum(fd, "mins", 0))));
      const total = Math.max(1, hours * 60 + mins);
      const note = fStr(fd, "note").slice(0, 400);
      const { error } = await sb.from("sleep_entries").upsert({ day, minutes: total, note }, { onConflict: "user_id,day" });
      if (error) throw new Error(error.message);
      return go("Sleep saved");
    }
    if (act === "sleep_del") {
      const { error } = await sb.from("sleep_entries").delete().eq("day", day);
      if (error) throw new Error(error.message);
      return go("Sleep removed");
    }
    if (act === "screen_save") {
      const total = Math.max(0, Math.round(fNum(fd, "total", 0)));
      const social = Math.max(0, Math.round(fNum(fd, "social", 0)));
      const { error } = await sb.from("screen_days").upsert({ day, total_minutes: total, social_minutes: social }, { onConflict: "user_id,day" });
      if (error) throw new Error(error.message);
      return go("Screen time saved");
    }
  } catch (e) {
    return go(undefined, e instanceof Error ? e.message : "Could not save.");
  }
  return go();
}
