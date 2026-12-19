import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_SETTINGS } from "@/lib/willow/settings";
import { esc } from "../html";
import { classicRedirect, htmlResponse, renderClassicPage } from "../shell";
import { fStr } from "../types";

export function renderClassicLogin(error?: string | null): Response {
  const body = `
    <div class="login-wrap">
      <div class="card login-card">
        <span class="eyebrow">Willow · Classic Mode</span>
        <h1>Willow</h1>
        <p class="muted small mt4 mb12">Sign in to your journal.</p>
        ${error ? `<div class="flash flash-err">${esc(error)}</div>` : ""}
        <form method="post" action="/classic/login">
          <div class="field">
            <label class="lbl" for="l-email">Email</label>
            <input id="l-email" name="email" type="email" required autocomplete="email" class="inp">
          </div>
          <div class="field">
            <label class="lbl" for="l-pass">Password</label>
            <input id="l-pass" name="password" type="password" required autocomplete="current-password" class="inp">
          </div>
          <button type="submit" class="btn btn-primary btn-block mt8">Sign in</button>
        </form>
      </div>
    </div>
  `;
  return htmlResponse(
    renderClassicPage({
      title: "Sign in",
      pathname: "/login",
      settings: DEFAULT_SETTINGS,
      body,
      hideNav: true,
    }),
  );
}

export async function postClassicLogin(request: NextRequest): Promise<Response> {
  const fd = await request.formData();
  const email = fStr(fd, "email");
  const password = fStr(fd, "password");
  if (!email || !password) {
    return classicRedirect(request.url, "/login", { err: "Please enter your email and password." });
  }
  const sb = await createClient();
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    return classicRedirect(request.url, "/login", { err: error.message });
  }
  return classicRedirect(request.url, "/");
}
