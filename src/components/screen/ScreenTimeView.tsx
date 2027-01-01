"use client";

import { useEffect, useState } from "react";
import "@/app/willow-techlab.css";
import { Card } from "@/components/ui/Card";
import { ErrorNote, Modal, useConfirm } from "@/components/ui/Modal";
import { PageBuddy } from "@/components/ui/PageBuddy";
import { addDays, fmtDay, todayYMD } from "@/lib/dates";
import { hm } from "@/lib/willow/logic";
import { cachedFetch, peekCache } from "@/lib/swrCache";
import { deleteScreenDay } from "@/lib/willow/screen-actions";
import { loadRecentScreenDays, loadScreenRange, rangeDays, type ScreenDay } from "@/lib/willow/screen";
import { ScreenDialog } from "./ScreenDialog";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const PREVIEW_LIMIT = 5;

type Loaded = { today: string; recent: ScreenDay[]; range: ScreenDay[] };

/** Averages, change, the bars for this week against last week, top apps, and the saved days. Nothing is judged. */
function summarise({ today, range, recent }: Loaded) {
  const byDay = new Map(range.map((d) => [d.day, d]));
  const days = rangeDays(today, 7);
  const cur = days.map((d) => byDay.get(d) ?? null);
  const prev = rangeDays(addDays(today, -7), 7).map((d) => byDay.get(d) ?? null);
  const avg = (xs: (ScreenDay | null)[]) => {
    const v = xs.filter((x): x is ScreenDay => !!x).map((x) => x.total);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const avgCur = avg(cur);
  const avgPrev = avg(prev);
  const change = avgCur != null && avgPrev != null && avgPrev > 0 ? Math.round(((avgCur - avgPrev) / avgPrev) * 100) : null;
  const apps = new Map<string, number>();
  for (const d of cur) for (const a of d?.apps ?? []) apps.set(a.name, (apps.get(a.name) ?? 0) + a.minutes);
  const topApps = [...apps.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  return { days, cur, prev, avgCur, avgPrev, change, logged: cur.filter(Boolean).length, topApps, recent };
}

/** The Screen Time page: daily totals and social minutes, log, edit and delete per day. */
export function ScreenTimeView() {
  const [data, setData] = useState<Loaded | null>(() => (typeof window === "undefined" ? null : peekCache<Loaded>("screen:recent")));
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [dialogDay, setDialogDay] = useState<string | null>(null);
  const [viewAll, setViewAll] = useState(false);
  const { ask, dialog: confirm } = useConfirm();

  const reload = () => setTick((t) => t + 1);

  useEffect(() => {
    let live = true;
    const today = todayYMD();
    cachedFetch("screen:recent", async () => {
      const [recent, range] = await Promise.all([loadRecentScreenDays(200), loadScreenRange(addDays(today, -13), today)]);
      return { today, recent, range };
    })
      .then((next) => {
        if (live) {
          setData(next);
          setErr(null);
        }
      })
      .catch((e) => {
        if (live) setErr(errorText(e));
      });
    return () => {
      live = false;
    };
  }, [tick]);

  async function removeDay(day: string) {
    if (!(await ask("Delete this day’s screen time?"))) return;
    try {
      await deleteScreenDay(day);
      reload();
    } catch (e) {
      setErr(errorText(e));
      reload();
    }
  }

  const s = data ? summarise(data) : null;
  const labels = s ? s.days.map((d) => fmtDay(d, { weekday: "short" })) : [];

  return (
    <div className="grid screen-page">
      <div className="card page-hero-card tone-sky-blush">
        <div className="page-hero-left">
          <PageBuddy kind="screen" />
          <div>
            <h1>Screen time</h1>
          </div>
        </div>
        <div className="row-inline" style={{ gap: 8 }}>
          {s && (
            <div className="day-stats">
              <span className="day-chip tone-blush">This week: {s.avgCur == null ? "—" : hm(s.avgCur)}</span>
              <span className="day-chip tone-lavender">Last week: {s.avgPrev == null ? "—" : hm(s.avgPrev)}</span>
              <span className="day-chip tone-mint">
                {s.change == null ? "—" : s.change > 0 ? `+${s.change}%` : s.change < 0 ? `-${Math.abs(s.change)}%` : "0%"}
              </span>
              <span className="day-chip tone-sky">{s.logged}/7 days</span>
            </div>
          )}
          <button type="button" className="wbtn primary small" style={{ minHeight: 32 }} onClick={() => setDialogDay(todayYMD())}>
            + Log today
          </button>
        </div>
      </div>
      <ErrorNote error={err} />

      {!s ? (
        <p className="empty">Opening screen time…</p>
      ) : (
        <div className="goal-bento-3">
          <Card title="This week vs last" right={<span className="count-pill tone-blush">Min / day</span>} className="cal-tint-blush">
            <Bars
              labels={labels}
              series={[
                { name: "This week", values: s.cur.map((d) => Math.round(d?.total ?? 0)), color: "#E87A9F" },
                { name: "Last week", values: s.prev.map((d) => Math.round(d?.total ?? 0)), color: "#BFAEFD" },
              ]}
            />
            <div className="screen-legend">
              <span className="row-inline" style={{ gap: 5 }}>
                <i className="screen-swatch" style={{ background: "#E87A9F" }} />
                This week
              </span>
              <span className="row-inline" style={{ gap: 5 }}>
                <i className="screen-swatch" style={{ background: "#BFAEFD" }} />
                Last week
              </span>
            </div>
          </Card>

          <Card title="Most used apps" right={<span className="count-pill">This week</span>} className="cal-tint-lavender">
            {s.topApps.length ? (
              <ul className="list">
                {s.topApps.map(([name, min]) => (
                  <li key={name} className="item" style={{ padding: "5px 2px", fontSize: 13 }}>
                    <span className="grow">{name}</span>
                    <span className="count-pill">{hm(min)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty">No app totals logged yet.</div>
            )}
          </Card>

          <Card
            title="Records"
            right={
              <div className="row-inline" style={{ gap: 6 }}>
                <span className="count-pill tone-sky">{s.recent.length}</span>
                {s.recent.length > PREVIEW_LIMIT && (
                  <button type="button" className="wbtn soft small" style={{ minHeight: 26, padding: "2px 10px", fontSize: 12 }} onClick={() => setViewAll(true)}>
                    View all
                  </button>
                )}
              </div>
            }
            className="cal-tint-sky"
          >
            {s.recent.length ? (
              <>
                <ul className="list">
                  {s.recent.slice(0, PREVIEW_LIMIT).map((d) => (
                    <li key={d.day} className="item screen-record" style={{ padding: "5px 2px", fontSize: 13 }}>
                      <span className="grow">
                        {fmtDay(d.day, { weekday: "short", month: "short", day: "numeric" })}{" "}
                        <span className="small muted">
                          · social {hm(d.social)}
                          {d.apps.length ? ` · ${d.apps.map((a) => a.name).join(", ")}` : ""}
                        </span>
                      </span>
                      <span className="num" style={{ fontWeight: 600 }}>{hm(d.total)}</span>
                      <span className="screen-record-actions">
                        <button type="button" className="wbtn ghost small" style={{ minHeight: 24, padding: "2px 6px", fontSize: 11.5 }} onClick={() => setDialogDay(d.day)}>
                          Edit
                        </button>
                        <button type="button" className="wbtn danger small" style={{ minHeight: 24, padding: "2px 6px", fontSize: 11.5 }} onClick={() => removeDay(d.day)}>
                          Delete
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
                {s.recent.length > PREVIEW_LIMIT && (
                  <div style={{ marginTop: 8, textAlign: "center" }}>
                    <button type="button" className="wbtn soft small" onClick={() => setViewAll(true)}>
                      View all {s.recent.length} records
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="empty">No days logged yet.</div>
            )}
          </Card>
        </div>
      )}

      {viewAll && s && (
        <Modal title={`All screen time records (${s.recent.length})`} onClose={() => setViewAll(false)}>
          <ul className="list">
            {s.recent.map((d) => (
              <li key={d.day} className="item screen-record" style={{ padding: "6px 2px", fontSize: 13 }}>
                <span className="grow">
                  {fmtDay(d.day, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}{" "}
                  <span className="small muted">
                    · social {hm(d.social)}
                    {d.apps.length ? ` · ${d.apps.map((a) => a.name).join(", ")}` : ""}
                  </span>
                </span>
                <span className="num" style={{ fontWeight: 600 }}>{hm(d.total)}</span>
                <span className="screen-record-actions">
                  <button
                    type="button"
                    className="wbtn ghost small"
                    style={{ minHeight: 24, padding: "2px 6px", fontSize: 11.5 }}
                    onClick={() => {
                      setViewAll(false);
                      setDialogDay(d.day);
                    }}
                  >
                    Edit
                  </button>
                  <button type="button" className="wbtn danger small" style={{ minHeight: 24, padding: "2px 6px", fontSize: 11.5 }} onClick={() => removeDay(d.day)}>
                    Delete
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </Modal>
      )}

      {dialogDay && (
        <ScreenDialog
          day={dialogDay}
          onSaved={() => {
            setDialogDay(null);
            reload();
          }}
          onClose={() => setDialogDay(null)}
        />
      )}
      {confirm}
    </div>
  );
}

/** Two-series bars for the week, drawn as SVG with the legacy layout. */
function Bars({ labels, series }: { labels: string[]; series: { name: string; values: number[]; color: string }[] }) {
  const W = 640;
  const H = 180;
  const L = 34;
  const B = 24;
  const T = 8;
  const max = Math.max(1, ...series.flatMap((x) => x.values));
  const n = labels.length || 1;
  const gw = (W - L) / n;
  const bw = (gw * 0.72) / series.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart screen-chart" role="img" aria-label="Minutes per day, this week against last week">
      {[0, 0.5, 1].map((f) => {
        const y = T + (H - B - T) * (1 - f);
        return (
          <g key={f}>
            <line className="grid-line" x1={L} x2={W} y1={y} y2={y} />
            <text x={L - 6} y={y + 4} textAnchor="end">
              {Math.round(max * f)}
            </text>
          </g>
        );
      })}
      {series.map((s, si) =>
        s.values.map((v, i) => {
          const bh = (v / max) * (H - B - T);
          const x = L + i * gw + gw * 0.14 + si * bw;
          return (
            <rect key={`${si}-${i}`} x={x} y={H - B - bh} width={bw * 0.9} height={bh} rx={3} style={{ fill: s.color }}>
              <title>{`${s.name}, ${labels[i] ?? ""}: ${hm(v)}`}</title>
            </rect>
          );
        }),
      )}
      {labels.map((l, i) => (
        <text key={`${l}-${i}`} x={L + i * gw + gw / 2} y={H - 6} textAnchor="middle">
          {l}
        </text>
      ))}
    </svg>
  );
}
