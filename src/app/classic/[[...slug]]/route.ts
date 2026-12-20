import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { GoalKey } from "@/lib/willow/constants";
import { loadServerSettings } from "@/lib/classic/settings";
import {
  classicRedirect,
  htmlResponse,
  jsonAjaxResponse,
  renderClassicPage,
  renderFlashHtml,
  verifySameOrigin,
} from "@/lib/classic/shell";
import { buildThemeStyleTag } from "@/lib/classic/styles";
import type { ClassicContext, ClassicPageResult } from "@/lib/classic/types";

import { postClassicLogin, renderClassicLogin } from "@/lib/classic/pages/login";
import { postHome, renderHome } from "@/lib/classic/pages/home";
import { postCalendar, renderCalendar } from "@/lib/classic/pages/calendar";
import { postMood, renderMood } from "@/lib/classic/pages/mood";
import { postJournal, renderJournal } from "@/lib/classic/pages/journal";
import { postMeTime, renderMeTime } from "@/lib/classic/pages/metime";
import { postGoalDetail, renderGoalDetail, renderGoalsHub } from "@/lib/classic/pages/goals";
import { postSavings, renderSavings } from "@/lib/classic/pages/savings";
import { postScreen, renderScreen } from "@/lib/classic/pages/screen";
import { postLibrary, renderLibrary } from "@/lib/classic/pages/library";
import { postTechLab, renderTechLab } from "@/lib/classic/pages/techlab";
import { postHistory, renderHistory } from "@/lib/classic/pages/history";
import { renderAnalytics } from "@/lib/classic/pages/analytics";
import { postSettings, renderSettings } from "@/lib/classic/pages/settings";
import { postTradingHub, renderTradingHub } from "@/lib/classic/pages/trading-hub";
import { handleMnqPost, renderStandaloneMnq } from "@/lib/classic/pages/trading-mnq";
import { postTradingAnalytics, renderTradingAnalytics } from "@/lib/classic/pages/trading-analytics";
import { postLiveAccount, postLiveHub, postLiveTools, renderLiveAccount, renderLiveHub, renderLiveTools } from "@/lib/classic/pages/trading-live";
import { postDocLibrary, postDocViewer, renderDocLibrary, renderDocViewer } from "@/lib/classic/pages/trading-docs";

const STD_GOALS = new Set<Exclude<GoalKey, "trading">>(["ai", "glow", "tech", "money", "reading", "cs"]);
const CLASSIC_SHELL_VERSION = "4";

type RouteParams = { params: Promise<{ slug?: string[] }> };

function isAjax(request: NextRequest): boolean {
  return request.headers.get("x-classic-ajax") === "1";
}

function isCurrentShell(request: NextRequest): boolean {
  return request.headers.get("x-classic-ver") === CLASSIC_SHELL_VERSION;
}

async function buildContext(request: NextRequest, slug: string[]): Promise<ClassicContext | Response> {
  const sb = await createClient();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) {
    if (isAjax(request)) return jsonAjaxResponse({ redirect: "/login" });
    return classicRedirect(request.url, "/login");
  }
  const { settings, extra, moneyActive } = await loadServerSettings(sb);
  const searchParams = request.nextUrl.searchParams;
  const pathname = slug.length ? `/${slug.join("/")}` : "/";
  return {
    sb,
    userId: user.id,
    request,
    pathname,
    searchParams,
    settings,
    extra,
    moneyActive,
    notice: searchParams.get("ok"),
    error: searchParams.get("err"),
  };
}

