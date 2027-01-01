"use client";

import { useEffect, useMemo, useState } from "react";
import { ScrapBook, ScrapPage } from "@/components/mood/ScrapPage";
import { ErrorNote } from "@/components/ui/Modal";
import { PageBuddy } from "@/components/ui/PageBuddy";
import { fmtDay } from "@/lib/dates";
import { moodOf } from "@/lib/willow/constants";
import { cachedFetch, peekCache } from "@/lib/swrCache";
import { buildMaps, loadHistoryIndex, type HistoryIndex } from "@/lib/willow/history";
import { level } from "@/lib/willow/logic";
import { splitPages } from "@/lib/willow/mood";
import { setDayPin } from "@/lib/willow/mood-actions";
import { usePhotoUrls } from "@/lib/usePhotoUrls";
import dynamic from "next/dynamic";

const HistoryDayDialog = dynamic(() => import("./HistoryDayDialog").then((m) => m.HistoryDayDialog), { ssr: false });

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const NO_PINS = new Set<string>();
type HistFilter = "all" | "pinned" | "photos";

/** History: every logged day as a crisp 3D archive card, with instant search, filter pills, and Open for a day's recap. */
export function HistoryView() {
  const [index, setIndex] = useState<HistoryIndex | null>(() => (typeof window === "undefined" ? null : peekCache<HistoryIndex>("history:index")));
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [draft, setDraft] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<HistFilter>("all");
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    cachedFetch("history:index", loadHistoryIndex)
      .then((ix) => {
        if (live) {
          setIndex(ix);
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

  const maps = useMemo(() => (index ? buildMaps(index) : null), [index]);
  const needle = q.trim().toLowerCase();
  const all = maps?.days ?? [];
  const days = useMemo(() => {
    if (!maps) return [];
    let list = needle ? maps.days.filter((d) => maps.search.get(d)?.includes(needle)) : maps.days;
    if (filter === "pinned") list = list.filter((d) => maps.pins.has(d));
    else if (filter === "photos") list = list.filter((d) => (maps.photosBy.get(d)?.length ?? 0) > 0);
    return list;
  }, [maps, needle, filter]);

  const parts = useMemo(() => splitPages(days, maps?.pins ?? NO_PINS, showAll), [days, maps, showAll]);
  const firstIds = [...parts.pinned, ...parts.shown]
    .map((d) => maps?.photosBy.get(d)?.[0]?.media_id)
    .filter((x): x is string => !!x);
  const urls = usePhotoUrls(firstIds);

  if (!maps) {
    return (
      <div className="grid hist-page">
        <div className="card page-hero-card tone-lavender-butter">
          <div className="page-hero-left">
            <PageBuddy kind="history" />
            <h1>History</h1>
          </div>
        </div>
        <ErrorNote error={err} />
        {!err && <p className="empty">Opening your history…</p>}
      </div>
    );
  }

  const togglePin = (d: string) => {
    const on = !maps.pins.has(d);
    setIndex((ix) => (ix ? { ...ix, pins: on ? [...ix.pins, d] : ix.pins.filter((x) => x !== d) } : ix));
    setDayPin(d, on).catch((e) => {
      setErr(errorText(e));
      setTick((t) => t + 1);
    });
  };

  const photoDaysCount = all.filter((d) => (maps.photosBy.get(d)?.length ?? 0) > 0).length;
  const pinnedCount = all.filter((d) => maps.pins.has(d)).length;
  const count = q || filter !== "all" ? `${days.length} of ${all.length} days` : `${all.length} logged ${all.length === 1 ? "day" : "days"}`;

  return (
    <div className="grid hist-page">
      <div className="card page-hero-card tone-lavender-butter">
        <div className="page-hero-left">
          <PageBuddy kind="history" />
          <h1>History</h1>
        </div>
        <span className="count-pill tone-blush" style={{ minHeight: 30, padding: "4px 13px", fontSize: 13 }}>
          {count}
        </span>
      </div>

      <ErrorNote error={err} />

      <form
        className="card hist-search-card cal-tint-sky"
        onSubmit={(e) => {
          e.preventDefault();
          setQ(draft.trim());
          setShowAll(false);
        }}
      >
        <div className="hist-search-row">
          <div className="quick-add-bar hist-search-well">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ color: "var(--muted)", flex: "none" }}>
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              className="quick-add-input"
              name="q"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Search notes, journal, activities, moods…"
              aria-label="Search logged days"
            />
            {(draft || q) && (
              <button
                type="button"
                className="wbtn ghost small"
                style={{ minHeight: 26, padding: "2px 8px", fontSize: 12 }}
                onClick={() => {
                  setDraft("");
                  setQ("");
                  setShowAll(false);
                }}
              >
                Clear
              </button>
            )}
          </div>
          <button type="submit" className="wbtn sky small" style={{ minHeight: 38 }}>
            Search
          </button>
        </div>

        <div className="hist-filter-row" role="group" aria-label="Filter history">
          <button
            type="button"
            className={`seg-chip tone-lavender${filter === "all" ? " on" : ""}`}
            aria-pressed={filter === "all"}
            onClick={() => {
              setFilter("all");
              setShowAll(false);
            }}
          >
            All ({all.length})
          </button>
          <button
            type="button"
            className={`seg-chip tone-blush${filter === "pinned" ? " on" : ""}`}
            aria-pressed={filter === "pinned"}
            onClick={() => {
              setFilter("pinned");
              setShowAll(false);
            }}
          >
            Pinned ({pinnedCount})
          </button>
          <button
            type="button"
            className={`seg-chip tone-butter${filter === "photos" ? " on" : ""}`}
            aria-pressed={filter === "photos"}
            onClick={() => {
              setFilter("photos");
              setShowAll(false);
            }}
          >
            With photos ({photoDaysCount})
          </button>
        </div>
      </form>

      <ScrapBook
        pinned={parts.pinned}
        shown={parts.shown}
        older={parts.older}
        showAll={showAll}
        onMore={() => setShowAll((s) => !s)}
        variant="archive"
        empty={
          <div className="card empty">
            {all.length
              ? "No logged day matches that filter."
              : "No logged days yet."}
          </div>
        }
        render={(d, i) => {
          const photos = maps.photosBy.get(d) ?? [];
          const score = maps.score.get(d) ?? 0;
          return (
            <ScrapPage
              key={d}
              date={fmtDay(d, { weekday: "short", month: "short", day: "numeric" })}
              index={i}
              pinned={maps.pins.has(d)}
              mood={moodOf(maps.moodBy.get(d)?.mood)}
              photoUrl={photos[0] ? urls[photos[0].media_id] : undefined}
              photoCount={photos.length}
              snippet={maps.snippet.get(d) ?? ""}
              history={{ level: level(score), count: score }}
              onOpen={() => setOpen(d)}
              onPin={() => togglePin(d)}
            />
          );
        }}
      />

      {open && (
        <HistoryDayDialog day={open} pinned={maps.pins.has(open)} onPin={() => togglePin(open)} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}
