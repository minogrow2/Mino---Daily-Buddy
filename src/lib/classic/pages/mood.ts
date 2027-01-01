import { fmtDay, todayYMD } from "@/lib/dates";
import { CATS, ME_TIME, MOODS, MOOD_NOTES, moodOf } from "@/lib/willow/constants";
import type { DayMood, MoodPhoto } from "@/lib/willow/types";
import { esc, escAttr, sanitizeRichHtml, simpleTextToRichHtml, stripHtml } from "../html";
import { deleteClassicMedia, resolveClassicMediaUrls, uploadClassicImage } from "../media";
import { classicRedirect, moodIconSvg } from "../shell";
import { fBool, fFile, fRaw, fStr, isYmd, type ClassicContext, type ClassicPageResult } from "../types";

export async function renderMood(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { sb, searchParams } = ctx;
  const today = todayYMD();
  const openDayParam = searchParams.get("day") ?? "";
  const openDay = isYmd(openDayParam) ? openDayParam : null;
  const showAll = searchParams.get("all") === "1";

  const [moodsRes, photosRes, pinsRes, meRes] = await Promise.all([
    sb.from("day_moods").select("day,mood,note,html").order("day", { ascending: false }).limit(200),
    sb.from("mood_photos").select("day,media_id,position").order("day", { ascending: false }).order("position").limit(300),
    sb.from("day_pins").select("day"),
    sb.from("activities").select("me_key").eq("day", today).neq("me_key", ""),
  ]);

  const moods = (moodsRes.data ?? []) as DayMood[];
  const photos = (photosRes.data ?? []) as MoodPhoto[];
  const pinSet = new Set(((pinsRes.data ?? []) as { day: string }[]).map((p) => p.day));
  const meToday = new Set(((meRes.data ?? []) as { me_key: string }[]).map((r) => r.me_key));

  const moodByDay = new Map<string, DayMood>();
  for (const m of moods) moodByDay.set(m.day, m);
  const photosByDay = new Map<string, MoodPhoto[]>();
  for (const p of photos) {
    const arr = photosByDay.get(p.day) ?? [];
    arr.push(p);
    photosByDay.set(p.day, arr);
  }

  const allDays = Array.from(new Set([...moodByDay.keys(), ...photosByDay.keys()]))
    .filter((d) => {
      const m = moodByDay.get(d);
      const pCount = (photosByDay.get(d) ?? []).length;
      return !!(m?.mood || stripHtml(m?.html || m?.note) || pCount > 0);
    })
    .sort((a, b) => (a < b ? 1 : -1));

  const pinnedDays = allDays.filter((d) => pinSet.has(d));
  const otherDays = allDays.filter((d) => !pinSet.has(d));
  const shownOther = showAll ? otherDays : otherDays.slice(0, 18);
  const visibleDays = [...pinnedDays, ...shownOther, ...(openDay ? [openDay] : []), today];

  const neededMedia: string[] = [];
  for (const d of visibleDays) {
    for (const p of photosByDay.get(d) ?? []) neededMedia.push(p.media_id);
  }
  const urls = await resolveClassicMediaUrls(sb, neededMedia);

  const todayMood = moodByDay.get(today) ?? null;
  const todayPhotos = photosByDay.get(today) ?? [];
  const careNote = todayMood?.mood ? MOOD_NOTES[todayMood.mood] : null;

  const renderScrapCard = (day: string) => {
    const m = moodByDay.get(day);
    const mo = moodOf(m?.mood);
    const ps = photosByDay.get(day) ?? [];
    const firstUrl = ps[0] ? urls[ps[0].media_id] : null;
    const text = stripHtml(m?.html || m?.note).slice(0, 140);
    const pinned = pinSet.has(day);
    return `<div class="scrap${pinned ? " pinned" : ""}">
      <div class="between mb8">
        <div>
          <a href="/mood?day=${day}"><strong>${esc(fmtDay(day, { month: "short", day: "numeric", year: "numeric" }))}</strong></a>
          ${mo ? ` <span class="tag tag-rose">${esc(mo.label)}</span>` : ""}
        </div>
        <form method="post" action="/classic/mood">
          <input type="hidden" name="act" value="pin">
          <input type="hidden" name="day" value="${day}">
          <input type="hidden" name="on" value="${pinned ? "0" : "1"}">
          <button type="submit" class="btn btn-xs${pinned ? " btn-primary" : ""}">${pinned ? "Pinned" : "Pin"}</button>
        </form>
      </div>
      ${firstUrl ? `<a href="/mood?day=${day}"><img src="${escAttr(firstUrl)}" alt="Mood photo" class="scrap-thumb"></a>` : ""}
      ${text ? `<p class="small">${esc(text)}${text.length >= 140 ? "…" : ""}</p>` : ""}
      <div class="mt8 between">
        <span class="xs muted">${ps.length ? `${ps.length} photo${ps.length === 1 ? "" : "s"}` : ""}</span>
        <a href="/mood?day=${day}" class="small rose"><strong>Open &rarr;</strong></a>
      </div>
    </div>`;
  };

  let detailHtml = "";
  if (openDay) {
    const dm = moodByDay.get(openDay);
    const dmo = moodOf(dm?.mood);
    const dps = photosByDay.get(openDay) ?? [];
    detailHtml = `
      <section class="card soft">
        <div class="card-head">
          <div>
            <span class="eyebrow">Mood Page</span>
            <h2>${esc(fmtDay(openDay, { weekday: "short", month: "long", day: "numeric", year: "numeric" }))}</h2>
          </div>
          <a href="/mood" class="btn btn-xs">Close</a>
        </div>
        ${dmo ? `<p class="mb8"><span class="tag tag-rose">${esc(dmo.label)}</span></p>` : ""}
        ${dm?.html || dm?.note ? `<div class="rt-body mb8">${sanitizeRichHtml(dm.html || `<p>${esc(dm.note)}</p>`)}</div>` : ""}
        ${
          dps.length
            ? `<div class="photo-grid mb8">${dps
                .map((p) => {
                  const u = urls[p.media_id];
                  if (!u) return "";
                  return `<div class="photo-card">
                    <a href="${escAttr(u)}" target="_blank"><img src="${escAttr(u)}" alt="Photo"></a>
                    <form method="post" action="/classic/mood" class="mt4">
                      <input type="hidden" name="act" value="photo_del">
                      <input type="hidden" name="day" value="${openDay}">
                      <input type="hidden" name="media_id" value="${escAttr(p.media_id)}">
                      <button type="submit" class="btn btn-xs btn-danger">Delete</button>
                    </form>
                  </div>`;
                })
                .join("")}</div>`
            : ""
        }
        <form method="post" action="/classic/mood" enctype="multipart/form-data">
          <input type="hidden" name="act" value="note_save">
          <input type="hidden" name="day" value="${openDay}">
          <div class="field">
            <label class="lbl">Mood</label>
            <select name="mood" class="inp">
              <option value="">—</option>
              ${MOODS.map((m) => `<option value="${m.key}"${dm?.mood === m.key ? " selected" : ""}>${esc(m.label)}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label class="lbl">Note</label>
            <textarea name="note" class="inp">${esc(stripHtml(dm?.html || dm?.note || ""))}</textarea>
          </div>
          <div class="field">
            <label class="lbl">Add photo</label>
            <input type="file" name="photo" accept="image/*" class="inp">
          </div>
          <button type="submit" class="btn btn-primary btn-sm">Update day</button>
        </form>
      </section>
    `;
  }

  const body = `
    ${detailHtml}

    <section class="card">
      <div class="card-head">
        <h1>Mood</h1>
        <span class="tag">${esc(fmtDay(today, { month: "short", day: "numeric" }))}</span>
      </div>
      <div class="mood-grid">
        ${MOODS.map((m) => {
          const on = todayMood?.mood === m.key;
          const longCls = m.label.length >= 11 ? " mood-long" : "";
          return `<form method="post" action="/classic/mood">
            <input type="hidden" name="act" value="mood_set">
            <input type="hidden" name="day" value="${today}">
            <input type="hidden" name="mood" value="${m.key}">
            <button type="submit" class="mood-btn${on ? " on" : ""}${longCls}">${moodIconSvg(m.icon, 19)}<span>${esc(m.label)}</span></button>
          </form>`;
        }).join("")}
      </div>
      ${careNote ? `<p class="small rose mt8">${esc(careNote)}</p>` : ""}

      <form method="post" action="/classic/mood" enctype="multipart/form-data" class="mt12">
        <input type="hidden" name="act" value="note_save">
        <input type="hidden" name="day" value="${today}">
        <input type="hidden" name="mood" value="${escAttr(todayMood?.mood ?? "")}">
        <label class="lbl">Today's note</label>
        <textarea name="note" class="inp" placeholder="Write about your day…">${esc(stripHtml(todayMood?.html || todayMood?.note || ""))}</textarea>
        <div class="field mt8">
          <label class="lbl">Add photo</label>
          <input type="file" name="photo" accept="image/*" class="inp">
        </div>
        <button type="submit" class="btn btn-primary btn-sm">Save</button>
      </form>

      ${
        todayPhotos.length
          ? `<div class="photo-grid mt12">${todayPhotos
              .map((p) => {
                const u = urls[p.media_id];
                if (!u) return "";
                return `<div class="photo-card"><a href="${escAttr(u)}" target="_blank"><img src="${escAttr(u)}" alt="Today photo"></a></div>`;
              })
              .join("")}</div>`
          : ""
      }

      <h3 class="mt12 mb8">Me Time Today</h3>
      <div class="me-grid">
        ${ME_TIME.map((m) => {
          const on = meToday.has(m.key);
          return `<form method="post" action="/classic/mood">
            <input type="hidden" name="act" value="me_toggle">
            <input type="hidden" name="day" value="${today}">
            <input type="hidden" name="key" value="${m.key}">
            <input type="hidden" name="on" value="${on ? "0" : "1"}">
            <button type="submit" class="me-chip${on ? " on" : ""}"><span>${esc(m.label)}</span><span>${on ? "&#10003;" : "+"}</span></button>
          </form>`;
        }).join("")}
      </div>
    </section>

    ${
      pinnedDays.length
        ? `<section class="card">
            <span class="eyebrow">Pinned</span>
            ${pinnedDays.map(renderScrapCard).join("")}
          </section>`
        : ""
    }

    <section class="card">
      <div class="card-head">
        <h2>Scrapbook</h2>
        <span class="tag">${allDays.length} days</span>
      </div>
      ${shownOther.length ? shownOther.map(renderScrapCard).join("") : `<p class="muted small">No mood pages yet.</p>`}
      ${
        !showAll && otherDays.length > shownOther.length
          ? `<a href="/mood?all=1" class="btn btn-block mt8">Show ${otherDays.length - shownOther.length} older pages</a>`
          : ""
      }
    </section>
  `;

  return { title: "Mood", body };
}

export async function postMood(ctx: ClassicContext, fd: FormData): Promise<Response> {
  const { sb, userId, request } = ctx;
  const act = fStr(fd, "act");
  const day = isYmd(fStr(fd, "day")) ? fStr(fd, "day") : todayYMD();
  const go = (dest = "/mood", ok?: string, err?: string) => classicRedirect(request.url, dest, { ok, err });

  try {
    if (act === "mood_set") {
      await sb.from("day_moods").upsert({ day, mood: fStr(fd, "mood") }, { onConflict: "user_id,day" });
      return go();
    }
    if (act === "note_save") {
      const raw = fRaw(fd, "note");
      const mood = fStr(fd, "mood") || null;
      const patch: Record<string, unknown> = { day, html: simpleTextToRichHtml(raw), note: raw.trim() };
      if (mood !== null) patch.mood = mood;
      await sb.from("day_moods").upsert(patch, { onConflict: "user_id,day" });
      const photo = fFile(fd, "photo");
      if (photo) {
        const mediaId = await uploadClassicImage(sb, userId, photo);
        const { data: ex } = await sb.from("mood_photos").select("position").eq("day", day).order("position", { ascending: false }).limit(1);
        await sb.from("mood_photos").insert({ day, media_id: mediaId, position: Number(ex?.[0]?.position ?? -1) + 1 });
      }
      return go(day === todayYMD() ? "/mood" : `/mood?day=${day}`, "Saved");
    }
    if (act === "photo_del") {
      const mediaId = fStr(fd, "media_id");
      await sb.from("mood_photos").delete().eq("day", day).eq("media_id", mediaId);
      await deleteClassicMedia(sb, mediaId);
      return go(`/mood?day=${day}`);
    }
    if (act === "pin") {
      if (fBool(fd, "on")) {
        await sb.from("day_pins").upsert({ day }, { onConflict: "user_id,day", ignoreDuplicates: true });
      } else {
        await sb.from("day_pins").delete().eq("day", day);
      }
      return go();
    }
    if (act === "me_toggle") {
      const key = fStr(fd, "key");
      if (fBool(fd, "on")) {
        const item = ME_TIME.find((m) => m.key === key);
        if (item) {
          await sb.from("activities").insert({
            id: crypto.randomUUID(),
            day,
            category: item.category,
            title: item.label,
            minutes: 0,
            offline: !!CATS[item.category]?.offline,
            me_key: key,
          });
        }
      } else {
        await sb.from("activities").delete().eq("day", day).eq("me_key", key);
      }
      return go();
    }
  } catch (e) {
    return go("/mood", undefined, e instanceof Error ? e.message : "Could not save.");
  }
  return go();
}
