import type { SupabaseClient } from "@supabase/supabase-js";

const OK_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_BYTES = 10 * 1024 * 1024;
const URL_LIFE_S = 60 * 60 * 6;

/**
 * Resolves private Supabase Storage media IDs to Safari 12-safe URLs.
 * - JPEG / PNG / GIF -> direct signed Supabase Storage URL
 * - WebP -> /classic/img?media=<id> (transcoded to JPEG server-side via sharp)
 */
export async function resolveClassicMediaUrls(
  sb: SupabaseClient,
  ids: string[],
): Promise<Record<string, string>> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  const out: Record<string, string> = {};
  if (!unique.length) return out;

  const { data: rows } = await sb
    .from("media")
    .select("id,storage_path,mime_type")
    .in("id", unique);
  if (!rows?.length) return out;

  const directRows: { id: string; storage_path: string }[] = [];
  for (const r of rows as { id: string; storage_path: string; mime_type: string | null }[]) {
    const isWebp =
      r.mime_type === "image/webp" || r.storage_path.toLowerCase().endsWith(".webp");
    if (isWebp) {
      out[r.id] = `/classic/img?media=${encodeURIComponent(r.id)}`;
    } else {
      directRows.push(r);
    }
  }

  if (directRows.length) {
    const { data: signed } = await sb.storage
      .from("media")
      .createSignedUrls(
        directRows.map((r) => r.storage_path),
        URL_LIFE_S,
      );
    const byPath = new Map<string, string>();
    signed?.forEach((d) => {
      if (d.path && d.signedUrl) byPath.set(d.path, d.signedUrl);
    });
    for (const r of directRows) {
      const url = byPath.get(r.storage_path);
      if (url) out[r.id] = url;
    }
  }

  return out;
}

/** Uploads an image from a multipart form on iOS 12 directly to the user's private media bucket. */
export async function uploadClassicImage(
  sb: SupabaseClient,
  userId: string,
  file: File,
): Promise<string> {
  const mime = file.type || "image/jpeg";
  if (!OK_TYPES.includes(mime)) {
    throw new Error("Only JPEG, PNG, WebP or GIF images can be added.");
  }
  if (file.size <= 0) throw new Error("Empty image file.");
  if (file.size > MAX_BYTES) throw new Error("Image is larger than 10 MB.");

  const id = crypto.randomUUID();
  const ext =
    mime === "image/png"
      ? "png"
      : mime === "image/webp"
        ? "webp"
        : mime === "image/gif"
          ? "gif"
          : "jpg";
  const path = `${userId}/${id}.${ext}`;
  const buf = Buffer.from(await file.arrayBuffer());

  const up = await sb.storage.from("media").upload(path, buf, {
    contentType: mime,
    upsert: false,
    cacheControl: "86400",
  });
  if (up.error) throw new Error(up.error.message);

  const ins = await sb.from("media").insert({
    id,
    storage_path: path,
    mime_type: mime,
    byte_size: buf.byteLength,
  });
  if (ins.error) {
    await sb.storage.from("media").remove([path]);
    throw new Error(ins.error.message);
  }
  return id;
}

/** Deletes a photo from Storage and the media table. */
export async function deleteClassicMedia(sb: SupabaseClient, id: string): Promise<void> {
  const { data } = await sb.from("media").select("storage_path").eq("id", id).maybeSingle();
  if (data?.storage_path) await sb.storage.from("media").remove([data.storage_path]);
  await sb.from("media").delete().eq("id", id);
}

/** Rewrites static /img/willow/*.webp and /img/ft/*.webp to JPEG for Safari 12. */
export function classicStaticImg(path: string, width: 384 | 640 = 640): string {
  return `/classic/img?src=${encodeURIComponent(path)}&w=${width}`;
}
