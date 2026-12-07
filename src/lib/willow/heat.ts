import type { YearRows } from "./types";

/** Activity count for any day: habit checks (daily and self-care), logged activities and goal progress, journal entries, Tech Lab logs and finished priorities. Pass the rows from loadYear. */
export function scoreFn(rows: YearRows | null): (day: string) => number {
  const count = (days: string[] | undefined) => {
    const m: Record<string, number> = {};
    for (const d of days ?? []) m[d] = (m[d] ?? 0) + 1;
    return m;
  };
  const a = count(rows?.activityDays);
  const c = count(rows?.checkDays);
  const j = count(rows?.journalDays);
  const t = count(rows?.techDays);
  const p = count(rows?.priorityDays);
  return (d) => (a[d] ?? 0) + (c[d] ?? 0) + (j[d] ?? 0) + (t[d] ?? 0) + (p[d] ?? 0);
}
