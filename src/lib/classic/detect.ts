import type { NextRequest } from "next/server";

export const CLASSIC_COOKIE = "willow_classic";

/**
 * Detects browsers that cannot run Tailwind CSS v4 (@layer, color-mix) or Next.js 16 / React 19
 * modern JS syntax (optional chaining, nullish coalescing, logical assignment):
 * - All iOS / iPadOS devices running iOS 15 or older (including iPhone 5s on iOS 12.5.7)
 * - Older macOS Safari (< 15.4)
 */
export function isLegacyIosUserAgent(ua: string): boolean {
  if (!ua) return false;
  // iPhone / iPad / iPod WebKit UA: "CPU iPhone OS 12_5_7 like Mac OS X" or "CPU OS 12_5_7 like Mac OS X"
  const ios = ua.match(/CPU (?:iPhone )?OS (\d+)(?:_(\d+))?/i);
  if (ios) {
    const major = Number(ios[1]);
    if (Number.isFinite(major) && major <= 15) return true;
  }
  // Older desktop Safari without Chrome/Chromium/CriOS/FxiOS/Edg
  if (/Safari\//i.test(ua) && !/Chrome\/|Chromium\/|CriOS\/|FxiOS\/|Edg\/|OPR\//i.test(ua)) {
    const ver = ua.match(/Version\/(\d+)(?:\.(\d+))?/i);
    if (ver) {
      const major = Number(ver[1]);
      const minor = Number(ver[2] ?? 0);
      if (Number.isFinite(major) && (major < 15 || (major === 15 && minor < 4))) return true;
    }
  }
  return false;
}

/**
 * Determines whether this request should be served by Willow Classic (iOS 12 Edition).
 * Explicit cookie (`willow_classic=1` or `0`) always wins over User-Agent detection.
 */
export function wantsClassicMode(request: NextRequest): boolean {
  const pref = request.cookies.get(CLASSIC_COOKIE)?.value;
  if (pref === "1") return true;
  if (pref === "0") return false;
  return isLegacyIosUserAgent(request.headers.get("user-agent") ?? "");
}

/** Routes that should never be rewritten to /classic. */
export function isBypassClassicPath(path: string): boolean {
  return (
    path.startsWith("/classic") ||
    path.startsWith("/api/") ||
    path.startsWith("/auth/") ||
    path.startsWith("/_next/") ||
    path.startsWith("/img/")
  );
}
