// Search and "most logged" lists, worked out from everything the person has logged. Pure: nothing here reads the database.
import { addDays } from "@/lib/dates";
import { CATS, GOALS, ME_TIME, moodOf } from "./constants";
import type { InsightRows } from "./analytics";

export type Kind = "habit" | "selfcare" | "metime" | "goal" | "tech" | "mood" | "priority" | "activity";

/** One thing done on one day. `find` is extra text the search also looks in. */
export type Item = { day: string; kind: Kind; label: string; emoji: string; find: string };

const GOAL_EMOJI: Record<string, string> = { trading: "📈", ai: "🤖", glow: "🌸", tech: "💻", money: "💰", reading: "📚", cs: "🎓" };
const ME_EMOJI: Record<string, string> = { sudoku: "🧩", gaming: "🎮", reading: "📖", movie: "🎬", outing: "🌆", walk: "🚶" };
const MOOD_EMOJI: Record<string, string> = {
  happy: "😊", peaceful: "😌", thinking: "🤔", excited: "🤩", neutral: "😐", sad: "😢", stressed: "😣", unproductive: "🫠", tired: "😴",
};

/** Everything logged, one item per thing per day. The goal names are today's names, so older logs follow a rename. */
export function buildItems(r: InsightRows): Item[] {
  const items: Item[] = [];
  const habit = new Map(r.habits.map((h) => [h.id, h]));
  for (const c of r.checks) {
    const h = habit.get(c.habit_id);
    if (!h) continue;
    const self = h.grp === "glow";
    items.push({ day: c.day, kind: self ? "selfcare" : "habit", label: h.title, emoji: self ? "🌸" : "✅", find: self ? "self care checklist" : "daily habit checklist" });
  }
  const goal = new Map<string, string>(GOALS.map((g) => [g.id, g.name]));
  for (const a of r.activities) {
    const cat = CATS[a.category]?.label ?? "";
    const gname = (a.goal_id && goal.get(a.goal_id)) || "";
    if (a.me_key) {
      const m = ME_TIME.find((x) => x.key === a.me_key);
      items.push({ day: a.day, kind: "metime", label: m?.label ?? a.title, emoji: ME_EMOJI[a.me_key] ?? "☕", find: `me time ${cat}` });
    } else if (a.goal_id && a.checklist) {
      items.push({ day: a.day, kind: "goal", label: gname || a.title, emoji: GOAL_EMOJI[a.goal_id] ?? "🎯", find: `goal progress ${a.title} ${cat}` });
    } else {
      items.push({ day: a.day, kind: "activity", label: cat || a.title, emoji: a.goal_id ? (GOAL_EMOJI[a.goal_id] ?? "🎯") : "⭐", find: `${a.title} ${gname} ${cat}` });
    }
  }
  const project = new Map(r.projects.map((p) => [p.id, p.title]));
  for (const t of r.techLogs) items.push({ day: t.day, kind: "tech", label: project.get(t.project_id) ?? "Tech Lab project", emoji: "💻", find: "tech lab project log" });
  for (const m of r.moods) {
    const mo = moodOf(m.mood);
    if (mo) items.push({ day: m.day, kind: "mood", label: mo.label, emoji: MOOD_EMOJI[mo.key] ?? "🙂", find: `mood feeling ${mo.key}` });
  }
  for (const p of r.priorities) items.push({ day: p.day, kind: "priority", label: p.title, emoji: "⭐", find: "today's priority priorities task" });
  return items;
}

/** Longest run of consecutive days, and the run that is still going (yesterday keeps a run alive until today is done). */
export function streaks(days: Set<string>, today: string) {
  const sorted = [...days].sort();
  let best = 0;
  let run = 0;
  let prev = "";
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  let current = 0;
  let d = days.has(today) ? today : addDays(today, -1);
  while (days.has(d)) {
    current += 1;
    d = addDays(d, -1);
  }
  return { current, best };
}

export type Group = { key: string; label: string; emoji: string; kind: Kind; days: number };

/** Items grouped by what they are, each counted once per day, most days first. */
export function groupItems(items: Item[]): Group[] {
  const map = new Map<string, { g: Omit<Group, "days">; days: Set<string> }>();
  for (const it of items) {
    const key = `${it.kind}:${it.label}`;
    let e = map.get(key);
    if (!e) {
      e = { g: { key, label: it.label, emoji: it.emoji, kind: it.kind }, days: new Set() };
      map.set(key, e);
    }
    e.days.add(it.day);
  }
  return [...map.values()].map((e) => ({ ...e.g, days: e.days.size })).sort((a, b) => b.days - a.days || a.label.localeCompare(b.label));
}

export type SearchResult = {
  days: Set<string>;
  total: number;
  first: string | null;
  last: string | null;
  groups: Group[];
};

/** Every item whose name, or the words around it, contains each word of the question. "sudoku", "work out" and "lymphatic" all work. */
export function search(items: Item[], query: string): SearchResult | null {
  const asked = query.toLowerCase().split(/[^a-z0-9']+/).filter((w) => w.length > 1 && !STOP.has(w));
  if (!asked.length) return null;
  const hays = items.map((it) => `${it.label} ${it.find}`.toLowerCase());
  // "playing" and "working" are looked up as "play" and "work"; a word that appears nowhere is ignored, so "playing sudoku" finds sudoku.
  const stem = (w: string) => (w.length > 4 ? w.replace(/(ing|ed|s)$/, "") : w);
  const words = asked.map(stem).filter((w) => hays.some((h) => h.includes(w)));
  if (!words.length) return { days: new Set(), total: 0, first: null, last: null, groups: [] };
  const hit = items.filter((_, i) => words.every((w) => hays[i].includes(w)));
  const days = new Set(hit.map((h) => h.day));
  const sorted = [...days].sort();
  return { days, total: hit.length, first: sorted[0] ?? null, last: sorted[sorted.length - 1] ?? null, groups: groupItems(hit).slice(0, 6) };
}

const STOP = new Set(["how", "many", "days", "day", "have", "has", "been", "did", "the", "and", "for", "was", "were", "with", "much", "times", "time", "i", "my", "me", "do", "does", "doing", "of", "in", "on", "to", "a", "an", "is", "am", "are"]);
