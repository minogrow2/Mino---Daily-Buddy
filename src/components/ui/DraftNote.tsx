"use client";

import { useState } from "react";

/** Shown when a form opens with writing that was never saved. Throwing it away takes two taps. */
export function DraftNote({ show, onDiscard }: { show: boolean; onDiscard: () => void }) {
  const [sure, setSure] = useState(false);
  if (!show) return null;
  return (
    <div className="draft-note" role="status">
      <span>Your unsaved writing is back. Save it to keep it.</span>
      <button
        type="button"
        className="wbtn ghost small"
        onBlur={() => setSure(false)}
        onClick={() => {
          if (!sure) return setSure(true);
          setSure(false);
          onDiscard();
        }}
      >
        {sure ? "Tap again to discard" : "Discard"}
      </button>
    </div>
  );
}
