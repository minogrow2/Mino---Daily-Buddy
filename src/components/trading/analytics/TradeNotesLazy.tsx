"use client";

import dynamic from "next/dynamic";

/** Lazy-loaded TipTap rich notes editor for trade notes (deferred out of initial TradeZella bundle). */
export const TradeNotesEditor = dynamic(
  () => import("./TradeNotesEditor").then((m) => m.TradeNotesEditor),
  {
    ssr: false,
    loading: () => <div className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted">Loading notes…</div>,
  },
);

/** Lazy-loaded full-fidelity TipTap rich notes preview below TradeZella charts. */
export const TradeNotesPreview = dynamic(
  () => import("./TradeNotesEditor").then((m) => m.TradeNotesPreview),
  {
    ssr: false,
    loading: () => <div className="py-2 text-xs text-muted">Loading explanation…</div>,
  },
);
