import { fmtDay, todayYMD } from "@/lib/dates";
import type { DocKind, TradingDoc } from "@/lib/trading/types";
import {
  appendToTiptapDoc,
  collectTiptapMediaIds,
  esc,
  escAttr,
  isComplexTiptapDoc,
  renderTiptapJson,
  simpleTextToTiptapBlocks,
  tiptapToPlainText,
  type TiptapNode,
} from "../html";
import { resolveClassicMediaUrls, uploadClassicImage } from "../media";
import { classicRedirect } from "../shell";
import { fFile, fRaw, fStr, type ClassicContext, type ClassicPageResult } from "../types";

type DocPageRow = {
  id: string;
  document_id: string;
  position: number;
  title: string;
  page_date: string | null;
  content: TiptapNode;
};

const KIND_META: Record<"backtest" | "template" | "concept", { title: string; base: string }> = {
  backtest: { title: "Backtesting Logger", base: "/goals/finance-trading/backtesting" },
  template: { title: "Backtest Templates", base: "/goals/finance-trading/backtesting/templates" },
  concept: { title: "Trading Concepts", base: "/goals/finance-trading/concepts" },
};

/* ---------- Document Library List ---------- */

export async function renderDocLibrary(
  ctx: ClassicContext,
  kind: "backtest" | "template" | "concept",
): Promise<ClassicPageResult> {
  const { sb } = ctx;
  const meta = KIND_META[kind];
  const { data } = await sb
    .from("trading_documents")
    .select("id,kind,title,description,category,archived,created_at,updated_at")
    .eq("kind", kind)
    .eq("archived", false)
    .order("updated_at", { ascending: false });

  const docs = (data ?? []) as TradingDoc[];

  const quickBar =
    kind === "backtest"
      ? `<div class="row mb8">
          <a href="/goals/finance-trading" class="btn btn-sm">&larr; Trading</a>
          <a href="/goals/finance-trading/mnq" class="btn btn-primary btn-sm">MNQ Calc</a>
          <a href="/goals/finance-trading/analytics" class="btn btn-sm">Analytics</a>
          <a href="/goals/finance-trading/backtesting/templates" class="btn btn-sm">Templates</a>
        </div>`
      : `<div class="mb8"><a href="${kind === "template" ? "/goals/finance-trading/backtesting" : "/goals/finance-trading"}" class="btn btn-sm">&larr; Back</a></div>`;

  const body = `
    ${quickBar}
    <section class="card">
      <div class="card-head">
        <h1>${esc(meta.title)}</h1>
        <span class="tag">${docs.length} docs</span>
      </div>
      <details class="mb8">
        <summary>+ New document</summary>
        <form method="post" action="/classic${meta.base}" class="mt8">
          <input type="hidden" name="act" value="doc_add">
          <div class="field"><label class="lbl">Title</label><input name="title" required class="inp"></div>
          <div class="field"><label class="lbl">Category (optional)</label><input name="category" class="inp"></div>
          <button type="submit" class="btn btn-primary btn-sm">Create Document</button>
        </form>
      </details>

      ${
        docs.length
          ? docs
              .map(
                (d) => `<div class="scrap">
                  <div class="between mb4">
                    <a href="${meta.base}/${encodeURIComponent(d.id)}"><strong>${esc(d.title || "Untitled")}</strong></a>
                    <form method="post" action="/classic${meta.base}" data-confirm="Delete this document?">
                      <input type="hidden" name="act" value="doc_del">
                      <input type="hidden" name="id" value="${escAttr(d.id)}">
                      <button type="submit" class="btn btn-ghost btn-xs">&times;</button>
                    </form>
                  </div>
                  <div class="xs muted">${d.category ? `${esc(d.category)} · ` : ""}Updated ${esc(fmtDay(d.updated_at.slice(0, 10)))}</div>
                  <div class="mt8"><a href="${meta.base}/${encodeURIComponent(d.id)}" class="small rose"><strong>Open doc &rarr;</strong></a></div>
                </div>`,
              )
              .join("")
          : `<p class="muted small">No documents yet.</p>`
      }
    </section>
  `;
  return { title: meta.title, body };
}

