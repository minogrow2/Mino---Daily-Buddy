"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRows } from "../useRows";
import { ACCOUNT_TYPE_LABEL, useLiveSettings, type Account } from "./useLiveData";
import { AccountForm } from "./AccountForm";
import { MnqCalculatorModal } from "../mnq/MnqCalculatorModal";
import { DocLibrary } from "../DocLibrary";
import { DocEditor } from "@/components/editor/DocEditor";
import { fmtDay } from "@/lib/dates";
import { money } from "@/lib/trading/columns";
import { ErrorNote, useConfirm } from "@/components/ui/Modal";

const STATUS_TAG: Record<Account["status"], string> = { active: "Active", passed: "Passed", breached: "Breached", archived: "Archived" };

export function LiveHome() {
  const { settings, error: setErr, reload, setError } = useLiveSettings();
  const accounts = useRows<Account>("prop_accounts", null, [{ column: "created_at" }]);
  const [section, setSection] = useState<"accounts" | "journal">("accounts");
  const [openJournalId, setOpenJournalId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [mnqOpen, setMnqOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const router = useRouter();
  const { ask, dialog } = useConfirm();

  async function setActivated(on: boolean) {
    const { error } = await createClient()
      .from("live_settings")
      .upsert({ activated: on, activated_at: on ? new Date().toISOString() : null }, { onConflict: "user_id" });
    if (error) return setError(error.message);
    setError(null);
    reload();
  }

  async function activate() {
    if (
      !(await ask(
        "Turn on live trading? This unlocks prop firm & demo accounts, risk tracking, TradeZella analytics, Docs Logger, and the MNQ Sizer. Nothing connects to your broker — you log trades yourself.",
        "Turn on",
      ))
    )
      return;
    setActivated(true);
  }
  async function deactivate() {
    if (!(await ask("Turn off live trading? Your accounts, trades, and docs are kept, but the Live Trading workspace will be hidden until you turn it on again.", "Turn off")))
      return;
    setActivated(false);
  }

  const err = setErr ?? accounts.error;
  const list = (accounts.rows ?? []).filter((a) => showArchived || a.status !== "archived");

  return (
    <div className="ft-bg">
      <main className="mx-auto max-w-6xl space-y-5 p-4 sm:p-8">
        <header className="glass overflow-hidden rounded-[24px]">
          <div className="relative h-32 sm:h-36">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/img/ft/live.webp" alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
            <div className="relative flex h-full flex-col justify-end p-5 text-white">
              <Link href="/goals/finance-trading" className="mb-1.5 w-fit rounded-full bg-white/20 px-3 py-1 text-xs backdrop-blur-md transition hover:bg-white/30">
                ← Finance Trading
              </Link>
              <h1 className="font-display text-3xl sm:text-4xl">Live Trading</h1>
            </div>
          </div>
        </header>
        <ErrorNote error={err} />

        {settings === null ? (
          <p className="py-10 text-center text-sm text-muted">Loading…</p>
        ) : !settings.activated ? (
          <div className="glass glass-butter space-y-4 rounded-[24px] p-6 text-center sm:p-10">
            <span className="tape" aria-hidden />
            <p className="font-display text-2xl">Live trading is off</p>
            <p className="mx-auto max-w-xl text-sm text-muted">
              Track prop firm, forward-demo, or personal live accounts with TradeZella analytics, your MNQ Position Sizer, inline Docs Logger, and risk rules.
              Nothing connects to any broker, and you can turn it off anytime.
            </p>
            <button className="btn btn-primary" onClick={activate}>
              ACTIVATE LIVE TRADING
            </button>
          </div>
        ) : (
          <>
            {/* Top Workspace Bar: Accounts | General Journal + Quick Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="glass inline-flex rounded-full p-1" role="tablist" aria-label="Live Trading sections">
                {(
                  [
                    ["accounts", "Accounts"],
                    ["journal", "General Journal"],
                  ] as const
                ).map(([k, l]) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={section === k}
                    onClick={() => setSection(k)}
                    className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                      section === k ? "text-white shadow-sm" : "text-muted hover:text-fg"
                    }`}
                    style={section === k ? { background: "var(--sage-deep)" } : undefined}
                  >
                    {l}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="btn btn-sage btn-sm" onClick={() => setMnqOpen(true)}>
                  MNQ Sizer
                </button>
                <Link href="/goals/finance-trading/live/tools" className="btn btn-sm">
                  Checklist &amp; Risk
                </Link>
                {section === "accounts" && (
                  <button type="button" className="btn btn-sm" onClick={() => setCreating(true)}>
                    + New account
                  </button>
                )}
                <div className="relative">
                  <button
                    type="button"
                    className="btn btn-sm"
                    aria-label="Live trading options"
                    aria-expanded={menuOpen}
                    onClick={() => setMenuOpen((v) => !v)}
                  >
                    ⋯
                  </button>
                  {menuOpen && (
                    <div
                      role="menu"
                      className="glass absolute right-0 z-30 mt-1.5 w-48 space-y-0.5 p-1.5 shadow-lg"
                      style={{ background: "var(--surface)" }}
                    >
                      <label className="flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-fg hover:bg-surface-2">
                        <span>Show archived</span>
                        <input
                          type="checkbox"
                          checked={showArchived}
                          onChange={(e) => setShowArchived(e.target.checked)}
                          className="accent-[var(--sage-deep)]"
                        />
                      </label>
                      <button
                        type="button"
                        role="menuitem"
                        className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-rose hover:bg-surface-2"
                        onClick={() => {
                          setMenuOpen(false);
                          void deactivate();
                        }}
                      >
                        Turn off live trading
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {section === "accounts" && (
              <>
                <div className="flex items-baseline justify-between px-1">
                  <p className="text-xs text-muted">
                    Live since {settings.activated_at ? fmtDay(settings.activated_at.slice(0, 10)) : "today"} · Click an account to open Analytics &amp; Docs Logger
                  </p>
                </div>

                {accounts.rows === null ? (
                  <p className="py-10 text-center text-sm text-muted">Loading accounts…</p>
                ) : list.length === 0 ? (
                  <div className="glass rounded-[24px] p-12 text-center">
                    <p className="font-display text-2xl">{showArchived ? "No archived accounts" : "No accounts yet"}</p>
                    {!showArchived && (
                      <>
                        <p className="mt-1 text-sm text-muted">Add a prop firm, forward-demo, or personal account to track its trades, docs, and risk.</p>
                        <button type="button" className="btn btn-sage mt-4" onClick={() => setCreating(true)}>
                          + New account
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <ul className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                    {list.map((a) => (
                      <li key={a.id}>
                        <Link
                          href={`/goals/finance-trading/live/accounts/${a.id}`}
                          className="glass flex h-full flex-col rounded-[24px] p-5 transition hover:-translate-y-0.5 hover:shadow-md"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-display truncate text-xl">{a.firm_name}</p>
                              <p className="truncate text-xs text-muted">{a.account_label || "No label"}</p>
                            </div>
                            <span className="tag shrink-0">{STATUS_TAG[a.status]}</span>
                          </div>
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            <span className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-muted" style={{ background: "var(--surface-2)" }}>
                              {ACCOUNT_TYPE_LABEL[a.account_type ?? "prop_firm"]}
                            </span>
                            <span className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-muted capitalize" style={{ background: "var(--surface-2)" }}>
                              {a.drawdown_type} DD
                            </span>
                          </div>
                          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-3 text-sm tabular-nums">
                            <div>
                              <p className="text-[11px] text-muted">Account size</p>
                              <p className="font-semibold">{money(a.account_size, a.currency)}</p>
                            </div>
                            <div>
                              <p className="text-[11px] text-muted">Profit target</p>
                              <p className="font-semibold">{a.profit_target ? money(a.profit_target, a.currency) : "—"}</p>
                            </div>
                          </div>
                          <span className="mt-3 text-xs font-semibold text-rose">Open Analytics &amp; Docs →</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}

            {/* GENERAL JOURNAL / NOTES (outside daily logs & individual accounts) */}
            {section === "journal" && (
              <div className="glass rounded-[24px] p-4 sm:p-6">
                {openJournalId ? (
                  <DocEditor
                    key={openJournalId}
                    documentId={openJournalId}
                    backLabel="General Journal"
                    onBack={() => setOpenJournalId(null)}
                    onOpenCalculator={() => setMnqOpen(true)}
                  />
                ) : (
                  <div className="space-y-3">
                    <div>
                      <h2 className="font-display text-2xl">General Trading Journal &amp; Notes</h2>
                      <p className="text-xs text-muted">
                        A quiet space for mindset reflections, playbook updates, payout goals, and general notes outside of daily account logs.
                      </p>
                    </div>
                    <DocLibrary kind="live_note" accountId={null} noun="journal note" onOpenDoc={setOpenJournalId} />
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {mnqOpen && <MnqCalculatorModal mode="live" onClose={() => setMnqOpen(false)} liveAccounts={list} />}

      {creating && (
        <AccountForm
          account={null}
          onClose={() => setCreating(false)}
          onSaved={(id) => {
            setCreating(false);
            router.push(`/goals/finance-trading/live/accounts/${id}`);
          }}
        />
      )}
      {dialog}
    </div>
  );
}
