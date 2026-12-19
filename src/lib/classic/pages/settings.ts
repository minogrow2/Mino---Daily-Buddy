import { COLOUR_GROUPS, SCENES, sceneKeyFor } from "@/components/theme/look";
import type { ColourGroup, Colours, ThemeMode } from "@/lib/willow/settings";
import { esc, escAttr } from "../html";
import { classicStaticImg } from "../media";
import { mergeServerExtra } from "../settings";
import { classicRedirect } from "../shell";
import { fBool, fNum, fStr, type ClassicContext, type ClassicPageResult } from "../types";

export async function renderSettings(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { settings } = ctx;
  const homeScene = sceneKeyFor(settings.scenes, "home");
  const defScene = sceneKeyFor(settings.scenes, "default");

  const colourRows = (["big", "small", "main"] as ColourGroup[])
    .map((group) => {
      const cfg = COLOUR_GROUPS[group];
      const cur = settings.colours[group] ?? "";
      return `<div class="field" style="padding-top:10px;border-top:1px dashed var(--line)">
        <label class="lbl">${esc(cfg.label)}</label>
        <div class="row mt4">
          <form method="post" action="/classic/settings">
            <input type="hidden" name="act" value="colour">
            <input type="hidden" name="group" value="${group}">
            <input type="hidden" name="hex" value="">
            <button type="submit" class="btn btn-xs${!cur ? " btn-primary" : ""}">Default</button>
          </form>
          ${cfg.presets
            .map(
              ([hex, name]) => `<form method="post" action="/classic/settings">
                <input type="hidden" name="act" value="colour">
                <input type="hidden" name="group" value="${group}">
                <input type="hidden" name="hex" value="${hex}">
                <button type="submit" class="swatch${cur === hex.toLowerCase() ? " on" : ""}" style="background:${hex}" title="${escAttr(name)}" aria-label="${escAttr(name)}"></button>
              </form>`,
            )
            .join("")}
        </div>
      </div>`;
    })
    .join("");

  const renderScenePicker = (slot: "home" | "default", current: string) => `
    <div class="scene-grid mt8">
      <form method="post" action="/classic/settings">
        <input type="hidden" name="act" value="scene">
        <input type="hidden" name="slot" value="${slot}">
        <input type="hidden" name="value" value="none">
        <button type="submit" class="scene-tile${current === "none" ? " on" : ""}">
          <div style="height:64px;border-radius:8px;background:var(--bg);border:1px dashed var(--line);margin-bottom:4px"></div>
          <span class="xs">Plain cream</span>
        </button>
      </form>
      ${SCENES.map(
        (s) => `<form method="post" action="/classic/settings">
          <input type="hidden" name="act" value="scene">
          <input type="hidden" name="slot" value="${slot}">
          <input type="hidden" name="value" value="${s.key}">
          <button type="submit" class="scene-tile${current === s.key ? " on" : ""}">
            <img src="${classicStaticImg(s.thumb, 384)}" alt="${escAttr(s.label)}">
            <span class="xs">${esc(s.label)}</span>
          </button>
        </form>`,
      ).join("")}
    </div>
  `;

  const body = `
    <section class="card">
      <h1>Settings</h1>
      <form method="post" action="/classic/settings" class="mt12">
        <input type="hidden" name="act" value="profile">
        <div class="field">
          <label class="lbl">Your name</label>
          <input name="name" value="${escAttr(settings.name)}" placeholder="Your name…" class="inp">
        </div>
        <div class="field">
          <label class="lbl">Weekly savings target (₱)</label>
          <input name="savingsTarget" type="number" min="0" step="50" value="${settings.savingsTarget}" class="inp">
        </div>
        <div class="field">
          <label class="row">
            <input type="checkbox" name="chatJournal" value="1"${settings.chatJournal ? " checked" : ""}>
            <span class="small">Share recent journal entries with Willow Chat</span>
          </label>
        </div>
        <button type="submit" class="btn btn-primary btn-sm">Save Profile</button>
      </form>
    </section>

    <section class="card">
      <h2 class="mb8">Theme</h2>
      <div class="g3">
        ${(["system", "light", "dark"] as ThemeMode[])
          .map(
            (m) => `<form method="post" action="/classic/settings">
              <input type="hidden" name="act" value="theme">
              <input type="hidden" name="theme" value="${m}">
              <button type="submit" class="btn btn-block btn-sm${settings.theme === m ? " btn-primary" : ""}">${m[0].toUpperCase() + m.slice(1)}</button>
            </form>`,
          )
          .join("")}
      </div>
      <div class="mt12">${colourRows}</div>
    </section>

    <section class="card">
      <details>
        <summary>Home Background (${esc(homeScene)})</summary>
        ${renderScenePicker("home", homeScene)}
      </details>
      <details class="mt12">
        <summary>Default Page Background (${esc(defScene)})</summary>
        ${renderScenePicker("default", defScene)}
      </details>
    </section>

    <section class="card">
      <div class="between">
        <div>
          <strong>Willow Classic (iOS 12 Mode)</strong>
          <div class="xs muted mt4">Lightweight mode for iPhone 5s / Safari 12</div>
        </div>
        <a href="/?classic=0" class="btn btn-xs">Switch to Modern</a>
      </div>
      <form action="/auth/signout" method="post" class="mt12">
        <button type="submit" class="btn btn-danger btn-block">Sign out</button>
      </form>
    </section>
  `;

  return { title: "Settings", body };
}