export async function postDocLibrary(
  ctx: ClassicContext,
  kind: "backtest" | "template" | "concept",
  fd: FormData,
): Promise<Response> {
  const { sb, request } = ctx;
  const meta = KIND_META[kind];
  const act = fStr(fd, "act");
  const go = (dest = meta.base, ok?: string, err?: string) => classicRedirect(request.url, dest, { ok, err });

  try {
    if (act === "doc_add") {
      const title = fStr(fd, "title");
      if (title) {
        const { data, error } = await sb
          .from("trading_documents")
          .insert({ kind: kind as DocKind, title, category: fStr(fd, "category"), description: "" })
          .select("id")
          .single();
        if (error) throw new Error(error.message);
        if (data?.id) {
          await sb.from("trading_document_pages").insert({
            document_id: data.id,
            position: 0,
            title: "Page 1",
            page_date: todayYMD(),
            content: { type: "doc", content: [{ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: title }] }] },
          });
          return go(`${meta.base}/${encodeURIComponent(String(data.id))}`, "Document created");
        }
      }
    }
    if (act === "doc_del") {
      await sb.from("trading_documents").delete().eq("id", fStr(fd, "id"));
      return go(meta.base, "Document deleted");
    }
  } catch (e) {
    return go(meta.base, undefined, e instanceof Error ? e.message : "Could not save.");
  }
  return go();
}

/* ---------- Single Multi-Page Document Viewer & Safe Editor ---------- */

export async function renderDocViewer(
  ctx: ClassicContext,
  docId: string,
  backHref: string,
  selfPath: string,
): Promise<ClassicPageResult> {
  const { sb, searchParams } = ctx;
  const pageParam = searchParams.get("page") ?? "";

  const [docRes, pagesRes] = await Promise.all([
    sb.from("trading_documents").select("id,kind,title,description,category,updated_at").eq("id", docId).maybeSingle(),
    sb.from("trading_document_pages").select("id,document_id,position,title,page_date,content").eq("document_id", docId).order("position"),
  ]);

  if (!docRes.data) {
    return {
      title: "Document not found",
      body: `<div class="card"><p class="muted">Document not found.</p><a href="${escAttr(backHref)}" class="btn mt8">&larr; Back</a></div>`,
    };
  }

  const doc = docRes.data as TradingDoc;
  const pages = (pagesRes.data ?? []) as DocPageRow[];
  const activePage = pages.find((p) => p.id === pageParam) ?? pages[0] ?? null;

  const mediaIds = activePage ? collectTiptapMediaIds(activePage.content) : [];
  const urls = await resolveClassicMediaUrls(sb, mediaIds);
  const complex = activePage ? isComplexTiptapDoc(activePage.content) : false;
  const postAction = `/classic${selfPath}`;

  const body = `
    <div class="between mb8">
      <a href="${escAttr(backHref)}" class="btn btn-sm">&larr; Back</a>
      <div class="row">
        <a href="/goals/finance-trading/mnq" class="btn btn-primary btn-xs">MNQ Calc</a>
        <a href="/goals/finance-trading/analytics" class="btn btn-xs">Analytics</a>
      </div>
    </div>

    <section class="card">
      <h1>${esc(doc.title || "Untitled")}</h1>
      <div class="tabs mt8">
        ${pages
          .map(
            (p, idx) =>
              `<a href="${escAttr(`${selfPath}?page=${encodeURIComponent(p.id)}`)}" class="tab${activePage?.id === p.id ? " active" : ""}">${esc(p.title || `Page ${idx + 1}`)}</a>`,
          )
          .join("")}
      </div>
      <details>
        <summary>+ Add new page</summary>
        <form method="post" action="${escAttr(postAction)}" class="row mt8">
          <input type="hidden" name="act" value="page_add">
          <input type="hidden" name="doc_id" value="${escAttr(doc.id)}">
          <input name="title" placeholder="Page title (e.g. ${todayYMD()} Analysis)…" required class="inp" style="flex:1;min-width:140px">
          <button type="submit" class="btn btn-primary btn-sm">Add</button>
        </form>
      </details>
    </section>

    ${
      activePage
        ? `<section class="paper mb12">
            <div class="between mb8" style="border-bottom:1px solid #E3D6CB;padding-bottom:8px">
              <div>
                <h2>${esc(activePage.title || "Untitled Page")}</h2>
                ${activePage.page_date ? `<span class="xs muted">${esc(fmtDay(activePage.page_date))}</span>` : ""}
              </div>
              ${
                pages.length > 1
                  ? `<form method="post" action="${escAttr(postAction)}" data-confirm="Delete this page?">
                      <input type="hidden" name="act" value="page_del">
                      <input type="hidden" name="page_id" value="${escAttr(activePage.id)}">
                      <button type="submit" class="btn btn-xs btn-danger">Delete Page</button>
                    </form>`
                  : ""
              }
            </div>
            <div class="rt-body">${renderTiptapJson(activePage.content, urls) || '<p class="muted small">Empty page.</p>'}</div>
          </section>

          <section class="card">
            <details>
              <summary>${complex ? "+ Append text / checklist / image to page (preserves desktop formatting)" : "Edit page content or add image"}</summary>
              <form method="post" action="${escAttr(postAction)}" enctype="multipart/form-data" class="mt8">
                <input type="hidden" name="act" value="${complex ? "page_append" : "page_replace"}">
                <input type="hidden" name="page_id" value="${escAttr(activePage.id)}">
                <input type="hidden" name="doc_id" value="${escAttr(doc.id)}">
                <div class="field">
                  <label class="lbl">Page Title</label>
                  <input name="title" value="${escAttr(activePage.title)}" class="inp">
                </div>
                <div class="field">
                  <label class="lbl">${complex ? "Add new lines (# heading, - bullet, [ ] checklist, > quote)" : "Content (# heading, - bullet, [ ] checklist, > quote)"}</label>
                  <textarea name="text" class="inp" style="min-height:130px">${complex ? "" : esc(tiptapToPlainText(activePage.content))}</textarea>
                </div>
                <div class="field">
                  <label class="lbl">Insert image (optional)</label>
                  <input type="file" name="photo" accept="image/*" class="inp">
                </div>
                <button type="submit" class="btn btn-primary btn-sm">${complex ? "Append to Page" : "Save Page"}</button>
              </form>
            </details>
          </section>`
        : `<section class="card"><p class="muted small">This document has no pages yet.</p></section>`
    }
  `;

  return { title: doc.title || "Document", body };
}

