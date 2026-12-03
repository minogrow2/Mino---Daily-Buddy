"use client";

import Link from "next/link";
import { useState } from "react";
import { DocLibrary } from "../DocLibrary";
import { MnqCalculatorModal } from "../mnq/MnqCalculatorModal";

const TABS = [
  { key: "sessions", label: "Sessions" },
  { key: "templates", label: "Templates" },
] as const;

/** The Backtesting Logger: a library of session documents, plus reusable templates, with MNQ calculator popup. */
export function BacktestingHome() {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("sessions");
  const [mnqOpen, setMnqOpen] = useState(false);

  return (
    <div className="ft-bg">
      <main className="mx-auto max-w-5xl space-y-5 p-4 sm:p-8">
        <header className="glass overflow-hidden">
          <div className="relative h-36 sm:h-44">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/img/ft/logger.webp" alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-black/10" />
            <div className="relative flex h-full flex-col justify-end p-5 text-white">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Link href="/goals/finance-trading" className="w-fit rounded-full bg-white/20 px-3 py-1 text-xs backdrop-blur-md hover:bg-white/30">
                  ← Finance Trading
                </Link>
                <Link href="/goals/finance-trading/analytics" className="w-fit rounded-full bg-white/20 px-3 py-1 text-xs backdrop-blur-md hover:bg-white/30">
                  View Backtesting Analytics →
                </Link>
              </div>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h1 className="font-display text-3xl sm:text-4xl">Backtesting Logger</h1>
                <button
                  type="button"
                  onClick={() => setMnqOpen(true)}
                  className="rounded-full border border-white/30 bg-white/20 px-4 py-1.5 text-sm font-medium text-white backdrop-blur-md transition hover:bg-white/30"
                >
                  🧮 MNQ Position Sizer
                </button>
              </div>
            </div>
          </div>
          <p className="p-4 text-sm text-muted">
            Write up each backtesting session with its reasoning, screenshots and lessons. Use the MNQ Position Sizer popup to size and log trades directly into Backtesting Analytics.
          </p>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="glass inline-flex p-1" role="tablist" aria-label="Sections">
            {TABS.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={`rounded-full px-4 py-1.5 text-sm transition ${tab === t.key ? "text-white" : "text-muted hover:text-fg"}`}
                style={tab === t.key ? { background: "var(--sage-deep)" } : undefined}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-sage btn-sm" onClick={() => setMnqOpen(true)}>
              🧮 MNQ Calculator
            </button>
            <Link href="/goals/finance-trading/analytics" className="btn btn-sm">
              Backtesting Analytics →
            </Link>
          </div>
        </div>

        {tab === "sessions"
          ? <DocLibrary kind="backtest" basePath="/goals/finance-trading/backtesting" noun="session" />
          : <DocLibrary kind="template" basePath="/goals/finance-trading/backtesting/templates" noun="template" />}
      </main>

      {mnqOpen && <MnqCalculatorModal onClose={() => setMnqOpen(false)} showAnalyticsLink />}
    </div>
  );
}
