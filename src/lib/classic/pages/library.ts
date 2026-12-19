import {
  KNOWLEDGE_TYPES,
  LIB_CATS,
  LIB_STATUS,
  WISH_KINDS,
  safeHref,
  type LibraryItem,
  type WishItem,
} from "@/lib/willow/library";
import { php } from "@/lib/willow/savings";
import { esc, escAttr } from "../html";
import { classicRedirect } from "../shell";
import { fBool, fNumOrNull, fRaw, fStr, type ClassicContext, type ClassicPageResult } from "../types";

export async function renderLibrary(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { sb, searchParams } = ctx;
  const tab = searchParams.get("tab") ?? "content";
  const statusFilter = searchParams.get("status") ?? "";

  const [libRes, wishRes] = await Promise.all([
    sb.from("library_items").select("id,kind,title,category,status,url,note,type,body,tags").order("created_at", { ascending: false }),
    sb.from("wishlist_items").select("id,title,kind,price,note,bought").order("created_at", { ascending: false }),
  ]);

  const items = (libRes.data ?? []) as LibraryItem[];
  const wishes = (wishRes.data ?? []) as WishItem[];
  const content = items.filter((i) => i.kind === "content" && (!statusFilter || i.status === statusFilter));
  const knowledge = items.filter((i) => i.kind === "knowledge");

  let sectionHtml = "";
  if (tab === "knowledge") {
    sectionHtml = `
      <section class="card">
        <details class="mb8">
          <summary>+ Add knowledge note</summary>
          <form method="post" action="/classic/library" class="mt8">
            <input type="hidden" name="act" value="lib_add">
            <input type="hidden" name="kind" value="knowledge">
            <div class="field"><label class="lbl">Title</label><input name="title" required class="inp"></div>
            <div class="field">
              <label class="lbl">Type</label>
              <select name="type" class="inp">${KNOWLEDGE_TYPES.map(([k, l]) => `<option value="${escAttr(k)}">${esc(l)}</option>`).join("")}</select>
            </div>
            <div class="field"><label class="lbl">URL (optional)</label><input name="url" type="url" class="inp"></div>
            <div class="field"><label class="lbl">Notes / Snippet</label><textarea name="body" class="inp"></textarea></div>
            <button type="submit" class="btn btn-primary btn-sm">Save</button>
          </form>
        </details>
        ${knowledge.length ? knowledge.map((k) => {
          const href = safeHref(k.url);
          return `<div class="scrap">
            <div class="between mb8">
              <div><strong>${esc(k.title)}</strong> <span class="tag">${esc(k.type || "Note")}</span></div>
              <form method="post" action="/classic/library" data-confirm="Delete item?">
                <input type="hidden" name="act" value="lib_del"><input type="hidden" name="id" value="${escAttr(k.id)}"><input type="hidden" name="tab" value="knowledge">
                <button type="submit" class="btn btn-ghost btn-xs">&times;</button>
              </form>
            </div>
            ${href ? `<p class="small mb8"><a href="${escAttr(href)}" target="_blank" rel="noopener noreferrer">${esc(href)} &nearr;</a></p>` : ""}
            ${k.body ? `<p class="small">${esc(k.body).replace(/\n/g, "<br>")}</p>` : ""}
          </div>`;
        }).join("") : `<p class="muted small">No knowledge items yet.</p>`}
      </section>
    `;
  } else if (tab === "wishlist") {
    sectionHtml = `
      <section class="card">
        <details class="mb8">
          <summary>+ Add wishlist item</summary>
          <form method="post" action="/classic/library" class="mt8">
            <input type="hidden" name="act" value="wish_add">
            <div class="field"><label class="lbl">Item</label><input name="title" required class="inp"></div>
            <div class="g2">
              <div class="field"><label class="lbl">Category</label><select name="kind" class="inp">${WISH_KINDS.map((k) => `<option value="${escAttr(k)}">${esc(k)}</option>`).join("")}</select></div>
              <div class="field"><label class="lbl">Price (₱)</label><input name="price" type="number" min="0" class="inp"></div>
            </div>
            <div class="field"><label class="lbl">Note</label><input name="note" class="inp"></div>
            <button type="submit" class="btn btn-primary btn-sm">Add</button>
          </form>
        </details>
        <ul class="list">
          ${wishes.length ? wishes.map((w) => `<li class="item${w.bought ? " done" : ""}">
            <form method="post" action="/classic/library">
              <input type="hidden" name="act" value="wish_toggle">
              <input type="hidden" name="id" value="${escAttr(w.id)}">
              <input type="hidden" name="bought" value="${w.bought ? "0" : "1"}">
              <button type="submit" class="chk-btn${w.bought ? " on" : ""}">${w.bought ? "&#10003;" : ""}</button>
            </form>
            <div class="item-grow">
              <div><strong>${esc(w.title)}</strong>${w.price !== null ? ` <span class="tag tag-butter">${esc(php(w.price))}</span>` : ""}</div>
              <div class="xs muted">${esc(w.kind)}${w.note ? ` · ${esc(w.note)}` : ""}</div>
            </div>
            <form method="post" action="/classic/library"><input type="hidden" name="act" value="wish_del"><input type="hidden" name="id" value="${escAttr(w.id)}"><button type="submit" class="btn btn-ghost btn-xs">&times;</button></form>
          </li>`).join("") : `<li class="item muted small">Wishlist is empty.</li>`}
        </ul>
      </section>
    `;
  } else {
    sectionHtml = `
      <section class="card">
        <div class="tabs">
          <a href="/library?tab=content" class="tab${!statusFilter ? " active" : ""}">All</a>
          ${LIB_STATUS.map((s) => `<a href="/library?tab=content&status=${encodeURIComponent(s)}" class="tab${statusFilter === s ? " active" : ""}">${esc(s)}</a>`).join("")}
        </div>
        <details class="mb8">
          <summary>+ Add watch / read item</summary>
          <form method="post" action="/classic/library" class="mt8">
            <input type="hidden" name="act" value="lib_add">
            <input type="hidden" name="kind" value="content">
            <div class="field"><label class="lbl">Title</label><input name="title" required class="inp"></div>
            <div class="g2">
              <div class="field"><label class="lbl">Category</label><select name="category" class="inp">${LIB_CATS.map((c) => `<option value="${escAttr(c)}">${esc(c)}</option>`).join("")}</select></div>
              <div class="field"><label class="lbl">Status</label><select name="status" class="inp">${LIB_STATUS.map((s) => `<option value="${escAttr(s)}">${esc(s)}</option>`).join("")}</select></div>
            </div>
            <div class="field"><label class="lbl">URL (optional)</label><input name="url" type="url" class="inp"></div>
            <div class="field"><label class="lbl">Note</label><input name="note" class="inp"></div>
            <button type="submit" class="btn btn-primary btn-sm">Add</button>
          </form>
        </details>
        ${content.length ? content.map((c) => {
          const href = safeHref(c.url);
          return `<div class="scrap">
            <div class="between mb8">
              <div><strong>${href ? `<a href="${escAttr(href)}" target="_blank" rel="noopener noreferrer">${esc(c.title)} &nearr;</a>` : esc(c.title)}</strong></div>
              <form method="post" action="/classic/library"><input type="hidden" name="act" value="lib_del"><input type="hidden" name="id" value="${escAttr(c.id)}"><input type="hidden" name="tab" value="content"><button type="submit" class="btn btn-ghost btn-xs">&times;</button></form>
            </div>
            <div class="between">
              <span class="tag">${esc(c.category)}</span>
              <form method="post" action="/classic/library">
                <input type="hidden" name="act" value="lib_status">
                <input type="hidden" name="id" value="${escAttr(c.id)}">
                <select name="status" class="inp" style="width:124px;padding:4px 6px;font-size:13px" onchange="this.form.submit()">
                  ${LIB_STATUS.map((s) => `<option value="${escAttr(s)}"${c.status === s ? " selected" : ""}>${esc(s)}</option>`).join("")}
                </select>
              </form>
            </div>
            ${c.note ? `<p class="xs muted mt8">${esc(c.note)}</p>` : ""}
          </div>`;
        }).join("") : `<p class="muted small">No items yet.</p>`}
      </section>
    `;
  }

  const body = `
    <section class="card">
      <h1 class="mb8">Library</h1>
      <div class="tabs" style="margin-bottom:0">
        <a href="/library?tab=content" class="tab${tab === "content" ? " active" : ""}">Watch &amp; Read (${items.filter((i) => i.kind === "content").length})</a>
        <a href="/library?tab=knowledge" class="tab${tab === "knowledge" ? " active" : ""}">Knowledge (${knowledge.length})</a>
        <a href="/library?tab=wishlist" class="tab${tab === "wishlist" ? " active" : ""}">Wishlist (${wishes.length})</a>
      </div>
    </section>
    ${sectionHtml}
  `;
  return { title: "Library", body };
}

