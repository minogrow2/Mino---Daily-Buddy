// Pure HTML escaping, safe rich-text sanitization, TipTap JSON rendering, and inline SVG charts for Willow Classic (iOS 12).

export function esc(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function escAttr(value: unknown): string {
  return esc(value);
}

/** Validates an http(s) URL or local /classic/img URL. */
export function safeClassicUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (!s) return null;
  if (s.startsWith("/classic/img?") || s.startsWith("/img/")) return s;
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Converts plain text with newlines into safe paragraphs. */
export function textToHtml(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  return trimmed
    .split(/\n{2,}/)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/** Extracts plain text from stored HTML (server-safe, no DOM required). */
export function stripHtml(html: string | null | undefined): string {
  if (!html) return "";
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const ALLOWED_TAGS = new Set([
  "p", "br", "b", "strong", "i", "em", "u", "s", "del", "code", "pre",
  "h1", "h2", "h3", "h4", "ul", "ol", "li", "blockquote", "hr",
  "table", "thead", "tbody", "tr", "th", "td", "mark", "span", "div",
  "a", "img", "label", "input",
]);

/**
 * Lightweight allowlist HTML sanitizer for stored rich-text HTML.
 * Strips scripts/styles/event handlers/unsafe protocols while preserving Willow formatting.
 */
export function sanitizeRichHtml(raw: string | null | undefined): string {
  if (!raw) return "";
  // Remove script/style/iframe/object/svg blocks entirely
  let s = raw
    .replace(/<\s*(script|style|iframe|object|embed|form|textarea|select|button)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|style|iframe|object|embed|meta|link|base)[^>]*\/?>/gi, "");

  // Rewrite tags against allowlist
  s = s.replace(/<(\/?)\s*([a-zA-Z0-9]+)([^>]*)>/g, (_m, slash: string, tagRaw: string, attrsRaw: string) => {
    const tag = tagRaw.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return "";
    if (slash) return `</${tag}>`;

    if (tag === "br" || tag === "hr") return `<${tag}>`;

    if (tag === "a") {
      const hrefMatch = attrsRaw.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const href = safeClassicUrl(hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? "");
      return href ? `<a href="${escAttr(href)}" target="_blank" rel="noopener noreferrer">` : "<span>";
    }

    if (tag === "img") {
      const srcMatch = attrsRaw.match(/src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const altMatch = attrsRaw.match(/alt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const src = safeClassicUrl(srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3] ?? "");
      if (!src) return "";
      const alt = altMatch?.[1] ?? altMatch?.[2] ?? "";
      return `<img src="${escAttr(src)}" alt="${escAttr(alt)}" class="rt-img">`;
    }

    if (tag === "input") {
      const isCheckbox = /type\s*=\s*(?:"checkbox"|'checkbox'|checkbox)/i.test(attrsRaw);
      if (!isCheckbox) return "";
      const checked = /\bchecked\b/i.test(attrsRaw);
      return `<input type="checkbox"${checked ? " checked" : ""} disabled>`;
    }

    if (tag === "ul" && /data-type\s*=\s*["']taskList["']/i.test(attrsRaw)) {
      return `<ul class="task-list">`;
    }
    if (tag === "li" && /data-checked\s*=\s*["']true["']/i.test(attrsRaw)) {
      return `<li class="task-done">`;
    }
    if (tag === "mark") {
      const bg = attrsRaw.match(/background-color\s*:\s*(#[0-9a-f]{3,6}|rgba?\([0-9.,\s]+\))/i);
      return bg ? `<mark style="background:${escAttr(bg[1])}">` : "<mark>";
    }

    // Preserve safe text-align on block tags
    if (tag === "p" || tag === "h1" || tag === "h2" || tag === "h3" || tag === "div") {
      const align = attrsRaw.match(/text-align\s*:\s*(left|center|right|justify)/i);
      if (align) return `<${tag} style="text-align:${align[1].toLowerCase()}">`;
    }

    return `<${tag}>`;
  });

  return s;
}

/* ---------- TipTap JSON <-> HTML / Text ---------- */

export type TiptapMark = { type: string; attrs?: Record<string, unknown> };
export type TiptapNode = {
  type?: string;
  text?: string;
  marks?: TiptapMark[];
  attrs?: Record<string, unknown>;
  content?: TiptapNode[];
};

export function collectTiptapMediaIds(node: TiptapNode | null | undefined, out: string[] = []): string[] {
  if (!node) return out;
  if (node.type === "image" && typeof node.attrs?.mediaId === "string" && node.attrs.mediaId) {
    out.push(node.attrs.mediaId);
  }
  if (Array.isArray(node.content)) {
    for (const child of node.content) collectTiptapMediaIds(child, out);
  }
  return out;
}

function renderMarks(text: string, marks?: TiptapMark[]): string {
  let html = esc(text);
  if (!Array.isArray(marks)) return html;
  for (const m of marks) {
    if (m.type === "bold") html = `<strong>${html}</strong>`;
    else if (m.type === "italic") html = `<em>${html}</em>`;
    else if (m.type === "underline") html = `<u>${html}</u>`;
    else if (m.type === "strike") html = `<s>${html}</s>`;
    else if (m.type === "code") html = `<code>${html}</code>`;
    else if (m.type === "highlight") {
      const c = typeof m.attrs?.color === "string" && /^#[0-9a-f]{3,6}$/i.test(m.attrs.color) ? m.attrs.color : "#FBEFB8";
      html = `<mark style="background:${c}">${html}</mark>`;
    } else if (m.type === "textStyle") {
      const c = typeof m.attrs?.color === "string" && /^#[0-9a-f]{3,6}$/i.test(m.attrs.color) ? m.attrs.color : null;
      if (c) html = `<span style="color:${c}">${html}</span>`;
    } else if (m.type === "link") {
      const href = safeClassicUrl(m.attrs?.href);
      if (href) html = `<a href="${escAttr(href)}" target="_blank" rel="noopener noreferrer">${html}</a>`;
    }
  }
  return html;
}

/** Renders a TipTap JSON document into clean, Safari 12-safe HTML with hydrated media URLs. */
export function renderTiptapJson(
  node: TiptapNode | null | undefined,
  mediaUrls: Record<string, string> = {},
): string {
  if (!node) return "";
  if (node.type === "text") return renderMarks(node.text ?? "", node.marks);
  if (node.type === "hardBreak") return "<br>";
  if (node.type === "horizontalRule") return "<hr>";

  if (node.type === "image") {
    const mediaId = typeof node.attrs?.mediaId === "string" ? node.attrs.mediaId : "";
    const resolved = (mediaId && mediaUrls[mediaId]) || safeClassicUrl(node.attrs?.src) || "";
    if (!resolved) return "";
    const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "Image";
    return `<figure class="doc-fig"><a href="${escAttr(resolved)}" target="_blank"><img src="${escAttr(resolved)}" alt="${escAttr(alt)}" class="doc-img"></a></figure>`;
  }

  const inner = Array.isArray(node.content) ? node.content.map((c) => renderTiptapJson(c, mediaUrls)).join("") : "";
  const align =
    typeof node.attrs?.textAlign === "string" && ["left", "center", "right", "justify"].includes(node.attrs.textAlign)
      ? ` style="text-align:${node.attrs.textAlign}"`
      : "";

  switch (node.type) {
    case "doc":
      return inner;
    case "paragraph":
      return `<p${align}>${inner || "&nbsp;"}</p>`;
    case "heading": {
      const lvl = Math.min(4, Math.max(1, Number(node.attrs?.level) || 2));
      return `<h${lvl}${align}>${inner}</h${lvl}>`;
    }
    case "bulletList":
      return `<ul>${inner}</ul>`;
    case "orderedList":
      return `<ol>${inner}</ol>`;
    case "listItem":
      return `<li>${inner}</li>`;
    case "taskList":
      return `<ul class="task-list">${inner}</ul>`;
    case "taskItem": {
      const checked = Boolean(node.attrs?.checked);
      return `<li class="${checked ? "task-done" : "task-open"}"><span class="task-box">${checked ? "&#10003;" : ""}</span><div class="task-txt">${inner}</div></li>`;
    }
    case "blockquote":
      return `<blockquote>${inner}</blockquote>`;
    case "codeBlock":
      return `<pre><code>${inner}</code></pre>`;
    case "table":
      return `<div class="tbl-wrap"><table class="doc-tbl">${inner}</table></div>`;
    case "tableRow":
      return `<tr>${inner}</tr>`;
    case "tableHeader":
      return `<th>${inner}</th>`;
    case "tableCell":
      return `<td>${inner}</td>`;
    default:
      return inner;
  }
}

export function tiptapToPlainText(node: TiptapNode | null | undefined): string {
  if (!node) return "";
  if (node.type === "text") return node.text ?? "";
  if (node.type === "hardBreak") return "\n";
  if (!Array.isArray(node.content)) return "";
  const inner = node.content.map((c) => tiptapToPlainText(c)).join("");
  if (node.type === "heading") {
    const lvl = Number(node.attrs?.level) || 2;
    return `${"#".repeat(Math.min(3, Math.max(1, lvl)))} ${inner}\n\n`;
  }
  if (node.type === "taskItem") {
    return `${node.attrs?.checked ? "[x]" : "[ ]"} ${inner.trim()}\n`;
  }
  if (node.type === "listItem") {
    return `- ${inner.trim()}\n`;
  }
  if (node.type === "blockquote") {
    return `> ${inner.trim()}\n\n`;
  }
  if (node.type === "paragraph") return `${inner}\n\n`;
  return inner;
}

/** Converts simple line-oriented syntax (# heading, - bullet, [ ] / [x] checklist, > quote, text) to valid TipTap JSON. */
export function simpleTextToTiptapBlocks(text: string): TiptapNode[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: TiptapNode[] = [];
  let bullets: TiptapNode[] = [];
  let tasks: TiptapNode[] = [];

  const flushLists = () => {
    if (bullets.length) {
      blocks.push({ type: "bulletList", content: bullets });
      bullets = [];
    }
    if (tasks.length) {
      blocks.push({ type: "taskList", content: tasks });
      tasks = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushLists();
      continue;
    }
    const hMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (hMatch) {
      flushLists();
      blocks.push({
        type: "heading",
        attrs: { level: hMatch[1].length },
        content: [{ type: "text", text: hMatch[2] }],
      });
      continue;
    }
    const tMatch = line.match(/^\[([ xX])\]\s+(.+)$/);
    if (tMatch) {
      if (bullets.length) {
        blocks.push({ type: "bulletList", content: bullets });
        bullets = [];
      }
      tasks.push({
        type: "taskItem",
        attrs: { checked: tMatch[1].toLowerCase() === "x" },
        content: [{ type: "paragraph", content: [{ type: "text", text: tMatch[2] }] }],
      });
      continue;
    }
    const bMatch = line.match(/^[-*]\s+(.+)$/);
    if (bMatch) {
      if (tasks.length) {
        blocks.push({ type: "taskList", content: tasks });
        tasks = [];
      }
      bullets.push({
        type: "listItem",
        content: [{ type: "paragraph", content: [{ type: "text", text: bMatch[1] }] }],
      });
      continue;
    }
    const qMatch = line.match(/^>\s+(.+)$/);
    if (qMatch) {
      flushLists();
      blocks.push({
        type: "blockquote",
        content: [{ type: "paragraph", content: [{ type: "text", text: qMatch[1] }] }],
      });
      continue;
    }
    flushLists();
    blocks.push({ type: "paragraph", content: [{ type: "text", text: line }] });
  }
  flushLists();
  return blocks;
}

/** Appends new text blocks and/or uploaded images to an existing TipTap document safely (never wipes desktop tables/formatting). */
export function appendToTiptapDoc(
  existing: TiptapNode | null | undefined,
  text: string,
  imageIds: string[] = [],
): TiptapNode {
  const base: TiptapNode[] = Array.isArray(existing?.content) ? [...existing.content] : [];
  if (text.trim()) {
    base.push(...simpleTextToTiptapBlocks(text));
  }
  for (const id of imageIds) {
    base.push({ type: "image", attrs: { mediaId: id, src: "" } });
  }
  if (!base.length) base.push({ type: "paragraph" });
  return { type: "doc", content: base };
}

/** Checks if a TipTap document contains complex structures (tables, rich marks, images) where append mode is safer than full text replace. */
export function isComplexTiptapDoc(doc: TiptapNode | null | undefined): boolean {
  if (!doc) return false;
  let complex = false;
  const walk = (n: TiptapNode) => {
    if (n.type === "table" || n.type === "image" || n.type === "codeBlock") complex = true;
    if (Array.isArray(n.marks) && n.marks.length > 0) complex = true;
    if (Array.isArray(n.content)) for (const c of n.content) walk(c);
  };
  walk(doc);
  return complex;
}

/** Converts simple textarea lines (# heading, - bullet, [ ] / [x] check, > quote) into clean HTML for Notes / Mood / Journal. */
export function simpleTextToRichHtml(text: string): string {
  const blocks = simpleTextToTiptapBlocks(text);
  return renderTiptapJson({ type: "doc", content: blocks });
}

/* ---------- Inline SVG Charts (Retina crisp, zero JS needed on iPhone 5s) ---------- */

export function svgProgressRing(pctVal: number, label: string, strokeColor: string, size = 60): string {
  const clamped = Math.max(0, Math.min(100, pctVal));
  const r = 24;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - clamped / 100);
  return `<div class="ring-box" style="width:${size}px;height:${size}px">
    <svg viewBox="0 0 60 60" width="${size}" height="${size}" aria-hidden="true">
      <circle cx="30" cy="30" r="${r}" fill="none" stroke="var(--line)" stroke-width="6"/>
      <circle cx="30" cy="30" r="${r}" fill="none" stroke="${escAttr(strokeColor)}" stroke-width="6" stroke-linecap="round"
        stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" transform="rotate(-90 30 30)"/>
    </svg>
    <span class="ring-txt">${esc(label)}</span>
  </div>`;
}

export function svgLineChart(
  points: { label: string; value: number }[],
  opts: { height?: number; stroke?: string; baseline?: number; prefix?: string } = {},
): string {
  if (points.length === 0) return `<p class="muted small">No data yet.</p>`;
  const w = 280;
  const h = opts.height ?? 130;
  const padL = 42;
  const padR = 10;
  const padT = 12;
  const padB = 22;
  const vals = points.map((p) => p.value);
  if (opts.baseline !== undefined) vals.push(opts.baseline);
  let min = Math.min(...vals);
  let max = Math.max(...vals);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const xAt = (i: number) => (points.length === 1 ? padL + plotW / 2 : padL + (i / (points.length - 1)) * plotW);
  const yAt = (v: number) => padT + plotH - ((v - min) / span) * plotH;

  const poly = points.map((p, i) => `${xAt(i).toFixed(1)},${yAt(p.value).toFixed(1)}`).join(" ");
  const area = `${xAt(0).toFixed(1)},${(padT + plotH).toFixed(1)} ${poly} ${xAt(points.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)}`;
  const stroke = opts.stroke ?? "#A9535F";
  const prefix = opts.prefix ?? "";
  const fmtV = (v: number) => {
    const abs = Math.abs(v);
    const s = abs >= 1000 ? `${(abs / 1000).toFixed(1)}k` : String(Math.round(abs));
    return `${v < 0 ? "-" : ""}${prefix}${s}`;
  };

  const baseLine =
    opts.baseline !== undefined
      ? `<line x1="${padL}" y1="${yAt(opts.baseline).toFixed(1)}" x2="${w - padR}" y2="${yAt(opts.baseline).toFixed(1)}" stroke="var(--line)" stroke-dasharray="3,3" stroke-width="1"/>`
      : "";

  const firstLbl = points[0]?.label ?? "";
  const lastLbl = points[points.length - 1]?.label ?? "";

  return `<svg viewBox="0 0 ${w} ${h}" class="svg-chart" role="img" aria-label="Trend chart">
    <line x1="${padL}" y1="${padT}" x2="${w - padR}" y2="${padT}" stroke="var(--line)" stroke-width="0.7"/>
    <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="var(--line)" stroke-width="0.7"/>
    ${baseLine}
    <polygon points="${area}" fill="${escAttr(stroke)}" fill-opacity="0.14"/>
    <polyline points="${poly}" fill="none" stroke="${escAttr(stroke)}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
    ${points.length <= 24 ? points.map((p, i) => `<circle cx="${xAt(i).toFixed(1)}" cy="${yAt(p.value).toFixed(1)}" r="2.5" fill="${escAttr(stroke)}"/>`).join("") : ""}
    <text x="${padL - 4}" y="${padT + 4}" text-anchor="end" font-size="9" fill="var(--muted)">${esc(fmtV(max))}</text>
    <text x="${padL - 4}" y="${padT + plotH}" text-anchor="end" font-size="9" fill="var(--muted)">${esc(fmtV(min))}</text>
    <text x="${padL}" y="${h - 4}" text-anchor="start" font-size="9" fill="var(--muted)">${esc(firstLbl)}</text>
    <text x="${w - padR}" y="${h - 4}" text-anchor="end" font-size="9" fill="var(--muted)">${esc(lastLbl)}</text>
  </svg>`;
}

export function svgBarChart(
  bars: { label: string; value: number; color?: string }[],
  opts: { height?: number; color?: string; unit?: string } = {},
): string {
  if (bars.length === 0) return `<p class="muted small">No data yet.</p>`;
  const w = 280;
  const h = opts.height ?? 120;
  const padL = 32;
  const padR = 8;
  const padT = 10;
  const padB = 22;
  const max = Math.max(1, ...bars.map((b) => Math.max(0, b.value)));
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const slot = plotW / bars.length;
  const bw = Math.max(3, Math.min(22, slot * 0.7));
  const fillDefault = opts.color ?? "#A9535F";

  const rects = bars
    .map((b, i) => {
      const bh = Math.max(0, (Math.max(0, b.value) / max) * plotH);
      const x = padL + i * slot + (slot - bw) / 2;
      const y = padT + plotH - bh;
      const showLbl = bars.length <= 8 || i === 0 || i === bars.length - 1 || i % Math.ceil(bars.length / 6) === 0;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="2.5" fill="${escAttr(b.color ?? fillDefault)}"/>
        ${showLbl ? `<text x="${(x + bw / 2).toFixed(1)}" y="${h - 5}" text-anchor="middle" font-size="8.5" fill="var(--muted)">${esc(b.label)}</text>` : ""}`;
    })
    .join("");

  return `<svg viewBox="0 0 ${w} ${h}" class="svg-chart" role="img" aria-label="Bar chart">
    <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="var(--line)" stroke-width="0.8"/>
    <text x="${padL - 4}" y="${padT + 6}" text-anchor="end" font-size="9" fill="var(--muted)">${esc(`${Math.round(max)}${opts.unit ?? ""}`)}</text>
    <text x="${padL - 4}" y="${padT + plotH}" text-anchor="end" font-size="9" fill="var(--muted)">0</text>
    ${rects}
  </svg>`;
}
