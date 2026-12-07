// The Analytics figures, worked out from the rows read for one range. Nothing here is scored, ranked or compared between people or days.
import { addDays, fmtDay } from "@/lib/dates";
import { CATS } from "@/lib/willow/constants";
import type { AnalyticsRows, CourseRow } from "@/lib/willow/analytics";
import { fmtSleep } from "@/lib/willow/sleep";
import { pct } from "@/lib/willow/logic";

const COURSE_STATUS = ["Not started", "In progress", "Completed"];

/** Pesos as the legacy app wrote them: whole pesos, a thousands separator, and a minus sign before the peso sign. */
export function php(n: number) {
  const v = Math.round(Number(n) || 0);
  return `${v < 0 ? "−" : ""}₱${Math.abs(v).toLocaleString("en-PH")}`;
}

/** Courses saved before the status field existed read their status from the lesson count. */
function courseStatus(c: CourseRow) {
  if (COURSE_STATUS.includes(c.status)) return c.status;
  if (c.lessons_total && c.lessons_done >= c.lessons_total) return "Completed";
  return c.lessons_done > 0 ? "In progress" : "Not started";
}

type Figures = {
  hasRecords: boolean;
  labels: string[];
  habitShare: number[];
  screenMinutes: number[];
  /** Hours slept per day; null where nothing was recorded. */
  sleepHours: (number | null)[];
  sleepAvg: string;
  consistency: { label: string; text: string }[];
  growth: string[];
  courses: string;
  projectsDone: number;
  savings: number;
};

/** Rows grouped by their day, keeping the order they were read in. */
function byDay<T extends { day: string }>(rows: T[]) {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const list = map.get(r.day);
    if (list) list.push(r);
    else map.set(r.day, [r]);
  }
  return map;
}

/** Every figure the Analytics page shows, for the `range` days ending on `today`. */
export function buildFigures(rows: AnalyticsRows, today: string, range: number): Figures {
  const days = Array.from({ length: range }, (_, i) => addDays(today, i - (range - 1)));
  const ofRange = (n: number) => `${n} of ${range} days`;
  const countDays = (pred: (d: string) => boolean) => days.filter(pred).length;

  const checks = byDay(rows.checks);
  const acts = byDay(rows.activities);
  const screen = new Map(rows.screen.map((s) => [s.day, s.total_minutes]));

  const known = new Set(rows.habits.map((h) => h.id));
  const core = new Set(rows.habits.filter((h) => h.grp !== "glow").map((h) => h.id));
  const dayActs = (d: string) => acts.get(d) ?? [];
  const ticked = (d: string) => new Set((checks.get(d) ?? []).map((c) => c.habit_id).filter((id) => known.has(id)));
  const isLearn = (cat: string) => !!CATS[cat]?.learn;
  const isOffline = (cat: string) => !!CATS[cat]?.offline;
  const hasCat = (cat: string) => (d: string) => dayActs(d).some((a) => a.category === cat);
  const offlineDay = (d: string) => dayActs(d).some((a) => isOffline(a.category));
  const learnDay = (d: string) => dayActs(d).some((a) => isLearn(a.category));

  const labels = days.map((d) => fmtDay(d, { month: "numeric", day: "numeric" }));
  // Habits are measured on the core ones only; the glow habits are not part of this share.
  const habitShare = days.map((d) => pct([...ticked(d)].filter((id) => core.has(id)).length, core.size));
  const screenMinutes = days.map((d) => Math.round(screen.get(d) ?? 0));
  const sleepByDay = new Map(rows.sleep.map((s) => [s.day, s.minutes]));
  const sleepHours = days.map((d) => (sleepByDay.has(d) ? (sleepByDay.get(d) as number) / 60 : null));
  const sleepMins = days.filter((d) => sleepByDay.has(d)).map((d) => sleepByDay.get(d) as number);
  const sleepAvg = sleepMins.length ? `Average ${fmtSleep(Math.round(sleepMins.reduce((a, b) => a + b, 0) / sleepMins.length))} over ${sleepMins.length} ${sleepMins.length === 1 ? "night" : "nights"}` : "";

  const consistency = [
    { label: "AI learning", text: ofRange(countDays(hasCat("ai"))) },
    { label: "Trading education", text: ofRange(countDays(hasCat("trading"))) },
    { label: "Workouts", text: ofRange(countDays(hasCat("workout"))) },
    { label: "Reading or watching", text: ofRange(countDays(hasCat("reading"))) },
    { label: "Offline activities", text: ofRange(countDays(offlineDay)) },
  ];

  const savings = rows.savings.reduce((t, s) => t + (s.kind === "deposit" ? s.amount : -s.amount), 0);
  const courses = rows.courses.length
    ? `${rows.courses.filter((c) => courseStatus(c) === "Completed").length} of ${rows.courses.length} completed`
    : "No courses yet";
  const projectsDone = rows.projects.filter((p) => p.status === "Completed").length;

  const growth = [
    `Habits: ${ofRange(countDays((d) => ticked(d).size > 0))} with at least one habit checked.`,
    `Learning: ${ofRange(countDays(learnDay))} with learning time.`,
    `Offline: ${ofRange(countDays(offlineDay))} with something done outside the screen.`,
    `Savings: ${php(savings)} saved in total, across ${rows.savings.length} records.`,
  ];

  return {
    hasRecords: rows.hasRecords,
    labels,
    habitShare,
    screenMinutes,
    sleepHours,
    sleepAvg,
    consistency,
    growth,
    courses,
    projectsDone,
    savings,
  };
}