export async function postDocViewer(ctx: ClassicContext, selfPath: string, fd: FormData): Promise<Response> {
  const { sb, userId, request } = ctx;
  const act = fStr(fd, "act");
  const go = (dest = selfPath, ok?: string, err?: string) => classicRedirect(request.url, dest, { ok, err });

  try {
    if (act === "page_add") {
      const docId = fStr(fd, "doc_id");
      const title = fStr(fd, "title") || "New Page";
      const { data: ex } = await sb.from("trading_document_pages").select("position").eq("document_id", docId).order("position", { ascending: false }).limit(1);
      const { data, error } = await sb
        .from("trading_document_pages")
        .insert({
          document_id: docId,
          position: Number(ex?.[0]?.position ?? -1) + 1,
          title,
          page_date: todayYMD(),
          content: { type: "doc", content: [{ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: title }] }] },
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      return go(`${selfPath}?page=${encodeURIComponent(String(data?.id ?? ""))}`, "Page added");
    }
    if (act === "page_del") {
      await sb.from("trading_document_pages").delete().eq("id", fStr(fd, "page_id"));
      return go(selfPath, "Page deleted");
    }
    if (act === "page_append" || act === "page_replace") {
      const pageId = fStr(fd, "page_id");
      const docId = fStr(fd, "doc_id");
      const title = fStr(fd, "title");
      const text = fRaw(fd, "text");
      const photo = fFile(fd, "photo");
      const imageIds: string[] = [];
      if (photo) imageIds.push(await uploadClassicImage(sb, userId, photo));

      let nextContent: TiptapNode;
      if (act === "page_append") {
        const { data } = await sb.from("trading_document_pages").select("content").eq("id", pageId).maybeSingle();
        nextContent = appendToTiptapDoc(data?.content as TiptapNode | null, text, imageIds);
      } else {
        const blocks = simpleTextToTiptapBlocks(text);
        for (const id of imageIds) blocks.push({ type: "image", attrs: { mediaId: id, src: "" } });
        nextContent = { type: "doc", content: blocks.length ? blocks : [{ type: "paragraph" }] };
      }

      await sb.from("trading_document_pages").update({ title, content: nextContent }).eq("id", pageId);
      if (docId) await sb.from("trading_documents").update({ updated_at: new Date().toISOString() }).eq("id", docId);
      return go(`${selfPath}?page=${encodeURIComponent(pageId)}`, "Page saved");
    }
  } catch (e) {
    return go(selfPath, undefined, e instanceof Error ? e.message : "Could not save.");
  }
  return go();
}

/* ---------- Live Account Docs Logger Tab (Daily Trade Log + General Journal) ---------- */

