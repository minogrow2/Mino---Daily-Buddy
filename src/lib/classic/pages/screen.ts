import { addDays, fmtDay, todayYMD } from "@/lib/dates";
import { hm } from "@/lib/willow/logic";
import { parseApps, rangeDays, type ScreenApp } from "@/lib/willow/screen";
import { esc, svgBarChart } from "../html";
import { classicRedirect } from "../shell";
import { fNum, fRaw, fStr, isYmd, type ClassicContext, type ClassicPageResult } from "../types";

export async function renderScreen(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { sb, searchParams } = ctx;
  const today = todayYMD();
  const range = searchParams.get("r") === "30" ? 30 : 7;
  const days = rangeDays(today, range);
  const from = days[0];

  const [daysRes, appsRes] = await Promise.all([
    sb.from("screen_days").select("day,total_minutes,social_minutes").gte("day", addDays(today, -60)).order("day", { ascending: false }),
    sb.from("screen_apps").select("day,name,minutes").gte("day", addDays(today, -60)).order("position", { ascending: true }),
  ]);

  const rows = (daysRes.data ?? []) as { day: string; total_minutes: number; social_minutes: number }[];
  const appsByDay = new Map<string, ScreenApp[]>();
  for (const a of (appsRes.data ?? []) as { day: string; name: string; minutes: number }[]) {
    appsByDay.set(a.day, [...(appsByDay.get(a.day) ?? []), { name: a.name, minutes: a.minutes }]);
  }
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const inRange = rows.filter((r) => r.day >= from && r.day <= today);
  const avgTotal = inRange.length ? Math.round(inRange.reduce((t, r) => t + r.total_minutes, 0) / inRange.length) : 0;
  const avgSocial = inRange.length ? Math.round(inRange.reduce((t, r) => t + r.social_minutes, 0) / inRange.length) : 0;

  const chartSvg = svgBarChart(
    days.map((d) => ({
      label: d.slice(8),
      value: Math.round(((byDay.get(d)?.total_minutes ?? 0) / 60) * 10) / 10,
      color: "#A9535F",
    })),
    { height: 115, unit: "h" },
  );

  const todayRow = byDay.get(today);
  const todayApps = appsByDay.get(today) ?? [];

  const body = `
    <section class="card">
      <div class="card-head">
        <h1>Screen Time</h1>
        <div class="row">
          <a href="/screen?r=7" class="btn btn-xs${range === 7 ? " btn-primary" : ""}">7d</a>
          <a href="/screen?r=30" class="btn btn-xs${range === 30 ? " btn-primary" : ""}">30d</a>
        </div>
      </div>
      <div class="g2 mb8">
        <div class="stat"><div class="stat-v">${esc(hm(avgTotal))}</div><div class="stat-k">Avg daily (${range}d)</div></div>
        <div class="stat"><div class="stat-v">${esc(hm(avgSocial))}</div><div class="stat-k">Avg social</div></div>
      </div>
      ${chartSvg}
    </section>

    <section class="card">
      <h2 class="mb8">Log Screen Time</h2>
      <form method="post" action="/classic/screen">
        <input type="hidden" name="act" value="save">
        <div class="field"><label class="lbl">Day</label><input name="day" type="date" value="${today}" class="inp"></div>
        <div class="g2">
          <div class="field"><label class="lbl">Total (minutes)</label><input name="total" type="number" min="0" value="${todayRow?.total_minutes ?? ""}" required class="inp"></div>
          <div class="field"><label class="lbl">Social (minutes)</label><input name="social" type="number" min="0" value="${todayRow?.social_minutes ?? 0}" class="inp"></div>
        </div>
        <div class="field">
          <label class="lbl">Top apps (one per line: App, minutes)</label>
          <textarea name="apps" class="inp" placeholder="Safari, 45&#10;YouTube, 30">${esc(todayApps.map((a) => `${a.name}, ${a.minutes}`).join("\n"))}</textarea>
        </div>
        <button type="submit" class="btn btn-primary btn-sm">Save Day</button>
      </form>
    </section>

    <section class="card">
      <h2 class="mb8">Recent Days</h2>
      <ul class="list">
        ${
          rows.length
            ? rows
                .slice(0, 20)
                .map((r) => {
                  const ap = appsByDay.get(r.day) ?? [];
                  return `<li class="item">
                    <div class="item-grow">
                      <div><strong>${esc(fmtDay(r.day))}</strong> · ${esc(hm(r.total_minutes))} <span class="xs muted">(social ${esc(hm(r.social_minutes))})</span></div>
                      ${ap.length ? `<div class="xs muted">${esc(ap.map((a) => `${a.name} ${hm(a.minutes)}`).join(", "))}</div>` : ""}
                    </div>
                    <form method="post" action="/classic/screen" data-confirm="Delete this screen time day?">
                      <input type="hidden" name="act" value="del">
                      <input type="hidden" name="day" value="${r.day}">
                      <button type="submit" class="btn btn-ghost btn-xs">&times;</button>
                    </form>
                  </li>`;
                })
                .join("")
            : `<li class="item muted small">No days logged yet.</li>`
        }
      </ul>
    </section>
  `;

  return { title: "Screen Time", body };
}

export async function postScreen(ctx: ClassicContext, fd: FormData): Promise<Response> {
  const { sb, request } = ctx;
  const act = fStr(fd, "act");
  const go = (ok?: string, err?: string) => classicRedirect(request.url, "/screen", { ok, err });
  try {
    if (act === "save") {
      const day = isYmd(fStr(fd, "day")) ? fStr(fd, "day") : todayYMD();
      const total = Math.max(0, Math.round(fNum(fd, "total", 0)));
      const social = Math.max(0, Math.round(fNum(fd, "social", 0)));
      const apps = parseApps(fRaw(fd, "apps"));
      const { error } = await sb.from("screen_days").upsert({ day, total_minutes: total, social_minutes: social }, { onConflict: "user_id,day" });
      if (error) throw new Error(error.message);
      await sb.from("screen_apps").delete().eq("day", day);
      if (apps.length) {
        await sb.from("screen_apps").insert(apps.map((a, position) => ({ day, name: a.name, minutes: a.minutes, position })));
      }
      return go("Screen time saved");
    }
    if (act === "del") {
      const day = fStr(fd, "day");
      await sb.from("screen_apps").delete().eq("day", day);
      await sb.from("screen_days").delete().eq("day", day);
      return go();
    }
  } catch (e) {
    return go(undefined, e instanceof Error ? e.message : "Could not save.");
  }
  return go();
}
