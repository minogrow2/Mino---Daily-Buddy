import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { CLASSIC_COOKIE, isBypassClassicPath, wantsClassicMode } from "@/lib/classic/detect";

/**
 * Keeps the Supabase session fresh and sends signed-out visitors to /login.
 * Every route except /login and /auth/* needs a signed-in user.
 * Legacy iOS devices (iOS <= 15, e.g. iPhone 5s on iOS 12) or explicit ?classic=1
 * visitors are transparently rewritten to /classic/* with zero changes for modern devices.
 */
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;

  // Manual preview toggle: ?classic=1 enables Classic mode; ?classic=0 returns to modern mode.
  const classicParam = request.nextUrl.searchParams.get("classic");
  if (classicParam === "1" || classicParam === "0") {
    const cleanUrl = request.nextUrl.clone();
    cleanUrl.searchParams.delete("classic");
    const toggleRes = NextResponse.redirect(cleanUrl, { status: 303 });
    toggleRes.cookies.set(CLASSIC_COOKIE, classicParam, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
    return toggleRes;
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // getUser() re-validates the token with Supabase; never trust getSession() on the server.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isPublic =
    path === "/login" ||
    path.startsWith("/auth/") ||
    path.startsWith("/classic/assets/") ||
    path === "/classic/img" ||
    path === "/classic/login";

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    const redir = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redir.cookies.set(c));
    return redir;
  }
  if (user && (path === "/login" || path === "/classic/login")) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    const redir = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redir.cookies.set(c));
    return redir;
  }

  // Only legacy iOS / Safari (< 15.4) or explicit classic cookie users rewrite to /classic/*.
  if (!isBypassClassicPath(path) && wantsClassicMode(request)) {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = path === "/" ? "/classic" : `/classic${path}`;
    const rewritten = NextResponse.rewrite(rewriteUrl, { request });
    // Preserve refreshed Supabase auth cookies on the rewritten response.
    response.cookies.getAll().forEach((c) => rewritten.cookies.set(c));
    return rewritten;
  }

  return response;
}

// Link preloads are skipped: every page is an empty shell that loads its data in the browser, where the database
// only returns the signed-in person's rows. Opening a page still runs the check. The chat route checks for itself.
export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|classic/assets|classic/img|favicon.ico|img/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
      missing: [{ type: "header", key: "next-router-prefetch" }],
    },
  ],
};
