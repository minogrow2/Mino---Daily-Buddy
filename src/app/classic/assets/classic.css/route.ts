// Strictly Safari 12 (iOS 12) compatible CSS for Willow Classic, tuned for the 320x568 iPhone 5s screen.
// Rules: NO @layer, NO @property, NO color-mix(), NO inset, NO aspect-ratio, NO :where/:is, NO clamp(), NO flex gap.

const CLASSIC_CSS = `
:root {
  --bg: #EEF2FD;
  --surface: #FFFFFF;
  --surface-2: #F2F0FB;
  --fg: #2B2735;
  --muted: #6C6580;
  --line: rgba(124, 110, 178, 0.16);
  --pink: #FFD6E6;
  --pink-soft: #FFF0F6;
  --rose: #E46794;
  --rose-deep: #D15280;
  --rose-ink: #FFFFFF;
  --rose-tint: rgba(228, 103, 148, 0.15);
  --butter: #FFF3C4;
  --butter-soft: #FFF9DF;
  --butter-deep: #DFAB2C;
  --mint-soft: #E8FBF1;
  --sky-soft: #EBF5FF;
  --lav-soft: #F2ECFF;
  --good: #349A70;
  --good-soft: rgba(52, 154, 112, 0.16);
  --warn: #C67C22;
  --warn-soft: rgba(235, 192, 92, 0.24);
  --bad: #C83E4F;
  --bad-soft: rgba(200, 62, 79, 0.14);
  --sage: #67C49B;
  --sage-line: #46A37B;
  --sage-edge: rgba(124, 110, 178, 0.24);
  --fill-soft: rgba(236, 232, 252, 0.65);
  --fill-deep: rgba(255, 214, 230, 0.72);
  --glass: rgba(255, 255, 255, 0.90);
  --glass-strong: rgba(255, 255, 255, 0.97);
  --glass-edge: rgba(255, 255, 255, 0.96);
  --card-fill: rgba(255, 255, 255, 0.92);
  --card-ink: #2B2735;
  --card-muted: #6C6580;
  --shadow: 0 10px 24px -6px rgba(102, 86, 154, 0.20), 0 3px 8px rgba(102, 86, 154, 0.11), inset 0 2.5px 2px rgba(255, 255, 255, 0.98), inset 0 -3px 6px rgba(176, 162, 220, 0.18);
  --pill-shadow: 0 4px 10px -2px rgba(102, 86, 154, 0.18), inset 0 2px 1.5px rgba(255, 255, 255, 0.92), inset 0 -2px 3px rgba(154, 140, 200, 0.14);
  --well-shadow: inset 0 2px 5px rgba(104, 92, 152, 0.12), 0 1px 0 rgba(255, 255, 255, 0.92);
  --hp0: rgba(232, 229, 248, 0.78);
  --hp1: #FFDCE9;
  --hp2: #FBB4CE;
  --hp3: #F186AE;
  --hp4: #E46794;
  --radius: 21px;
}

html[data-theme="dark"] {
  --bg: #1B1826;
  --surface: #252134;
  --surface-2: #2F2A42;
  --fg: #F5F2FC;
  --muted: #B6AECB;
  --line: rgba(192, 182, 232, 0.18);
  --pink: #5B384B;
  --pink-soft: #3B2836;
  --rose: #F69BB9;
  --rose-deep: #E57EA2;
  --rose-ink: #241926;
  --rose-tint: rgba(246, 155, 185, 0.18);
  --butter: #4D4124;
  --butter-soft: #393122;
  --butter-deep: #F0C75E;
  --mint-soft: #223730;
  --sky-soft: #223044;
  --lav-soft: #2E2744;
  --good: #86D6AE;
  --good-soft: rgba(134, 214, 174, 0.20);
  --warn: #F0B870;
  --warn-soft: rgba(240, 184, 112, 0.22);
  --bad: #F48F98;
  --bad-soft: rgba(244, 143, 152, 0.20);
  --sage: #8ED4B2;
  --sage-line: #76BE9C;
  --sage-edge: rgba(192, 182, 232, 0.24);
  --fill-soft: rgba(74, 66, 108, 0.50);
  --fill-deep: rgba(128, 80, 114, 0.62);
  --glass: rgba(37, 33, 52, 0.88);
  --glass-strong: rgba(37, 33, 52, 0.96);
  --glass-edge: rgba(255, 255, 255, 0.16);
  --card-fill: rgba(37, 33, 52, 0.92);
  --card-ink: #F5F2FC;
  --card-muted: #B6AECB;
  --shadow: 0 10px 24px rgba(0, 0, 0, 0.42), inset 0 1.5px 1px rgba(255, 255, 255, 0.10), inset 0 -2px 5px rgba(0, 0, 0, 0.25);
  --pill-shadow: 0 4px 10px rgba(0, 0, 0, 0.30), inset 0 1.5px 1px rgba(255, 255, 255, 0.10);
  --well-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.32);
  --hp0: rgba(58, 52, 82, 0.68);
  --hp1: rgba(124, 78, 108, 0.80);
  --hp2: rgba(168, 94, 132, 0.86);
  --hp3: rgba(212, 118, 156, 0.92);
  --hp4: rgba(246, 155, 185, 0.96);
}

* {
  box-sizing: border-box;
  -webkit-tap-highlight-color: rgba(228, 103, 148, 0.16);
}

html, body {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: var(--bg);
  color: var(--fg);
  font-family: -apple-system, "SF Pro Rounded", "Helvetica Neue", Arial, sans-serif;
  font-size: 14px;
  line-height: 1.44;
  -webkit-font-smoothing: antialiased;
}

a { color: var(--rose); text-decoration: none; }
h1, h2, h3, h4, p { margin: 0; }
h1 { font-size: 19.5px; font-weight: 800; line-height: 1.2; letter-spacing: -0.01em; }
h2 { font-size: 15.5px; font-weight: 700; line-height: 1.25; }
h3 { font-size: 14.5px; font-weight: 700; line-height: 1.3; }
button, input, select, textarea { font-family: inherit; color: inherit; }
button { cursor: pointer; }
img { max-width: 100%; height: auto; }

/* Slim AJAX progress bar */
#classic-bar {
  position: fixed;
  top: 0; left: 0;
  width: 0;
  height: 3px;
  background: linear-gradient(90deg, #8EC5FC, #E46794, #FCD977);
  z-index: 99;
  opacity: 0;
  transition: width 0.25s ease, opacity 0.2s ease;
  pointer-events: none;
}
#classic-bar.busy { width: 72%; opacity: 1; }
#classic-bar.done { width: 100%; opacity: 0; }

/* Fixed dreamy pastel aurora backdrop (100% iOS 12-safe) */
#scene {
  position: fixed;
  top: 0; right: 0; bottom: 0; left: 0;
  z-index: 0;
  background-color: var(--bg);
  background-image:
    radial-gradient(circle at 12% 10%, rgba(176, 220, 255, 0.72) 0%, rgba(176, 220, 255, 0) 52%),
    radial-gradient(circle at 88% 16%, rgba(255, 198, 226, 0.72) 0%, rgba(255, 198, 226, 0) 54%),
    radial-gradient(circle at 18% 84%, rgba(182, 244, 214, 0.56) 0%, rgba(182, 244, 214, 0) 52%),
    radial-gradient(circle at 84% 86%, rgba(255, 232, 166, 0.58) 0%, rgba(255, 232, 166, 0) 52%),
    linear-gradient(160deg, #EAF3FF 0%, #FFF1F8 48%, #F1ECFF 100%);
  background-size: cover;
  background-position: center center;
  background-repeat: no-repeat;
  pointer-events: none;
}
html[data-theme="dark"] #scene {
  background-image:
    radial-gradient(circle at 14% 12%, rgba(92, 118, 198, 0.28) 0%, rgba(92, 118, 198, 0) 55%),
    radial-gradient(circle at 86% 20%, rgba(186, 86, 134, 0.26) 0%, rgba(186, 86, 134, 0) 55%),
    linear-gradient(160deg, #191625 0%, #241C32 50%, #1B1D30 100%);
}
#scene-scrim {
  position: absolute;
  top: 0; right: 0; bottom: 0; left: 0;
  background: linear-gradient(180deg, rgba(243, 245, 253, 0.14) 0%, rgba(243, 245, 253, 0.52) 72%);
}
html[data-theme="dark"] #scene-scrim {
  background: linear-gradient(180deg, rgba(24, 20, 34, 0.28) 0%, rgba(24, 20, 34, 0.72) 72%);
}

/* Locked full-viewport flex shell: prevents iOS 12 Safari & Home-Screen WebClip portrait bottom-bar scroll drift */
#classic-app {
  position: fixed;
  top: 0; right: 0; bottom: 0; left: 0;
  z-index: 1;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  overflow: hidden;
  touch-action: manipulation;
}
#classic-scroll {
  position: relative;
  flex: 1 1 0%;
  min-height: 0;
  width: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
}

/* Main container sized cleanly for iPhone 5s (320px wide) */
.wrap {
  position: relative;
  width: 100%;
  max-width: 540px;
  min-height: calc(100% + 2px);
  margin: 0 auto;
  padding: 8px 9px 20px 9px;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
  padding: 2px 2px;
}
.brand {
  display: inline-flex;
  align-items: center;
  padding: 5px 12px 5px 8px;
  border-radius: 999px;
  background: linear-gradient(180deg, #FFFFFF 0%, #FFF2F7 100%);
  border: 2px solid rgba(255, 255, 255, 0.96);
  box-shadow: var(--pill-shadow);
  font-size: 17px;
  font-weight: 800;
  color: var(--rose);
  letter-spacing: -0.01em;
}
.brand-dot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  overflow: hidden;
  margin-right: 7px;
  background: linear-gradient(145deg, #D7EAFF 0%, #FFD8EA 100%);
  border: 1.5px solid #FFFFFF;
  box-shadow: 0 2px 6px rgba(124, 110, 178, 0.28);
}
.brand-dot img { display: block; width: 100%; height: 100%; }
html[data-theme="dark"] .brand {
  background: var(--surface);
  border-color: var(--glass-edge);
}

/* Flash banners */
.flash {
  padding: 9px 12px;
  border-radius: 15px;
  margin-bottom: 10px;
  font-size: 12.5px;
  font-weight: 700;
  border: 2px solid rgba(255, 255, 255, 0.88);
  box-shadow: var(--pill-shadow);
}
.flash-ok { background: linear-gradient(180deg, #EDFCF4 0%, #D4F5E4 100%); color: #246F50; }
.flash-err { background: linear-gradient(180deg, #FFF0F3 0%, #FFD8E0 100%); color: var(--bad); }
html[data-theme="dark"] .flash-ok { background: var(--good-soft); color: var(--good); border-color: var(--glass-edge); }
html[data-theme="dark"] .flash-err { background: var(--bad-soft); color: var(--bad); border-color: var(--glass-edge); }

/* Dreamy pastel 3D claymorphic bubble cards (Version A look, 100% Safari 12 safe) */
.card {
  background: linear-gradient(165deg, rgba(255, 255, 255, 0.96) 0%, rgba(248, 246, 255, 0.92) 100%);
  color: var(--card-ink);
  border: 2.5px solid var(--glass-edge);
  border-radius: var(--radius);
  padding: 12px 13px;
  margin-bottom: 11px;
  box-shadow: var(--shadow);
  overflow: hidden;
}
.main > .card:nth-of-type(5n+1), .card.tint-blush {
  background: linear-gradient(160deg, #FFF9FC 0%, #FFEBF3 100%);
}
.main > .card:nth-of-type(5n+2), .card.tint-sky {
  background: linear-gradient(160deg, #F6FBFF 0%, #E6F2FF 100%);
}
.main > .card:nth-of-type(5n+3), .card.tint-mint {
  background: linear-gradient(160deg, #F4FEF9 0%, #E2F9ED 100%);
}
.main > .card:nth-of-type(5n+4), .card.tint-butter {
  background: linear-gradient(160deg, #FFFDF4 0%, #FFF4D4 100%);
}
.main > .card:nth-of-type(5n+5), .card.tint-lavender {
  background: linear-gradient(160deg, #F9F6FF 0%, #ECE5FF 100%);
}
.card.soft { background: linear-gradient(160deg, #FFF8FB 0%, #FFE7F0 100%); color: var(--fg); }
.card.butter { background: linear-gradient(160deg, #FFFDF4 0%, #FFF2C6 100%); color: var(--fg); }
html[data-theme="dark"] .card,
html[data-theme="dark"] .main > .card:nth-of-type(n),
html[data-theme="dark"] .card.soft,
html[data-theme="dark"] .card.butter {
  background: var(--card-fill);
  color: var(--card-ink);
}
.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  margin-bottom: 9px;
}
.card-head h1, .card-head h2, .card-head h3 { margin-right: 6px; }

.eyebrow {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: var(--card-muted);
  display: block;
  margin-bottom: 2px;
}
.muted { color: var(--card-muted); }
.small { font-size: 12.5px; }
.xs { font-size: 11px; }
.num { font-variant-numeric: tabular-nums; }
.good { color: var(--good); }
.bad { color: var(--bad); }
.warn { color: var(--warn); }
.rose { color: var(--rose); }

/* Spacing helpers (replacing flex gap cleanly) */
.mt4 { margin-top: 4px; }
.mt8 { margin-top: 8px; }
.mt12 { margin-top: 10px; }
.mb4 { margin-bottom: 4px; }
.mb8 { margin-bottom: 8px; }
.mb12 { margin-bottom: 10px; }

.row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
}
.row > * { margin-right: 5px; margin-bottom: 5px; }
.row > *:last-child { margin-right: 0; }
.between {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.nowrap { flex-wrap: nowrap; }

/* CSS Grid (Safari 12 supports grid-gap; min-width: 0 prevents 320px overflow!) */
.g2 { display: grid; grid-template-columns: 1fr 1fr; grid-gap: 7px; }
.g3 { display: grid; grid-template-columns: 1fr 1fr 1fr; grid-gap: 6px; }
.g4 { display: grid; grid-template-columns: repeat(4, 1fr); grid-gap: 5px; }
.g2 > *, .g3 > *, .g4 > * { min-width: 0; }
.stack > * { margin-bottom: 7px; }
.stack > *:last-child { margin-bottom: 0; }

/* Sculpted 3D glossy pastel pill buttons (Safari 12 safe) */
.btn {
  display: inline-block;
  border: 2px solid var(--glass-edge);
  background: linear-gradient(180deg, #FFFFFF 0%, #F4F1FC 100%);
  color: var(--fg);
  border-radius: 999px;
  padding: 7px 13px;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
  box-shadow: var(--pill-shadow);
  -webkit-appearance: none;
}
.btn:active { -webkit-transform: translateY(1px); transform: translateY(1px); }
.btn-primary {
  background: linear-gradient(180deg, #F893B6 0%, #E46794 100%);
  border-color: rgba(255, 255, 255, 0.72);
  color: #FFFFFF;
  box-shadow: 0 5px 14px -3px rgba(228, 103, 148, 0.48), inset 0 2px 1.5px rgba(255, 255, 255, 0.45);
}
.btn-sage {
  background: linear-gradient(180deg, #6FD0A4 0%, #3E9F75 100%);
  border-color: rgba(255, 255, 255, 0.65);
  color: #FFFFFF;
  box-shadow: 0 5px 14px -3px rgba(62, 159, 117, 0.42), inset 0 2px 1.5px rgba(255, 255, 255, 0.40);
}
.btn-soft {
  background: linear-gradient(180deg, #FFF5F9 0%, #FFDCEB 100%);
  border-color: rgba(255, 255, 255, 0.92);
  color: #B4456E;
}
.btn-danger {
  color: var(--bad);
  border-color: rgba(200, 62, 79, 0.32);
  background: linear-gradient(180deg, #FFF8F9 0%, #FFE8EC 100%);
}
.btn-ghost { background: transparent; border-color: transparent; box-shadow: none; color: var(--muted); padding: 5px 7px; }
.btn-sm { padding: 5px 11px; font-size: 12px; }
.btn-xs { padding: 4px 8px; font-size: 11px; }
.btn-block { display: block; width: 100%; }
html[data-theme="dark"] .btn { background: var(--surface-2); border-color: var(--glass-edge); color: var(--fg); }
html[data-theme="dark"] .btn-soft { background: var(--pink-soft); color: var(--rose); }
html[data-theme="dark"] .btn-danger { background: var(--surface-2); color: var(--bad); }

/* Recessed 3D input wells (16px minimum prevents Safari 12 forced auto-zoom) */
.inp, select.inp, textarea.inp {
  display: block;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  font-size: 16px;
  line-height: 1.38;
  padding: 8px 11px;
  border-radius: 14px;
  border: 1.5px solid rgba(154, 142, 204, 0.28);
  background: rgba(255, 255, 255, 0.88);
  color: var(--fg);
  box-shadow: var(--well-shadow);
  -webkit-appearance: none;
}
html[data-theme="dark"] .inp,
html[data-theme="dark"] select.inp,
html[data-theme="dark"] textarea.inp {
  background: var(--surface-2);
  border-color: var(--line);
}
select.inp {
  background-image: linear-gradient(45deg, transparent 50%, var(--muted) 50%), linear-gradient(135deg, var(--muted) 50%, transparent 50%);
  background-position: calc(100% - 13px) 50%, calc(100% - 8px) 50%;
  background-size: 5px 5px, 5px 5px;
  background-repeat: no-repeat;
  padding-right: 26px;
}
textarea.inp { min-height: 84px; resize: vertical; }
.lbl {
  display: block;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--card-muted);
  margin-bottom: 4px;
}
.field { margin-bottom: 9px; min-width: 0; }

/* Cute pastel tags & badges */
.tag {
  display: inline-block;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  background: rgba(255, 255, 255, 0.82);
  border: 1px solid rgba(255, 255, 255, 0.94);
  color: var(--fg);
  box-shadow: 0 2px 5px rgba(102, 86, 154, 0.10);
}
.tag-rose { background: linear-gradient(180deg, #FFF2F7 0%, #FFD6E6 100%); color: #B4456E; }
.tag-good { background: linear-gradient(180deg, #EBFCF3 0%, #CEF5E1 100%); color: #246F50; }
.tag-warn { background: linear-gradient(180deg, #FFF8E2 0%, #FCE8B0 100%); color: #965D14; }
.tag-bad { background: linear-gradient(180deg, #FFF0F2 0%, #FFD5DC 100%); color: var(--bad); }
.tag-butter { background: linear-gradient(180deg, #FFFDF0 0%, #FFF0BA 100%); color: #7C5C14; }
html[data-theme="dark"] .tag { background: var(--surface-2); border-color: var(--glass-edge); color: var(--fg); }
html[data-theme="dark"] .tag-rose { background: var(--pink-soft); color: var(--rose); }
html[data-theme="dark"] .tag-good { background: var(--good-soft); color: var(--good); }
html[data-theme="dark"] .tag-butter { background: var(--butter); color: var(--fg); }

.day-chips { display: flex; flex-wrap: wrap; margin-bottom: 8px; }
.day-chip {
  font-size: 11px;
  font-weight: 700;
  padding: 4px 10px;
  margin-right: 5px;
  margin-bottom: 5px;
  border-radius: 999px;
  background: linear-gradient(180deg, #FFFFFF 0%, #F2EEFF 100%);
  border: 1.5px solid rgba(255, 255, 255, 0.94);
  box-shadow: var(--pill-shadow);
}
html[data-theme="dark"] .day-chip { background: var(--surface-2); border-color: var(--glass-edge); }

/* Tabs (glossy horizontal pill bar) */
.tabs {
  display: flex;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  padding: 2px 1px 5px 1px;
  margin-bottom: 8px;
}
.tab {
  flex: 0 0 auto;
  display: inline-block;
  padding: 6px 12px;
  margin-right: 6px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  background: linear-gradient(180deg, #FFFFFF 0%, #F3F0FC 100%);
  border: 1.5px solid rgba(255, 255, 255, 0.95);
  box-shadow: var(--pill-shadow);
  color: var(--fg);
  white-space: nowrap;
}
.tab.active {
  background: linear-gradient(180deg, #F893B6 0%, #E46794 100%);
  border-color: rgba(255, 255, 255, 0.72);
  color: #FFFFFF;
}
html[data-theme="dark"] .tab { background: var(--surface-2); border-color: var(--glass-edge); }

/* Lists & Checklist items */
.list { list-style: none; margin: 0; padding: 0; }
.item {
  display: flex;
  align-items: center;
  padding: 7px 0;
  border-bottom: 1px solid var(--line);
}
.item:last-child { border-bottom: 0; }
.item-grow { flex: 1; min-width: 0; word-wrap: break-word; padding: 0 7px; }
.item.done .item-grow { text-decoration: line-through; color: var(--card-muted); }

.chk-btn {
  width: 26px;
  height: 26px;
  border-radius: 9px;
  border: 1.5px solid rgba(154, 142, 204, 0.34);
  background: rgba(255, 255, 255, 0.85);
  box-shadow: var(--well-shadow);
  color: transparent;
  font-size: 14px;
  font-weight: 800;
  line-height: 22px;
  text-align: center;
  padding: 0;
  flex: 0 0 auto;
}
.chk-btn.on {
  background: linear-gradient(180deg, #74D8AA 0%, #3E9F75 100%);
  border-color: rgba(255, 255, 255, 0.75);
  box-shadow: 0 3px 8px rgba(62, 159, 117, 0.35), inset 0 1.5px 1px rgba(255, 255, 255, 0.45);
  color: #fff;
}
.star-btn {
  width: 28px;
  height: 28px;
  border-radius: 999px;
  border: 1.5px solid rgba(255, 255, 255, 0.85);
  background: rgba(255, 255, 255, 0.72);
  color: var(--muted);
  font-size: 15px;
  line-height: 24px;
  text-align: center;
  padding: 0;
  flex: 0 0 auto;
}
.star-btn.on {
  background: linear-gradient(180deg, #FFF7D2 0%, #FFE48A 100%);
  color: #C78916;
  border-color: #FFFFFF;
}
html[data-theme="dark"] .star-btn { background: var(--surface-2); border-color: var(--glass-edge); }

/* Progress bars */
.bar {
  height: 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.72);
  box-shadow: var(--well-shadow);
  padding: 2px;
  overflow: hidden;
}
.bar > i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #8EC5FC, #C5A8FF, #F694B8);
}
.bar.good-bar > i { background: linear-gradient(90deg, #74D8AA, #3E9F75); }
.bar.butter-bar > i { background: linear-gradient(90deg, #FDE07D, #E2AB2C); }

/* Stat boxes */
.stat {
  background: rgba(255, 255, 255, 0.80);
  border: 1.5px solid rgba(255, 255, 255, 0.94);
  border-radius: 15px;
  padding: 9px 10px;
  min-width: 0;
  box-shadow: var(--pill-shadow);
}
html[data-theme="dark"] .stat { background: var(--surface-2); border-color: var(--glass-edge); }
.stat-v {
  font-size: 16.5px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
  word-wrap: break-word;
}
.stat-k { font-size: 10.5px; color: var(--muted); }

/* Home Hero — Dreamy pastel sky-blush-butter bubble */
.hero-chip {
  background: linear-gradient(145deg, #EFF7FF 0%, #FFF1F7 52%, #FFF9E4 100%);
  border: 2.5px solid rgba(255, 255, 255, 0.98);
  border-radius: 22px;
  padding: 13px 14px;
  margin-bottom: 11px;
  box-shadow: var(--shadow);
}
html[data-theme="dark"] .hero-chip { background: var(--card-fill); border-color: var(--glass-edge); }
.hero-time {
  font-size: 29px;
  font-weight: 800;
  line-height: 1.06;
  color: var(--rose);
  font-variant-numeric: tabular-nums;
}
.hero-greet { font-size: 16.5px; font-weight: 700; margin-top: 2px; }

/* Weekly goals 7-day 3D bubbles (fits 320px comfortably!) */
.wk-goal {
  padding: 8px 0;
  border-top: 1px solid var(--line);
}
.wk-goal:first-child { border-top: 0; padding-top: 2px; }
.wk-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 5px;
}
.wk-name { font-weight: 700; font-size: 13px; color: var(--card-ink); }
.wk-dot-tint {
  display: inline-block;
  width: 9px; height: 9px;
  border-radius: 50%;
  margin-right: 5px;
  vertical-align: middle;
}
.wk-days { display: grid; grid-template-columns: repeat(7, 1fr); grid-gap: 3px; }
.wk-day { text-align: center; min-width: 0; }
.wk-dow { display: block; font-size: 9.5px; font-weight: 600; color: var(--card-muted); margin-bottom: 2px; }
.wk-circle {
  width: 27px;
  height: 27px;
  border-radius: 50%;
  border: 1.5px solid rgba(154, 142, 204, 0.28);
  background: rgba(255, 255, 255, 0.80);
  box-shadow: var(--well-shadow);
  color: #2B2735;
  font-size: 11px;
  font-weight: 800;
  line-height: 23px;
  padding: 0;
  margin: 0 auto;
  display: block;
}
.wk-circle.on {
  border: 2px solid rgba(255, 255, 255, 0.90);
  box-shadow: var(--pill-shadow);
  color: #2B2735;
}
.wk-circle.today { box-shadow: 0 0 0 2px var(--rose); }

/* Mood grid (symmetrical 3x3 on 320px iPhone 5s, glossy pastel pills) */
.mood-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-auto-rows: 58px; grid-gap: 6px; }
.mood-grid > * { min-width: 0; height: 100%; display: -webkit-flex; display: flex; }
.mood-btn {
  display: -webkit-flex;
  display: flex;
  -webkit-flex-direction: column;
  flex-direction: column;
  -webkit-align-items: center;
  align-items: center;
  -webkit-justify-content: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  padding: 6px 3px;
  border-radius: 15px;
  border: 2px solid rgba(255, 255, 255, 0.94);
  background: linear-gradient(180deg, #FFFFFF 0%, #F5F2FD 100%);
  box-shadow: var(--pill-shadow);
  color: var(--fg);
  text-align: center;
  font-size: 11px;
  line-height: 1.15;
  font-weight: 700;
  overflow: hidden;
}
.mood-btn span {
  display: block;
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mood-btn.mood-long span {
  font-size: 9.2px;
  letter-spacing: -0.02em;
}
.mood-btn.on {
  background: linear-gradient(180deg, #FFF3F8 0%, #FFD5E6 100%);
  border: 2px solid var(--rose);
  color: #9E345D;
  font-weight: 800;
}
html[data-theme="dark"] .mood-btn { background: var(--surface-2); border-color: var(--glass-edge); }
html[data-theme="dark"] .mood-btn.on { background: var(--pink-soft); border-color: var(--rose); color: var(--rose); }
.mood-btn svg { display: block; -webkit-flex-shrink: 0; flex-shrink: 0; margin: 0 auto 4px auto; color: var(--rose); }

/* Me Time chips (glossy 3D pastel toggle cards) */
.me-grid { display: grid; grid-template-columns: 1fr 1fr; grid-gap: 6px; }
.me-grid > * { min-width: 0; }
.me-chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 40px;
  padding: 7px 10px;
  border-radius: 14px;
  border: 2px solid rgba(255, 255, 255, 0.94);
  background: linear-gradient(180deg, #FFFFFF 0%, #F3F0FD 100%);
  box-shadow: var(--pill-shadow);
  color: var(--fg);
  font-size: 12.5px;
  font-weight: 700;
  text-align: left;
}
.me-chip.on {
  background: linear-gradient(180deg, #ECFCF4 0%, #C8F4DE 100%);
  border-color: #53B68B;
  color: #1F6B4B;
  font-weight: 800;
}
html[data-theme="dark"] .me-chip { background: var(--surface-2); border-color: var(--glass-edge); }
html[data-theme="dark"] .me-chip.on { background: var(--good-soft); border-color: var(--good); color: var(--good); }

/* Calendar grids (7 cols cleanly inside 284px) */
.cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); grid-gap: 3px; }
.cal-dow { font-size: 10px; color: var(--card-muted); text-align: center; padding-bottom: 2px; font-weight: 700; }
.cal-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 35px;
  border-radius: 9px;
  background: var(--fill-soft);
  color: var(--fg);
  font-size: 12px;
  font-weight: 600;
  text-align: center;
  padding: 2px 1px;
  min-width: 0;
}
.cal-cell.blank { background: transparent; }
.cal-cell.l1 { background: var(--hp1); }
.cal-cell.l2 { background: var(--hp2); }
.cal-cell.l3 { background: var(--hp3); color: #fff; }
.cal-cell.l4 { background: var(--hp4); color: #fff; }
.cal-cell.pnl-pos { background: var(--good-soft); color: var(--good); }
.cal-cell.pnl-neg { background: var(--bad-soft); color: var(--bad); }
.cal-cell.today { box-shadow: inset 0 0 0 1.5px var(--fg); }
.cal-cell.selected { background: var(--rose); color: var(--rose-ink); box-shadow: 0 0 0 1.5px var(--rose); }
.cal-cell.selected.today { box-shadow: inset 0 0 0 1.5px var(--rose-ink), 0 0 0 1.5px var(--rose); }
.cal-dots { display: flex; justify-content: center; margin-top: 2px; height: 4px; }
.cal-dot { width: 4px; height: 4px; border-radius: 50%; margin: 0 1px; display: inline-block; }
.cal-dot.t { background: #E2BE5E; }
.cal-dot.e { background: #8FB8D8; }
.cal-dot.m { background: #F0A1AE; }
.cal-dot.a { background: #6E9C7E; }
.cal-legend { display: flex; align-items: center; justify-content: flex-end; margin-top: 8px; font-size: 10.5px; color: var(--card-muted); }
.cal-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2.5px; margin: 0 2px; }
.cal-legend span { margin: 0 4px; }

/* Year heatmap */
.heat-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; padding-bottom: 4px; }
.heat-tbl { border-collapse: separate; border-spacing: 2px; }
.heat-c {
  display: block;
  width: 11px;
  height: 11px;
  border-radius: 2.5px;
  background: var(--hp0);
}
.heat-c.l1 { background: var(--hp1); }
.heat-c.l2 { background: var(--hp2); }
.heat-c.l3 { background: var(--hp3); }
.heat-c.l4 { background: var(--hp4); }
.heat-c.today { box-shadow: 0 0 0 1.5px var(--fg); }
.heat-c.selected { box-shadow: 0 0 0 2px var(--rose); }
.heat-c.future { opacity: 0.3; }

/* Goal tiles */
.goal-tile {
  display: block;
  background: linear-gradient(160deg, #FFFFFF 0%, #F5F2FE 100%);
  border: 2.5px solid var(--glass-edge);
  border-radius: 21px;
  overflow: hidden;
  margin-bottom: 11px;
  box-shadow: var(--shadow);
  color: var(--card-ink);
}
html[data-theme="dark"] .goal-tile { background: var(--card-fill); }
.goal-pic-wrap {
  position: relative;
  width: 100%;
  padding-top: 48%;
  background: var(--surface-2);
  overflow: hidden;
}
.goal-pic-wrap img {
  position: absolute;
  top: 0; left: 0;
  width: 100%; height: 100%;
  object-fit: cover;
}
.goal-no {
  position: absolute;
  top: 8px; left: 8px;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--glass-strong);
  border: 1.5px solid #FFFFFF;
  color: var(--fg);
  font-size: 10.5px;
  font-weight: 800;
  box-shadow: var(--pill-shadow);
}
.goal-body { padding: 11px 12px; border-top: 3px solid var(--rose); }
.ring-box { position: relative; flex: 0 0 auto; margin-right: 10px; }
.ring-txt {
  position: absolute;
  top: 0; right: 0; bottom: 0; left: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 800;
}

/* Cute pastel scrapbook & Journal diary cards with washi tape (100% Safari 12 safe) */
.scrap {
  position: relative;
  background: linear-gradient(160deg, #FFF9FC 0%, #FFEBF3 100%);
  border: 2px solid rgba(255, 255, 255, 0.96);
  border-radius: 18px;
  padding: 13px 12px 11px 12px;
  margin-bottom: 13px;
  box-shadow: var(--shadow);
}
.scrap.tone-pink { background: linear-gradient(160deg, #FFF8FB 0%, #FFE6F0 100%); }
.scrap.tone-butter { background: linear-gradient(160deg, #FFFDF4 0%, #FFF2C9 100%); }
.scrap.tone-sage { background: linear-gradient(160deg, #F3FEF8 0%, #DCF7EA 100%); }
.scrap.tone-sky { background: linear-gradient(160deg, #F3F9FF 0%, #DFEEFF 100%); }
.scrap.tone-lavender { background: linear-gradient(160deg, #F8F5FF 0%, #EAE2FF 100%); }
html[data-theme="dark"] .scrap,
html[data-theme="dark"] .scrap.tone-pink,
html[data-theme="dark"] .scrap.tone-butter,
html[data-theme="dark"] .scrap.tone-sage,
html[data-theme="dark"] .scrap.tone-sky,
html[data-theme="dark"] .scrap.tone-lavender {
  background: var(--card-fill);
  border-color: var(--glass-edge);
}
.scrap.pinned { border-color: var(--rose); }
.scrap-tape {
  position: absolute;
  top: -6px;
  left: 50%;
  margin-left: -24px;
  width: 48px;
  height: 12px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.78);
  box-shadow: 0 2px 5px rgba(102, 86, 154, 0.16);
  background: repeating-linear-gradient(-45deg, rgba(255, 192, 220, 0.86), rgba(255, 192, 220, 0.86) 5px, rgba(255, 226, 238, 0.86) 5px, rgba(255, 226, 238, 0.86) 10px);
  -webkit-transform: rotate(-2deg);
  transform: rotate(-2deg);
  pointer-events: none;
}
.scrap-tape.tone-butter {
  background: repeating-linear-gradient(-45deg, rgba(252, 222, 130, 0.86), rgba(252, 222, 130, 0.86) 5px, rgba(255, 244, 196, 0.86) 5px, rgba(255, 244, 196, 0.86) 10px);
  -webkit-transform: rotate(2deg);
  transform: rotate(2deg);
}
.scrap-tape.tone-sage {
  background: repeating-linear-gradient(-45deg, rgba(154, 232, 194, 0.86), rgba(154, 232, 194, 0.86) 5px, rgba(210, 248, 228, 0.86) 5px, rgba(210, 248, 228, 0.86) 10px);
  -webkit-transform: rotate(-1.5deg);
  transform: rotate(-1.5deg);
}
.scrap-tape.tone-sky {
  background: repeating-linear-gradient(-45deg, rgba(164, 212, 255, 0.86), rgba(164, 212, 255, 0.86) 5px, rgba(216, 238, 255, 0.86) 5px, rgba(216, 238, 255, 0.86) 10px);
  -webkit-transform: rotate(2.5deg);
  transform: rotate(2.5deg);
}
.scrap-tape.tone-lavender {
  background: repeating-linear-gradient(-45deg, rgba(202, 186, 255, 0.86), rgba(202, 186, 255, 0.86) 5px, rgba(232, 222, 255, 0.86) 5px, rgba(232, 222, 255, 0.86) 10px);
  -webkit-transform: rotate(-2.5deg);
  transform: rotate(-2.5deg);
}
.jrn-hero {
  background: linear-gradient(145deg, #FFF2F7 0%, #FFF9E6 55%, #F2EEFF 100%) !important;
}
html[data-theme="dark"] .jrn-hero { background: var(--card-fill) !important; }
.jrn-title {
  font-size: 15.5px;
  font-weight: 800;
  color: var(--fg);
  margin: 4px 0 6px 0;
  line-height: 1.25;
}
.jrn-body {
  font-size: 14.5px;
  line-height: 1.62;
  color: var(--fg);
}
.jrn-write-toggle {
  display: block;
  width: 100%;
  padding: 9px 14px;
  border-radius: 999px;
  text-align: center;
  font-size: 13.5px;
  font-weight: 800;
  color: #FFFFFF !important;
  background: linear-gradient(180deg, #F893B6 0%, #E46794 100%);
  border: 2px solid rgba(255, 255, 255, 0.78);
  box-shadow: 0 5px 14px -3px rgba(228, 103, 148, 0.45), inset 0 2px 1.5px rgba(255, 255, 255, 0.45);
}
.scrap-thumb {
  width: 100%;
  max-height: 180px;
  object-fit: cover;
  border-radius: 12px;
  margin-bottom: 7px;
  display: block;
}

/* Photos grid */
.photo-grid { display: grid; grid-template-columns: 1fr 1fr; grid-gap: 7px; }
.photo-card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 9px;
  padding: 5px;
  text-align: center;
  min-width: 0;
}
.photo-card img {
  width: 100%;
  height: 110px;
  object-fit: cover;
  border-radius: 6px;
  display: block;
}

/* Rich text & TipTap document viewer */
.rt-body { font-size: 14px; line-height: 1.55; word-wrap: break-word; }
.rt-body h1 { font-size: 18px; margin: 10px 0 5px 0; }
.rt-body h2 { font-size: 15.5px; margin: 8px 0 4px 0; }
.rt-body h3 { font-size: 14px; margin: 7px 0 3px 0; }
.rt-body p { margin: 0 0 7px 0; }
.rt-body ul, .rt-body ol { padding-left: 18px; margin: 5px 0; }
.rt-body ul.task-list { list-style: none; padding-left: 2px; }
.rt-body ul.task-list li { display: flex; align-items: flex-start; margin-bottom: 4px; }
.rt-body .task-box {
  display: inline-block;
  width: 17px; height: 17px;
  border-radius: 4px;
  border: 1.5px solid var(--sage-line);
  margin-right: 7px;
  margin-top: 2px;
  text-align: center;
  line-height: 14px;
  font-size: 11px;
  font-weight: 700;
  flex: 0 0 auto;
}
.rt-body .task-done .task-box { background: var(--good); border-color: var(--good); color: #fff; }
.rt-body .task-done .task-txt { text-decoration: line-through; opacity: 0.65; }
.rt-body blockquote {
  margin: 7px 0;
  padding: 5px 9px;
  border-left: 3px solid var(--rose);
  background: var(--rose-tint);
  color: var(--card-muted);
  border-radius: 0 7px 7px 0;
}
.rt-body hr { border: 0; border-top: 1px solid var(--line); margin: 10px 0; }
.rt-body pre { background: var(--surface-2); padding: 7px; border-radius: 7px; overflow-x: auto; font-size: 12px; }
.rt-body .doc-fig { margin: 8px 0; }
.rt-body .doc-img, .rt-body .rt-img { display: block; width: 100%; border-radius: 8px; margin: 5px 0; }
.tbl-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; margin: 7px 0; }
.doc-tbl, table.simple { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.doc-tbl th, .doc-tbl td, table.simple th, table.simple td {
  border-bottom: 1px solid var(--line);
  padding: 5px 6px;
  text-align: left;
  vertical-align: top;
}
.doc-tbl th, table.simple th { background: var(--surface-2); font-weight: 700; font-size: 11px; color: var(--muted); }

/* Paper document container */
.paper {
  background: #FFFDF9;
  color: #3D2E2A;
  border: 1px solid #E3D6CB;
  border-radius: 12px;
  padding: 12px;
  box-shadow: var(--shadow);
}

/* TradeZella big photo stage + Grade pills */
.tz-stage {
  position: relative;
  background: #1A1514;
  border-radius: 12px;
  overflow: hidden;
  margin-bottom: 9px;
  text-align: center;
}
.tz-stage img {
  display: block;
  width: 100%;
  max-height: 300px;
  object-fit: contain;
  margin: 0 auto;
}
.tz-photo-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 9px;
  background: rgba(26, 21, 20, 0.9);
  color: #fff;
  font-size: 11.5px;
}
.tz-info-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 0;
  border-bottom: 1px solid var(--line);
}
.tz-info-row:last-child { border-bottom: 0; }
.tz-info-k { font-size: 12px; color: var(--card-muted); font-weight: 600; flex: 0 0 84px; padding-right: 6px; }
.tz-info-v { flex: 1; text-align: right; font-weight: 600; font-size: 13px; }

.grade-bar { display: grid; grid-template-columns: repeat(5, 1fr); grid-gap: 4px; margin-top: 6px; }
.grade-btn {
  display: block;
  width: 100%;
  padding: 7px 2px;
  border-radius: 9px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--fg);
  font-size: 11.5px;
  font-weight: 700;
  text-align: center;
}
.grade-btn.on-aplus { background: var(--good); border-color: var(--good); color: #fff; }
.grade-btn.on-b { background: #3F6B50; border-color: #3F6B50; color: #fff; }
.grade-btn.on-mid { background: var(--warn); border-color: var(--warn); color: #fff; }
.grade-btn.on-force { background: var(--rose); border-color: var(--rose); color: #fff; }
.grade-btn.on-f { background: var(--bad); border-color: var(--bad); color: #fff; }

/* MNQ Calculator output banner */
.mnq-out {
  background: var(--surface);
  border: 2px solid var(--rose);
  border-radius: 12px;
  padding: 10px;
  margin-bottom: 9px;
}
.mnq-big { font-size: 26px; font-weight: 800; line-height: 1.1; color: var(--rose); font-variant-numeric: tabular-nums; }
.mnq-banner {
  padding: 8px 10px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 600;
  margin-bottom: 8px;
}
.mnq-lock { background: var(--bad-soft); color: var(--bad); border: 1px solid rgba(179, 38, 30, 0.35); }
.mnq-warn { background: var(--warn-soft); color: var(--warn); border: 1px solid rgba(181, 116, 36, 0.35); }
.mnq-tip { background: var(--good-soft); color: var(--good); border: 1px solid var(--sage-edge); }

/* Chat bubbles */
.chat-box { max-height: 240px; overflow-y: auto; -webkit-overflow-scrolling: touch; margin-bottom: 8px; }
.bubble {
  padding: 8px 10px;
  border-radius: 13px;
  margin-bottom: 6px;
  font-size: 13px;
  white-space: pre-wrap;
  word-wrap: break-word;
  max-width: 90%;
}
.bubble-mino { background: var(--pink-soft); color: var(--fg); }
.bubble-me { background: var(--butter); color: var(--fg); margin-left: auto; }

/* Inline SVG charts */
.svg-chart { display: block; width: 100%; height: auto; }

/* Swatches */
.swatch {
  display: inline-block;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 2px solid rgba(0, 0, 0, 0.15);
  padding: 0;
  vertical-align: middle;
}
.swatch.on { border: 3px solid var(--fg); }

/* Scene picker tiles */
.scene-grid { display: grid; grid-template-columns: 1fr 1fr; grid-gap: 7px; }
.scene-tile {
  display: block;
  width: 100%;
  padding: 5px;
  border-radius: 11px;
  border: 2px solid transparent;
  background: var(--surface-2);
  text-align: left;
  min-width: 0;
}
.scene-tile.on { border-color: var(--rose); background: var(--pink-soft); }
.scene-tile img { display: block; width: 100%; height: 58px; object-fit: cover; border-radius: 7px; margin-bottom: 4px; }

/* Compact Bottom Navigation Bar pinned as flex footer inside #classic-app (never floats on iOS 12 portrait scroll!) */
.bnav {
  position: relative;
  flex: 0 0 auto;
  flex-shrink: 0;
  z-index: 30;
  width: 100%;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  background: linear-gradient(180deg, #FFFFFF 0%, #F7F4FD 100%);
  border-top: 2px solid rgba(255, 255, 255, 0.96);
  box-shadow: 0 -6px 20px rgba(102, 86, 154, 0.14);
  padding: 5px 5px 6px 5px;
  padding-bottom: calc(6px + env(safe-area-inset-bottom, 0px));
  -webkit-transform: translate3d(0, 0, 0);
  transform: translate3d(0, 0, 0);
}
html[data-theme="dark"] .bnav {
  background: var(--surface);
  border-top-color: var(--line);
}
.bnav-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border: 1.5px solid transparent;
  background: transparent;
  color: var(--muted);
  font-size: 10px;
  font-weight: 700;
  padding: 4px 2px;
  border-radius: 13px;
}
.bnav-item svg { margin-bottom: 2px; }
.bnav-item.active {
  color: #B4456E;
  background: linear-gradient(180deg, #FFF5F9 0%, #FFD9E8 100%);
  border-color: rgba(255, 255, 255, 0.94);
  box-shadow: var(--pill-shadow);
}
html[data-theme="dark"] .bnav-item.active {
  color: var(--rose);
  background: var(--pink-soft);
  border-color: var(--glass-edge);
}

/* More bottom sheet */
.sheet-bg {
  position: fixed;
  top: 0; right: 0; bottom: 0; left: 0;
  z-index: 40;
  background: rgba(34, 26, 52, 0.42);
}
.sheet {
  position: fixed;
  left: 0; right: 0; bottom: 0;
  z-index: 41;
  max-height: 82%;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  background: linear-gradient(180deg, #FFFFFF 0%, #F7F3FE 100%);
  color: var(--fg);
  border-top: 2.5px solid #FFFFFF;
  border-radius: 22px 22px 0 0;
  padding: 13px 13px 20px 13px;
  box-shadow: 0 -10px 28px rgba(42, 32, 72, 0.24);
}
html[data-theme="dark"] .sheet { background: var(--surface); border-top-color: var(--glass-edge); }
.sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
.more-grid { display: grid; grid-template-columns: repeat(3, 1fr); grid-gap: 8px; }
.more-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 11px 4px;
  border-radius: 16px;
  border: 2px solid rgba(255, 255, 255, 0.96);
  background: linear-gradient(180deg, #FFFFFF 0%, #F2EEFD 100%);
  box-shadow: var(--pill-shadow);
  color: var(--fg);
  font-size: 11px;
  font-weight: 700;
  text-align: center;
}
html[data-theme="dark"] .more-tile { background: var(--surface-2); border-color: var(--glass-edge); }
.more-tile svg { margin-bottom: 4px; color: var(--rose); }
.more-tile.active {
  background: linear-gradient(180deg, #FFF3F8 0%, #FFD5E6 100%);
  border-color: var(--rose);
  color: #9E345D;
}
.sheet-foot { margin-top: 12px; padding-top: 9px; border-top: 1px solid var(--line); text-align: right; }

/* Login screen */
.login-wrap { min-height: 80%; padding-top: 32px; }
.login-card { max-width: 320px; margin: 0 auto; }

/* Collapsible details summary styling */
details > summary { list-style: none; cursor: pointer; font-weight: 700; font-size: 13px; color: var(--rose); padding: 4px 0; }
details > summary::-webkit-details-marker { display: none; }
`;

export async function GET() {
  return new Response(CLASSIC_CSS, {
    status: 200,
    headers: {
      "content-type": "text/css; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
