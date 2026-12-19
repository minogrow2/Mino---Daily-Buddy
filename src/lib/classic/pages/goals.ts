import { addDays, fmtDay, todayYMD } from "@/lib/dates";
import { SCENES, sceneKeyFor } from "@/components/theme/look";
import { GOAL_CAT, GOAL_TINT, GOALS, goalById, type GoalKey } from "@/lib/willow/constants";
import {
  COURSE_STATUS,
  HORIZONS,
  ORDER_STATUS,
  type AiSession,
  type ClothingOrder,
  type Course,
  type GlowHabit,
  type GoalActivity,
  type GoalMilestone,
  type GoalResource,
  type Workout,
} from "@/lib/willow/goals";
import { fmtSleep, type SleepEntry } from "@/lib/willow/sleep";
import { hm, pct } from "@/lib/willow/logic";
import { safeUrl } from "@/lib/trading/types";
import { esc, escAttr, sanitizeRichHtml, simpleTextToRichHtml, stripHtml, svgProgressRing } from "../html";
import { classicStaticImg, deleteClassicMedia, resolveClassicMediaUrls, uploadClassicImage } from "../media";
import { classicRedirect } from "../shell";
import { fBool, fFile, fNum, fNumOrNull, fRaw, fStr, isYmd, type ClassicContext, type ClassicPageResult } from "../types";

const GOAL_COVERS: Record<GoalKey, string> = {
  trading: "/img/willow/card-scene-hollow.webp",
  ai: "/img/willow/card-scene-desk.webp",
  glow: "/img/willow/card-scene-bath.webp",
  tech: "/img/willow/card-scene-grass.webp",
  money: "/img/willow/card-scene-fishing.webp",
  reading: "/img/willow/card-goal-reading.webp",
  cs: "/img/willow/card-goal-cs.webp",
};

export async function renderGoalsHub(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { sb, moneyActive } = ctx;
  const today = todayYMD();
  const [actsRes, msRes] = await Promise.all([
    sb.from("activities").select("goal_id").gte("day", addDays(today, -30)).not("goal_id", "is", null),
    sb.from("milestones").select("goal_id,done"),
  ]);

  const monthCounts: Record<string, number> = {};
  for (const a of (actsRes.data ?? []) as { goal_id: string }[]) {
    monthCounts[a.goal_id] = (monthCounts[a.goal_id] ?? 0) + 1;
  }
  const msRows = (msRes.data ?? []) as { goal_id: string; done: boolean }[];

  const cards = GOALS.map((g) => {
    const href = g.id === "trading" ? "/goals/finance-trading" : `/goals/${g.id}`;
    const tint = GOAL_TINT[g.id];
    const mCount = monthCounts[g.id] ?? 0;
    const gMs = msRows.filter((m) => m.goal_id === g.id);
    const msDone = gMs.filter((m) => m.done).length;
    const status = g.id === "money" ? (moneyActive ? "Active" : g.status) : g.status;
    const ringPct = Math.min(100, Math.round((mCount / 15) * 100));

    return `<a href="${href}" class="goal-tile">
      <div class="goal-pic-wrap">
        <img src="${classicStaticImg(GOAL_COVERS[g.id], 384)}" alt="${escAttr(g.name)}">
        <span class="goal-no">${esc(g.no)}</span>
      </div>
      <div class="goal-body" style="border-top-color:${tint}">
        <span class="eyebrow">${esc(status)}</span>
        <h2 class="mt4">${esc(g.name)}</h2>
        <div class="row mt8 nowrap">
          ${svgProgressRing(ringPct, String(mCount), tint, 54)}
          <div>
            <div class="small"><strong>${mCount} logs</strong> <span class="muted">last 30d</span></div>
            <div class="xs muted mt4">${msDone}/${gMs.length} milestones done</div>
          </div>
        </div>
      </div>
    </a>`;
  }).join("");

  return {
    title: "My Goals",
    body: `<div class="card-head mb8"><h1>My Goals</h1></div>${cards}`,
  };
}

