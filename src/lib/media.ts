import { createClient } from "@/lib/supabase/client";

const OK = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_EDGE = 2400;
const MAX_BYTES = 10 * 1024 * 1024;

/** Shrinks very large screenshots before upload (GIFs are left alone). */
async function prepare(file: File): Promise<Blob> {
  if (file.type === "image/gif") return file;
  let bmp: ImageBitmap | null = null;
  try {
    bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 2 * 1024 * 1024) return file;
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const type = file.type === "image/png" ? "image/png" : "image/jpeg";
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, type, 0.9));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  } finally {
    bmp?.close();
  }
}

/** Uploads an image to the private "media" bucket and records it. Returns the media id. */
export async function uploadImage(file: File): Promise<string> {
  if (!OK.includes(file.type)) throw new Error("Only JPEG, PNG, WebP or GIF images can be added.");
  if (file.size > MAX_BYTES * 2) throw new Error("That image is too large (limit about 20 MB).");
  const body = await prepare(file);
  if (body.size > MAX_BYTES) throw new Error("That image is still over 10 MB after shrinking.");
  const sb = createClient();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) throw new Error("You are signed out. Sign in again to add images.");
  const id = crypto.randomUUID();
  const ext = body.type === "image/png" ? "png" : body.type === "image/webp" ? "webp" : body.type === "image/gif" ? "gif" : "jpg";
  const path = `${user.id}/${id}.${ext}`;
  const up = await sb.storage.from("media").upload(path, body, { contentType: body.type, upsert: false, cacheControl: "86400" });
  if (up.error) throw new Error(up.error.message);
  const ins = await sb.from("media").insert({ id, storage_path: path, mime_type: body.type, byte_size: body.size });
  if (ins.error) {
    await sb.storage.from("media").remove([path]);
    throw new Error(ins.error.message);
  }
  return id;
}

const URL_LIFE_S = 60 * 60 * 6;
/** A signed URL is reused while it has at least an hour left, so the browser does not download the same photo again. */
const URL_REUSE_MS = (URL_LIFE_S - 60 * 60) * 1000;
const SIGN_BATCH_SIZE = 100;
const signed = new Map<string, { url: string; until: number }>();
const inflight = new Map<string, Promise<string | null>>();

/** Short-lived URLs for private images, keyed by media id. Deduplicates concurrent requests for the same ids. */
export async function signedUrls(ids: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const waiting: { id: string; promise: Promise<string | null> }[] = [];
  const missing: string[] = [];
  const now = Date.now();

  for (const id of new Set(ids)) {
    if (!id) continue;
    const hit = signed.get(id);
    if (hit && hit.until > now) {
      out[id] = hit.url;
    } else {
      const pending = inflight.get(id);
      if (pending) waiting.push({ id, promise: pending });
      else missing.push(id);
    }
  }

  if (missing.length) {
    const sb = createClient();
    const batchPromise = (async (): Promise<Record<string, string>> => {
      const resolved: Record<string, string> = {};
      for (let i = 0; i < missing.length; i += SIGN_BATCH_SIZE) {
        const chunk = missing.slice(i, i + SIGN_BATCH_SIZE);
        const { data: rows } = await sb.from("media").select("id,storage_path").in("id", chunk);
        if (!rows?.length) continue;
        const until = Date.now() + URL_REUSE_MS;
        const { data } = await sb.storage.from("media").createSignedUrls(
          rows.map((r) => r.storage_path),
          URL_LIFE_S,
        );
        const byPath = new Map<string, string>();
        data?.forEach((d) => {
          if (d.path && d.signedUrl) byPath.set(d.path, d.signedUrl);
        });
        rows.forEach((r) => {
          const url = byPath.get(r.storage_path);
          if (!url) return;
          resolved[r.id] = url;
          signed.set(r.id, { url, until });
        });
      }
      return resolved;
    })();

    for (const id of missing) {
      const itemPromise = batchPromise
        .then((res) => res[id] ?? null)
        .catch(() => null)
        .finally(() => {
          if (inflight.get(id) === itemPromise) inflight.delete(id);
        });
      inflight.set(id, itemPromise);
      waiting.push({ id, promise: itemPromise });
    }
  }

  if (waiting.length) {
    const settled = await Promise.all(waiting.map((w) => w.promise));
    waiting.forEach((w, i) => {
      if (settled[i]) out[w.id] = settled[i]!;
    });
  }

  return out;
}

/* Editor JSON stores only media ids. URLs are filled in when a document is opened and stripped when saved. */
type Node = { type?: string; attrs?: Record<string, unknown>; content?: Node[] };

export function mediaIdsIn(node: Node, acc: string[] = []): string[] {
  if (node.type === "image" && typeof node.attrs?.mediaId === "string") acc.push(node.attrs.mediaId);
  node.content?.forEach((c) => mediaIdsIn(c, acc));
  return acc;
}
function mapImages<T extends Node>(node: T, fn: (attrs: Record<string, unknown>) => Record<string, unknown>): T {
  const next: Node = { ...node };
  if (node.type === "image" && node.attrs?.mediaId) next.attrs = fn({ ...node.attrs });
  if (node.content) next.content = node.content.map((c) => mapImages(c, fn));
  return next as T;
}
export const hydrate = <T extends Node>(doc: T, urls: Record<string, string>): T =>
  mapImages(doc, (a) => ({ ...a, src: urls[a.mediaId as string] ?? "" }));
export const dehydrate = <T extends Node>(doc: T): T => mapImages(doc, (a) => ({ ...a, src: "" }));

/** Removes a photo: its stored file and its row. Only call this for photos nothing else points to. */
export async function deleteMedia(id: string): Promise<void> {
  signed.delete(id);
  const sb = createClient();
  const { data } = await sb.from("media").select("storage_path").eq("id", id).maybeSingle();
  if (data?.storage_path) await sb.storage.from("media").remove([data.storage_path]);
  const { error } = await sb.from("media").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
