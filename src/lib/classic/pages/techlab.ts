import { fmtDay, todayYMD } from "@/lib/dates";
import { TECH_AREAS, TECH_STAGES, type TechLog, type TechProject, type TechStage } from "@/lib/willow/techlab";
import { safeUrl } from "@/lib/trading/types";
import { esc, escAttr, sanitizeRichHtml, simpleTextToRichHtml } from "../html";
import { deleteClassicMedia, resolveClassicMediaUrls, uploadClassicImage } from "../media";
import { classicRedirect } from "../shell";
import { fFile, fRaw, fStr, isYmd, type ClassicContext, type ClassicPageResult } from "../types";

export async function renderTechLab(ctx: ClassicContext): Promise<ClassicPageResult> {
  const { sb, searchParams } = ctx;
  const today = todayYMD();
  const openId = searchParams.get("p") ?? "";
  const stageFilter = searchParams.get("stage") ?? "";

  const [pr, lr, kr] = await Promise.all([
    sb.from("projects").select("id,title,area,status,repo,notes,problems").order("created_at", { ascending: true }),
    sb.from("project_logs").select("id,project_id,day,text,html").order("created_at", { ascending: false }),
    sb.from("project_log_photos").select("log_id,media_id").order("position", { ascending: true }),
  ]);

  const photosByLog = new Map<string, string[]>();
  for (const k of (kr.data ?? []) as { log_id: string; media_id: string }[]) {
    photosByLog.set(k.log_id, [...(photosByLog.get(k.log_id) ?? []), k.media_id]);
  }
  const logsByProj = new Map<string, TechLog[]>();
  for (const l of (lr.data ?? []) as { id: string; project_id: string; day: string; text: string; html: string }[]) {
    logsByProj.set(l.project_id, [
      ...(logsByProj.get(l.project_id) ?? []),
      { id: l.id, day: l.day, text: l.text, html: l.html, photos: photosByLog.get(l.id) ?? [] },
    ]);
  }
  const projects: TechProject[] = ((pr.data ?? []) as Omit<TechProject, "logs">[]).map((p) => ({
    ...p,
    status: p.status as TechStage,
    logs: logsByProj.get(p.id) ?? [],
  }));

  const selected = openId ? projects.find((p) => p.id === openId) ?? null : null;
  const shown = stageFilter ? projects.filter((p) => p.status === stageFilter) : projects;

  const mediaIds: string[] = [];
  if (selected) {
    for (const l of selected.logs) mediaIds.push(...l.photos);
  }
  for (const p of shown) {
    if (p.logs[0]?.photos[0]) mediaIds.push(p.logs[0].photos[0]);
  }
  const urls = await resolveClassicMediaUrls(sb, mediaIds);

  let detailHtml = "";
  if (selected) {
    const repoHref = safeUrl(selected.repo);
    detailHtml = `
      <section class="card soft">
        <div class="card-head">
          <div>
            <span class="eyebrow">${esc(selected.area)}</span>
            <h2>${esc(selected.title)}</h2>
          </div>
          <a href="/techlab" class="btn btn-xs">Close</a>
        </div>
        <div class="row mb8">
          <form method="post" action="/classic/techlab">
            <input type="hidden" name="act" value="proj_stage">
            <input type="hidden" name="id" value="${escAttr(selected.id)}">
            <select name="status" class="inp" style="width:140px;padding:5px 8px;font-size:14px" onchange="this.form.submit()">
              ${TECH_STAGES.map((st) => `<option value="${escAttr(st)}"${selected.status === st ? " selected" : ""}>${esc(st)}</option>`).join("")}
            </select>
          </form>
          ${repoHref ? `<a href="${escAttr(repoHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-xs">Repo &nearr;</a>` : ""}
          <form method="post" action="/classic/techlab" data-confirm="Delete this project and all its logs?">
            <input type="hidden" name="act" value="proj_del">
            <input type="hidden" name="id" value="${escAttr(selected.id)}">
            <button type="submit" class="btn btn-xs btn-danger">Delete</button>
          </form>
        </div>
        ${selected.notes ? `<p class="small mb8"><strong>Notes:</strong> ${esc(selected.notes)}</p>` : ""}
        ${selected.problems ? `<p class="small mb8 warn"><strong>Blockers:</strong> ${esc(selected.problems)}</p>` : ""}

        <details class="mb8">
          <summary>+ Add progress log / screenshot</summary>
          <form method="post" action="/classic/techlab" enctype="multipart/form-data" class="mt8">
            <input type="hidden" name="act" value="log_add">
            <input type="hidden" name="project_id" value="${escAttr(selected.id)}">
            <div class="field"><label class="lbl">Date</label><input name="day" type="date" value="${today}" class="inp"></div>
            <div class="field"><label class="lbl">Progress log</label><textarea name="text" required class="inp" placeholder="What did you build or fix?"></textarea></div>
            <div class="field"><label class="lbl">Screenshot (optional)</label><input type="file" name="photo" accept="image/*" class="inp"></div>
            <button type="submit" class="btn btn-primary btn-sm">Add Log</button>
          </form>
        </details>

        <h3 class="mt8 mb8">Logs (${selected.logs.length})</h3>
        ${
          selected.logs.length
            ? selected.logs
                .map(
                  (l) => `<div class="scrap">
                    <div class="between mb8">
                      <span class="tag tag-rose">${esc(fmtDay(l.day))}</span>
                      <form method="post" action="/classic/techlab" data-confirm="Delete this log?">
                        <input type="hidden" name="act" value="log_del">
                        <input type="hidden" name="id" value="${escAttr(l.id)}">
                        <input type="hidden" name="project_id" value="${escAttr(selected.id)}">
                        <button type="submit" class="btn btn-ghost btn-xs">&times;</button>
                      </form>
                    </div>
                    ${l.photos.length ? `<div class="photo-grid mb8">${l.photos.map((pid) => (urls[pid] ? `<a href="${escAttr(urls[pid])}" target="_blank"><img src="${escAttr(urls[pid])}" alt="Screenshot" style="border-radius:8px;max-height:150px;width:100%;object-fit:cover"></a>` : "")).join("")}</div>` : ""}
                    <div class="rt-body">${l.html ? sanitizeRichHtml(l.html) : `<p>${esc(l.text).replace(/\n/g, "<br>")}</p>`}</div>
                  </div>`,
                )
                .join("")
            : `<p class="muted small">No logs yet.</p>`
        }
      </section>
    `;
  }

  const body = `
    ${detailHtml}

    <section class="card">
      <div class="card-head">
        <h1>Tech Lab</h1>
        <span class="tag">${projects.length} projects</span>
      </div>
      <div class="tabs">
        <a href="/techlab" class="tab${!stageFilter ? " active" : ""}">All</a>
        ${TECH_STAGES.map((st) => `<a href="/techlab?stage=${encodeURIComponent(st)}" class="tab${stageFilter === st ? " active" : ""}">${esc(st)}</a>`).join("")}
      </div>
      <details>
        <summary>+ New project</summary>
        <form method="post" action="/classic/techlab" class="mt8">
          <input type="hidden" name="act" value="proj_add">
          <div class="field"><label class="lbl">Title</label><input name="title" required class="inp"></div>
          <div class="g2">
            <div class="field"><label class="lbl">Area</label><select name="area" class="inp">${TECH_AREAS.map((a) => `<option value="${escAttr(a)}">${esc(a)}</option>`).join("")}</select></div>
            <div class="field"><label class="lbl">Stage</label><select name="status" class="inp">${TECH_STAGES.map((s) => `<option value="${escAttr(s)}">${esc(s)}</option>`).join("")}</select></div>
          </div>
          <div class="field"><label class="lbl">Repo URL</label><input name="repo" type="url" class="inp"></div>
          <div class="field"><label class="lbl">Notes</label><textarea name="notes" class="inp"></textarea></div>
          <button type="submit" class="btn btn-primary btn-sm">Create Project</button>
        </form>
      </details>
    </section>

    <section class="card">
      ${
        shown.length
          ? shown
              .map((p) => {
                const thumbId = p.logs[0]?.photos[0];
                const thumb = thumbId ? urls[thumbId] : null;
                return `<div class="scrap">
                  ${thumb ? `<a href="/techlab?p=${encodeURIComponent(p.id)}"><img src="${escAttr(thumb)}" alt="${escAttr(p.title)}" class="scrap-thumb"></a>` : ""}
                  <div class="between mb8">
                    <div>
                      <a href="/techlab?p=${encodeURIComponent(p.id)}"><strong>${esc(p.title)}</strong></a>
                      <div class="xs muted mt4">${esc(p.area)} · ${p.logs.length} log${p.logs.length === 1 ? "" : "s"}</div>
                    </div>
                    <span class="tag tag-rose">${esc(p.status)}</span>
                  </div>
                  <div class="between">
                    <span class="xs muted">${p.notes ? esc(p.notes.slice(0, 70)) : ""}</span>
                    <a href="/techlab?p=${encodeURIComponent(p.id)}" class="small rose"><strong>Open &rarr;</strong></a>
                  </div>
                </div>`;
              })
              .join("")
          : `<p class="muted small">No projects in this stage.</p>`
      }
    </section>
  `;

  return { title: "Tech Lab", body };
}

