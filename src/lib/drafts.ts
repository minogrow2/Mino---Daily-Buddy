"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Unsaved writing is kept on this device until it is saved, so closing a pop-up, changing page or reloading
 * never loses it. Storage can be blocked or full, so every access is guarded.
 */
const PREFIX = "willow.draft.";

export function readDraft<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
export function writeDraft(key: string, value: unknown) {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* the writing stays on screen */
  }
}
export function removeDraft(key: string) {
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch {
    /* nothing to remove */
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
type Stored<T> = { base: T; value: T };

/**
 * A field comes back only if what it was written on top of is unchanged, so an old draft never covers
 * a newer saved version.
 */
function restore<T extends object>(key: string, base: T): { value: T; restored: boolean } {
  const stored = readDraft<Stored<T>>(key);
  const value = { ...base };
  let restored = false;
  if (stored?.base && stored.value) {
    for (const k of Object.keys(base) as (keyof T)[]) {
      if (stored.value[k] !== undefined && same(stored.base[k], base[k]) && !same(stored.value[k], base[k])) {
        value[k] = stored.value[k];
        restored = true;
      }
    }
  }
  return { value, restored };
}

/**
 * Form state that survives being closed. `initial` is the saved (or blank) version of the form.
 * Call `clear()` after a successful save when the form closes, or `reset()` when it stays open.
 * Give rich editors `key={round}` so they start again after a reset.
 */
export function useDraft<T extends object>(key: string, initial: T) {
  const [start] = useState(() => restore(key, initial));
  const [value, setValue] = useState(start.value);
  const [restored, setRestored] = useState(start.restored);
  const [round, setRound] = useState(0);
  const latest = useRef(start.value);
  // The saved version can change while the form exists (a save, or an edit on another page), so drafts compare
  // with the newest one, and fields with nothing unsaved follow it.
  const base = useRef(initial);
  useEffect(() => {
    const before = base.current;
    base.current = initial;
    const next = { ...latest.current };
    let moved = false;
    for (const k of Object.keys(initial) as (keyof T)[]) {
      if (!same(before[k], initial[k]) && same(next[k], before[k])) {
        next[k] = initial[k];
        moved = true;
      }
    }
    if (!moved) return;
    latest.current = next;
    setValue(next);
    setRound((r) => r + 1);
  }, [initial]);

  const set = useCallback(
    <K extends keyof T>(field: K, v: T[K]) => {
      const next = { ...latest.current, [field]: v };
      latest.current = next;
      if (same(next, base.current)) removeDraft(key);
      else writeDraft(key, { base: base.current, value: next });
      setValue(next);
    },
    [key],
  );
  const clear = useCallback(() => removeDraft(key), [key]);
  const reset = useCallback(() => {
    removeDraft(key);
    latest.current = base.current;
    setValue(base.current);
    setRestored(false);
    setRound((r) => r + 1);
  }, [key]);

  return { value, set, restored, round, clear, reset };
}
