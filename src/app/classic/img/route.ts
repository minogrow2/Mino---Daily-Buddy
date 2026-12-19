import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { connection, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const STATIC_OK = /^\/img\/(willow|ft)\/[a-zA-Z0-9._-]+\.webp$/;
const UUID_OK = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Safari 12 (iOS 12) does not support WebP (added in iOS 14).
 * This route converts:
 * 1. Whitelisted static assets under /img/willow/*.webp and /img/ft/*.webp -> JPEG (cached 30d)
 * 2. Authenticated private WebP uploads (?media=<uuid>) from Supabase Storage -> JPEG (private cache 1h)
 */
export async function GET(request: NextRequest) {
  await connection();
  const { searchParams } = request.nextUrl;
  const src = searchParams.get("src");
  const mediaId = searchParams.get("media");
  const wParam = Number(searchParams.get("w") ?? "640");
  const width = wParam === 384 ? 384 : 640;

  // 1. Static whitelisted scene / goal images
  if (src) {
    if (!STATIC_OK.test(src) || src.includes("..")) {
      return new Response("Invalid image path", { status: 400 });
    }
    const rel = src.replace(/^\/+/, "");
    const abs = path.join(process.cwd(), "public", rel);
    try {
      const input = await fs.readFile(abs);
      const jpeg = await sharp(input)
        .resize({ width, withoutEnlargement: true })
        .jpeg({ quality: 80, progressive: true })
        .toBuffer();
      return new Response(new Uint8Array(jpeg), {
        status: 200,
        headers: {
          "content-type": "image/jpeg",
          "cache-control": "public, max-age=2592000, s-maxage=2592000, immutable",
        },
      });
    } catch {
      return new Response("Image not found", { status: 404 });
    }
  }

  // 2. Private user media transcode (WebP -> JPEG), RLS-authenticated
  if (mediaId) {
    if (!UUID_OK.test(mediaId)) {
      return new Response("Invalid media id", { status: 400 });
    }
    const sb = await createClient();
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user) return new Response("Unauthorized", { status: 401 });

    const { data: row } = await sb
      .from("media")
      .select("storage_path,mime_type")
      .eq("id", mediaId)
      .maybeSingle();
    if (!row?.storage_path) return new Response("Not found", { status: 404 });

    const dl = await sb.storage.from("media").download(row.storage_path);
    if (dl.error || !dl.data) return new Response("Not found", { status: 404 });

    const raw = Buffer.from(await dl.data.arrayBuffer());
    const jpeg = await sharp(raw)
      .resize({ width: 1200, withoutEnlargement: true })
      .jpeg({ quality: 84, progressive: true })
      .toBuffer();

    return new Response(new Uint8Array(jpeg), {
      status: 200,
      headers: {
        "content-type": "image/jpeg",
        "cache-control": "private, max-age=3600",
      },
    });
  }

  return new Response("Missing src or media parameter", { status: 400 });
}