async function dispatchGet(ctx: ClassicContext, slug: string[]): Promise<ClassicPageResult> {
  const [a, b, c, d, e] = slug;

  if (!a) return renderHome(ctx);
  if (a === "calendar") return renderCalendar(ctx);
  if (a === "mood") return renderMood(ctx);
  if (a === "journal") return renderJournal(ctx);
  if (a === "metime") return renderMeTime(ctx);
  if (a === "history") return renderHistory(ctx);
  if (a === "analytics") return renderAnalytics(ctx);
  if (a === "savings") return renderSavings(ctx);
  if (a === "screen") return renderScreen(ctx);
  if (a === "techlab") return renderTechLab(ctx);
  if (a === "library") return renderLibrary(ctx);
  if (a === "settings") return renderSettings(ctx);

  if (a === "goals") {
    if (!b) return renderGoalsHub(ctx);
    if (STD_GOALS.has(b as Exclude<GoalKey, "trading">)) {
      return renderGoalDetail(ctx, b as Exclude<GoalKey, "trading">);
    }
    if (b === "finance-trading") {
      if (!c) return renderTradingHub(ctx);
      if (c === "mnq") return renderStandaloneMnq(ctx);
      if (c === "analytics") return renderTradingAnalytics(ctx);
      if (c === "live") {
        if (!d) return renderLiveHub(ctx);
        if (d === "tools") return renderLiveTools(ctx);
        if (d === "accounts" && e) return renderLiveAccount(ctx, e);
      }
      if (c === "backtesting") {
        if (!d) return renderDocLibrary(ctx, "backtest");
        if (d === "templates") {
          if (!e) return renderDocLibrary(ctx, "template");
          return renderDocViewer(
            ctx,
            e,
            "/goals/finance-trading/backtesting/templates",
            `/goals/finance-trading/backtesting/templates/${encodeURIComponent(e)}`,
          );
        }
        return renderDocViewer(
          ctx,
          d,
          "/goals/finance-trading/backtesting",
          `/goals/finance-trading/backtesting/${encodeURIComponent(d)}`,
        );
      }
      if (c === "concepts") {
        if (!d) return renderDocLibrary(ctx, "concept");
        return renderDocViewer(
          ctx,
          d,
          "/goals/finance-trading/concepts",
          `/goals/finance-trading/concepts/${encodeURIComponent(d)}`,
        );
      }
    }
  }

  return {
    title: "Not Found",
    body: `<section class="card"><h1>Page not found</h1><p class="muted small mt8">That page doesn't exist.</p><a href="/" class="btn btn-primary btn-sm mt12">Go Home</a></section>`,
  };
}

