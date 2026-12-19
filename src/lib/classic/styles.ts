import { SCENES, sceneKeyFor, sceneSlot } from "@/components/theme/look";
import type { WillowSettings } from "@/lib/willow/settings";
import { classicStaticImg } from "./media";

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

function mixHex(a: string, b: string, t: number): string {
  const A = hexRgb(a);
  const B = hexRgb(b);
  return (
    "#" +
    A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("")
  );
}

function inkFor(hex: string): string {
  const [r, g, b] = hexRgb(hex);
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#3d2e2a" : "#ffffff";
}

/**
 * Generates Safari 12-safe CSS custom properties for the user's saved theme, colors, and scene.
 * Zero color-mix() — every semi-transparent tint is computed as exact rgba() on the server.
 */
export function buildThemeStyleTag(settings: WillowSettings, pathname: string): {
  isDark: boolean;
  sceneKey: string;
  styleCss: string;
} {
  // iOS 12 has no OS dark mode; "dark" turns on dark theme explicitly, while "light"/"system" uses warm cream.
  const isDark = settings.theme === "dark";
  const slot = sceneSlot(pathname);
  const sceneKey = sceneKeyFor(settings.scenes, slot);
  const sceneObj = SCENES.find((s) => s.key === sceneKey);
  const sceneUrl = sceneObj ? classicStaticImg(sceneObj.file, 640) : "";

  const vars: Record<string, string> = {};
  const base = isDark ? "#2c2320" : "#ffffff";
  const backdrop = isDark ? "#2c2320" : "#f6f7ee";
  const { big, small, main } = settings.colours;

  if (big) {
    const cardColour = mixHex(big, backdrop, 0.4);
    const ink = inkFor(cardColour);
    vars["--card-fill"] = rgba(big, 0.8);
    vars["--card-ink"] = ink;
    vars["--card-muted"] = mixHex(ink, cardColour, 0.35);
  }
  if (small) {
    const deep = mixHex(small, "#000000", 0.12);
    const line = mixHex(small, "#000000", 0.3);
    vars["--sage"] = small;
    vars["--sage-line"] = line;
    vars["--fill-soft"] = rgba(small, 0.34);
    vars["--fill-deep"] = rgba(deep, 0.56);
    vars["--sage-edge"] = rgba(line, 0.5);
  }
  if (main) {
    vars["--rose"] = main;
    vars["--rose-ink"] = inkFor(main);
    vars["--pink"] = mixHex(main, base, isDark ? 0.7 : 0.72);
    vars["--pink-soft"] = mixHex(main, base, isDark ? 0.84 : 0.88);
    vars["--rose-tint"] = rgba(main, 0.16);
  }

  const varLines = Object.entries(vars)
    .map(([k, v]) => `${k}:${v};`)
    .join("");
  const sceneRule = sceneUrl
    ? `#scene{background-image:url("${sceneUrl}");}`
    : `#scene{background-image:none;}#scene-scrim{display:none;}`;

  const styleCss = `:root{${varLines}}${sceneRule}`;
  return { isDark, sceneKey, styleCss };
}
