"use client";

import { useEffect, useMemo, useState } from "react";
import "@/app/willow-savings.css";
import { Card } from "@/components/ui/Card";
import { ErrorNote, useConfirm } from "@/components/ui/Modal";
import { PageBuddy } from "@/components/ui/PageBuddy";
import { fmtDay, fmtMonth, todayYMD } from "@/lib/dates";
import { deleteSavingsEntry } from "@/lib/willow/savings-actions";
import {
  loadSavings,
  loadSavingsTarget,
  php,
  savingsSummary,
  type SavingsEntry,
  type SavingsKind,
} from "@/lib/willow/savings";
import { cachedFetch, peekCache } from "@/lib/swrCache";
import { SavingsDialog } from "./SavingsDialog";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

type Loaded = { today: string; entries: SavingsEntry[]; target: number };

/** Weekly savings in PHP: this week's progress against the target, the totals, and every deposit and withdrawal recorded. */
export function SavingsView() {
  const [loaded, setLoaded] = useState<Loaded | null>(() => (typeof window === "undefined" ? null : peekCache<Loaded>("savings:all")));
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [dialog, setDialog] = useState<{ kind: SavingsKind; entry: SavingsEntry | null } | null>(null);
  const { ask, dialog: confirm } = useConfirm();

  useEffect(() => {
    let live = true;
    const today = todayYMD();
    cachedFetch("savings:all", async () => {
      const [entries, target] = await Promise.all([loadSavings(), loadSavingsTarget()]);
      return { today, entries, target };
    })
      .then((next) => {
        if (live) {
          setLoaded(next);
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

  const reload = () => setTick((t) => t + 1);

  const s = useMemo(() => (loaded ? savingsSummary(loaded.entries, loaded.today, loaded.target) : null), [loaded]);

  async function remove(entry: SavingsEntry) {
    if (!(await ask("Delete this record? Your totals will update."))) return;
    try {
      await deleteSavingsEntry(entry.id);
      reload();
    } catch (e) {
      setErr(errorText(e));
    }
  }

  return (
    <div className="grid savings-page">
      <div className="card page-hero-card tone-mint-sky">
        <div className="page-hero-left">
          <PageBuddy kind="savings" />
          <h1>Savings</h1>
        </div>
        <div className="row-inline" style={{ gap: 6 }}>
          <button
            type="button"
            className="wbtn small primary"
            style={{ minHeight: 32 }}
            disabled={!loaded}
            onClick={() => setDialog({ kind: "deposit", entry: null })}
          >
            + Deposit
          </button>
          <button
            type="button"
            className="wbtn small soft"
            style={{ minHeight: 32 }}
            disabled={!loaded}
            onClick={() => setDialog({ kind: "withdrawal", entry: null })}
          >
            − Withdrawal
          </button>
        </div>
      </div>

      <ErrorNote error={err} />
      {!loaded && !err && <p className="empty">Opening your savings…</p>}

      {loaded && s && (
        <>
          <section className="card sv-hero reveal cal-tint-butter" style={{ padding: "13px 15px", borderRadius: 22 }}>
            <div className="stats" style={{ gap: 8 }}>
              <div className="stat" style={{ padding: "9px 11px" }}>
                <div className="small muted">Saved this week</div>
                <div className="v num" style={{ fontSize: 19 }}>{php(s.saved)}</div>
              </div>
              <div className="stat" style={{ padding: "9px 11px" }}>
                <div className="small muted">Weekly target</div>
                <div className="v num" style={{ fontSize: 19 }}>{php(s.target)}</div>
              </div>
              <div className="stat" style={{ padding: "9px 11px" }}>
                <div className="small muted">Remaining</div>
                <div className="v num" style={{ fontSize: 19 }}>{php(s.remaining)}</div>
              </div>
              <div className="stat" style={{ padding: "9px 11px" }}>
                <div className="small muted">Total accumulated</div>
                <div className="v num" style={{ fontSize: 19 }}>{php(s.balance)}</div>
              </div>
            </div>
            <div className="sv-hero-bar" style={{ marginTop: 10 }}>
              <div className="sv-hero-row">
                <span className="small">This week’s progress</span>
                <strong className="num">{s.progress}%</strong>
              </div>
              <div
                className="bar butter"
                style={{ marginTop: 5 }}
                role="progressbar"
                aria-label="This week’s progress"
                aria-valuenow={s.progress}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <span style={{ width: `${s.progress}%` }} />
              </div>
            </div>
          </section>

          <div className="goal-bento-3">
            <Card title="Weekly history" right={<span className="count-pill tone-mint">8 weeks</span>} className="cal-tint-mint" >
              <div className="table-scroll">
                <table className="simple">
                  <thead>
                    <tr>
                      <th>Week of</th>
                      <th>Saved</th>
                      <th>Progress</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.weeks.map((w) => (
                      <tr key={w.ws}>
                        <td>{fmtDay(w.ws, { month: "short", day: "numeric" })}</td>
                        <td className="num">{php(w.saved)}</td>
                        <td className="num">{w.progress}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card title="Monthly summary" right={<span className="count-pill tone-sky">Months</span>} className="cal-tint-sky">
              <div className="table-scroll">
                <table className="simple">
                  <thead>
                    <tr>
                      <th>Month</th>
                      <th>In</th>
                      <th>Out</th>
                      <th>Net</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.months.map((m) => (
                      <tr key={m.month}>
                        <td>{fmtMonth(m.month)}</td>
                        <td className="num">{php(m.dep)}</td>
                        <td className="num">{php(m.wd)}</td>
                        <td className="num">{php(m.net)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card title="Records" right={<span className="count-pill tone-blush">{loaded.entries.length}</span>} className="cal-tint-blush">
              {loaded.entries.length ? (
                <ul className="list">
                  {loaded.entries.map((e) => (
                    <li key={e.id} className="item wrap-row" style={{ padding: "5px 2px", fontSize: 13 }}>
                      <span className="grow">
                        {fmtDay(e.day, { month: "short", day: "numeric", year: "numeric" })}
                        {e.note && <span className="small muted"> — {e.note}</span>}
                      </span>
                      <span className={`num sv-amount${e.kind === "deposit" ? "" : " muted"}`}>
                        {e.kind === "deposit" ? "+" : "−"}
                        {php(e.amount)}
                      </span>
                      <div className="item-actions">
                        <button type="button" className="wbtn ghost small" style={{ minHeight: 24, padding: "2px 6px", fontSize: 11.5 }} onClick={() => setDialog({ kind: e.kind, entry: e })}>
                          Edit
                        </button>
                        <button type="button" className="wbtn danger small" style={{ minHeight: 24, padding: "2px 6px", fontSize: 11.5 }} onClick={() => remove(e)}>
                          Delete
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="empty">No deposits yet.</div>
              )}
            </Card>
          </div>
        </>
      )}

      {confirm}
      {dialog && loaded && (
        <SavingsDialog
          entry={dialog.entry}
          initialKind={dialog.kind}
          today={loaded.today}
          onSaved={() => {
            setDialog(null);
            reload();
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
