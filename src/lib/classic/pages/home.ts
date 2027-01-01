import {
  addDays,
  daysInMonth,
  fmtDay,
  fmtMonth,
  shiftMonth,
  todayYMD,
  weekday,
} from "@/lib/dates";
import { CATS, DEFAULT_HABITS, GOAL_CAT, GOAL_TINT, GOALS, MOODS, moodOf } from "@/lib/willow/constants";
import { scoreFn } from "@/lib/willow/heat";
import { checkedOn, coreHabits, level, weekStart, willowContext } from "@/lib/willow/logic";
import type { Activity, ChatMsg, DayMood, EventItem, Habit, HabitCheck, HomeData, JournalEntry, Milestone, MoodPhoto, Task } from "@/lib/willow/types";
import { esc, escAttr, sanitizeRichHtml, simpleTextToRichHtml, stripHtml } from "../html";
import { deleteClassicMedia, resolveClassicMediaUrls, uploadClassicImage } from "../media";
import { classicRedirect, moodIconSvg } from "../shell";
import { fBool, fFile, fRaw, fStr, isYm, type ClassicContext, type ClassicPageResult } from "../types";

function greetingPH(): string {
  const h = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", hour: "numeric", hour12: false }).format(new Date()),
  );
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function timePH(): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date());
}

