"use client";

import dynamic from "next/dynamic";

/** Code-split MNQ Position Sizer modal: downloads zero JS until the user clicks MNQ Sizer. */
export const MnqCalculatorModal = dynamic(
  () => import("./MnqCalculatorModal").then((m) => m.MnqCalculatorModal),
  {
    ssr: false,
    loading: () => (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-xs">
        <div className="glass rounded-[22px] px-6 py-4 text-sm text-muted">Opening MNQ Sizer…</div>
      </div>
    ),
  },
);