export async function postLibrary(ctx: ClassicContext, fd: FormData): Promise<Response> {
  const { sb, request } = ctx;
  const act = fStr(fd, "act");
  const tab = fStr(fd, "tab") || (act.startsWith("wish_") ? "wishlist" : fStr(fd, "kind") || "content");
  const go = (ok?: string, err?: string) => classicRedirect(request.url, `/library?tab=${encodeURIComponent(tab)}`, { ok, err });

  try {
    if (act === "lib_add") {
      const kind = fStr(fd, "kind") === "knowledge" ? "knowledge" : "content";
      const title = fStr(fd, "title");
      if (title) {
        await sb.from("library_items").insert({
          id: crypto.randomUUID(),
          kind,
          title,
          category: fStr(fd, "category") || "Article",
          status: fStr(fd, "status") || "Planned",
          url: fStr(fd, "url"),
          note: fStr(fd, "note"),
          type: fStr(fd, "type") || "Note",
          body: fRaw(fd, "body"),
          tags: [],
        });
      }
      return go("Saved to library");
    }
    if (act === "lib_status") {
      await sb.from("library_items").update({ status: fStr(fd, "status") }).eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "lib_del") {
      await sb.from("library_items").delete().eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "wish_add") {
      const title = fStr(fd, "title");
      if (title) {
        await sb.from("wishlist_items").insert({
          id: crypto.randomUUID(),
          title,
          kind: fStr(fd, "kind") || "Wants",
          price: fNumOrNull(fd, "price"),
          note: fStr(fd, "note"),
          bought: false,
        });
      }
      return go("Added to wishlist");
    }
    if (act === "wish_toggle") {
      await sb.from("wishlist_items").update({ bought: fBool(fd, "bought") }).eq("id", fStr(fd, "id"));
      return go();
    }
    if (act === "wish_del") {
      await sb.from("wishlist_items").delete().eq("id", fStr(fd, "id"));
      return go();
    }
  } catch (e) {
    return go(undefined, e instanceof Error ? e.message : "Could not save.");
  }
  return go();
}
