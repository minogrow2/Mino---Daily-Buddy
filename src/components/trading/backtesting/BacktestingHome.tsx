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
      <main className="mx-auto max-w-5xl space-y-4 p-3 sm:p-5">
        <header className="glass overflow-hidden rounded-[24px]">
          <div className="relative h-28 sm:h-32">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/img/ft/logger.webp" alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
            <div className="relative flex h-full flex-col justify-end p-4 sm:p-5 text-white">
              <Link href="/goals/finance-trading" className="mb-1.5 w-fit rounded-full bg-white/20 px-3 py-0.5 text-xs backdrop-blur-md transition hover:bg-white/30">
                ← Finance Trading
              </Link>
              <h1 className="font-display text-2xl sm:text-3xl">Backtesting Logger</h1>
            </div>
          </div>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="glass inline-flex rounded-full p-1" role="tablist" aria-label="Sections">
            {TABS.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${tab === t.key ? "text-white shadow-sm" : "text-muted hover:text-fg"}`}
                style={tab === t.key ? { background: "var(--sage-deep)" } : undefined}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-sage btn-sm" onClick={() => setMnqOpen(true)}>
              MNQ Sizer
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
