"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cachedFetch, peekCache, writeCache } from "@/lib/swrCache";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

/** The loaded rows, and the ways to change them: edit shows a change at once, reload fetches again, fail shows the error and reloads. */
export type Ctx<T> = { data: T; edit: (fn: (d: T) => T) => void; reload: () => void; fail: (e: unknown) => void };

/** Loads rows when `key` changes, and again on reload, painting instantly from memory cache on revisits. */
export function useLoad<T>(load: () => Promise<T>, key: string) {
  const cacheKey = `useLoad:${key}`;
  const [data, setData] = useState<T | null>(() => (typeof window === "undefined" ? null : peekCache<T>(cacheKey)));
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const loader = useRef(load);
  useEffect(() => {
    loader.current = load;
  });
  useEffect(() => {
    let alive = true;
    const hit = peekCache<T>(cacheKey);
    if (hit !== null) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sync instant cache hit on key change before background refresh
      setData(hit);
    }
    cachedFetch(cacheKey, () => loader.current())
      .then((d) => {
        if (!alive) return;
        setData(d);
        setError(null);
      })
      .catch((e: unknown) => {
        if (alive) setError(errorText(e));
      });
    return () => {
      alive = false;
    };
  }, [cacheKey, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const edit = useCallback(
    (fn: (d: T) => T) =>
      setData((d) => {
        if (d === null) return d;
        const next = fn(d);
        writeCache(cacheKey, next);
        return next;
      }),
    [cacheKey],
  );
  const fail = useCallback((e: unknown) => {
    setError(errorText(e));
    setTick((t) => t + 1);
  }, []);
  const ctx: Ctx<T> | null = data === null ? null : { data, edit, reload, fail };
  return { ctx, error };
}