export async function renderAccountDocsTab(
  ctx: ClassicContext,
  accountId: string,
  accountTitle: string,
): Promise<string> {
  const { sb, searchParams } = ctx;
  const pageParam = searchParams.get("page") ?? "";

  const { data: docsData } = await sb
    .from("trading_documents")
    .select("id,kind,title,updated_at")
    .eq("account_id", accountId)
    .eq("archived", false)
    .order("created_at");

  const docs = (docsData ?? []) as { id: string; kind: string; title: string; updated_at: string }[];
  const dailyDoc = docs.find((d) => d.kind === "live_log") ?? null;
  const generalDocs = docs.filter((d) => d.kind === "live_note");

  let dailyHtml = `<p class="muted small">No daily log pages yet. Open a trade note on desktop or create a doc below.</p>`;
  if (dailyDoc) {
    const { data: pagesData } = await sb
      .from("trading_document_pages")
      .select("id,document_id,position,title,page_date,content")
      .eq("document_id", dailyDoc.id)
      .order("position", { ascending: false });
    const pages = (pagesData ?? []) as DocPageRow[];
    const active = pages.find((p) => p.id === pageParam) ?? pages[0] ?? null;
    const urls = active ? await resolveClassicMediaUrls(sb, collectTiptapMediaIds(active.content)) : {};
    const base = `/goals/finance-trading/live/accounts/${encodeURIComponent(accountId)}?tab=docs`;

    dailyHtml = `
      <div class="between mb8">
        <h3>Daily Trade Log (${pages.length} pages)</h3>
        <a href="/goals/finance-trading/backtesting/${encodeURIComponent(dailyDoc.id)}" class="btn btn-xs">Full Editor &rarr;</a>
      </div>
      ${
        pages.length
          ? `<div class="tabs">
              ${pages
                .slice(0, 30)
                .map(
                  (p) =>
                    `<a href="${base}&page=${encodeURIComponent(p.id)}" class="tab${active?.id === p.id ? " active" : ""}">${esc(p.title || "Page")}</a>`,
                )
                .join("")}
            </div>`
          : ""
      }
      ${
        active
          ? `<div class="paper mt8">
              <h3 class="mb8">${esc(active.title)}</h3>
              <div class="rt-body">${renderTiptapJson(active.content, urls) || '<p class="muted small">Empty page.</p>'}</div>
            </div>`
          : ""
      }
    `;
  }

  const postUrl = `/classic/goals/finance-trading/live/accounts/${encodeURIComponent(accountId)}?tab=docs`;

  return `
    <section class="card">
      ${dailyHtml}
      <details class="mt12">
        <summary>+ New daily analysis page (no-trade / breakdown)</summary>
        <form method="post" action="${escAttr(postUrl)}" class="mt8">
          <input type="hidden" name="act" value="acc_daily_page_add">
          <input type="hidden" name="acc_title" value="${escAttr(accountTitle)}">
          <div class="field"><label class="lbl">Page Title</label><input name="title" required placeholder="${todayYMD()} Market Analysis" class="inp"></div>
          <div class="field"><label class="lbl">Notes</label><textarea name="text" class="inp" placeholder="Pre-market bias, levels, orderflow notes…"></textarea></div>
          <button type="submit" class="btn btn-primary btn-sm">Add Page</button>
        </form>
      </details>
    </section>
    <section class="card">
      <div class="card-head">
        <h2>General Journal (${generalDocs.length})</h2>
        <span class="xs muted">${esc(accountTitle)}</span>
      </div>
      <details class="mb8">
        <summary>+ New general journal doc</summary>
        <form method="post" action="${escAttr(postUrl)}" class="row mt8">
          <input type="hidden" name="act" value="acc_general_doc_add">
          <input name="title" required placeholder="Journal title…" class="inp" style="flex:1;min-width:140px">
          <button type="submit" class="btn btn-primary btn-sm">Create</button>
        </form>
      </details>
      ${
        generalDocs.length
          ? generalDocs
              .map(
                (d) => `<div class="scrap">
                  <div class="between">
                    <a href="/goals/finance-trading/backtesting/${encodeURIComponent(d.id)}"><strong>${esc(d.title)}</strong></a>
                    <a href="/goals/finance-trading/backtesting/${encodeURIComponent(d.id)}" class="small rose">Open &rarr;</a>
                  </div>
                </div>`,
              )
              .join("")
          : `<p class="muted small">No general journal documents yet.</p>`
      }
    </section>
  `;
}