export async function postTechLab(ctx: ClassicContext, fd: FormData): Promise<Response> {
  const { sb, userId, request } = ctx;
  const act = fStr(fd, "act");
  const go = (dest = "/techlab", ok?: string, err?: string) => classicRedirect(request.url, dest, { ok, err });

  try {
    if (act === "proj_add") {
      const title = fStr(fd, "title");
      if (title) {
        const id = crypto.randomUUID();
        await sb.from("projects").insert({
          id,
          title,
          area: fStr(fd, "area") || "Website",
          status: fStr(fd, "status") || "Idea",
          repo: fStr(fd, "repo"),
          notes: fRaw(fd, "notes").trim(),
          problems: "",
        });
        return go(`/techlab?p=${encodeURIComponent(id)}`, "Project created");
      }
      return go();
    }
    if (act === "proj_stage") {
      const id = fStr(fd, "id");
      await sb.from("projects").update({ status: fStr(fd, "status") }).eq("id", id);
      return go(`/techlab?p=${encodeURIComponent(id)}`);
    }
    if (act === "proj_del") {
      await sb.from("projects").delete().eq("id", fStr(fd, "id"));
      return go("/techlab", "Project deleted");
    }
    if (act === "log_add") {
      const pid = fStr(fd, "project_id");
      const day = isYmd(fStr(fd, "day")) ? fStr(fd, "day") : todayYMD();
      const text = fRaw(fd, "text").trim();
      if (pid && text) {
        const logId = crypto.randomUUID();
        await sb.from("project_logs").insert({ id: logId, project_id: pid, day, text, html: simpleTextToRichHtml(text) });
        const photo = fFile(fd, "photo");
        if (photo) {
          const mid = await uploadClassicImage(sb, userId, photo);
          await sb.from("project_log_photos").insert({ log_id: logId, media_id: mid, position: 0 });
        }
      }
      return go(`/techlab?p=${encodeURIComponent(pid)}`, "Log added");
    }
    if (act === "log_del") {
      const id = fStr(fd, "id");
      const pid = fStr(fd, "project_id");
      const { data: links } = await sb.from("project_log_photos").select("media_id").eq("log_id", id);
      await sb.from("project_logs").delete().eq("id", id);
      for (const l of (links ?? []) as { media_id: string }[]) await deleteClassicMedia(sb, l.media_id);
      return go(`/techlab?p=${encodeURIComponent(pid)}`);
    }
  } catch (e) {
    return go("/techlab", undefined, e instanceof Error ? e.message : "Could not save.");
  }
  return go();
}
