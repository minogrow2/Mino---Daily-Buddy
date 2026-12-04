// Helpers for a Live Trading account's single piled-up Daily Trade Log document:
// - One master 'live_log' document per prop account
// - Each trade gets its own page inside that document (linked via trade.extra.doc_page_id)
// - No-trade analysis days also get their own page inside the same document

import type { JSONContent } from "@tiptap/react";
import { createClient } from "@/lib/supabase/client";
import { exampleSessionContent } from "./templates";
import { money } from "./columns";
import { fmtDay } from "@/lib/dates";
import { plainOf } from "@/lib/notes";

export const EMPTY_DOC: JSONContent = { type: "doc", content: [] };

/** Extracts plain text from TipTap JSONContent so trade.explanation search & calendar previews stay synced. */
export function jsonToPlainText(node: JSONContent | null | undefined): string {
  if (!node) return "";
  const parts: string[] = [];
  const walk = (n: JSONContent) => {
    if (typeof n.text === "string") parts.push(n.text);
    if (Array.isArray(n.content)) {
      for (const child of n.content) walk(child);
      if (n.type === "paragraph" || n.type === "heading" || n.type === "listItem" || n.type === "taskItem") {
        parts.push("\n");
      }
    }
  };
  walk(node);
  return parts.join("").replace(/\n{3,}/g, "\n\n").trim();
}

/** Converts legacy plain-text or HTML explanation into initial TipTap JSON for a newly created trade page. */
export function initialTradePageContent(title: string, legacyExplanation?: string): JSONContent {
  const clean = plainOf(legacyExplanation ?? "");
  const content: JSONContent[] = [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: title }] },
  ];
  if (clean) {
    for (const para of clean.split(/\n+/)) {
      const t = para.trim();
      if (t) content.push({ type: "paragraph", content: [{ type: "text", text: t }] });
    }
  } else {
    content.push({ type: "paragraph" });
  }
  return { type: "doc", content };
}

export function tradePageLabel(trade: {
  trade_date: string;
  market?: string;
  direction?: string;
  pl?: number;
  currency?: string;
}): string {
  const datePart = fmtDay(trade.trade_date, { month: "short", day: "numeric" });
  const mkt = trade.market?.trim() || "Trade";
  const dir = trade.direction ? ` ${trade.direction}` : "";
  const pl = typeof trade.pl === "number" && trade.pl !== 0 ? ` (${trade.pl > 0 ? "+" : ""}${money(trade.pl, trade.currency || "USD")})` : "";
  return `${datePart} · ${mkt}${dir}${pl}`.slice(0, 180);
}

/** Finds or creates the single master 'live_log' document for a Live Trading account. */
export async function ensureAccountDailyDoc(accountId: string, accountTitle: string): Promise<string> {
  const sb = createClient();
  const { data: existing, error: selErr } = await sb
    .from("trading_documents")
    .select("id")
    .eq("kind", "live_log")
    .eq("account_id", accountId)
    .eq("archived", false)
    .order("created_at")
    .limit(1);
  if (selErr) throw new Error(selErr.message);
  if (existing && existing.length > 0) return String(existing[0].id);

  const { data: created, error: insErr } = await sb
    .from("trading_documents")
    .insert({
      kind: "live_log",
      account_id: accountId,
      title: `${accountTitle} — Daily Trade Log`.slice(0, 200),
      description: "Daily trade breakdowns and no-trade market analysis, one page per entry.",
    })
    .select("id")
    .single();
  if (insErr || !created) throw new Error(insErr?.message ?? "Could not create the daily log document.");
  return String(created.id);
}

/** Ensures a live trade has a dedicated page in the account's master Daily Trade Log document. */
export async function ensureTradeDocPage(
  accountId: string,
  accountTitle: string,
  currency: string,
  trade: {
    id: string;
    trade_date: string;
    market: string;
    direction: string;
    pl: number;
    explanation: string;
    extra: Record<string, unknown>;
  },
): Promise<{ docId: string; pageId: string }> {
  const sb = createClient();
  const docId = await ensureAccountDailyDoc(accountId, accountTitle);
  const linkedPageId = typeof trade.extra?.doc_page_id === "string" ? trade.extra.doc_page_id : null;

  if (linkedPageId) {
    const { data: hit } = await sb
      .from("trading_document_pages")
      .select("id")
      .eq("id", linkedPageId)
      .eq("document_id", docId)
      .maybeSingle();
    if (hit) return { docId, pageId: String(hit.id) };
  }

  const { data: existingPages } = await sb
    .from("trading_document_pages")
    .select("position")
    .eq("document_id", docId)
    .order("position", { ascending: false })
    .limit(1);
  const nextPos = existingPages && existingPages.length > 0 ? Number(existingPages[0].position) + 1 : 0;

  const title = tradePageLabel({ ...trade, currency });
  const content = initialTradePageContent(title, trade.explanation);
  const { data: page, error: pErr } = await sb
    .from("trading_document_pages")
    .insert({
      document_id: docId,
      position: nextPos,
      title,
      page_date: trade.trade_date,
      content,
    })
    .select("id")
    .single();
  if (pErr || !page) throw new Error(pErr?.message ?? "Could not create the trade doc page.");

  const pageId = String(page.id);
  const nextExtra = { ...(trade.extra ?? {}), doc_page_id: pageId };
  const { error: uErr } = await sb.from("live_trades").update({ extra: nextExtra }).eq("id", trade.id);
  if (uErr) throw new Error(uErr.message);

  return { docId, pageId };
}

/** Creates a new no-trade analysis page inside the account's master Daily Trade Log document. */
export async function createDailyAnalysisPage(
  docId: string,
  day: string,
  label: string,
  from: string,
): Promise<string> {
  const sb = createClient();
  const { data: existingPages } = await sb
    .from("trading_document_pages")
    .select("position")
    .eq("document_id", docId)
    .order("position", { ascending: false })
    .limit(1);
  const nextPos = existingPages && existingPages.length > 0 ? Number(existingPages[0].position) + 1 : 0;

  let content: JSONContent = initialTradePageContent(label);
  if (from === "example") {
    content = exampleSessionContent();
  } else if (from !== "blank") {
    const { data: tplPages } = await sb
      .from("trading_document_pages")
      .select("content")
      .eq("document_id", from)
      .order("position")
      .limit(1);
    if (tplPages && tplPages.length > 0 && tplPages[0].content) {
      content = tplPages[0].content as JSONContent;
    }
  }

  const { data: page, error } = await sb
    .from("trading_document_pages")
    .insert({
      document_id: docId,
      position: nextPos,
      title: label.slice(0, 200),
      page_date: day,
      content,
    })
    .select("id")
    .single();
  if (error || !page) throw new Error(error?.message ?? "Could not add the analysis page.");
  return String(page.id);
}
