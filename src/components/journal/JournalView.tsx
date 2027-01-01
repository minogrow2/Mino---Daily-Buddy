"use client";

import { useEffect, useMemo, useState } from "react";
import { MiniEditor } from "@/components/notes/MiniEditor";
import { PinIcon } from "@/components/notes/PinIcon";
import { ErrorNote, useConfirm } from "@/components/ui/Modal";
import { PageBuddy } from "@/components/ui/PageBuddy";
import { fmtDay, todayYMD } from "@/lib/dates";
import { htmlFromBody, JOURNAL_TYPES, typeLabel } from "@/lib/journal";
import { plainOf } from "@/lib/notes";
import { cachedFetch, peekCache } from "@/lib/swrCache";
import { deleteJournalEntry, setJournalFavorite } from "@/lib/willow/actions";
import { loadJournal } from "@/lib/willow/data";
import type { JournalEntry } from "@/lib/willow/types";
import dynamic from "next/dynamic";

const EntryDialog = dynamic(() => import("./EntryDialog").then((m) => m.EntryDialog), { ssr: false });

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const CARD_TONES = ["pink", "butter", "sage", "sky", "lavender"] as const;
const FILTER_TONES = ["lavender", "blush", "butter", "mint", "sky"] as const;

/** The diary: zoomed-out pastel 3D journal studio with instant search, type/tag/favorite filters, Cards & Reader views. */
export function JournalView() {
  const [rows, setRows] = useState<JournalEntry[] | null>(() => (typeof window === "undefined" ? null : peekCache<JournalEntry[]>("journal:all")));
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [q, setQ] = useState("");
  const [type, setType] = useState("all");
  const [tag, setTag] = useState("");
  const [favOnly, setFavOnly] = useState(false);
  const [scrap, setScrap] = useState(true);
  const [editing, setEditing] = useState<JournalEntry | "new" | null>(null);
  const { ask, dialog } = useConfirm();

  useEffect(() => {
    let live = true;
    cachedFetch("journal:all", loadJournal)
      .then((r) => {
        if (live) {
          setRows(r);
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

  const allTags = useMemo(() => [...new Set((rows ?? []).flatMap((j) => j.tags))].sort(), [rows]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (rows ?? []).filter(
      (j) =>
        (type === "all" || j.type === type) &&
        (!tag || j.tags.includes(tag)) &&
        (!favOnly || j.favorite) &&
        (!needle || `${j.title} ${j.body}`.toLowerCase().includes(needle)),
    );
  }, [rows, q, type, tag, favOnly]);

  const reset = () => {
    setQ("");
    setType("all");
    setTag("");
    setFavOnly(false);
  };

  function toggleFav(j: JournalEntry) {
    const on = !j.favorite;
    setRows((rs) => rs?.map((x) => (x.id === j.id ? { ...x, favorite: on } : x)) ?? rs);
    setJournalFavorite(j.id, on).catch((e) => {
      setErr(errorText(e));
      reload();
    });
  }

  async function remove(j: JournalEntry) {
    if (!(await ask("Delete this journal entry for good?"))) return;
    setRows((rs) => rs?.filter((x) => x.id !== j.id) ?? rs);
    deleteJournalEntry(j.id).catch((e) => {
      setErr(errorText(e));
      reload();
    });
  }

  const tagButton = (x: string, active: boolean) => (
    <button
      key={x}
      type="button"
      className={`seg-chip tone-sky${active ? " on" : ""}`}
      style={{ minHeight: 24, padding: "2px 9px", fontSize: 11.5 }}
      aria-pressed={active}
      onClick={() => setTag(tag === x ? "" : x)}
    >
      #{x}
    </button>
  );

  const hasFilters = !!(q.trim() || type !== "all" || tag || favOnly);
  const totalCount = rows?.length ?? 0;

  return (
    <div className="grid jrn-page">
      <div className="card page-hero-card tone-blush-butter">
        <div className="page-hero-left">
          <PageBuddy kind="journal" />
          <h1>Journal</h1>
        </div>
        <div className="row-inline" style={{ gap: 8 }}>
          {rows !== null && (
            <span className="count-pill tone-blush">
              {hasFilters ? `${list.length} / ${totalCount}` : `${totalCount} ${totalCount === 1 ? "entry" : "entries"}`}
            </span>
          )}
          <div className="seg-tabs" role="group" aria-label="Journal layout">
            <button type="button" className={`seg-tab${scrap ? " on" : ""}`} aria-pressed={scrap} onClick={() => setScrap(true)}>
              Cards
            </button>
            <button type="button" className={`seg-tab${!scrap ? " on" : ""}`} aria-pressed={!scrap} onClick={() => setScrap(false)}>
              Reader
            </button>
          </div>
          <button type="button" className="wbtn primary small" style={{ minHeight: 34 }} onClick={() => setEditing("new")}>
            + New entry
          </button>
        </div>
      </div>

      <form className="card hist-search-card cal-tint-lavender" onSubmit={(e) => e.preventDefault()}>
        <div className="hist-search-row">
          <div className="quick-add-bar hist-search-well">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ color: "var(--muted)", flex: "none" }}>
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              className="quick-add-input"
              value={q}
              placeholder="Search titles and thoughts…"
              aria-label="Search entries"
              onChange={(e) => setQ(e.target.value)}
            />
            {hasFilters && (
              <button type="button" className="wbtn ghost small" style={{ minHeight: 24, padding: "2px 8px", fontSize: 12 }} onClick={reset}>
                Reset
              </button>
            )}
          </div>
          <button
            type="button"
            className={`seg-chip tone-butter${favOnly ? " on" : ""}`}
            aria-pressed={favOnly}
            onClick={() => setFavOnly((v) => !v)}
          >
            ★ Favorites
          </button>
        </div>

        <div className="hist-filter-row" role="group" aria-label="Filter by entry type">
          <button
            type="button"
            className={`seg-chip tone-lavender${type === "all" ? " on" : ""}`}
            aria-pressed={type === "all"}
            onClick={() => setType("all")}
          >
            All types
          </button>
          {JOURNAL_TYPES.map(([k, l], idx) => (
            <button
              key={k}
              type="button"
              className={`seg-chip tone-${FILTER_TONES[(idx + 1) % FILTER_TONES.length]}${type === k ? " on" : ""}`}
              aria-pressed={type === k}
              onClick={() => setType(type === k ? "all" : k)}
            >
              {l}
            </button>
          ))}
        </div>

        {allTags.length > 0 && (
          <div className="hist-filter-row" role="group" aria-label="Filter by tag">
            {allTags.map((x) => tagButton(x, tag === x))}
          </div>
        )}
      </form>

      <ErrorNote error={err} />

      {rows === null && !err && <p className="empty">Opening your journal…</p>}

      {rows !== null && list.length === 0 && (
        <div className="card empty">No matching entries yet.</div>
      )}

      {list.length > 0 && scrap && (
        <div className="scrapbook archive jrn-grid">
          {list.map((j, i) => {
            const snip = (j.html ? plainOf(j.html) : j.body).slice(0, 180);
            const tone = CARD_TONES[i % CARD_TONES.length];
            return (
              <article key={j.id} className={`scrap hist tone-${tone}${j.favorite ? " is-pinned" : ""}`}>
                <div className="scrap-open scrap-entry">
                  <div className="row-inline" style={{ gap: 6, paddingRight: 30 }}>
                    <span className="jrn-type-pill">{typeLabel(j.type)}</span>
                    <span className="small muted">{fmtDay(j.day, { month: "short", day: "numeric", year: "numeric" })}</span>
                  </div>
                  <h3 className="scrap-title">{j.title || fmtDay(j.day)}</h3>
                  {snip && <span className="scrap-note">{snip}</span>}
                  {j.tags.length > 0 && <span className="scrap-tags">{j.tags.map((x) => tagButton(x, tag === x))}</span>}
                  <span className="scrap-foot">
                    <button type="button" className="wbtn ghost small" style={{ minHeight: 26, padding: "2px 8px", fontSize: 12 }} onClick={() => setEditing(j)}>
                      Edit
                    </button>
                    <button type="button" className="wbtn danger small" style={{ minHeight: 26, padding: "2px 8px", fontSize: 12 }} onClick={() => remove(j)}>
                      Delete
                    </button>
                  </span>
                </div>
                <button
                  type="button"
                  className="scrap-pin"
                  aria-pressed={j.favorite}
                  aria-label={j.favorite ? "Unfavorite" : "Favorite"}
                  title={j.favorite ? "Unfavorite" : "Favorite"}
                  onClick={() => toggleFav(j)}
                >
                  <PinIcon />
                </button>
              </article>
            );
          })}
        </div>
      )}

      {list.length > 0 && !scrap && (
        <div className="jrn-reader-grid">
          {list.map((j, i) => {
            const tint = ["blush", "butter", "mint", "sky", "lavender"][i % 5];
            return (
              <article key={j.id} className={`card reveal jrn-reader-card cal-tint-${tint}`}>
                <div className="row-inline" style={{ justifyContent: "space-between", gap: 8 }}>
                  <div className="row-inline" style={{ gap: 7 }}>
                    <span className="jrn-type-pill">{typeLabel(j.type)}</span>
                    <span className="small muted">{fmtDay(j.day, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</span>
                  </div>
                  <button
                    type="button"
                    className="wbtn ghost small"
                    style={{ minHeight: 28, padding: "2px 8px" }}
                    aria-pressed={j.favorite}
                    aria-label="Favorite"
                    onClick={() => toggleFav(j)}
                  >
                    {j.favorite ? "★" : "☆"}
                  </button>
                </div>
                <h3 className="jrn-reader-title">{j.title || fmtDay(j.day)}</h3>
                <div className="jrn-reader-body">
                  <MiniEditor html={j.html || htmlFromBody(j.body)} label="Journal entry" readOnly />
                </div>
                <div className="row-inline" style={{ marginTop: 8, justifyContent: "space-between" }}>
                  <span className="row-inline" style={{ gap: 5 }}>{j.tags.map((x) => tagButton(x, tag === x))}</span>
                  <span className="row-inline" style={{ gap: 4 }}>
                    <button type="button" className="wbtn ghost small" style={{ minHeight: 26, padding: "2px 8px", fontSize: 12 }} onClick={() => setEditing(j)}>
                      Edit
                    </button>
                    <button type="button" className="wbtn danger small" style={{ minHeight: 26, padding: "2px 8px", fontSize: 12 }} onClick={() => remove(j)}>
                      Delete
                    </button>
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editing !== null && (
        <EntryDialog
          entry={editing === "new" ? null : editing}
          defaultDay={todayYMD()}
          onSaved={reload}
          onClose={() => setEditing(null)}
        />
      )}
      {dialog}
    </div>
  );
}
