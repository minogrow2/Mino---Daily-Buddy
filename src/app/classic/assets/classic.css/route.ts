// Strictly Safari 12 (iOS 12) compatible CSS for Willow Classic, tuned for the 320x568 iPhone 5s screen.
// Rules: NO @layer, NO @property, NO color-mix(), NO inset, NO aspect-ratio, NO :where/:is, NO clamp(), NO flex gap.

const CLASSIC_CSS = `
:root {
  --bg: #F3F5FD;
  --surface: #FFFFFF;
  --surface-2: #F1F0FA;
  --fg: #2B2735;
  --muted: #6C6580;
  --line: rgba(114, 102, 160, 0.16);
  --pink: #FFD6E5;
  --pink-soft: #FFF0F6;
  --rose: #DF648E;
  --rose-ink: #FFFFFF;
  --rose-tint: rgba(223, 100, 142, 0.14);
  --butter: #FFF3C4;
  --butter-deep: #E5B63A;
  --good: #3B9B72;
  --good-soft: rgba(59, 155, 114, 0.16);
  --warn: #C67C22;
  --warn-soft: rgba(235, 192, 92, 0.24);
  --bad: #C43B4B;
  --bad-soft: rgba(196, 59, 75, 0.14);
  --sage: #6EC49C;
  --sage-line: #4EA880;
  --sage-edge: rgba(114, 102, 160, 0.22);
  --fill-soft: rgba(188, 224, 255, 0.34);
  --fill-deep: rgba(154, 198, 245, 0.56);
  --glass: rgba(255, 255, 255, 0.88);
  --glass-strong: rgba(255, 255, 255, 0.96);
  --glass-edge: rgba(255, 255, 255, 0.92);
  --card-fill: rgba(255, 255, 255, 0.90);
  --card-ink: #2B2735;
  --card-muted: #6C6580;
  --shadow: 0 6px 18px rgba(104, 88, 152, 0.13), inset 0 2px 0 rgba(255, 255, 255, 0.95);
  --hp0: rgba(234, 232, 248, 0.72);
  --hp1: #FFDCE9;
  --hp2: #FBB4CE;
  --hp3: #F186AE;
  --hp4: #DF648E;
  --radius: 18px;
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
  --rose-ink: #241926;
  --rose-tint: rgba(246, 155, 185, 0.18);
  --butter: #4D4124;
  --butter-deep: #F0C75E;
  --good: #86D6AE;
  --good-soft: rgba(134, 214, 174, 0.20);
  --warn: #F0B870;
  --warn-soft: rgba(240, 184, 112, 0.22);
  --bad: #F48F98;
  --bad-soft: rgba(244, 143, 152, 0.20);
  --sage: #8ED4B2;
  --sage-line: #76BE9C;
  --sage-edge: rgba(192, 182, 232, 0.24);
  --fill-soft: rgba(94, 86, 134, 0.44);
  --fill-deep: rgba(114, 102, 168, 0.64);
  --glass: rgba(37, 33, 52, 0.86);
  --glass-strong: rgba(37, 33, 52, 0.96);
  --glass-edge: rgba(255, 255, 255, 0.14);
  --card-fill: rgba(37, 33, 52, 0.90);
  --card-ink: #F5F2FC;
  --card-muted: #B6AECB;
  --shadow: 0 6px 18px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  --hp0: rgba(58, 52, 82, 0.68);
  --hp1: rgba(124, 78, 108, 0.80);
  --hp2: rgba(168, 94, 132, 0.86);
  --hp3: rgba(212, 118, 156, 0.92);
  --hp4: rgba(246, 155, 185, 0.96);
}

* {
  box-sizing: border-box;
  -webkit-tap-highlight-color: rgba(169, 83, 95, 0.14);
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
h1 { font-size: 19px; font-weight: 700; line-height: 1.2; }
h2 { font-size: 15.5px; font-weight: 700; line-height: 1.25; }
h3 { font-size: 14px; font-weight: 700; line-height: 1.3; }
button, input, select, textarea { font-family: inherit; color: inherit; }
button { cursor: pointer; }
img { max-width: 100%; height: auto; }

/* Slim AJAX progress bar */
#classic-bar {
  position: fixed;
  top: 0; left: 0;
  width: 0;
  height: 2.5px;
  background: var(--rose);
  z-index: 99;
  opacity: 0;
  transition: width 0.25s ease, opacity 0.2s ease;
  pointer-events: none;
}
#classic-bar.busy { width: 72%; opacity: 1; }
#classic-bar.done { width: 100%; opacity: 0; }

/* Fixed scene backdrop (iOS 12-safe top/right/bottom/left) */
#scene {
  position: fixed;
  top: 0; right: 0; bottom: 0; left: 0;
  z-index: 0;
  background-color: var(--bg);
  background-image: linear-gradient(155deg, #E8F3FF 0%, #FFF0F7 48%, #EFEAFF 100%);
  background-size: cover;
  background-position: center center;
  background-repeat: no-repeat;
  pointer-events: none;
}
html[data-theme="dark"] #scene {
  background-image: linear-gradient(155deg, #1A1726 0%, #241C31 50%, #1B1C2E 100%);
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
  padding: 6px 8px 18px 8px;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  padding: 4px 2px;
}
.brand {
  font-size: 20px;
  font-weight: 800;
  color: var(--rose);
  letter-spacing: 0.01em;
  text-shadow: 0 1px 10px var(--glass-strong);
}

/* Flash banners */
.flash {
  padding: 8px 10px;
  border-radius: 12px;
  margin-bottom: 8px;
  font-size: 12.5px;
  font-weight: 600;
}
.flash-ok { background: var(--good-soft); color: var(--good); border: 1px solid var(--sage-edge); }
.flash-err { background: var(--bad-soft); color: var(--bad); border: 1px solid rgba(196, 59, 75, 0.35); }

/* Dreamy pastel 3D bubble cards */
.card {
  background: var(--card-fill);
  color: var(--card-ink);
  border: 2px solid var(--glass-edge);
  border-radius: var(--radius);
  padding: 10px 11px;
  margin-bottom: 10px;
  box-shadow: var(--shadow);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  overflow: hidden;
}
.card.soft { background: var(--pink-soft); color: var(--fg); }
.card.butter { background: var(--butter); color: var(--fg); }
.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  margin-bottom: 8px;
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

/* Buttons */
.btn {
  display: inline-block;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--fg);
  border-radius: 999px;
  padding: 7px 12px;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.2;
  text-align: center;
  -webkit-appearance: none;
}
.btn-primary { background: var(--rose); border-color: var(--rose); color: var(--rose-ink); }
.btn-sage { background: var(--good); border-color: var(--good); color: #fff; }
.btn-soft { background: var(--pink-soft); border-color: transparent; color: var(--rose); }
.btn-danger { color: var(--bad); border-color: rgba(179, 38, 30, 0.35); background: var(--surface); }
.btn-ghost { background: transparent; border-color: transparent; color: var(--muted); padding: 5px 7px; }
.btn-sm { padding: 5px 10px; font-size: 12px; }
.btn-xs { padding: 4px 8px; font-size: 11px; }
.btn-block { display: block; width: 100%; }

/* Inputs (16px minimum prevents Safari 12 forced auto-zoom; max-width prevents 320px overflow!) */
.inp, select.inp, textarea.inp {
  display: block;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  font-size: 16px;
  line-height: 1.3;
  padding: 7px 9px;
  border-radius: 10px;
  border: 1px solid var(--sage-edge);
  background: var(--surface);
  color: var(--fg);
  -webkit-appearance: none;
}
select.inp {
  background-image: linear-gradient(45deg, transparent 50%, var(--muted) 50%), linear-gradient(135deg, var(--muted) 50%, transparent 50%);
  background-position: calc(100% - 13px) 50%, calc(100% - 8px) 50%;
  background-size: 5px 5px, 5px 5px;
  background-repeat: no-repeat;
  padding-right: 24px;
}
textarea.inp { min-height: 76px; resize: vertical; }
.lbl {
  display: block;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--card-muted);
  margin-bottom: 3px;
}
.field { margin-bottom: 8px; min-width: 0; }

/* Tags & Badges */
.tag {
  display: inline-block;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  background: var(--fill-soft);
  color: var(--fg);
}
.tag-rose { background: var(--pink); color: var(--rose); }
.tag-good { background: var(--good-soft); color: var(--good); }
.tag-warn { background: var(--warn-soft); color: var(--warn); }
.tag-bad { background: var(--bad-soft); color: var(--bad); }
.tag-butter { background: var(--butter); color: var(--fg); }

.day-chips { display: flex; flex-wrap: wrap; margin-bottom: 8px; }
.day-chip {
  font-size: 11px;
  font-weight: 600;
  padding: 4px 8px;
  margin-right: 5px;
  margin-bottom: 5px;
  border-radius: 999px;
  background: var(--fill-soft);
  border: 1px dashed var(--sage-edge);
}

/* Tabs (scrollable horizontal pill bar) */
.tabs {
  display: flex;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  padding-bottom: 3px;
  margin-bottom: 8px;
}
.tab {
  flex: 0 0 auto;
  display: inline-block;
  padding: 6px 10px;
  margin-right: 5px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  background: var(--glass-strong);
  border: 1px solid var(--line);
  color: var(--fg);
  white-space: nowrap;
}
.tab.active {
  background: var(--rose);
  border-color: var(--rose);
  color: var(--rose-ink);
}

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
  border-radius: 7px;
  border: 1.5px solid var(--sage-edge);
  background: var(--fill-soft);
  color: transparent;
  font-size: 14px;
  font-weight: 700;
  line-height: 22px;
  text-align: center;
  padding: 0;
  flex: 0 0 auto;
}
.chk-btn.on {
  background: var(--good);
  border-color: var(--good);
  color: #fff;
}
.star-btn {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 16px;
  line-height: 26px;
  text-align: center;
  padding: 0;
  flex: 0 0 auto;
}
.star-btn.on { color: var(--butter-deep); }

/* Progress bars */
.bar {
  height: 8px;
  border-radius: 999px;
  background: var(--surface-2);
  overflow: hidden;
}
.bar > i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--pink), var(--rose));
}
.bar.good-bar > i { background: var(--good); }
.bar.butter-bar > i { background: var(--butter-deep); }

/* Stat boxes */
.stat {
  background: var(--surface-2);
  border: 1px solid var(--line);
  border-radius: 11px;
  padding: 8px 9px;
  min-width: 0;
}
.stat-v {
  font-size: 16px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
  word-wrap: break-word;
}
.stat-k { font-size: 10.5px; color: var(--muted); }

/* Home Hero */
.hero-chip {
  background: var(--glass);
  border: 1px solid var(--glass-edge);
  border-radius: 16px;
  padding: 11px 13px;
  margin-bottom: 10px;
  box-shadow: var(--shadow);
  -webkit-backdrop-filter: blur(10px);
}
.hero-time {
  font-size: 28px;
  font-weight: 800;
  line-height: 1.06;
  color: var(--rose);
  font-variant-numeric: tabular-nums;
}
.hero-greet { font-size: 16.5px; font-weight: 700; margin-top: 2px; }

/* Weekly goals 7-day dots (fits 320px comfortably!) */
.wk-goal {
  padding: 8px 0;
  border-top: 1px dashed var(--line);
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
  width: 8px; height: 8px;
  border-radius: 50%;
  margin-right: 5px;
  vertical-align: middle;
}
.wk-days { display: grid; grid-template-columns: repeat(7, 1fr); grid-gap: 2px; }
.wk-day { text-align: center; min-width: 0; }
.wk-dow { display: block; font-size: 9.5px; color: var(--card-muted); margin-bottom: 2px; }
.wk-circle {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 1.5px dashed var(--sage-edge);
  background: var(--fill-soft);
  color: #3D2E2A;
  font-size: 11px;
  font-weight: 700;
  line-height: 22px;
  padding: 0;
  margin: 0 auto;
  display: block;
}
.wk-circle.on { border: 1.5px solid transparent; color: #3D2E2A; }
.wk-circle.today { box-shadow: 0 0 0 1.5px var(--fg); }

/* Mood grid (3 cols on 320px iPhone 5s) */
.mood-grid { display: grid; grid-template-columns: repeat(3, 1fr); grid-gap: 5px; }
.mood-grid > * { min-width: 0; }
.mood-btn {
  display: block;
  width: 100%;
  padding: 7px 3px;
  border-radius: 11px;
  border: 1.5px solid transparent;
  background: var(--fill-soft);
  color: var(--fg);
  text-align: center;
  font-size: 11px;
  font-weight: 600;
}
.mood-btn.on {
  background: var(--fill-deep);
  border: 2px dashed var(--sage-line);
  font-weight: 700;
}
.mood-btn svg { display: block; margin: 0 auto 3px auto; }

/* Me Time chips */
.me-grid { display: grid; grid-template-columns: 1fr 1fr; grid-gap: 6px; }
.me-grid > * { min-width: 0; }
.me-chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 38px;
  padding: 7px 9px;
  border-radius: 11px;
  border: 1px solid var(--sage-edge);
  background: var(--fill-soft);
  color: var(--fg);
  font-size: 12.5px;
  font-weight: 600;
  text-align: left;
}
.me-chip.on {
  background: var(--fill-deep);
  border-color: var(--sage-line);
  font-weight: 700;
}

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
  background: var(--card-fill);
  border: 1px solid var(--glass-edge);
  border-radius: 14px;
  overflow: hidden;
  margin-bottom: 10px;
  box-shadow: var(--shadow);
  color: var(--card-ink);
}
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
  top: 7px; left: 7px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--glass-strong);
  color: var(--fg);
  font-size: 10.5px;
  font-weight: 700;
}
.goal-body { padding: 10px 11px; border-top: 3px solid var(--rose); }
.ring-box { position: relative; flex: 0 0 auto; margin-right: 10px; }
.ring-txt {
  position: absolute;
  top: 0; right: 0; bottom: 0; left: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 700;
}

/* Scrapbook cards */
.scrap {
  background: var(--surface);
  border: 1px solid var(--sage-edge);
  border-radius: 8px 8px 16px 8px;
  padding: 10px;
  margin-bottom: 8px;
  box-shadow: 0 3px 10px rgba(61, 46, 42, 0.07);
}
.scrap.pinned { border-color: var(--rose); }
.scrap-thumb {
  width: 100%;
  max-height: 180px;
  object-fit: cover;
  border-radius: 7px;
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
  background: var(--surface);
  border-top: 1px solid var(--line);
  padding: 5px 3px 6px 3px;
  padding-bottom: calc(6px + env(safe-area-inset-bottom, 0px));
  -webkit-transform: translate3d(0, 0, 0);
  transform: translate3d(0, 0, 0);
}
.bnav-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 10px;
  font-weight: 600;
  padding: 4px 1px;
  border-radius: 9px;
}
.bnav-item svg { margin-bottom: 2px; }
.bnav-item.active { color: var(--rose); background: var(--pink-soft); }

/* More bottom sheet */
.sheet-bg {
  position: fixed;
  top: 0; right: 0; bottom: 0; left: 0;
  z-index: 40;
  background: rgba(30, 20, 18, 0.42);
}
.sheet {
  position: fixed;
  left: 0; right: 0; bottom: 0;
  z-index: 41;
  max-height: 82%;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  background: var(--surface);
  color: var(--fg);
  border-radius: 18px 18px 0 0;
  padding: 12px 12px 18px 12px;
  box-shadow: 0 -6px 24px rgba(0, 0, 0, 0.25);
}
.sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
.more-grid { display: grid; grid-template-columns: repeat(3, 1fr); grid-gap: 7px; }
.more-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 10px 4px;
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--fg);
  font-size: 11px;
  font-weight: 600;
  text-align: center;
}
.more-tile svg { margin-bottom: 4px; }
.more-tile.active { background: var(--pink-soft); color: var(--rose); }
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
