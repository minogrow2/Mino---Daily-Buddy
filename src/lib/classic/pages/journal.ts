import { fmtDay, todayYMD } from "@/lib/dates";
import { JOURNAL_TYPES, typeLabel } from "@/lib/journal";
import type { JournalEntry } from "@/lib/willow/types";
import { esc, escAttr, sanitizeRichHtml, simpleTextToRichHtml, stripHtml } from "../html";
import { classicRedirect } from "../shell";
import { fBool, fRaw, fStr, isYmd, type ClassicContext, type ClassicPageResult } from "../types";

export async function renderJournal(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { sb, searchParams } = ctx;
  const today = todayYMD();
  const typeFilter = searchParams.get("type") ?? "";
  const favOnly = searchParams.get("fav") === "1";
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();
  const editId = searchParams.get("edit") ?? "";

  const { data } = await sb
    .from("journal_entries")
    .select("id,day,type,title,body,html,tags,favorite")
    .order("day", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(300);

  const all = (data ?? []) as JournalEntry[];
  const editing = editId ? all.find((e) => e.id === editId) ?? null : null;

  const shown = all.filter((e) => {
    if (typeFilter && e.type !== typeFilter) return false;
    if (favOnly && !e.favorite) return false;
    if (q) {
      const hay = `${e.title} ${e.body} ${(e.tags ?? []).join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const tones = ["pink", "butter", "sage", "sky", "lavender"] as const;

  const body = `
    <section class="card jrn-hero">
      <div class="card-head">
        <h1>Journal</h1>
        <span class="tag tag-rose">${shown.length} ${shown.length === 1 ? "entry" : "entries"}</span>
      </div>

      <details${editing ? " open" : ""} class="mb8">
        <summary class="jrn-write-toggle">${editing ? `Editing: ${esc(editing.title || "Entry")}` : "+ Write new entry"}</summary>
        <form method="post" action="/classic/journal" class="mt12">
          <input type="hidden" name="act" value="save">
          <input type="hidden" name="id" value="${escAttr(editing?.id ?? "")}">
          <div class="g2">
            <div class="field">
              <label class="lbl">Date</label>
              <input name="day" type="date" value="${escAttr(editing?.day ?? today)}" class="inp">
            </div>
            <div class="field">
              <label class="lbl">Type</label>
              <select name="type" class="inp">
                ${JOURNAL_TYPES.map(([k, lbl]) => `<option value="${k}"${(editing?.type ?? "daily") === k ? " selected" : ""}>${esc(lbl)}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="field">
            <label class="lbl">Title</label>
            <input name="title" type="text" value="${escAttr(editing?.title ?? "")}" placeholder="Entry title…" class="inp">
          </div>
          <div class="field">
            <label class="lbl">Diary</label>
            <textarea name="body" class="inp" style="min-height:145px" placeholder="Write your thoughts…" required>${esc(editing ? stripHtml(editing.html || editing.body) : "")}</textarea>
          </div>
          <div class="field">
            <label class="lbl">Tags (comma-separated)</label>
            <input name="tags" type="text" value="${escAttr((editing?.tags ?? []).join(", "))}" placeholder="gratitude, idea, mood" class="inp">
          </div>
          <div class="row">
            <button type="submit" class="btn btn-primary">${editing ? "Update entry" : "Save entry"}</button>
            ${editing ? `<a href="/journal" class="btn">Cancel</a>` : ""}
          </div>
        </form>
      </details>

      <form method="get" action="/journal" class="stack">
        <div class="row">
          <input name="q" type="search" value="${escAttr(searchParams.get("q") ?? "")}" placeholder="Search entries…" class="inp" style="flex:1;min-width:130px">
          <button type="submit" class="btn btn-soft btn-sm">Go</button>
        </div>
        <div class="tabs" style="margin-bottom:0">
          <a href="/journal" class="tab${!typeFilter && !favOnly ? " active" : ""}">All</a>
          <a href="/journal?fav=1" class="tab${favOnly ? " active" : ""}">&#9733; Favorites</a>
          ${JOURNAL_TYPES.map(([k, lbl]) => `<a href="/journal?type=${encodeURIComponent(k)}" class="tab${typeFilter === k ? " active" : ""}">${esc(lbl)}</a>`).join("")}
        </div>
      </form>
    </section>

    <div style="padding-top:6px">
      ${
        shown.length
          ? shown
              .map((e, i) => {
                const tone = tones[i % tones.length];
                return `<article class="scrap tone-${tone}${e.favorite ? " pinned" : ""}">
                  <span class="scrap-tape tone-${tone}" aria-hidden="true"></span>
                  <div class="between mb4">
                    <div>
                      <span class="tag tag-rose">${esc(typeLabel(e.type))}</span>
                      <span class="xs muted" style="margin-left:4px">${esc(fmtDay(e.day))}</span>
                    </div>
                    <div class="row" style="margin-bottom:0">
                      <form method="post" action="/classic/journal" style="margin-bottom:0">
                        <input type="hidden" name="act" value="fav">
                        <input type="hidden" name="id" value="${escAttr(e.id)}">
                        <input type="hidden" name="on" value="${e.favorite ? "0" : "1"}">
                        <button type="submit" class="star-btn${e.favorite ? " on" : ""}" aria-label="Favorite">${e.favorite ? "&#9733;" : "&#9734;"}</button>
                      </form>
                      <a href="/journal?edit=${encodeURIComponent(e.id)}" class="btn btn-xs" style="margin-bottom:0">Edit</a>
                      <form method="post" action="/classic/journal" style="margin-bottom:0" data-confirm="Delete this journal entry?">
                        <input type="hidden" name="act" value="del">
                        <input type="hidden" name="id" value="${escAttr(e.id)}">
                        <button type="submit" class="btn btn-xs btn-danger" style="margin-bottom:0">&times;</button>
                      </form>
                    </div>
                  </div>
                  ${e.title ? `<h3 class="jrn-title">${esc(e.title)}</h3>` : ""}
                  <div class="rt-body jrn-body">${e.html ? sanitizeRichHtml(e.html) : `<p>${esc(e.body).replace(/\n/g, "<br>")}</p>`}</div>
                  ${
                    e.tags?.length
                      ? `<div class="row mt8" style="margin-bottom:0">${e.tags.map((t) => `<span class="tag">#${esc(t)}</span>`).join("")}</div>`
                      : ""
                  }
                </article>`;
              })
              .join("")
          : `<section class="card"><p class="muted small">No journal entries match.</p></section>`
      }
    </div>
  `;

  return { title: "Journal", body };
}

export async function postJournal(ctx: ClassicContext, fd: FormData): Promise<Response> {
  const { sb, request } = ctx;
  const act = fStr(fd, "act");
  const go = (ok?: string, err?: string) => classicRedirect(request.url, "/journal", { ok, err });

  try {
    if (act === "save") {
      const id = fStr(fd, "id");
      const day = isYmd(fStr(fd, "day")) ? fStr(fd, "day") : todayYMD();
      const type = fStr(fd, "type") || "daily";
      const title = fStr(fd, "title").slice(0, 300);
      const rawBody = fRaw(fd, "body").trim();
      const tags = fStr(fd, "tags")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const row = { day, type, title, body: rawBody, html: simpleTextToRichHtml(rawBody), tags };
      if (id) {
        const { error } = await sb.from("journal_entries").update(row).eq("id", id);
        if (error) throw new Error(error.message);
        return go("Entry updated");
      }
      const { error } = await sb.from("journal_entries").insert({ id: crypto.randomUUID(), ...row, favorite: false });
      if (error) throw new Error(error.message);
      return go("Entry saved");
    }
    if (act === "fav") {
      await sb.from("journal_entries").update({ favorite: fBool(fd, "on") }).eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "del") {
      await sb.from("journal_entries").delete().eq("id", fStr(fd, "id"));
      return go("Entry deleted");
    }
  } catch (e) {
    return go(undefined, e instanceof Error ? e.message : "Could not save.");
  }
  return go();
}
