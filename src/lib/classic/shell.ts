import type { WillowSettings } from "@/lib/willow/settings";
import { esc, escAttr } from "./html";
import { buildThemeStyleTag } from "./styles";

const NAV_SVG: Record<string, string> = {
  home: '<path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>',
  goals: '<path d="M12 20v-7"/><path d="M12 13c0-3.2 2.2-5.2 5.5-5.2 0 3.2-2.2 5.2-5.5 5.2Z"/><path d="M12 15.5c0-3-2-4.8-5.2-4.8 0 3 2 4.8 5.2 4.8Z"/>',
  journal: '<path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20z"/><path d="M13.5 6.5l3 3"/>',
  mood: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14a4 4 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  history: '<path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4v4h4"/><path d="M12 8v4l3 2"/>',
  analytics: '<path d="M4 19h16"/><path d="M6 15l4-4 3 3 5-6"/>',
  metime: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5"/>',
  savings: '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 9.5h18M16 14h2.5"/>',
  screen: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  techlab: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/><path d="M9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3"/>',
  library: '<path d="M4 5h4v14H4zM10 5h4v14h-4zM16 6.2l3.7-1 2.8 13-3.7 1z"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  trading: '<path d="M4 19h16"/><path d="M6 15l4-4 3 3 5-6"/><circle cx="18" cy="8" r="1.5"/>',
};