export async function postSettings(ctx: ClassicContext, fd: FormData): Promise<Response> {
  const { sb, request } = ctx;
  const act = fStr(fd, "act");
  const go = (ok?: string, err?: string) => classicRedirect(request.url, "/settings", { ok, err });

  try {
    if (act === "profile") {
      const name = fStr(fd, "name").slice(0, 60);
      const target = Math.max(0, Math.round(fNum(fd, "savingsTarget", 1000)));
      const chatJournal = fBool(fd, "chatJournal");
      await mergeServerExtra(sb, (extra) => {
        extra.name = name;
        extra.savingsTarget = target;
      });
      await sb.from("user_settings").upsert({ chat_journal: chatJournal }, { onConflict: "user_id" });
      return go("Settings saved");
    }
    if (act === "theme") {
      const t = fStr(fd, "theme");
      const theme: ThemeMode = t === "light" || t === "dark" ? t : "system";
      await sb.from("user_settings").upsert({ theme }, { onConflict: "user_id" });
      return go("Theme updated");
    }
    if (act === "colour") {
      const group = fStr(fd, "group") as ColourGroup;
      const hex = fStr(fd, "hex").toLowerCase();
      if (["big", "small", "main"].includes(group)) {
        await mergeServerExtra(sb, (extra) => {
          const cur: Colours = { ...((extra.colors as Colours | undefined) ?? {}) };
          if (/^#[0-9a-f]{6}$/.test(hex)) cur[group] = hex;
          else delete cur[group];
          if (Object.keys(cur).length) extra.colors = cur;
          else delete extra.colors;
        });
      }
      return go("Colour updated");
    }
    if (act === "scene") {
      const slot = fStr(fd, "slot");
      const val = fStr(fd, "value");
      if (slot === "home" || slot === "default") {
        const { data } = await sb.from("user_settings").select("scenes").maybeSingle();
        const scenes: Record<string, unknown> = { ...((data?.scenes as Record<string, unknown> | null) ?? {}) };
        if (!val) delete scenes[slot];
        else scenes[slot] = val;
        await sb.from("user_settings").upsert({ scenes }, { onConflict: "user_id" });
      }
      return go("Background updated");
    }
  } catch (e) {
    return go(undefined, e instanceof Error ? e.message : "Could not save.");
  }
  return go();
}