export async function renderGoalDetail(ctx: ClassicContext, goalKey: Exclude<GoalKey, "trading">): Promise<ClassicPageResult> {
  const { sb, settings, moneyActive } = ctx;
  const g = goalById(goalKey)!;
  const tint = GOAL_TINT[goalKey];
  const today = todayYMD();
  const basePath = `/goals/${goalKey}`;
  const postUrl = `/classic/goals/${goalKey}`;

  const [msRes, actRes, resRes, notesRes] = await Promise.all([
    sb.from("milestones").select("id,goal_id,title,horizon,due_day,done").eq("goal_id", goalKey),
    sb.from("activities").select("id,day,category,goal_id,title,minutes,checklist").eq("goal_id", goalKey).order("day", { ascending: false }).order("created_at", { ascending: false }).limit(40),
    sb.from("resources").select("id,goal_id,title,url").eq("goal_id", goalKey).order("created_at"),
    sb.from("goal_notes").select("id,html,pinned,created_at,updated_at").eq("goal_id", goalKey).order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(50),
  ]);

  const milestones = (msRes.data ?? []) as GoalMilestone[];
  const activities = (actRes.data ?? []) as GoalActivity[];
  const resources = (resRes.data ?? []) as GoalResource[];
  const notes = (notesRes.data ?? []) as { id: string; html: string; pinned: boolean; created_at: string }[];

  // Resolve note photos
  const noteIds = notes.map((n) => n.id);
  const photosByNote = new Map<string, string[]>();
  let photoUrls: Record<string, string> = {};
  if (noteIds.length) {
    const { data: links } = await sb.from("goal_note_photos").select("note_id,media_id,position").in("note_id", noteIds).order("position");
    const allMedia: string[] = [];
    for (const l of (links ?? []) as { note_id: string; media_id: string }[]) {
      photosByNote.set(l.note_id, [...(photosByNote.get(l.note_id) ?? []), l.media_id]);
      allMedia.push(l.media_id);
    }
    photoUrls = await resolveClassicMediaUrls(sb, allMedia);
  }

  // Goal-specific panels
  let extraPanelHtml = "";

  if (goalKey === "ai") {
    const { data } = await sb
      .from("ai_sessions")
      .select("id,day,explored,learned,configured,built,problems,next_plan")
      .order("day", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(20);
    const sessions = (data ?? []) as AiSession[];
    extraPanelHtml = `
      <section class="card">
        <div class="card-head">
          <h2>AI Sessions</h2>
          <span class="tag">${sessions.length}</span>
        </div>
        <details class="mb8">
          <summary>+ Log AI session</summary>
          <form method="post" action="${postUrl}" class="mt8">
            <input type="hidden" name="act" value="ai_session_add">
            <div class="g2">
              <div class="field"><label class="lbl">Date</label><input name="day" type="date" value="${today}" class="inp"></div>
              <div class="field"><label class="lbl">Minutes</label><input name="minutes" type="number" min="0" value="45" class="inp"></div>
            </div>
            <div class="field"><label class="lbl">Explored</label><input name="explored" required class="inp"></div>
            <div class="field"><label class="lbl">Learned</label><input name="learned" class="inp"></div>
            <div class="field"><label class="lbl">Configured</label><input name="configured" class="inp"></div>
            <div class="field"><label class="lbl">Built</label><input name="built" class="inp"></div>
            <div class="field"><label class="lbl">Problems</label><input name="problems" class="inp"></div>
            <div class="field"><label class="lbl">Next plan</label><input name="next_plan" class="inp"></div>
            <button type="submit" class="btn btn-primary btn-sm">Save Session</button>
          </form>
        </details>
        ${
          sessions.length
            ? sessions
                .map(
                  (s) => `<div class="scrap">
                    <div class="between mb8">
                      <strong>${esc(fmtDay(s.day))}</strong>
                      <form method="post" action="${postUrl}">
                        <input type="hidden" name="act" value="ai_session_del">
                        <input type="hidden" name="id" value="${escAttr(s.id)}">
                        <button type="submit" class="btn btn-xs btn-danger">&times;</button>
                      </form>
                    </div>
                    ${s.explored ? `<p class="small"><strong>Explored:</strong> ${esc(s.explored)}</p>` : ""}
                    ${s.learned ? `<p class="small mt4"><strong>Learned:</strong> ${esc(s.learned)}</p>` : ""}
                    ${s.built ? `<p class="small mt4"><strong>Built:</strong> ${esc(s.built)}</p>` : ""}
                    ${s.next_plan ? `<p class="small mt4 muted"><strong>Next:</strong> ${esc(s.next_plan)}</p>` : ""}
                  </div>`,
                )
                .join("")
            : `<p class="muted small">No AI sessions logged yet.</p>`
        }
      </section>
    `;
  } else if (goalKey === "glow") {
    const [hRes, cRes, wRes, oRes, sRes] = await Promise.all([
      sb.from("habits").select("id,title,grp,sort_order").eq("grp", "glow").order("sort_order"),
      sb.from("habit_checks").select("habit_id").eq("day", today),
      sb.from("workouts").select("id,day,exercise,sets,reps,minutes").order("day", { ascending: false }).limit(12),
      sb.from("clothing_orders").select("id,item,store,order_day,status").order("created_at", { ascending: false }),
      sb.from("sleep_entries").select("day,minutes,note").gte("day", addDays(today, -13)).order("day", { ascending: false }),
    ]);
    const glowHabits = (hRes.data ?? []) as GlowHabit[];
    const checkedToday = new Set(((cRes.data ?? []) as { habit_id: string }[]).map((r) => r.habit_id));
    const workouts = (wRes.data ?? []) as Workout[];
    const orders = (oRes.data ?? []) as ClothingOrder[];
    const sleeps = (sRes.data ?? []) as SleepEntry[];
    const todaySleep = sleeps.find((s) => s.day === today) ?? null;

    extraPanelHtml = `
      <section class="card">
        <div class="card-head">
          <h2>Self Care Habits</h2>
          <span class="tag tag-good">${glowHabits.filter((h) => checkedToday.has(h.id)).length}/${glowHabits.length}</span>
        </div>
        <ul class="list">
          ${glowHabits
            .map((h) => {
              const on = checkedToday.has(h.id);
              return `<li class="item${on ? " done" : ""}">
                <form method="post" action="${postUrl}">
                  <input type="hidden" name="act" value="glow_habit_toggle">
                  <input type="hidden" name="habit_id" value="${escAttr(h.id)}">
                  <input type="hidden" name="on" value="${on ? "0" : "1"}">
                  <button type="submit" class="chk-btn${on ? " on" : ""}">${on ? "&#10003;" : ""}</button>
                </form>
                <span class="item-grow">${esc(h.title)}</span>
              </li>`;
            })
            .join("")}
        </ul>
        <form method="post" action="${postUrl}" class="row mt8">
          <input type="hidden" name="act" value="glow_habit_add">
          <input name="title" placeholder="Add self-care habit…" required class="inp" style="flex:1;min-width:140px">
          <button type="submit" class="btn btn-sm">Add</button>
        </form>
      </section>

      <section class="card">
        <div class="card-head">
          <h2>Sleep Tracker</h2>
          ${todaySleep ? `<span class="tag tag-rose">${esc(fmtSleep(todaySleep.minutes))}</span>` : ""}
        </div>
        <form method="post" action="${postUrl}" class="mb8">
          <input type="hidden" name="act" value="sleep_save">
          <div class="g3">
            <div class="field"><label class="lbl">Day</label><input name="day" type="date" value="${today}" class="inp"></div>
            <div class="field"><label class="lbl">Hours</label><input name="hours" type="number" min="0" max="24" value="${todaySleep ? Math.floor(todaySleep.minutes / 60) : 7}" class="inp"></div>
            <div class="field"><label class="lbl">Min</label><input name="mins" type="number" min="0" max="59" value="${todaySleep ? todaySleep.minutes % 60 : 30}" class="inp"></div>
          </div>
          <div class="field"><label class="lbl">Note</label><input name="note" value="${escAttr(todaySleep?.note ?? "")}" placeholder="How did you sleep?" class="inp"></div>
          <button type="submit" class="btn btn-primary btn-sm">Save Sleep</button>
        </form>
        ${
          sleeps.length
            ? `<ul class="list">${sleeps
                .slice(0, 7)
                .map(
                  (s) => `<li class="item">
                    <span class="xs muted" style="width:66px">${esc(fmtDay(s.day, { month: "short", day: "numeric" }))}</span>
                    <span class="item-grow"><strong>${esc(fmtSleep(s.minutes))}</strong>${s.note ? ` <span class="xs muted">· ${esc(s.note)}</span>` : ""}</span>
                  </li>`,
                )
                .join("")}</ul>`
            : ""
        }
      </section>

      <section class="card">
        <div class="card-head"><h2>Workouts</h2><span class="tag">${workouts.length}</span></div>
        <details class="mb8">
          <summary>+ Log workout</summary>
          <form method="post" action="${postUrl}" class="mt8">
            <input type="hidden" name="act" value="workout_add">
            <div class="field"><label class="lbl">Exercise</label><input name="exercise" required class="inp"></div>
            <div class="g3">
              <div class="field"><label class="lbl">Sets</label><input name="sets" type="number" min="0" class="inp"></div>
              <div class="field"><label class="lbl">Reps</label><input name="reps" type="number" min="0" class="inp"></div>
              <div class="field"><label class="lbl">Min</label><input name="minutes" type="number" min="0" value="25" class="inp"></div>
            </div>
            <button type="submit" class="btn btn-sage btn-sm">Log Workout</button>
          </form>
        </details>
        <ul class="list">
          ${workouts.length ? workouts.map((w) => `<li class="item">
            <div class="item-grow">
              <div><strong>${esc(w.exercise)}</strong></div>
              <div class="xs muted">${esc(fmtDay(w.day))}${w.sets ? ` · ${w.sets}x${w.reps ?? "?"}` : ""}${w.minutes ? ` · ${w.minutes}m` : ""}</div>
            </div>
            <form method="post" action="${postUrl}"><input type="hidden" name="act" value="workout_del"><input type="hidden" name="id" value="${escAttr(w.id)}"><button type="submit" class="btn btn-ghost btn-xs">&times;</button></form>
          </li>`).join("") : `<li class="item muted small">No workouts logged yet.</li>`}
        </ul>
      </section>

      <section class="card">
        <div class="card-head"><h2>Clothing Orders</h2><span class="tag">${orders.length}</span></div>
        <details class="mb8">
          <summary>+ Add order</summary>
          <form method="post" action="${postUrl}" class="mt8">
            <input type="hidden" name="act" value="order_add">
            <div class="field"><label class="lbl">Item</label><input name="item" required class="inp"></div>
            <div class="g2">
              <div class="field"><label class="lbl">Store</label><input name="store" class="inp"></div>
              <div class="field">
                <label class="lbl">Status</label>
                <select name="status" class="inp">${ORDER_STATUS.map((s) => `<option value="${s}">${s}</option>`).join("")}</select>
              </div>
            </div>
            <button type="submit" class="btn btn-sm">Save Order</button>
          </form>
        </details>
        <ul class="list">
          ${orders.length ? orders.map((o) => `<li class="item">
            <div class="item-grow">
              <div><strong>${esc(o.item)}</strong></div>
              <div class="xs muted">${esc(o.store || "—")} · ${esc(o.status)}</div>
            </div>
            <form method="post" action="${postUrl}" class="row">
              <input type="hidden" name="act" value="order_status">
              <input type="hidden" name="id" value="${escAttr(o.id)}">
              <select name="status" class="inp" style="width:104px;padding:4px 6px;font-size:13px" onchange="this.form.submit()">
                ${ORDER_STATUS.map((s) => `<option value="${s}"${o.status === s ? " selected" : ""}>${s}</option>`).join("")}
              </select>
            </form>
            <form method="post" action="${postUrl}"><input type="hidden" name="act" value="order_del"><input type="hidden" name="id" value="${escAttr(o.id)}"><button type="submit" class="btn btn-ghost btn-xs">&times;</button></form>
          </li>`).join("") : `<li class="item muted small">No clothing orders.</li>`}
        </ul>
      </section>
    `;
  } else if (goalKey === "cs") {
    const { data } = await sb.from("courses").select("id,name,platform,lessons_total,lessons_done,status,started_on,certificate").order("created_at");
    const courses = (data ?? []) as Course[];
    extraPanelHtml = `
      <section class="card">
        <div class="card-head"><h2>Courses</h2><span class="tag">${courses.length}</span></div>
        <details class="mb8">
          <summary>+ Add course</summary>
          <form method="post" action="${postUrl}" class="mt8">
            <input type="hidden" name="act" value="course_add">
            <div class="field"><label class="lbl">Course Name</label><input name="name" required class="inp"></div>
            <div class="g2">
              <div class="field"><label class="lbl">Platform</label><input name="platform" class="inp"></div>
              <div class="field"><label class="lbl">Total Lessons</label><input name="lessons_total" type="number" min="1" value="10" class="inp"></div>
            </div>
            <button type="submit" class="btn btn-primary btn-sm">Add Course</button>
          </form>
        </details>
        ${courses.length ? courses.map((c) => {
          const p = pct(c.lessons_done, Math.max(1, c.lessons_total));
          return `<div class="scrap">
            <div class="between mb8">
              <div><strong>${esc(c.name)}</strong><div class="xs muted">${esc(c.platform || "—")} · ${esc(c.status)}</div></div>
              <form method="post" action="${postUrl}" data-confirm="Delete course?">
                <input type="hidden" name="act" value="course_del">
                <input type="hidden" name="id" value="${escAttr(c.id)}">
                <button type="submit" class="btn btn-ghost btn-xs">&times;</button>
              </form>
            </div>
            <div class="bar"><i style="width:${p}%"></i></div>
            <div class="between mt8">
              <span class="xs muted">${c.lessons_done}/${c.lessons_total} lessons (${p}%)</span>
              ${c.lessons_done < c.lessons_total ? `<form method="post" action="${postUrl}">
                <input type="hidden" name="act" value="course_lesson">
                <input type="hidden" name="id" value="${escAttr(c.id)}">
                <input type="hidden" name="name" value="${escAttr(c.name)}">
                <input type="hidden" name="done" value="${c.lessons_done}">
                <input type="hidden" name="total" value="${c.lessons_total}">
                <button type="submit" class="btn btn-sage btn-xs">+1 Lesson</button>
              </form>` : `<span class="tag tag-good">Done</span>`}
            </div>
          </div>`;
        }).join("") : `<p class="muted small">No courses yet.</p>`}
      </section>
    `;
  } else if (goalKey === "money") {
    extraPanelHtml = `
      <section class="card">
        <div class="between">
          <div>
            <span class="eyebrow">Status</span>
            <strong>${moneyActive ? "Active" : "Preparation Phase"}</strong>
          </div>
          <form method="post" action="${postUrl}">
            <input type="hidden" name="act" value="money_toggle">
            <input type="hidden" name="on" value="${moneyActive ? "0" : "1"}">
            <button type="submit" class="btn btn-sm${moneyActive ? "" : " btn-primary"}">${moneyActive ? "Switch to Prep" : "Activate"}</button>
          </form>
        </div>
      </section>
    `;
  } else if (goalKey === "tech") {
    const { data } = await sb.from("projects").select("id,title,status").order("created_at").limit(6);
    const projs = (data ?? []) as { id: string; title: string; status: string }[];
    extraPanelHtml = `
      <section class="card">
        <div class="card-head"><h2>Tech Lab Projects</h2><a href="/techlab" class="btn btn-sm">Open Tech Lab</a></div>
        ${projs.length ? `<ul class="list">${projs.map((p) => `<li class="item"><span class="item-grow">${esc(p.title)}</span><span class="tag">${esc(p.status)}</span></li>`).join("")}</ul>` : `<p class="muted small">No projects yet.</p>`}
      </section>
    `;
  } else if (goalKey === "reading") {
    const { data } = await sb.from("library_items").select("id,status").eq("kind", "content");
    const items = (data ?? []) as { id: string; status: string }[];
    extraPanelHtml = `
      <section class="card">
        <div class="card-head"><h2>Library Summary</h2><a href="/library" class="btn btn-sm">Open Library</a></div>
        <div class="g3">
          <div class="stat"><div class="stat-v">${items.filter((i) => i.status === "Planned").length}</div><div class="stat-k">Planned</div></div>
          <div class="stat"><div class="stat-v">${items.filter((i) => i.status === "In progress").length}</div><div class="stat-k">Reading</div></div>
          <div class="stat"><div class="stat-v">${items.filter((i) => i.status === "Completed").length}</div><div class="stat-k">Completed</div></div>
        </div>
      </section>
    `;
  }

  const curScene = sceneKeyFor(settings.scenes, `goal-${goalKey}`);

  const body = `
    <div class="mb8"><a href="/goals" class="btn btn-sm">&larr; My Goals</a></div>

    <section class="card" style="border-left:4px solid ${tint}">
      <span class="eyebrow">Goal ${esc(g.no)} · ${esc(goalKey === "money" && moneyActive ? "Active" : g.status)}</span>
      <h1>${esc(g.name)}</h1>
      <div class="row mt8">
        <span class="tag">${milestones.filter((m) => m.done).length}/${milestones.length} milestones</span>
        <span class="tag tag-good">${activities.length} logs</span>
      </div>
    </section>

    ${extraPanelHtml}

    <!-- Milestones -->
    <section class="card">
      <div class="card-head"><h2>Milestones</h2><span class="tag">${milestones.filter((m) => m.done).length}/${milestones.length}</span></div>
      <ul class="list">
        ${milestones.length ? milestones.map((m) => `<li class="item${m.done ? " done" : ""}">
          <form method="post" action="${postUrl}">
            <input type="hidden" name="act" value="ms_toggle">
            <input type="hidden" name="id" value="${escAttr(m.id)}">
            <input type="hidden" name="done" value="${m.done ? "0" : "1"}">
            <button type="submit" class="chk-btn${m.done ? " on" : ""}">${m.done ? "&#10003;" : ""}</button>
          </form>
          <div class="item-grow">
            <div>${esc(m.title)}</div>
            <div class="xs muted">${esc(m.horizon)}${m.due_day ? ` · Due ${esc(fmtDay(m.due_day))}` : ""}</div>
          </div>
          <form method="post" action="${postUrl}"><input type="hidden" name="act" value="ms_del"><input type="hidden" name="id" value="${escAttr(m.id)}"><button type="submit" class="btn btn-ghost btn-xs">&times;</button></form>
        </li>`).join("") : `<li class="item muted small">No milestones yet.</li>`}
      </ul>
      <details class="mt8">
        <summary>+ Add milestone</summary>
        <form method="post" action="${postUrl}" class="mt8">
          <input type="hidden" name="act" value="ms_add">
          <div class="field"><label class="lbl">Title</label><input name="title" required class="inp"></div>
          <div class="g2">
            <div class="field">
              <label class="lbl">Horizon</label>
              <select name="horizon" class="inp">${HORIZONS.map((h) => `<option value="${h}">${h}</option>`).join("")}</select>
            </div>
            <div class="field"><label class="lbl">Due date</label><input name="due_day" type="date" class="inp"></div>
          </div>
          <button type="submit" class="btn btn-primary btn-sm">Add Milestone</button>
        </form>
      </details>
    </section>

    <!-- Goal Notes Scrapbook -->
    <section class="card">
      <div class="card-head"><h2>Notes</h2><span class="tag">${notes.length}</span></div>
      <details class="mb8">
        <summary>+ Write a note</summary>
        <form method="post" action="${postUrl}" enctype="multipart/form-data" class="mt8">
          <input type="hidden" name="act" value="note_add">
          <div class="field"><label class="lbl">Note</label><textarea name="body" required class="inp" placeholder="Write note…"></textarea></div>
          <div class="field"><label class="lbl">Photo (optional)</label><input type="file" name="photo" accept="image/*" class="inp"></div>
          <button type="submit" class="btn btn-primary btn-sm">Save Note</button>
        </form>
      </details>
      ${notes.length ? notes.map((n) => {
        const ps = photosByNote.get(n.id) ?? [];
        return `<div class="scrap${n.pinned ? " pinned" : ""}">
          <div class="between mb8">
            <span class="xs muted">${esc(fmtDay(n.created_at.slice(0, 10)))}</span>
            <div class="row">
              <form method="post" action="${postUrl}">
                <input type="hidden" name="act" value="note_pin">
                <input type="hidden" name="id" value="${escAttr(n.id)}">
                <input type="hidden" name="on" value="${n.pinned ? "0" : "1"}">
                <button type="submit" class="btn btn-xs${n.pinned ? " btn-primary" : ""}">${n.pinned ? "Pinned" : "Pin"}</button>
              </form>
              <form method="post" action="${postUrl}" data-confirm="Delete this note?">
                <input type="hidden" name="act" value="note_del">
                <input type="hidden" name="id" value="${escAttr(n.id)}">
                <button type="submit" class="btn btn-xs btn-danger">&times;</button>
              </form>
            </div>
          </div>
          ${ps.length ? `<div class="photo-grid mb8">${ps.map((pid) => photoUrls[pid] ? `<a href="${escAttr(photoUrls[pid])}" target="_blank"><img src="${escAttr(photoUrls[pid])}" alt="Note photo" style="border-radius:8px;max-height:140px;object-fit:cover;width:100%"></a>` : "").join("")}</div>` : ""}
          <div class="rt-body">${sanitizeRichHtml(n.html)}</div>
        </div>`;
      }).join("") : `<p class="muted small">No notes yet.</p>`}
    </section>

    <!-- Activity Log -->
    <section class="card">
      <div class="card-head"><h2>Activity Log</h2><span class="tag">${activities.length}</span></div>
      <form method="post" action="${postUrl}" class="row mb8">
        <input type="hidden" name="act" value="work_log">
        <input name="title" placeholder="What did you work on?" required class="inp" style="flex:1;min-width:130px">
        <input name="minutes" type="number" min="0" placeholder="Min" class="inp" style="width:74px">
        <button type="submit" class="btn btn-sage btn-sm">Log</button>
      </form>
      <ul class="list">
        ${activities.slice(0, 15).map((a) => `<li class="item">
          <span class="xs muted" style="width:62px">${esc(fmtDay(a.day, { month: "short", day: "numeric" }))}</span>
          <span class="item-grow">${esc(a.title)}${a.minutes ? ` <span class="xs muted">(${hm(a.minutes)})</span>` : ""}</span>
          <form method="post" action="${postUrl}"><input type="hidden" name="act" value="act_del"><input type="hidden" name="id" value="${escAttr(a.id)}"><button type="submit" class="btn btn-ghost btn-xs">&times;</button></form>
        </li>`).join("")}
      </ul>
    </section>

    <!-- Resources -->
    <section class="card">
      <div class="card-head"><h2>Resources</h2><span class="tag">${resources.length}</span></div>
      <ul class="list mb8">
        ${resources.length ? resources.map((r) => {
          const href = safeUrl(r.url);
          return `<li class="item">
            <span class="item-grow">${href ? `<a href="${escAttr(href)}" target="_blank" rel="noopener noreferrer">${esc(r.title)} &nearr;</a>` : esc(r.title)}</span>
            <form method="post" action="${postUrl}"><input type="hidden" name="act" value="res_del"><input type="hidden" name="id" value="${escAttr(r.id)}"><button type="submit" class="btn btn-ghost btn-xs">&times;</button></form>
          </li>`;
        }).join("") : `<li class="item muted small">No resources saved.</li>`}
      </ul>
      <details>
        <summary>+ Add resource link</summary>
        <form method="post" action="${postUrl}" class="mt8">
          <input type="hidden" name="act" value="res_add">
          <div class="field"><label class="lbl">Title</label><input name="title" required class="inp"></div>
          <div class="field"><label class="lbl">URL</label><input name="url" type="url" required placeholder="https://…" class="inp"></div>
          <button type="submit" class="btn btn-sm">Add Link</button>
        </form>
      </details>
    </section>

    <!-- Goal Scene Picker -->
    <section class="card">
      <details>
        <summary>Background scene (${esc(curScene)})</summary>
        <form method="post" action="${postUrl}" class="mt8 row">
          <input type="hidden" name="act" value="goal_scene">
          <select name="scene" class="inp" style="flex:1;min-width:160px">
            <option value="">Use default scene</option>
            <option value="none"${curScene === "none" ? " selected" : ""}>Plain cream</option>
            ${SCENES.map((s) => `<option value="${s.key}"${curScene === s.key ? " selected" : ""}>${esc(s.label)}</option>`).join("")}
          </select>
          <button type="submit" class="btn btn-sm">Apply</button>
        </form>
      </details>
    </section>
  `;

  void basePath;
  void COURSE_STATUS;
  void stripHtml;
  return { title: g.name, body };
}

export async function postGoalDetail(ctx: ClassicContext, goalKey: Exclude<GoalKey, "trading">, fd: FormData): Promise<Response> {
  const { sb, userId, request } = ctx;
  const act = fStr(fd, "act");
  const today = todayYMD();
  const dest = `/goals/${goalKey}`;
  const go = (ok?: string, err?: string) => classicRedirect(request.url, dest, { ok, err });

  try {
    if (act === "ms_add") {
      const title = fStr(fd, "title");
      const horizon = fStr(fd, "horizon") || "Weekly";
      const due = fStr(fd, "due_day");
      if (title) {
        await sb.from("milestones").insert({ id: crypto.randomUUID(), goal_id: goalKey, title, horizon, due_day: isYmd(due) ? due : null, done: false });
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
    if (act === "note_add") {
      const body = fRaw(fd, "body").trim();
      const photo = fFile(fd, "photo");
      if (body || photo) {
        const id = crypto.randomUUID();
        await sb.from("goal_notes").insert({ id, goal_id: goalKey, html: simpleTextToRichHtml(body), pinned: false });
        if (photo) {
          const mid = await uploadClassicImage(sb, userId, photo);
          await sb.from("goal_note_photos").insert({ note_id: id, media_id: mid, position: 0 });
        }
      }
      return go("Note saved");
    }
    if (act === "note_pin") {
      await sb.from("goal_notes").update({ pinned: fBool(fd, "on") }).eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "note_del") {
      const id = fStr(fd, "id");
      const { data: links } = await sb.from("goal_note_photos").select("media_id").eq("note_id", id);
      await sb.from("goal_notes").delete().eq("id", id);
      for (const l of (links ?? []) as { media_id: string }[]) await deleteClassicMedia(sb, l.media_id);
      return go("Note deleted");
    }
    if (act === "work_log") {
      const title = fStr(fd, "title");
      const minutes = Math.max(0, Math.round(fNum(fd, "minutes", 0)));
      if (title) {
        await sb.from("activities").insert({
          id: crypto.randomUUID(),
          day: today,
          category: GOAL_CAT[goalKey] ?? "personal",
          goal_id: goalKey,
          title: title.slice(0, 300),
          minutes,
          checklist: false,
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
      if (title && url) await sb.from("resources").insert({ id: crypto.randomUUID(), goal_id: goalKey, title, url });
      return go("Resource added");
    }
    if (act === "res_del") {
      await sb.from("resources").delete().eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "goal_scene") {
      const val = fStr(fd, "scene");
      const { data } = await sb.from("user_settings").select("scenes").maybeSingle();
      const scenes: Record<string, unknown> = { ...((data?.scenes as Record<string, unknown> | null) ?? {}) };
      if (!val) delete scenes[`goal-${goalKey}`];
      else scenes[`goal-${goalKey}`] = val;
      await sb.from("user_settings").upsert({ scenes }, { onConflict: "user_id" });
      return go("Background updated");
    }
    // Goal-specific actions
    if (act === "ai_session_add") {
      const day = isYmd(fStr(fd, "day")) ? fStr(fd, "day") : today;
      const minutes = Math.max(0, Math.round(fNum(fd, "minutes", 0)));
      await sb.from("ai_sessions").insert({
        id: crypto.randomUUID(),
        day,
        explored: fStr(fd, "explored"),
        learned: fStr(fd, "learned"),
        configured: fStr(fd, "configured"),
        built: fStr(fd, "built"),
        problems: fStr(fd, "problems"),
        next_plan: fStr(fd, "next_plan"),
      });
      await sb.from("activities").insert({ id: crypto.randomUUID(), day, category: "ai", goal_id: "ai", title: "AI session", minutes, offline: false, checklist: false });
      return go("AI session logged");
    }
    if (act === "ai_session_del") {
      await sb.from("ai_sessions").delete().eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "glow_habit_toggle") {
      const hid = fStr(fd, "habit_id");
      if (fBool(fd, "on")) await sb.from("habit_checks").upsert({ day: today, habit_id: hid }, { onConflict: "user_id,day,habit_id", ignoreDuplicates: true });
      else await sb.from("habit_checks").delete().eq("day", today).eq("habit_id", hid);
      return go();
    }
    if (act === "glow_habit_add") {
      const title = fStr(fd, "title");
      if (title) {
        const { data } = await sb.from("habits").select("sort_order").order("sort_order", { ascending: false }).limit(1);
        await sb.from("habits").insert({ id: crypto.randomUUID(), title, grp: "glow", custom: true, sort_order: Number(data?.[0]?.sort_order ?? 0) + 1 });
      }
      return go();
    }
    if (act === "sleep_save") {
      const day = isYmd(fStr(fd, "day")) ? fStr(fd, "day") : today;
      const minutes = Math.max(0, Math.round(fNum(fd, "hours", 0)) * 60 + Math.round(fNum(fd, "mins", 0)));
      await sb.from("sleep_entries").upsert({ day, minutes, note: fStr(fd, "note") }, { onConflict: "user_id,day" });
      return go("Sleep saved");
    }
    if (act === "workout_add") {
      const exercise = fStr(fd, "exercise");
      const minutes = Math.max(0, Math.round(fNum(fd, "minutes", 0)));
      if (exercise) {
        await sb.from("workouts").insert({ id: crypto.randomUUID(), day: today, exercise, sets: fNumOrNull(fd, "sets"), reps: fNumOrNull(fd, "reps"), minutes });
        await sb.from("activities").insert({ id: crypto.randomUUID(), day: today, category: "workout", goal_id: "glow", title: exercise, minutes, offline: false });
      }
      return go("Workout logged");
    }
    if (act === "workout_del") {
      await sb.from("workouts").delete().eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "order_add") {
      const item = fStr(fd, "item");
      if (item) await sb.from("clothing_orders").insert({ id: crypto.randomUUID(), item, store: fStr(fd, "store"), order_day: today, status: fStr(fd, "status") || "Ordered" });
      return go("Order saved");
    }
    if (act === "order_status") {
      await sb.from("clothing_orders").update({ status: fStr(fd, "status") }).eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "order_del") {
      await sb.from("clothing_orders").delete().eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "course_add") {
      const name = fStr(fd, "name");
      if (name) {
        await sb.from("courses").insert({
          id: crypto.randomUUID(),
          name,
          platform: fStr(fd, "platform"),
          lessons_total: Math.max(1, Math.round(fNum(fd, "lessons_total", 10))),
          lessons_done: 0,
          status: "In progress",
          started_on: today,
          certificate: false,
        });
      }
      return go("Course added");
    }
    if (act === "course_lesson") {
      const id = fStr(fd, "id");
      const done = Math.round(fNum(fd, "done", 0));
      const total = Math.round(fNum(fd, "total", 1));
      if (done < total) {
        await sb.from("courses").update({ lessons_done: done + 1, status: done + 1 >= total ? "Completed" : "In progress" }).eq("id", id);
        await sb.from("activities").insert({ id: crypto.randomUUID(), day: today, category: "cs", goal_id: "cs", title: `Lesson: ${fStr(fd, "name")}`, minutes: 0, offline: false });
      }
      return go();
    }
    if (act === "course_del") {
      await sb.from("courses").delete().eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "money_toggle") {
      await sb.from("user_settings").upsert({ money_active: fBool(fd, "on") }, { onConflict: "user_id" });
      return go();
    }
  } catch (e) {
    return go(undefined, e instanceof Error ? e.message : "Could not save.");
  }
  return go();
}