export function iconSvg(name: string, size = 18): string {
  const inner = NAV_SVG[name] ?? "";
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

export function moodIconSvg(rawInner: string, size = 20): string {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${rawInner}</svg>`;
}

const BOTTOM_LINKS = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/goals", label: "Goals", icon: "goals" },
  { href: "/journal", label: "Journal", icon: "journal" },
  { href: "/calendar", label: "Calendar", icon: "calendar" },
];

const MORE_LINKS = [
  { href: "/mood", label: "Mood", icon: "mood" },
  { href: "/goals/finance-trading", label: "Trading", icon: "trading" },
  { href: "/metime", label: "Me Time", icon: "metime" },
  { href: "/history", label: "History", icon: "history" },
  { href: "/analytics", label: "Analytics", icon: "analytics" },
  { href: "/savings", label: "Savings", icon: "savings" },
  { href: "/screen", label: "Screen Time", icon: "screen" },
  { href: "/techlab", label: "Tech Lab", icon: "techlab" },
  { href: "/library", label: "Library", icon: "library" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

export type ShellOptions = {
  title: string;
  pathname: string;
  settings: WillowSettings;
  body: string;
  notice?: string | null;
  error?: string | null;
  hideNav?: boolean;
};

export function renderFlashHtml(notice?: string | null, error?: string | null): string {
  return (
    (error ? `<div class="flash flash-err" role="alert">${esc(error)}</div>` : "") +
    (notice ? `<div class="flash flash-ok" role="status">${esc(notice)}</div>` : "")
  );
}

/** Renders a complete Safari 12-safe HTML5 page for Willow Classic (iPhone 5s 320px). */
export function renderClassicPage(opts: ShellOptions): string {
  const { isDark, sceneKey, styleCss } = buildThemeStyleTag(opts.settings, opts.pathname);
  const isActive = (href: string) =>
    href === "/" ? opts.pathname === "/" : opts.pathname === href || opts.pathname.startsWith(href + "/");

  const flashHtml = renderFlashHtml(opts.notice, opts.error);

  const bnavHtml = opts.hideNav
    ? ""
    : `<nav class="bnav" id="classic-bnav" aria-label="Main navigation">
        ${BOTTOM_LINKS.map(
          (l) =>
            `<a href="${l.href}" data-nav="${l.href}" class="bnav-item${isActive(l.href) ? " active" : ""}">${iconSvg(l.icon, 18)}<span>${esc(l.label)}</span></a>`,
        ).join("")}
        <button type="button" class="bnav-item" id="more-open-btn" aria-controls="more-sheet">${iconSvg("more", 18)}<span>More</span></button>
      </nav>`;

  const moreSheetHtml = opts.hideNav
    ? ""
    : `<div id="more-backdrop" class="sheet-bg" style="display:none"></div>
      <div id="more-sheet" class="sheet" style="display:none" role="dialog" aria-label="All sections">
        <div class="sheet-head">
          <strong>All Sections</strong>
          <button type="button" class="btn btn-sm" id="more-close-btn">Close</button>
        </div>
        <div class="more-grid" id="classic-more-grid">
          ${MORE_LINKS.map(
            (l) =>
              `<a href="${l.href}" data-nav="${l.href}" class="more-tile${isActive(l.href) ? " active" : ""}">${iconSvg(l.icon, 19)}<span>${esc(l.label)}</span></a>`,
          ).join("")}
        </div>
        <div class="sheet-foot">
          <form action="/auth/signout" method="post">
            <button type="submit" class="btn btn-sm btn-danger">Sign out</button>
          </form>
        </div>
      </div>`;

  const topbarHtml = opts.hideNav
    ? ""
    : `<header class="topbar">
        <a href="/" class="brand"><span class="brand-dot" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#3E8F6A" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20v-7"/><path d="M12 13c0-3.4 2.3-5.6 5.8-5.6 0 3.4-2.3 5.6-5.8 5.6Z" fill="#8EDBB6"/><path d="M12 15.5c0-3.1-2.1-5-5.4-5 0 3.1 2.1 5 5.4 5Z" fill="#BFEAD3"/></svg></span>Willow</a>
      </header>`;

  return `<!DOCTYPE html>
<html lang="en"${isDark ? ' data-theme="dark"' : ""} data-scene="${escAttr(sceneKey)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="default">
  <meta name="apple-mobile-web-app-title" content="Willow">
  <title>${esc(opts.title)} — Willow</title>
  <link rel="stylesheet" href="/classic/assets/classic.css?v=7">
  <style id="classic-theme-style">${styleCss}</style>
</head>
<body>
  <div id="classic-bar" aria-hidden="true"></div>
  <div id="scene" aria-hidden="true"><div id="scene-scrim"></div></div>
  <div id="classic-app">
    <div id="classic-scroll">
      <div class="wrap">
        ${topbarHtml}
        <div id="classic-flash">${flashHtml}</div>
        <main class="main" id="classic-main">${opts.body}</main>
      </div>
    </div>
    ${bnavHtml}
  </div>
  ${moreSheetHtml}
  <script src="/classic/assets/classic.js?v=7"></script>
</body>
</html>`;
}

export function htmlResponse(html: string, status = 200): Response {
  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store, must-revalidate",
    },
  });
}

export function jsonAjaxResponse(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store, must-revalidate",
    },
  });
}

/** Builds a PRG 303 redirect URL preserving optional notice/error flash query params. */
export function classicRedirect(
  requestUrl: string,
  targetPath: string,
  flash?: { ok?: string; err?: string; hash?: string },
): Response {
  const u = new URL(targetPath, requestUrl);
  if (flash?.ok) u.searchParams.set("ok", flash.ok);
  if (flash?.err) u.searchParams.set("err", flash.err);
  if (flash?.hash) u.hash = flash.hash;
  return new Response(null, {
    status: 303,
    headers: { location: u.pathname + u.search + u.hash },
  });
}

/** Verifies same-origin Origin / Referer on POST requests to prevent cross-site form forgery. */
export function verifySameOrigin(request: Request): boolean {
  const host = request.headers.get("host");
  const fwdHost = request.headers.get("x-forwarded-host");
  const allowed = new Set([host, fwdHost].filter(Boolean));
  if (!allowed.size) return false;
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      return allowed.has(new URL(origin).host);
    } catch {
      return false;
    }
  }
  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return allowed.has(new URL(referer).host);
    } catch {
      return false;
    }
  }
  return true;
}
