import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import type { WillowSettings } from "@/lib/willow/settings";

export type ClassicContext = {
  sb: SupabaseClient;
  userId: string;
  request: NextRequest;
  pathname: string;
  searchParams: URLSearchParams;
  settings: WillowSettings;
  extra: Record<string, unknown>;
  moneyActive: boolean;
  notice: string | null;
  error: string | null;
};

export type ClassicPageResult = {
  title: string;
  body: string;
  hideNav?: boolean;
};

export function fStr(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function fRaw(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

export function fNum(fd: FormData, key: string, fallback = 0): number {
  const raw = fStr(fd, key);
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export function fNumOrNull(fd: FormData, key: string): number | null {
  const raw = fStr(fd, key);
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function fBool(fd: FormData, key: string): boolean {
  const v = fStr(fd, key).toLowerCase();
  return v === "1" || v === "true" || v === "on" || v === "yes";
}

export function fFile(fd: FormData, key: string): File | null {
  const v = fd.get(key);
  if (typeof File !== "undefined" && v instanceof File && v.size > 0) return v;
  return null;
}

export function isYmd(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s);
}

export function isYm(s: string): boolean {
  return /^\d{4}-\d{2}$/.test(s);
}
