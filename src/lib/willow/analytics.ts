// Reads for the Analytics page. Every query is limited to the signed-in user by row-level security.
// Rows saved as examples (demo = true) are left out, so every figure comes from the person's own records.
import { createClient } from "@/lib/supabase/client";
import { addDays } from "@/lib/dates";

type Failure = { message: string } | null;
type Page<T> = PromiseLike<{ data: T[] | null; error: Failure }>;

/** PostgREST returns at most 1000 rows a request, so each read continues until a short page ends it. */
const PAGE = 1000;
async function readAll<T>(page: (from: number, to: number) => Page<T>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

export type HabitRow = { id: string; grp: string };
export type CheckRow = { day: string; habit_id: string };
export type ActivityRow = { day: string; category: string; minutes: number };
export type ScreenRow = { day: string; total_minutes: number };
export type SleepRow = { day: string; minutes: number };
export type CourseRow = { status: string; lessons_done: number; lessons_total: number };
export type ProjectRow = { status: string };
export type SavingRow = { kind: string; amount: number };

/** The rows the Analytics page needs for one range, as plain arrays. */
export type AnalyticsRows = {
  habits: HabitRow[];
  checks: CheckRow[];
  activities: ActivityRow[];
  screen: ScreenRow[];
  sleep: SleepRow[];
  courses: CourseRow[];
  projects: ProjectRow[];
  savings: SavingRow[];
  /** Whether any record exists at all, not only inside the range. Drives the empty state, as in the legacy app. */
  hasRecords: boolean;
};

/** Everything the Analytics charts need for the last `range` days ending on `today`. Courses, projects and savings are read in full. */
export async function loadAnalytics(today: string, range: number): Promise<AnalyticsRows> {
  const sb = createClient();
  const rangeStart = addDays(today, -(range - 1));

  const [habits, checks, activities, screen, sleep, courses, projects, savings, anyActivity, anyCheck] = await Promise.all([
    readAll<HabitRow>((a, b) => sb.from("habits").select("id,grp").order("id").range(a, b)),
    readAll<CheckRow>((a, b) =>
      sb.from("habit_checks").select("day,habit_id").gte("day", rangeStart).lte("day", today).order("day").order("habit_id").range(a, b),
    ),
    readAll<ActivityRow>((a, b) =>
      sb.from("activities").select("day,category,minutes").eq("demo", false).gte("day", rangeStart).lte("day", today).order("day").order("id").range(a, b),
    ),
    readAll<ScreenRow>((a, b) =>
      sb.from("screen_days").select("day,total_minutes").eq("demo", false).gte("day", rangeStart).lte("day", today).order("day").range(a, b),
    ),
    readAll<SleepRow>((a, b) =>
      sb.from("sleep_entries").select("day,minutes").gte("day", rangeStart).lte("day", today).order("day").range(a, b),
    ),
    readAll<CourseRow>((a, b) => sb.from("courses").select("status,lessons_done,lessons_total").order("id").range(a, b)),
    readAll<ProjectRow>((a, b) => sb.from("projects").select("status").order("id").range(a, b)),
    readAll<SavingRow>((a, b) => sb.from("savings_entries").select("kind,amount").eq("demo", false).order("id").range(a, b)),
    sb.from("activities").select("id").eq("demo", false).limit(1),
    sb.from("habit_checks").select("day").limit(1),
  ]);

  for (const r of [anyActivity, anyCheck]) {
    if (r.error) throw new Error(r.error.message);
  }

  return {
    habits,
    checks,
    activities,
    screen,
    sleep,
    courses,
    projects,
    savings,
    hasRecords: [anyActivity, anyCheck].some((r) => (r.data?.length ?? 0) > 0),
  };
}

/** Everything ever logged, in the plain rows the search and the "most logged" lists work from. */
export type InsightRows = {
  habits: { id: string; title: string; grp: string }[];
  checks: CheckRow[];
  activities: { day: string; category: string; goal_id: string | null; title: string; me_key: string; checklist: boolean }[];
  projects: { id: string; title: string }[];
  techLogs: { day: string; project_id: string }[];
  moods: { day: string; mood: string }[];
  priorities: { day: string; title: string }[];
};

export async function loadInsights(): Promise<InsightRows> {
  const sb = createClient();
  const [habits, checks, activities, projects, techLogs, moods, priorities] = await Promise.all([
    readAll<InsightRows["habits"][number]>((a, b) => sb.from("habits").select("id,title,grp").order("id").range(a, b)),
    readAll<CheckRow>((a, b) => sb.from("habit_checks").select("day,habit_id").order("day").order("habit_id").range(a, b)),
    readAll<InsightRows["activities"][number]>((a, b) =>
      sb.from("activities").select("day,category,goal_id,title,me_key,checklist").eq("demo", false).order("day").order("id").range(a, b),
    ),
    readAll<InsightRows["projects"][number]>((a, b) => sb.from("projects").select("id,title").order("id").range(a, b)),
    readAll<InsightRows["techLogs"][number]>((a, b) => sb.from("project_logs").select("day,project_id").order("day").order("id").range(a, b)),
    readAll<InsightRows["moods"][number]>((a, b) => sb.from("day_moods").select("day,mood").not("mood", "is", null).order("day").range(a, b)),
    readAll<InsightRows["priorities"][number]>((a, b) =>
      sb.from("tasks").select("day,title").eq("priority", true).eq("done", true).eq("demo", false).order("day").order("id").range(a, b),
    ),
  ]);
  return { habits, checks, activities, projects, techLogs, moods, priorities };
}