function buildAjaxPayload(ctx: ClassicContext, page: ClassicPageResult, urlPath: string) {
  const { isDark, sceneKey, styleCss } = buildThemeStyleTag(ctx.settings, ctx.pathname);
  return {
    ok: true,
    title: `${page.title} — Willow`,
    pathname: ctx.pathname,
    url: urlPath,
    main: page.body,
    flash: renderFlashHtml(ctx.notice, ctx.error),
    style: styleCss,
    isDark,
    sceneKey,
  };
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  const { slug = [] } = await params;

  if (slug.length === 1 && slug[0] === "login") {
    if (isAjax(request)) return jsonAjaxResponse({ redirect: "/login" });
    return renderClassicLogin(request.nextUrl.searchParams.get("err"));
  }

  const ctx = await buildContext(request, slug);
  if (ctx instanceof Response) return ctx;

  if (isAjax(request) && !isCurrentShell(request)) {
    const qs = ctx.searchParams.toString();
    const urlPath = qs ? `${ctx.pathname}?${qs}` : ctx.pathname;
    return jsonAjaxResponse({ redirect: urlPath });
  }

  try {
    const page = await dispatchGet(ctx, slug);
    if (isAjax(request)) {
      const qs = ctx.searchParams.toString();
      const urlPath = qs ? `${ctx.pathname}?${qs}` : ctx.pathname;
      return jsonAjaxResponse(buildAjaxPayload(ctx, page, urlPath));
    }
    return htmlResponse(
      renderClassicPage({
        title: page.title,
        pathname: ctx.pathname,
        settings: ctx.settings,
        body: page.body,
        notice: ctx.notice,
        error: ctx.error,
        hideNav: page.hideNav,
      }),
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unexpected error loading page.";
    if (isAjax(request)) {
      return jsonAjaxResponse({
        ok: false,
        flash: renderFlashHtml(null, msg),
      });
    }
    return htmlResponse(
      renderClassicPage({
        title: "Error",
        pathname: ctx.pathname,
        settings: ctx.settings,
        body: `<section class="card"><h1>Something went wrong</h1><p class="muted small mt8">${msg.replace(/</g, "&lt;")}</p><a href="/" class="btn btn-sm mt12">Go Home</a></section>`,
      }),
      500,
    );
  }
}

async function dispatchPost(ctx: ClassicContext, slug: string[], fd: FormData): Promise<Response> {
  const [a, b, c, d, e] = slug;

  if (!a) return postHome(ctx, fd);
  if (a === "calendar") return postCalendar(ctx, fd);
  if (a === "mood") return postMood(ctx, fd);
  if (a === "journal") return postJournal(ctx, fd);
  if (a === "metime") return postMeTime(ctx, fd);
  if (a === "history") return postHistory(ctx, fd);
  if (a === "savings") return postSavings(ctx, fd);
  if (a === "screen") return postScreen(ctx, fd);
  if (a === "techlab") return postTechLab(ctx, fd);
  if (a === "library") return postLibrary(ctx, fd);
  if (a === "settings") return postSettings(ctx, fd);

  if (a === "goals") {
    if (b && STD_GOALS.has(b as Exclude<GoalKey, "trading">)) {
      return postGoalDetail(ctx, b as Exclude<GoalKey, "trading">, fd);
    }
    if (b === "finance-trading") {
      if (!c) return postTradingHub(ctx, fd);
      if (c === "mnq") {
        const res = await handleMnqPost(ctx, fd, `/goals/finance-trading/mnq${ctx.request.nextUrl.search}`);
        return res ?? classicRedirect(ctx.request.url, "/goals/finance-trading/mnq");
      }
      if (c === "analytics") return postTradingAnalytics(ctx, fd);
      if (c === "live") {
        if (!d) return postLiveHub(ctx, fd);
        if (d === "tools") return postLiveTools(ctx, fd);
        if (d === "accounts" && e) return postLiveAccount(ctx, e, fd);
      }
      if (c === "backtesting") {
        if (!d) return postDocLibrary(ctx, "backtest", fd);
        if (d === "templates") {
          if (!e) return postDocLibrary(ctx, "template", fd);
          return postDocViewer(ctx, `/goals/finance-trading/backtesting/templates/${encodeURIComponent(e)}`, fd);
        }
        return postDocViewer(ctx, `/goals/finance-trading/backtesting/${encodeURIComponent(d)}`, fd);
      }
      if (c === "concepts") {
        if (!d) return postDocLibrary(ctx, "concept", fd);
        return postDocViewer(ctx, `/goals/finance-trading/concepts/${encodeURIComponent(d)}`, fd);
      }
    }
  }

  return classicRedirect(ctx.request.url, "/");
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  if (!verifySameOrigin(request)) {
    return new Response("Forbidden", { status: 403 });
  }

  const { slug = [] } = await params;
  if (slug.length === 1 && slug[0] === "login") {
    return postClassicLogin(request);
  }

  const ctx = await buildContext(request, slug);
  if (ctx instanceof Response) return ctx;

  try {
    const fd = await request.formData();
    const res = await dispatchPost(ctx, slug, fd);

    // Single-round-trip AJAX: resolve the 303 redirect in-process and return the updated <main> JSON immediately!
    if (isAjax(request) && res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (loc) {
        const targetUrl = new URL(loc, request.url);
        const targetPath = targetUrl.pathname;
        if (targetPath === "/login" || targetPath.startsWith("/auth/") || !isCurrentShell(request)) {
          return jsonAjaxResponse({ redirect: targetPath + targetUrl.search });
        }
        // Refresh settings if this POST could have mutated user_settings (theme, colors, scenes, MNQ prefs, moneyActive)
        const act = String(fd.get("act") ?? "");
        const mayMutateSettings =
          slug[0] === "settings" ||
          act === "goal_scene" ||
          act === "money_toggle" ||
          act === "chat_journal_toggle" ||
          act === "graduate_funded" ||
          act === "acc_add" ||
          act === "strat_add" ||
          act.startsWith("mnq_");
        const fresh = mayMutateSettings
          ? await loadServerSettings(ctx.sb)
          : { settings: ctx.settings, extra: ctx.extra, moneyActive: ctx.moneyActive };

        const targetSlug = targetPath
          .replace(/^\/classic\/?/, "")
          .replace(/^\/+/, "")
          .split("/")
          .filter(Boolean)
          .map((seg) => decodeURIComponent(seg));

        const notice = targetUrl.searchParams.get("ok");
        const error = targetUrl.searchParams.get("err");
        // Keep clean URL without transient flash params for browser history
        const cleanParams = new URLSearchParams(targetUrl.searchParams);
        cleanParams.delete("ok");
        cleanParams.delete("err");
        const cleanQs = cleanParams.toString();
        const cleanPath = targetSlug.length ? `/${targetSlug.join("/")}` : "/";
        const nextUrl = cleanQs ? `${cleanPath}?${cleanQs}` : cleanPath;

        const nextCtx: ClassicContext = {
          ...ctx,
          pathname: cleanPath,
          searchParams: targetUrl.searchParams,
          settings: fresh.settings,
          extra: fresh.extra,
          moneyActive: fresh.moneyActive,
          notice,
          error,
        };
        const page = await dispatchGet(nextCtx, targetSlug);
        return jsonAjaxResponse(buildAjaxPayload(nextCtx, page, nextUrl));
      }
    }

    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not save change.";
    if (isAjax(request)) {
      return jsonAjaxResponse({
        ok: false,
        flash: renderFlashHtml(null, msg),
      });
    }
    return classicRedirect(request.url, ctx.pathname, { err: msg });
  }
}
