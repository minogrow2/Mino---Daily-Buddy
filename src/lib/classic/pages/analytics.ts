import { addDays, todayYMD } from "@/lib/dates";
import { GOALS, MOODS, moodOf } from "@/lib/willow/constants";
import { buildItems, groupItems, search, streaks } from "@/lib/willow/insights";
import { hm, pct } from "@/lib/willow/logic";
import { fmtSleep } from "@/lib/willow/sleep";
import { php } from "@/lib/willow/savings";
import type { InsightRows } from "@/lib/willow/analytics";
import { esc, escAttr, svgBarChart } from "../html";
import type { ClassicContext, ClassicPageResult } from "../types";

export async function renderAnalytics(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { sb, searchParams } = ctx;
  const today = todayYMD();
  const q = (searchParams.get("q") ?? "").trim();
  const from30 = addDays(today, -29);

  const [hRes, cRes, aRes, scRes, slRes, coRes, pRes, svRes, plRes, mRes, prRes] = await Promise.all([
    sb.from("habits").select("id,title,grp,sort_order").order("sort_order"),
    sb.from("habit_checks").select("day,habit_id").gte("day", addDays(today, -180)),
    sb.from("activities").select("day,category,goal_id,title,minutes,offline,me_key,checklist").gte("day", addDays(today, -180)),
    sb.from("screen_days").select("day,total_minutes,social_minutes").gte("day", from30).order("day"),
    sb.from("sleep_entries").select("day,minutes").gte("day", from30).order("day"),
    sb.from("courses").select("id,name,lessons_total,lessons_done,status"),
    sb.from("projects").select("id,title,status"),
    sb.from("savings_entries").select("day,kind,amount"),
    sb.from("project_logs").select("day,project_id").gte("day", addDays(today, -180)),
    sb.from("day_moods").select("day,mood").gte("day", addDays(today, -180)),
    sb.from("tasks").select("day,title").eq("priority", true).eq("done", true).gte("day", addDays(today, -180)),
  ]);

  const habits = (hRes.data ?? []) as InsightRows["habits"];
  const checks = (cRes.data ?? []) as InsightRows["checks"];
  const acts = (aRes.data ?? []) as (InsightRows["activities"][number] & { minutes: number; offline: boolean })[];
  const screen = (scRes.data ?? []) as { day: string; total_minutes: number; social_minutes: number }[];
  const sleep = (slRes.data ?? []) as { day: string; minutes: number }[];
  const courses = (coRes.data ?? []) as { id: string; name: string; lessons_total: number; lessons_done: number; status: string }[];
  const projects = (pRes.data ?? []) as { id: string; title: string; status: string }[];
  const savings = (svRes.data ?? []) as { day: string; kind: string; amount: number }[];
  const techLogs = (plRes.data ?? []) as { day: string; project_id: string }[];
  const moods = (mRes.data ?? []) as { day: string; mood: string | null }[];
  const priorities = (prRes.data ?? []) as { day: string; title: string }[];

  // 30-day KPIs
  const checks30 = checks.filter((c) => c.day >= from30);
  const acts30 = acts.filter((a) => a.day >= from30);
  const moods30 = moods.filter((m) => m.day >= from30 && m.mood);
  const avgScreen = screen.length ? Math.round(screen.reduce((t, s) => t + s.total_minutes, 0) / screen.length) : 0;
  const avgSleep = sleep.length ? Math.round(sleep.reduce((t, s) => t + s.minutes, 0) / sleep.length) : 0;
  const totalSavings = savings.reduce((t, e) => t + (e.kind === "deposit" ? e.amount : -e.amount), 0);

  // Mood counts chart (30d)
  const moodCounts = MOODS.map((m) => ({
    label: m.label.slice(0, 4),
    value: moods30.filter((x) => x.mood === m.key).length,
    color: "#A9535F",
  })).filter((b) => b.value > 0);

  // Goal logs chart (30d)
  const goalBars = GOALS.map((g) => ({
    label: g.no,
    value: acts30.filter((a) => a.goal_id === g.id).length,
    color: "#6E9C7E",
  }));

  // Insights & search
  const nonNullMoods = moods.filter((m): m is { day: string; mood: string } => typeof m.mood === "string" && m.mood.length > 0);
  const items = buildItems({ habits, checks, activities: acts, projects, techLogs, moods: nonNullMoods, priorities });
  const allDays = new Set(items.map((i) => i.day));
  const st = streaks(allDays, today);
  const topGroups = groupItems(items).slice(0, 8);
  const searchRes = q ? search(items, q) : null;

  const body = `
    <section class="card">
      <div class="card-head">
        <h1>Analytics</h1>
        <span class="tag tag-rose">Streak ${st.current}d · Best ${st.best}d</span>
      </div>
      <div class="g2">
        <div class="stat"><div class="stat-v">${checks30.length}</div><div class="stat-k">Habit ticks (30d)</div></div>
        <div class="stat"><div class="stat-v">${acts30.length}</div><div class="stat-k">Activities (30d)</div></div>
        <div class="stat"><div class="stat-v">${avgSleep ? esc(fmtSleep(avgSleep)) : "—"}</div><div class="stat-k">Avg sleep (30d)</div></div>
        <div class="stat"><div class="stat-v">${avgScreen ? esc(hm(avgScreen)) : "—"}</div><div class="stat-k">Avg screen (30d)</div></div>
        <div class="stat"><div class="stat-v">${esc(php(totalSavings))}</div><div class="stat-k">Savings balance</div></div>
        <div class="stat"><div class="stat-v">${projects.length} / ${courses.length}</div><div class="stat-k">Projects / Courses</div></div>
      </div>
    </section>

    <!-- Search Your Logs -->
    <section class="card">
      <h2 class="mb8">Search Your Logs</h2>
      <form method="get" action="/analytics" class="row">
        <input name="q" type="search" value="${escAttr(q)}" placeholder="e.g. workout, sudoku, trading…" class="inp" style="flex:1;min-width:140px">
        <button type="submit" class="btn btn-primary btn-sm">Find</button>
      </form>
      ${
        searchRes
          ? `<div class="mt8">
              <p class="small"><strong>${searchRes.days.size} days</strong> (${searchRes.total} logs)${searchRes.last ? ` · latest ${esc(searchRes.last)}` : ""}</p>
              <div class="row mt8">${searchRes.groups.slice(0, 6).map((g) => `<span class="tag">${esc(g.label)}: ${g.days}d</span>`).join("")}</div>
            </div>`
          : q
            ? `<p class="muted small mt8">No matching logs found.</p>`
            : ""
      }
    </section>

    <section class="card">
      <h2 class="mb8">Goal Activity (Last 30d)</h2>
      ${svgBarChart(goalBars, { height: 110 })}
      <div class="row mt8 xs muted">${GOALS.map((g) => `<span><strong>${g.no}</strong> ${esc(g.name.split(" ")[0])}</span>`).join("")}</div>
    </section>

    <section class="card">
      <h2 class="mb8">Moods (Last 30d)</h2>
      ${moodCounts.length ? svgBarChart(moodCounts, { height: 110 }) : `<p class="muted small">No moods logged in the last 30 days.</p>`}
    </section>

    <section class="card">
      <h2 class="mb8">Most Logged (180d)</h2>
      <ul class="list">
        ${topGroups.length ? topGroups.map((g) => `<li class="item">
          <span class="item-grow">${esc(g.label)}</span>
          <span class="tag tag-good">${g.days}d</span>
        </li>`).join("") : `<li class="item muted small">No data yet.</li>`}
      </ul>
    </section>
  `;

  void pct;
  void moodOf;
  return { title: "Analytics", body };
}
