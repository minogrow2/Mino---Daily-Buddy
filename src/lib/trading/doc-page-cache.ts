import type { JSONContent } from "@tiptap/react";
import { createClient } from "@/lib/supabase/client";
import { hydrate, mediaIdsIn, signedUrls } from "@/lib/media";

const cache = new Map<string, JSONContent>();
const inflight = new Map<string, Promise<JSONContent | null>>();

/** Loads and hydrates a rich trading_document_pages row with in-memory caching & request deduplication. */
export async function loadHydratedDocPage(pageId: string): Promise<JSONContent | null> {
  const hit = cache.get(pageId);
  if (hit) return hit;

  const pending = inflight.get(pageId);
  if (pending) return pending;

  const req = (async (): Promise<JSONContent | null> => {
    const { data } = await createClient()
      .from("trading_document_pages")
      .select("content")
      .eq("id", pageId)
      .maybeSingle();
    if (!data?.content) return null;
    const raw = data.content as JSONContent;
    const ids = mediaIdsIn(raw);
    const urls = ids.length ? await signedUrls(ids) : {};
    const hydrated = hydrate(raw, urls);
    cache.set(pageId, hydrated);
    return hydrated;
  })().finally(() => {
    if (inflight.get(pageId) === req) inflight.delete(pageId);
  });

  inflight.set(pageId, req);
  return req;
}

/** Updates or invalidates a cached document page after edits in Docs Logger. */
export function primeDocPageCache(pageId: string, content?: JSONContent | null) {
  if (content) cache.set(pageId, content);
  else cache.delete(pageId);
}