function monthEnd(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${ym}-${String(last).padStart(2, "0")}`;
}

export async function renderHome(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { sb, searchParams, settings } = ctx;
  const today = todayYMD();
  const ymParam = searchParams.get("m") ?? "";
  const month = isYm(ymParam) ? ymParam : today.slice(0, 7);
  const year = Number(today.slice(0, 4));
  const first = `${month}-01`;
  const last = monthEnd(month);
  const wkFrom = weekStart(today);
  const from = [wkFrom, first, today].sort()[0];
  const to = [today, last].sort().reverse()[0];
  const yrFrom = `${year}-01-01`;
  const yrTo = `${year}-12-31`;

  const [
    habitsRes,
    checksRes,
    tasksRes,
    eventsRes,
    actsRes,
    moodsRes,
    photosRes,
    chatRes,
    yrActsRes,
    yrChecksRes,
    yrJournalRes,
    yrTechRes,
    yrPrioRes,
  ] = await Promise.all([
    sb.from("habits").select("id,title,grp,custom,sort_order").order("sort_order"),
    sb.from("habit_checks").select("day,habit_id").gte("day", wkFrom).lte("day", today),
    sb.from("tasks").select("id,day,title,done,priority,sort_order").gte("day", from).lte("day", to).order("sort_order"),
    sb.from("events").select("id,day,title,time_of_day").gte("day", from).lte("day", to),
    sb.from("activities").select("id,day,category,goal_id,title,minutes,offline,note,checklist,me_key").gte("day", from).lte("day", to),
    sb.from("day_moods").select("day,mood,note,html").gte("day", first).lte("day", last),
    sb.from("mood_photos").select("day,media_id,position").eq("day", today).order("position"),
    sb.from("chat_messages").select("id,role,body,created_at").order("created_at", { ascending: false }).limit(24),
    sb.from("activities").select("day").gte("day", yrFrom).lte("day", yrTo),
    sb.from("habit_checks").select("day").gte("day", yrFrom).lte("day", yrTo),
    sb.from("journal_entries").select("day").gte("day", yrFrom).lte("day", yrTo),
    sb.from("project_logs").select("day").gte("day", yrFrom).lte("day", yrTo),
    sb.from("tasks").select("day").eq("priority", true).eq("done", true).eq("demo", false).gte("day", yrFrom).lte("day", yrTo),
  ]);

  let habits = (habitsRes.data ?? []) as Habit[];
  if (!habits.length) {
    const seed = DEFAULT_HABITS.map((h, i) => ({
      id: h.id,
      title: h.title,
      grp: h.grp,
      custom: false,
      sort_order: i + 1,
    }));
    await sb.from("habits").insert(seed);
    habits = seed;
  }

  const checks = (checksRes.data ?? []) as HabitCheck[];
  const tasks = (tasksRes.data ?? []) as Task[];
  const events = (eventsRes.data ?? []) as EventItem[];
  const acts = (actsRes.data ?? []) as Activity[];
  const moods = (moodsRes.data ?? []) as DayMood[];
  const photos = (photosRes.data ?? []) as MoodPhoto[];
  const chat = ((chatRes.data ?? []) as ChatMsg[]).reverse();

  const photoUrls = await resolveClassicMediaUrls(
    sb,
    photos.map((p) => p.media_id),
  );

  const core = coreHabits(habits);
  const checkedToday = checkedOn(checks, today);
  const todayTasks = tasks.filter((t) => t.day === today);
  const priorities = todayTasks.filter((t) => t.priority);
  const todayEvents = events.filter((e) => e.day === today);
  const todayMood = moods.find((m) => m.day === today) ?? null;

  // Weekly 7 days (Mon..Sun)
  const wkDays = Array.from({ length: 7 }, (_, i) => addDays(wkFrom, i));
  const dowLabels = ["M", "T", "W", "T", "F", "S", "S"];
  const goalDoneSet = new Set(
    acts.filter((a) => a.goal_id && a.day >= wkFrom && a.day <= today).map((a) => `${a.goal_id}:${a.day}`),
  );

  // Year heatmap
  const scoreOf = scoreFn({
    activityDays: (yrActsRes.data ?? []).map((r) => String(r.day)),
    checkDays: (yrChecksRes.data ?? []).map((r) => String(r.day)),
    journalDays: (yrJournalRes.data ?? []).map((r) => String(r.day)),
    techDays: (yrTechRes.data ?? []).map((r) => String(r.day)),
    priorityDays: (yrPrioRes.data ?? []).map((r) => String(r.day)),
  });
  const jan1 = `${year}-01-01`;
  const leadBlank = weekday(jan1);
  const gridCells: { blank?: boolean; day?: string; level?: number; today?: boolean; future?: boolean }[] = Array.from(
    { length: leadBlank },
    () => ({ blank: true }),
  );
  let showedUpDays = 0;
  for (let cur = jan1; cur <= yrTo; cur = addDays(cur, 1)) {
    const sc = scoreOf(cur);
    if (sc > 0 && cur <= today) showedUpDays += 1;
    gridCells.push({
      day: cur,
      level: level(sc),
      today: cur === today,
      future: cur > today,
    });
  }
  const cols = Math.ceil(gridCells.length / 7);
  const heatRowsHtml = Array.from({ length: 7 }, (_, rowIdx) => {
    const tds = Array.from({ length: cols }, (_, colIdx) => {
      const cell = gridCells[colIdx * 7 + rowIdx];
      if (!cell || cell.blank || !cell.day) return `<td></td>`;
      const cls = `heat-c${cell.level ? ` l${cell.level}` : ""}${cell.today ? " today" : ""}${cell.future ? " future" : ""}`;
      return `<td><a href="/calendar?day=${cell.day}" class="${cls}" title="${cell.day}"></a></td>`;
    }).join("");
    return `<tr>${tds}</tr>`;
  }).join("");

  // Month preview
  const mDays = daysInMonth(first);
  const mLead = weekday(first);
  const taskDays = new Set(tasks.map((t) => t.day));
  const eventDays = new Set(events.map((e) => e.day));
  const moodDays = new Set(moods.filter((m) => m.mood).map((m) => m.day));
  const actDays = new Set(acts.map((a) => a.day));
  const prevM = shiftMonth(month, -1);
  const nextM = shiftMonth(month, 1);

  const monthCellsHtml =
    Array.from({ length: mLead }, () => `<span class="cal-cell blank"></span>`).join("") +
    Array.from({ length: mDays }, (_, i) => {
      const d = `${month}-${String(i + 1).padStart(2, "0")}`;
      const dots =
        (taskDays.has(d) ? '<i class="cal-dot t"></i>' : "") +
        (eventDays.has(d) ? '<i class="cal-dot e"></i>' : "") +
        (moodDays.has(d) ? '<i class="cal-dot m"></i>' : "") +
        (actDays.has(d) ? '<i class="cal-dot a"></i>' : "");
      return `<a href="/calendar?day=${d}" class="cal-cell${d === today ? " today" : ""}"><span>${i + 1}</span><span class="cal-dots">${dots}</span></a>`;
    }).join("");

  const greetName = settings.name ? `, ${settings.name}` : "";

  const body = `
    <section class="hero-chip">
      <div class="hero-time" id="classic-clock">${esc(timePH())}</div>
      <div class="hero-greet">${esc(greetingPH() + greetName)}</div>
      <div class="small rose mt4">${esc(fmtDay(today, { weekday: "long", month: "long", day: "numeric", year: "numeric" }))}</div>
    </section>

    <!-- Today's Mood -->
    <section class="card" id="mood">
      <div class="card-head">
        <h2>Today's Mood</h2>
        <a href="/mood" class="btn btn-sm">Scrapbook</a>
      </div>
      <div class="mood-grid">
        ${MOODS.map((m) => {
          const on = todayMood?.mood === m.key;
          const longCls = m.label.length >= 11 ? " mood-long" : "";
          return `<form method="post" action="/classic">
            <input type="hidden" name="act" value="mood_set">
            <input type="hidden" name="day" value="${today}">
            <input type="hidden" name="mood" value="${m.key}">
            <button type="submit" class="mood-btn${on ? " on" : ""}${longCls}">${moodIconSvg(m.icon, 19)}<span>${esc(m.label)}</span></button>
          </form>`;
        }).join("")}
      </div>
      ${todayMood?.html || todayMood?.note ? `<div class="rt-body mt8">${sanitizeRichHtml(todayMood.html || `<p>${esc(todayMood.note)}</p>`)}</div>` : ""}
      ${
        photos.length
          ? `<div class="photo-grid mt8">${photos
              .map((p) => {
                const url = photoUrls[p.media_id];
                if (!url) return "";
                return `<div class="photo-card">
                  <a href="${escAttr(url)}" target="_blank"><img src="${escAttr(url)}" alt="Mood photo"></a>
                  <form method="post" action="/classic" class="mt4">
                    <input type="hidden" name="act" value="mood_photo_del">
                    <input type="hidden" name="day" value="${today}">
                    <input type="hidden" name="media_id" value="${escAttr(p.media_id)}">
                    <button type="submit" class="btn btn-xs btn-danger">Remove</button>
                  </form>
                </div>`;
              })
              .join("")}</div>`
          : ""
      }
      <details class="mt8">
        <summary>+ Write mood note or add photo</summary>
        <form method="post" action="/classic" enctype="multipart/form-data" class="mt8">
          <input type="hidden" name="act" value="mood_note">
          <input type="hidden" name="day" value="${today}">
          <textarea name="note" class="inp" placeholder="How is today feeling?">${esc(stripHtml(todayMood?.html || todayMood?.note || ""))}</textarea>
          <div class="field mt8">
            <label class="lbl">Optional photo</label>
            <input type="file" name="photo" accept="image/*" class="inp">
          </div>
          <button type="submit" class="btn btn-primary btn-sm">Save mood note</button>
        </form>
      </details>
    </section>

    <!-- Daily Habits Checklist -->
    <section class="card" id="habits">
      <div class="card-head">
        <h2>Daily Habits</h2>
        <span class="tag tag-good">${core.filter((h) => checkedToday.has(h.id)).length}/${core.length}</span>
      </div>
      <ul class="list">
        ${core
          .map((h) => {
            const on = checkedToday.has(h.id);
            return `<li class="item${on ? " done" : ""}">
              <form method="post" action="/classic">
                <input type="hidden" name="act" value="habit_toggle">
                <input type="hidden" name="habit_id" value="${escAttr(h.id)}">
                <input type="hidden" name="day" value="${today}">
                <input type="hidden" name="on" value="${on ? "0" : "1"}">
                <button type="submit" class="chk-btn${on ? " on" : ""}" aria-label="Toggle habit">${on ? "&#10003;" : ""}</button>
              </form>
              <span class="item-grow">${esc(h.title)}</span>
              ${
                h.custom
                  ? `<form method="post" action="/classic" data-confirm="Remove this habit?">
                      <input type="hidden" name="act" value="habit_del">
                      <input type="hidden" name="id" value="${escAttr(h.id)}">
                      <button type="submit" class="btn btn-ghost btn-xs">&times;</button>
                    </form>`
                  : ""
              }
            </li>`;
          })
          .join("")}
      </ul>
      <form method="post" action="/classic" class="row mt8">
        <input type="hidden" name="act" value="habit_add">
        <input name="title" type="text" placeholder="Add custom habit…" required class="inp" style="flex:1;min-width:140px">
        <button type="submit" class="btn btn-sm">Add</button>
      </form>
    </section>

    <!-- Priorities & Today's Tasks -->
    <section class="card" id="tasks">
      <div class="card-head">
        <h2>Today's Priorities</h2>
        <span class="tag tag-butter">${priorities.filter((p) => p.done).length}/${priorities.length}</span>
      </div>
      ${
        priorities.length
          ? `<ul class="list mb8">${priorities
              .map(
                (t) => `<li class="item${t.done ? " done" : ""}">
                  <form method="post" action="/classic">
                    <input type="hidden" name="act" value="task_toggle">
                    <input type="hidden" name="id" value="${escAttr(t.id)}">
                    <input type="hidden" name="done" value="${t.done ? "0" : "1"}">
                    <button type="submit" class="chk-btn${t.done ? " on" : ""}" aria-label="Toggle task">${t.done ? "&#10003;" : ""}</button>
                  </form>
                  <span class="item-grow"><strong>${esc(t.title)}</strong></span>
                  <form method="post" action="/classic">
                    <input type="hidden" name="act" value="task_star">
                    <input type="hidden" name="id" value="${escAttr(t.id)}">
                    <input type="hidden" name="priority" value="0">
                    <button type="submit" class="star-btn on" aria-label="Unstar priority">&#9733;</button>
                  </form>
                </li>`,
              )
              .join("")}</ul>`
          : `<p class="muted small mb8">No priorities starred yet.</p>`
      }

      <div class="card-head mt8">
        <h3>Tasks</h3>
        <span class="tag">${todayTasks.filter((t) => t.done).length}/${todayTasks.length}</span>
      </div>
      <ul class="list">
        ${todayTasks
          .map(
            (t) => `<li class="item${t.done ? " done" : ""}">
              <form method="post" action="/classic">
                <input type="hidden" name="act" value="task_toggle">
                <input type="hidden" name="id" value="${escAttr(t.id)}">
                <input type="hidden" name="done" value="${t.done ? "0" : "1"}">
                <button type="submit" class="chk-btn${t.done ? " on" : ""}" aria-label="Toggle">${t.done ? "&#10003;" : ""}</button>
              </form>
              <span class="item-grow">${esc(t.title)}</span>
              <form method="post" action="/classic">
                <input type="hidden" name="act" value="task_star">
                <input type="hidden" name="id" value="${escAttr(t.id)}">
                <input type="hidden" name="priority" value="${t.priority ? "0" : "1"}">
                <button type="submit" class="star-btn${t.priority ? " on" : ""}" aria-label="Star">${t.priority ? "&#9733;" : "&#9734;"}</button>
              </form>
              <form method="post" action="/classic">
                <input type="hidden" name="act" value="task_del">
                <input type="hidden" name="id" value="${escAttr(t.id)}">
                <button type="submit" class="btn btn-ghost btn-xs" aria-label="Delete">&times;</button>
              </form>
            </li>`,
          )
          .join("")}
      </ul>
      <form method="post" action="/classic" class="row mt8">
        <input type="hidden" name="act" value="task_add">
        <input type="hidden" name="day" value="${today}">
        <input name="title" type="text" placeholder="Add a task for today…" required class="inp" style="flex:1;min-width:140px">
        <button type="submit" class="btn btn-primary">Add</button>
      </form>
    </section>

    <!-- Weekly Goals (7-day dots) -->
    <section class="card" id="goals">
      <div class="card-head">
        <h2>Weekly Goals</h2>
        <a href="/goals" class="btn btn-sm">All Goals</a>
      </div>
      ${GOALS.map((g) => {
        const href = g.id === "trading" ? "/goals/finance-trading" : `/goals/${g.id}`;
        const tint = GOAL_TINT[g.id];
        return `<div class="wk-goal">
          <div class="wk-head">
            <a href="${href}" class="wk-name"><span class="wk-dot-tint" style="background:${tint}"></span>${esc(g.name)}</a>
          </div>
          <div class="wk-days">
            ${wkDays
              .map((d, idx) => {
                const on = goalDoneSet.has(`${g.id}:${d}`);
                const future = d > today;
                return `<div class="wk-day">
                  <span class="wk-dow">${dowLabels[idx]}</span>
                  <form method="post" action="/classic">
                    <input type="hidden" name="act" value="goal_tick">
                    <input type="hidden" name="goal_id" value="${g.id}">
                    <input type="hidden" name="goal_name" value="${escAttr(g.name)}">
                    <input type="hidden" name="day" value="${d}">
                    <input type="hidden" name="on" value="${on ? "0" : "1"}">
                    <button type="submit" class="wk-circle${on ? " on" : ""}${d === today ? " today" : ""}" style="${on ? `background:${tint};` : ""}"${future ? " disabled" : ""}>${on ? "&#10003;" : ""}</button>
                  </form>
                </div>`;
              })
              .join("")}
          </div>
        </div>`;
      }).join("")}
    </section>

    <!-- Quick Journal & Events -->
    <section class="card" id="quick-journal">
      <div class="card-head">
        <h2>Quick Journal</h2>
        <a href="/journal" class="btn btn-sm">All Entries</a>
      </div>
      <form method="post" action="/classic">
        <input type="hidden" name="act" value="quick_journal">
        <input type="hidden" name="day" value="${today}">
        <textarea name="body" class="inp" placeholder="Write a quick thought for today…"></textarea>
        <div class="mt8">
          <button type="submit" class="btn btn-primary btn-sm">Save to Journal</button>
        </div>
      </form>
      <details class="mt12">
        <summary>Evening Reflection</summary>
        <form method="post" action="/classic" class="mt8">
          <input type="hidden" name="act" value="reflection">
          <input type="hidden" name="day" value="${today}">
          <div class="field"><label class="lbl">Learned</label><input name="learned" class="inp"></div>
          <div class="field"><label class="lbl">Accomplished</label><input name="done" class="inp"></div>
          <div class="field"><label class="lbl">Enjoyed</label><input name="enjoyed" class="inp"></div>
          <button type="submit" class="btn btn-sage btn-sm">Save Reflection</button>
        </form>
      </details>
    </section>

    <!-- Today's Events -->
    <section class="card">
      <div class="card-head">
        <h2>Today's Events</h2>
        <a href="/calendar?day=${today}" class="btn btn-sm">Day Planner</a>
      </div>
      ${
        todayEvents.length
          ? `<ul class="list mb8">${todayEvents
              .map(
                (e) => `<li class="item">
                  <span class="tag tag-rose">${esc(e.time_of_day || "All day")}</span>
                  <span class="item-grow">${esc(e.title)}</span>
                  <form method="post" action="/classic">
                    <input type="hidden" name="act" value="event_del">
                    <input type="hidden" name="id" value="${escAttr(e.id)}">
                    <button type="submit" class="btn btn-ghost btn-xs">&times;</button>
                  </form>
                </li>`,
              )
              .join("")}</ul>`
          : `<p class="muted small mb8">No events scheduled today.</p>`
      }
      <form method="post" action="/classic" class="stack">
        <input type="hidden" name="act" value="event_add">
        <input type="hidden" name="day" value="${today}">
        <input name="title" type="text" placeholder="Event title…" required class="inp">
        <div class="row">
          <input name="time" type="time" class="inp" style="flex:1;min-width:120px">
          <button type="submit" class="btn btn-sm">Add Event</button>
        </div>
      </form>
    </section>

    <!-- Year Heatmap -->
    <section class="card">
      <div class="card-head">
        <h2>${year} Activity</h2>
        <span class="tag tag-rose">${showedUpDays} days you showed up this ${year}</span>
      </div>
      <div class="heat-scroll">
        <table class="heat-tbl"><tbody>${heatRowsHtml}</tbody></table>
      </div>
    </section>

    <!-- Month Preview -->
    <section class="card">
      <div class="card-head">
        <h2>${esc(fmtMonth(first))}</h2>
        <div class="row">
          <a href="/?m=${prevM}" class="btn btn-xs">&larr;</a>
          <a href="/calendar?m=${month}" class="btn btn-xs">Open</a>
          <a href="/?m=${nextM}" class="btn btn-xs">&rarr;</a>
        </div>
      </div>
      <div class="cal-grid">
        ${["S", "M", "T", "W", "T", "F", "S"].map((d) => `<span class="cal-dow">${d}</span>`).join("")}
        ${monthCellsHtml}
      </div>
    </section>

    <!-- Willow Companion Chat -->
    <section class="card" id="chat">
      <div class="card-head">
        <h2>Willow Chat</h2>
        <div class="row">
          <form method="post" action="/classic">
            <input type="hidden" name="act" value="chat_journal_toggle">
            <input type="hidden" name="on" value="${settings.chatJournal ? "0" : "1"}">
            <button type="submit" class="btn btn-xs">${settings.chatJournal ? "Journal: ON" : "Journal: OFF"}</button>
          </form>
          ${
            chat.length
              ? `<form method="post" action="/classic" data-confirm="Clear Willow chat history?">
                  <input type="hidden" name="act" value="chat_clear">
                  <button type="submit" class="btn btn-xs btn-danger">Clear</button>
                </form>`
              : ""
          }
        </div>
      </div>
      <div class="chat-box">
        ${
          chat.length
            ? chat
                .map(
                  (m) =>
                    `<div class="bubble ${m.role === "me" ? "bubble-me" : "bubble-mino"}">${esc(m.body)}</div>`,
                )
                .join("")
            : `<p class="muted small">Say hi to Willow anytime.</p>`
        }
      </div>
      <form method="post" action="/classic" class="row">
        <input type="hidden" name="act" value="chat_send">
        <input name="message" type="text" placeholder="Message Willow…" required class="inp" style="flex:1;min-width:140px">
        <button type="submit" class="btn btn-primary">Send</button>
      </form>
    </section>
  `;

  void moodOf;
  return { title: "Home", body };
}

export async function postHome(ctx: ClassicContext, fd: FormData): Promise<Response> {
  const { sb, userId, request, settings } = ctx;
  const act = fStr(fd, "act");
  const today = todayYMD();
  const redirect = (ok?: string, err?: string, hash?: string) =>
    classicRedirect(request.url, "/", { ok, err, hash });

  try {
    if (act === "task_add") {
      const title = fStr(fd, "title");
      const day = fStr(fd, "day") || today;
      if (title) {
        const { data } = await sb.from("tasks").select("sort_order").eq("day", day).order("sort_order", { ascending: false }).limit(1);
        const next = Number(data?.[0]?.sort_order ?? 0) + 1;
        const { error } = await sb.from("tasks").insert({ id: crypto.randomUUID(), day, title, done: false, priority: false, sort_order: next });
        if (error) throw new Error(error.message);
      }
      return redirect(undefined, undefined, "tasks");
    }
    if (act === "task_toggle") {
      const id = fStr(fd, "id");
      const done = fBool(fd, "done");
      const { error } = await sb.from("tasks").update({ done }).eq("id", id);
      if (error) throw new Error(error.message);
      return redirect(undefined, undefined, "tasks");
    }
    if (act === "task_star") {
      const id = fStr(fd, "id");
      const priority = fBool(fd, "priority");
      if (priority) {
        const { data } = await sb.from("tasks").select("id").eq("day", today).eq("priority", true);
        if ((data?.length ?? 0) >= 3) {
          return redirect(undefined, "You can star up to 3 priorities per day.", "tasks");
        }
      }
      const { error } = await sb.from("tasks").update({ priority }).eq("id", id);
      if (error) throw new Error(error.message);
      return redirect(undefined, undefined, "tasks");
    }
    if (act === "task_del") {
      const { error } = await sb.from("tasks").delete().eq("id", fStr(fd, "id"));
      if (error) throw new Error(error.message);
      return redirect(undefined, undefined, "tasks");
    }
    if (act === "habit_toggle") {
      const habitId = fStr(fd, "habit_id");
      const day = fStr(fd, "day") || today;
      const on = fBool(fd, "on");
      if (on) {
        const { error } = await sb.from("habit_checks").upsert({ day, habit_id: habitId }, { onConflict: "user_id,day,habit_id", ignoreDuplicates: true });
        if (error) throw new Error(error.message);
      } else {
        const { error } = await sb.from("habit_checks").delete().eq("day", day).eq("habit_id", habitId);
        if (error) throw new Error(error.message);
      }
      return redirect(undefined, undefined, "habits");
    }
    if (act === "habit_add") {
      const title = fStr(fd, "title");
      if (title) {
        const { data } = await sb.from("habits").select("sort_order").order("sort_order", { ascending: false }).limit(1);
        const next = Number(data?.[0]?.sort_order ?? 0) + 1;
        const { error } = await sb.from("habits").insert({ id: crypto.randomUUID(), title, grp: "custom", custom: true, sort_order: next });
        if (error) throw new Error(error.message);
      }
      return redirect("Habit added", undefined, "habits");
    }
    if (act === "habit_del") {
      const { error } = await sb.from("habits").delete().eq("id", fStr(fd, "id"));
      if (error) throw new Error(error.message);
      return redirect(undefined, undefined, "habits");
    }
    if (act === "goal_tick") {
      const goalId = fStr(fd, "goal_id");
      const goalNameStr = fStr(fd, "goal_name") || goalId;
      const day = fStr(fd, "day") || today;
      const on = fBool(fd, "on");
      if (on) {
        const { error } = await sb.from("activities").insert({
          id: crypto.randomUUID(),
          day,
          category: GOAL_CAT[goalId as keyof typeof GOAL_CAT] ?? "personal",
          goal_id: goalId,
          title: goalNameStr,
          minutes: 0,
          checklist: true,
          offline: false,
        });
        if (error) throw new Error(error.message);
      } else {
        const { error } = await sb.from("activities").delete().eq("day", day).eq("goal_id", goalId).eq("checklist", true);
        if (error) throw new Error(error.message);
      }
      return redirect(undefined, undefined, "goals");
    }
    if (act === "mood_set") {
      const day = fStr(fd, "day") || today;
      const mood = fStr(fd, "mood");
      const { error } = await sb.from("day_moods").upsert({ day, mood }, { onConflict: "user_id,day" });
      if (error) throw new Error(error.message);
      return redirect(undefined, undefined, "mood");
    }
    if (act === "mood_note") {
      const day = fStr(fd, "day") || today;
      const rawNote = fRaw(fd, "note");
      const html = simpleTextToRichHtml(rawNote);
      const { error } = await sb.from("day_moods").upsert({ day, html, note: rawNote.trim() }, { onConflict: "user_id,day" });
      if (error) throw new Error(error.message);
      const photo = fFile(fd, "photo");
      if (photo) {
        const mediaId = await uploadClassicImage(sb, userId, photo);
        const { data: existing } = await sb.from("mood_photos").select("position").eq("day", day).order("position", { ascending: false }).limit(1);
        const pos = Number(existing?.[0]?.position ?? -1) + 1;
        await sb.from("mood_photos").insert({ day, media_id: mediaId, position: pos });
      }
      return redirect("Mood saved", undefined, "mood");
    }
    if (act === "mood_photo_del") {
      const day = fStr(fd, "day") || today;
      const mediaId = fStr(fd, "media_id");
      await sb.from("mood_photos").delete().eq("day", day).eq("media_id", mediaId);
      await deleteClassicMedia(sb, mediaId);
      return redirect(undefined, undefined, "mood");
    }
    if (act === "quick_journal") {
      const day = fStr(fd, "day") || today;
      const bodyText = fRaw(fd, "body").trim();
      if (bodyText) {
        const { error } = await sb.from("journal_entries").insert({
          id: crypto.randomUUID(),
          day,
          type: "daily",
          title: "Today",
          body: bodyText,
          html: simpleTextToRichHtml(bodyText),
          tags: [],
          favorite: false,
        });
        if (error) throw new Error(error.message);
      }
      return redirect("Saved to journal", undefined, "quick-journal");
    }
    if (act === "reflection") {
      const day = fStr(fd, "day") || today;
      const learned = fStr(fd, "learned");
      const done = fStr(fd, "done");
      const enjoyed = fStr(fd, "enjoyed");
      const bodyText = `Learned: ${learned}\nAccomplished: ${done}\nEnjoyed: ${enjoyed}`.trim();
      const { error } = await sb.from("journal_entries").insert({
        id: crypto.randomUUID(),
        day,
        type: "daily",
        title: "Evening reflection",
        body: bodyText,
        html: null,
        tags: ["reflection"],
        favorite: false,
      });
      if (error) throw new Error(error.message);
      return redirect("Reflection saved", undefined, "quick-journal");
    }
    if (act === "event_add") {
      const day = fStr(fd, "day") || today;
      const title = fStr(fd, "title");
      const time = fStr(fd, "time");
      if (title) {
        const { error } = await sb.from("events").insert({ id: crypto.randomUUID(), day, title, time_of_day: time || null });
        if (error) throw new Error(error.message);
      }
      return redirect("Event added");
    }
    if (act === "event_del") {
      await sb.from("events").delete().eq("id", fStr(fd, "id"));
      return redirect();
    }
    if (act === "chat_journal_toggle") {
      const on = fBool(fd, "on");
      await sb.from("user_settings").upsert({ chat_journal: on }, { onConflict: "user_id" });
      return redirect(undefined, undefined, "chat");
    }
    if (act === "chat_clear") {
      await sb.from("chat_messages").delete().not("id", "is", null);
      return redirect("Chat cleared", undefined, "chat");
    }
    if (act === "chat_send") {
      const msg = fStr(fd, "message");
      if (!msg) return redirect(undefined, undefined, "chat");
      await sb.from("chat_messages").insert({
        id: crypto.randomUUID(),
        role: "me",
        body: msg,
        created_at: new Date().toISOString(),
      });

      // Build Willow context & call internal /api/willow endpoint forwarding auth cookies
      const [hRes, cRes, tRes, mRes, msRes, histRes, jRes] = await Promise.all([
        sb.from("habits").select("id,title,grp,custom,sort_order").order("sort_order"),
        sb.from("habit_checks").select("day,habit_id").eq("day", today),
        sb.from("tasks").select("id,day,title,done,priority,sort_order").eq("day", today),
        sb.from("day_moods").select("day,mood,note,html").eq("day", today),
        sb.from("milestones").select("id,goal_id,title,due_day,done"),
        sb.from("chat_messages").select("role,body").order("created_at", { ascending: false }).limit(12),
        settings.chatJournal
          ? sb.from("journal_entries").select("id,day,type,title,body,html,tags,favorite").order("day", { ascending: false }).limit(5)
          : Promise.resolve({ data: [] }),
      ]);
      const homeSnap: HomeData = {
        today,
        habits: (hRes.data ?? []) as Habit[],
        checks: (cRes.data ?? []) as HabitCheck[],
        tasks: (tRes.data ?? []) as Task[],
        events: [],
        milestones: (msRes.data ?? []) as Milestone[],
        activities: [],
        moods: (mRes.data ?? []) as DayMood[],
        moodPhotos: [],
        lastOffline: null,
        chat: [],
        name: settings.name,
        chatJournal: settings.chatJournal,
      };
      const context = willowContext(homeSnap, (jRes.data ?? []) as JournalEntry[]);
      const turns = ((histRes.data ?? []) as { role: string; body: string }[])
        .reverse()
        .filter((m) => m.role === "me" || m.role === "mino")
        .map((m) => ({ role: m.role === "me" ? ("user" as const) : ("assistant" as const), content: m.body }));
      const firstUser = turns.findIndex((t) => t.role === "user");
      const cleanTurns = firstUser >= 0 ? turns.slice(firstUser) : [{ role: "user" as const, content: msg }];

      const apiUrl = new URL("/api/willow", request.url);
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: request.headers.get("cookie") ?? "",
        },
        body: JSON.stringify({ messages: cleanTurns, context }),
      });
      const json = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      const reply = json.text || (json.error === "not_configured" ? "Willow chat isn't configured yet." : "Willow couldn't reply right now.");
      await sb.from("chat_messages").insert({
        id: crypto.randomUUID(),
        role: json.text ? "mino" : "note",
        body: reply,
        created_at: new Date().toISOString(),
      });
      return redirect(undefined, undefined, "chat");
    }
  } catch (e) {
    return redirect(undefined, e instanceof Error ? e.message : "Could not save change.");
  }

  void CATS;
  return redirect();
}
