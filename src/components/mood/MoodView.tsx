"use client";

import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { ErrorNote } from "@/components/ui/Modal";
import { PageBuddy } from "@/components/ui/PageBuddy";
import { addDays, daysInMonth, fmtDay, fmtMonth, monthStartOf, todayYMD, weekday } from "@/lib/dates";
import { moodOf, MOODS } from "@/lib/willow/constants";
import { hm, pct } from "@/lib/willow/logic";
import { cachedFetch, peekCache } from "@/lib/swrCache";
import { isLogged, loadMoodPage, splitPages, textOf, type MoodPage } from "@/lib/willow/mood";
import { setDayPin } from "@/lib/willow/mood-actions";
import type { MoodPhoto } from "@/lib/willow/types";
import { usePhotoUrls } from "@/lib/usePhotoUrls";
import { MoodDayCard } from "./MoodDayCard";
import dynamic from "next/dynamic";
import { ScrapBook, ScrapPage } from "./ScrapPage";

const MoodDayDialog = dynamic(() => import("./MoodDayDialog").then((m) => m.MoodDayDialog), { ssr: false });

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MOOD_TONES = ["butter", "mint", "lavender", "blush", "sky", "sky", "blush", "lavender", "butter"] as const;
const toneForMood = (key?: string | null) => {
  if (!key) return "lavender";
  const idx = MOODS.findIndex((m) => m.key === key);
  return idx >= 0 ? MOOD_TONES[idx % MOOD_TONES.length] : "lavender";
};

