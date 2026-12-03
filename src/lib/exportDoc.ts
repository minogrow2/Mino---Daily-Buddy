import { generateHTML } from "@tiptap/core";
import type { JSONContent } from "@tiptap/react";
import { buildExtensions } from "@/components/editor/extensions";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Page images are private signed links that expire, so they are copied into the file itself. */
async function inlineImages(html: string): Promise<string> {
  const urls = [...new Set([...html.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&")))].filter((u) => !u.startsWith("data:"));
  let out = html;
  await Promise.all(
    urls.map(async (u) => {
      try {
        const blob = await (await fetch(u)).blob();
        const data = await new Promise<string>((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result));
          r.onerror = () => rej(r.error);
          r.readAsDataURL(blob);
        });
        out = out.split(esc(u).replace(/"/g, "&quot;")).join(data).split(u).join(data);
      } catch {
        // An image that cannot be fetched stays as a link.
      }
    }),
  );
  return out;
}

async function build(title: string, pages: JSONContent[]): Promise<string> {
  const exts = buildExtensions("full", "");
  const body = pages
    .map((p, i) => `<section${i ? ' style="page-break-before:always"' : ""}>${generateHTML(p, exts)}</section>`)
    .join("\n");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
@page{size:auto;margin:0.5in}
@page WordSection1{margin:0.5in 0.5in 0.5in 0.5in;mso-header-margin:0.5in;mso-footer-margin:0.5in}
div.WordSection1{page:WordSection1}
body{margin:0;font-family:Georgia,'Times New Roman',serif;color:#222;line-height:1.5;font-size:12pt}
h1.doc-title{font-size:24pt;margin:0 0 16pt}
img{max-width:100%;height:auto}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:4pt;vertical-align:top}
ul[data-type="taskList"]{list-style:none;padding-left:0}ul[data-type="taskList"] li{display:flex;gap:6pt}
pre,code{font-family:'Courier New',monospace}blockquote{border-left:3px solid #bbb;margin-left:0;padding-left:10pt;color:#555}
mark{background:#fbefb8}
</style></head><body><div class="WordSection1"><h1 class="doc-title">${esc(title)}</h1>${body}</div></body></html>`;
  return inlineImages(html);
}

const safeName = (t: string) => (t.trim().replace(/[\\/:*?"<>|]+/g, "-").slice(0, 80) || "document");

/** A Word-compatible file (opens in Word, Google Docs and LibreOffice). */
export async function downloadWord(title: string, pages: JSONContent[]) {
  const html = await build(title, pages);
  const blob = new Blob(["\ufeff", html], { type: "application/msword" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${safeName(title)}.doc`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/** Opens the browser's print dialog on a clean copy, where "Save as PDF" makes the file. */
export async function downloadPdf(title: string, pages: JSONContent[]) {
  const html = await build(title, pages);
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const win = frame.contentWindow!;
  win.document.open();
  win.document.write(html);
  win.document.close();
  const prev = document.title;
  const done = () => {
    document.title = prev;
    frame.remove();
  };
  win.addEventListener("afterprint", done);
  // Wait for images, then print; the file name suggested by the dialog comes from the title.
  await Promise.all([...win.document.images].map((im) => (im.complete ? null : new Promise((r) => { im.onload = im.onerror = () => r(null); }))));
  document.title = safeName(title);
  win.focus();
  win.print();
  setTimeout(done, 60000);
}
