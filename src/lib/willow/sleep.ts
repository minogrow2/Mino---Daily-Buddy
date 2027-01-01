// Sleep tracker: reads, writes and helpers. Every query is limited to the signed-in user by row-level security.
import { createClient } from "@/lib/supabase/client";
import { addDays } from "@/lib/dates";

export type SleepEntry = { day: string; minutes: number; note: string };

/** 450 becomes "7 h 30 min"; whole hours read "8 h" and short sleeps "45 min". */
export function fmtSleep(minutes: number) {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h) return `${r} min`;
  return r ? `${h} h ${r} min` : `${h} h`;
}

/** The last `days` days of entries, oldest first. */
export async function loadSleep(today: string, days = 30): Promise<SleepEntry[]> {
  const { data, error } = await createClient()
    .from("sleep_entries")
    .select("day,minutes,note")
    .gte("day", addDays(today, -(days - 1)))
    .lte("day", today)
    .order("day");
  if (error) throw new Error(error.message);
  return (data ?? []) as SleepEntry[];
}

/** Loads a single night's sleep entry for a specific day, or null if none logged. */
export async function loadSleepDay(day: string): Promise<SleepEntry | null> {
  const { data, error } = await createClient()
    .from("sleep_entries")
    .select("day,minutes,note")
    .eq("day", day)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as SleepEntry | null) ?? null;
}

/** Saves one night; saving the same day again replaces it. */
export async function saveSleep(day: string, minutes: number, note: string) {
  const { error } = await createClient()
    .from("sleep_entries")
    .upsert({ day, minutes, note }, { onConflict: "user_id,day" });
  if (error) throw new Error(error.message);
}

export async function deleteSleep(day: string) {
  const { error } = await createClient().from("sleep_entries").delete().eq("day", day);
  if (error) throw new Error(error.message);
}