/** The Mood page: inline day switcher, 12-col bento (Mood card, 30-day distribution, clickable mood calendar, routine patterns), and polaroid scrapbook. */
export function MoodView() {
  // The clock is read after mount, never while the page is prerendered.
  const [today, setToday] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [page, setPage] = useState<MoodPage | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const d = todayYMD();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the clock after mount
    setToday(d);
    const hit = peekCache<MoodPage>(`mood:${d}`);
    if (hit) setPage(hit);
  }, []);

  useEffect(() => {
    if (!today) return;
    let live = true;
    cachedFetch(`mood:${today}`, () => loadMoodPage(addDays(today, -29)))
      .then((p) => {
        if (live) {
          setPage(p);
          setErr(null);
        }
      })
      .catch((e) => {
        if (live) setErr(errorText(e));
      });
    return () => {
      live = false;
    };
  }, [today, tick]);

  const cur = picked ?? today;
  const moodBy = useMemo(() => new Map((page?.moods ?? []).map((m) => [m.day, m] as const)), [page]);
  const photosBy = useMemo(() => {
    const map = new Map<string, MoodPhoto[]>();
    for (const p of page?.photos ?? []) {
      const list = map.get(p.day);
      if (list) list.push(p);
      else map.set(p.day, [p]);
    }
    return map;
  }, [page]);
  const pinned = useMemo(() => new Set(page?.pins ?? []), [page]);
  const logged = useMemo(() => {
    const days = new Set<string>([...(page?.moods ?? []).map((m) => m.day), ...photosBy.keys()]);
    return [...days]
      .filter((d) => isLogged(moodBy.get(d), photosBy.get(d)?.length ?? 0))
      .sort((a, b) => (a < b ? 1 : -1));
  }, [page, moodBy, photosBy]);
  const parts = useMemo(() => splitPages(logged, pinned, showAll), [logged, pinned, showAll]);
  const firstIds = [...parts.pinned, ...parts.shown]
    .map((d) => photosBy.get(d)?.[0]?.media_id)
    .filter((x): x is string => !!x);
  const urls = usePhotoUrls(firstIds);

  const days30 = useMemo(() => (today ? Array.from({ length: 30 }, (_, i) => addDays(today, i - 29)) : []), [today]);
  const habitCount = useMemo(() => {
    const ids = new Set(page?.habitIds ?? []);
    const counts = new Map<string, number>();
    for (const c of page?.checks ?? []) if (ids.has(c.habit_id)) counts.set(c.day, (counts.get(c.day) ?? 0) + 1);
    return counts;
  }, [page]);

  if (!today || !page || !cur) {
    return (
      <div className="grid">
        <div>
          <div className="eyebrow">Mood &amp; memories</div>
          <h1>Mood</h1>
        </div>
        <ErrorNote error={err} />
        {!err && <p className="empty">Opening your mood page…</p>}
      </div>
    );
  }

  const dist = MOODS.map((m, idx) => ({
    ...m,
    tone: MOOD_TONES[idx % MOOD_TONES.length],
    n: days30.filter((d) => moodBy.get(d)?.mood === m.key).length,
  }));
  const maxN = Math.max(1, ...dist.map((x) => x.n));
  const logged30 = dist.reduce((s, x) => s + x.n, 0);

  const routines = MOODS.flatMap((m, idx) => {
    const ds = days30.filter((d) => moodBy.get(d)?.mood === m.key);
    if (!ds.length) return [];
    const avgHab = Math.round((ds.reduce((s, d) => s + (habitCount.get(d) ?? 0), 0) / ds.length) * 10) / 10;
    const scr = ds.map((d) => page.screen[d]).filter((v): v is number => v != null);
    const avgScr = scr.length ? scr.reduce((a, b) => a + b, 0) / scr.length : null;
    return [{ ...m, tone: MOOD_TONES[idx % MOOD_TONES.length], n: ds.length, avgHab, avgScr }];
  });

  const stepDay = (delta: number) => {
    const next = addDays(cur, delta);
    if (next > today) return;
    setPicked(next === today ? null : next);
  };

  const first = monthStartOf(cur);
  const lead = (weekday(first) + 6) % 7;
  const cells = [
    ...DOW.map((x) => (
      <div key={x} className="dow">
        {x}
      </div>
    )),
    ...Array.from({ length: lead }, (_, i) => <div key={`b${i}`} className="day blank" />),
    ...Array.from({ length: daysInMonth(first) }, (_, i) => {
      const ymd = `${first.slice(0, 7)}-${String(i + 1).padStart(2, "0")}`;
      const mood = moodOf(moodBy.get(ymd)?.mood);
      const tone = toneForMood(mood?.key);
      const future = ymd > today;
      return (
        <button
          key={ymd}
          type="button"
          disabled={future}
          className={`day mood-cal-day${mood ? ` has-mood tone-${tone}` : ""}${ymd === today ? " today" : ""}${ymd === cur ? " selected" : ""}${future ? " future" : ""}`}
          aria-label={`${fmtDay(ymd, { month: "long", day: "numeric" })}${mood ? `, ${mood.label}` : ""}`}
          aria-pressed={ymd === cur}
          onClick={() => setPicked(ymd === today ? null : ymd)}
        >
          <span className="mood-cal-num">{i + 1}</span>
          {mood && (
            <span className="mood-cal-ico" aria-hidden="true">
              <Icon body={mood.icon} className="mi" />
            </span>
          )}
        </button>
      );
    }),
  ];

  const edit = (fn: (p: MoodPage) => MoodPage) => setPage((p) => (p ? fn(p) : p));
  const reload = () => setTick((t) => t + 1);
  const togglePin = (d: string) => {
    const on = !pinned.has(d);
    setPage((p) => (p ? { ...p, pins: on ? [...p.pins, d] : p.pins.filter((x) => x !== d) } : p));
    setDayPin(d, on).catch((e) => {
      setErr(errorText(e));
      reload();
    });
  };
  const editDay = (d: string) => {
    setOpen(null);
    setPicked(d === today ? null : d);
    window.setTimeout(() => document.getElementById("mood-card")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  };
  const snip = (d: string) => textOf(moodBy.get(d)).slice(0, 140);

  return (
    <div className="grid mood-page">
      <div className="card page-hero-card tone-blush-butter">
        <div className="page-hero-left">
          <PageBuddy kind="mood" />
          <h1>Mood</h1>
        </div>
        <div className="mood-date-nav">
          <button type="button" className="wbtn ghost small" style={{ padding: "2px 8px", minHeight: 30 }} aria-label="Previous day" onClick={() => stepDay(-1)}>
            ‹
          </button>
          <input
            className="winput mood-date-input"
            type="date"
            aria-label="Choose day"
            value={cur}
            max={today}
            onChange={(e) => {
              const v = e.target.value;
              setPicked(v && v < today ? v : null);
            }}
          />
          <button
            type="button"
            className="wbtn ghost small"
            style={{ padding: "2px 8px", minHeight: 30 }}
            aria-label="Next day"
            disabled={cur >= today}
            onClick={() => stepDay(1)}
          >
            ›
          </button>
          {cur !== today && (
            <button type="button" className="wbtn soft small" style={{ minHeight: 30, padding: "2px 10px", fontSize: 12 }} onClick={() => setPicked(null)}>
              Today
            </button>
          )}
        </div>
      </div>

      <ErrorNote error={err} />

      <div className="cal-day-bento">
        <MoodDayCard
          day={cur}
          today={today}
          row={moodBy.get(cur)}
          photos={photosBy.get(cur) ?? []}
          edit={edit}
          reload={reload}
          className="cal-span-7"
        />

        <Card title="Last 30 days" right={<span className="count-pill">{logged30} logged</span>} className="cal-span-5 cal-tint-lavender">
          <div className="mood-dist-list">
            {dist.map((x) => (
              <div key={x.key} className="mood-dist-row">
                <span className={`mood-dist-ico tone-${x.tone}`} aria-hidden="true">
                  <Icon body={x.icon} className="mi" />
                </span>
                <span className="mood-dist-label">{x.label}</span>
                <div className={`bar mood-bar tone-${x.tone}`}>
                  <span style={{ width: `${pct(x.n, maxN)}%` }} />
                </div>
                <span className="num small mood-dist-num">{x.n}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Mood calendar" right={<span className="count-pill tone-sky">{fmtMonth(cur)}</span>} className="cal-span-5 cal-tint-sky">
          <div className="month-grid mood-cal mood-cal-grid">{cells}</div>
        </Card>

        <Card title="Patterns next to routines" right={<span className="count-pill tone-mint">30 days</span>} className="cal-span-7 cal-tint-mint">
          {routines.length ? (
            <div className="table-scroll">
              <table className="simple">
                <thead>
                  <tr>
                    <th>Mood</th>
                    <th>Days</th>
                    <th>Habits (avg)</th>
                    <th>Screen (avg)</th>
                  </tr>
                </thead>
                <tbody>
                  {routines.map((r) => (
                    <tr key={r.key}>
                      <td>
                        <span className="row-inline" style={{ gap: 8 }}>
                          <span className={`mood-dist-ico tone-${r.tone}`} aria-hidden="true">
                            <Icon body={r.icon} className="mi" />
                          </span>
                          <strong>{r.label}</strong>
                        </span>
                      </td>
                      <td className="num">
                        <span className={`count-pill tone-${r.tone}`}>{r.n}</span>
                      </td>
                      <td className="num">{r.avgHab}</td>
                      <td className="num">{r.avgScr != null ? hm(r.avgScr) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">Log moods to see routine patterns here.</div>
          )}
        </Card>
      </div>

      <Card title="Scrapbook" right={<span className="count-pill tone-butter">{logged.length} memories</span>} className="cal-tint-butter">
        <ScrapBook
          pinned={parts.pinned}
          shown={parts.shown}
          older={parts.older}
          showAll={showAll}
          onMore={() => setShowAll((s) => !s)}
          variant="scrapbook"
          empty={<div className="empty">No moods or photos logged yet.</div>}
          render={(d, i) => {
            const photos = photosBy.get(d) ?? [];
            return (
              <ScrapPage
                key={d}
                date={fmtDay(d, { weekday: "short", month: "short", day: "numeric" })}
                index={i}
                pinned={pinned.has(d)}
                mood={moodOf(moodBy.get(d)?.mood)}
                photoUrl={photos[0] ? urls[photos[0].media_id] : undefined}
                photoCount={photos.length}
                snippet={snip(d)}
                onOpen={() => setOpen(d)}
                onPin={() => togglePin(d)}
              />
            );
          }}
        />
      </Card>

      {open && (
        <MoodDayDialog
          day={open}
          row={moodBy.get(open)}
          photos={photosBy.get(open) ?? []}
          pinned={pinned.has(open)}
          onPin={() => togglePin(open)}
          onEdit={() => editDay(open)}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
