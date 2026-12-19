// Strictly Safari 12 (iOS 12) compatible CSS for Willow Classic.
// Rules: NO @layer, NO @property, NO color-mix(), NO inset, NO aspect-ratio, NO :where/:is, NO clamp(), NO flex gap.

const CLASSIC_CSS = `
:root {
  --bg: #FBF6EF;
  --surface: #FFFDF9;
  --surface-2: #F8F0E8;
  --fg: #3D2E2A;
  --muted: #7C6B68;
  --line: #E3D6CB;
  --pink: #F7D4D9;
  --pink-soft: #FBE9EC;
  --rose: #A9535F;
  --rose-ink: #FFFFFF;
  --rose-tint: rgba(169, 83, 95, 0.14);
  --butter: #FBEFB8;
  --butter-deep: #E2BE5E;
  --good: #3F6B50;
  --good-soft: rgba(110, 156, 126, 0.18);
  --warn: #B57424;
  --warn-soft: rgba(226, 190, 94, 0.28);
  --bad: #B3261E;
  --bad-soft: rgba(179, 38, 30, 0.14);
  --sage: #7E9B7C;
  --sage-line: #5F7D5E;
  --sage-edge: rgba(95, 125, 94, 0.42);
  --fill-soft: rgba(166, 194, 159, 0.30);
  --fill-deep: rgba(134, 168, 132, 0.56);
  --glass: rgba(250, 248, 241, 0.80);
  --glass-strong: rgba(255, 253, 249, 0.94);
  --glass-edge: rgba(255, 255, 255, 0.72);
  --card-fill: rgba(250, 248, 241, 0.82);
  --card-ink: #3D2E2A;
  --card-muted: #7C6B68;
  --shadow: 0 4px 16px rgba(61, 46, 42, 0.09);
  --hp0: rgba(251, 227, 232, 0.55);
  --hp1: rgba(243, 188, 200, 0.78);
  --hp2: rgba(232, 141, 160, 0.85);
  --hp3: rgba(207, 95, 120, 0.90);
  --hp4: rgba(158, 62, 86, 0.94);
  --radius: 16px;
}

html[data-theme="dark"] {
  --bg: #211A18;
  --surface: #2C2320;
  --surface-2: #362C28;
  --fg: #F5ECE6;
  --muted: #B8A7A1;
  --line: #4C3E38;
  --pink: #5B3F47;
  --pink-soft: #3E2C30;
  --rose: #F0A1AE;
  --rose-ink: #2A1E22;
  --rose-tint: rgba(240, 161, 174, 0.18);
  --butter: #4F4322;
  --butter-deep: #E2BE5E;
  --good: #9CC7A9;
  --good-soft: rgba(156, 199, 169, 0.20);
  --warn: #E7B070;
  --warn-soft: rgba(231, 176, 112, 0.22);
  --bad: #F28B82;
  --bad-soft: rgba(242, 139, 130, 0.20);
  --sage: #9DBB98;
  --sage-line: #86A584;
  --sage-edge: rgba(134, 165, 132, 0.45);
  --fill-soft: rgba(63, 88, 64, 0.48);
  --fill-deep: rgba(79, 110, 79, 0.72);
  --glass: rgba(36, 40, 38, 0.78);
  --glass-strong: rgba(36, 30, 28, 0.95);
  --glass-edge: rgba(255, 255, 255, 0.12);
  --card-fill: rgba(36, 40, 38, 0.82);
  --card-ink: #F5ECE6;
  --card-muted: #B8A7A1;
  --shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
  --hp0: rgba(62, 44, 48, 0.65);
  --hp1: rgba(106, 69, 80, 0.80);
  --hp2: rgba(149, 86, 106, 0.85);
  --hp3: rgba(190, 110, 133, 0.90);
  --hp4: rgba(232, 150, 169, 0.94);
}

* {
  box-sizing: border-box;
  -webkit-tap-highlight-color: rgba(169, 83, 95, 0.15);
}

html, body {
  margin: 0;
  padding: 0;
  min-height: 100%;
  background: var(--bg);
  color: var(--fg);
  font-family: -apple-system, "SF Pro Rounded", "Helvetica Neue", Arial, sans-serif;
  font-size: 15px;
  line-height: 1.48;
  -webkit-font-smoothing: antialiased;
  overflow-x: hidden;
}

a { color: var(--rose); text-decoration: none; }
h1, h2, h3, h4, p { margin: 0; }
h1 { font-size: 22px; font-weight: 700; line-height: 1.2; }
h2 { font-size: 17px; font-weight: 700; line-height: 1.25; }
h3 { font-size: 15px; font-weight: 700; line-height: 1.3; }
button, input, select, textarea { font-family: inherit; color: inherit; }
button { cursor: pointer; }
img { max-width: 100%; height: auto; }

/* Fixed scene backdrop (iOS 12-safe top/right/bottom/left) */
#scene {
  position: fixed;
  top: 0; right: 0; bottom: 0; left: 0;
  z-index: 0;
  background-color: var(--bg);
  background-size: cover;
  background-position: center center;
  background-repeat: no-repeat;
  pointer-events: none;
}
#scene-scrim {
  position: absolute;
  top: 0; right: 0; bottom: 0; left: 0;
  background: linear-gradient(180deg, rgba(251, 246, 239, 0.14) 0%, rgba(251, 246, 239, 0.56) 72%);
}
html[data-theme="dark"] #scene-scrim {
  background: linear-gradient(180deg, rgba(24, 20, 18, 0.28) 0%, rgba(24, 20, 18, 0.72) 72%);
}

/* Main container */
.wrap {
  position: relative;
  z-index: 1;
  max-width: 680px;
  margin: 0 auto;
  padding: 10px 10px 88px 10px;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  padding: 6px 4px;
}
.brand {
  font-size: 21px;
  font-weight: 800;
  color: var(--rose);
  letter-spacing: 0.01em;
  text-shadow: 0 1px 10px var(--glass-strong);
}
.topbar-r {
  display: flex;
  align-items: center;
}
.top-pill {
  display: inline-block;
  padding: 5px 10px;
  margin-left: 6px;
  border-radius: 999px;
  background: var(--glass-strong);
  border: 1px solid var(--glass-edge);
  color: var(--fg);
  font-size: 12px;
  font-weight: 600;
}

/* Flash banners */
.flash {
  padding: 10px 12px;
  border-radius: 12px;
  margin-bottom: 10px;
  font-size: 13px;
  font-weight: 600;
}
.flash-ok { background: var(--good-soft); color: var(--good); border: 1px solid var(--sage-edge); }
.flash-err { background: var(--bad-soft); color: var(--bad); border: 1px solid rgba(179, 38, 30, 0.35); }

/* Frosted cards */
.card {
  background: var(--card-fill);
  color: var(--card-ink);
  border: 1px solid var(--glass-edge);
  border-radius: var(--radius);
  padding: 13px;
  margin-bottom: 12px;
  box-shadow: var(--shadow);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
}
.card.soft { background: var(--pink-soft); color: var(--fg); }
.card.butter { background: var(--butter); color: var(--fg); }
.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.card-head h2, .card-head h3 { margin-right: 8px; }

.eyebrow {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--card-muted);
  display: block;
  margin-bottom: 3px;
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
.mt12 { margin-top: 12px; }
.mb8 { margin-bottom: 8px; }
.mb12 { margin-bottom: 12px; }

.row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
}
.row > * { margin-right: 6px; margin-bottom: 6px; }
.row > *:last-child { margin-right: 0; }
.between {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.nowrap { flex-wrap: nowrap; }

/* CSS Grid (Safari 12 supports grid-gap!) */
.g2 { display: grid; grid-template-columns: 1fr 1fr; grid-gap: 8px; }
.g3 { display: grid; grid-template-columns: 1fr 1fr 1fr; grid-gap: 7px; }
.g4 { display: grid; grid-template-columns: repeat(4, 1fr); grid-gap: 6px; }
.stack > * { margin-bottom: 8px; }
.stack > *:last-child { margin-bottom: 0; }

/* Buttons */
.btn {
  display: inline-block;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--fg);
  border-radius: 999px;
  padding: 8px 13px;
  font-size: 13.5px;
  font-weight: 600;
  line-height: 1.2;
  text-align: center;
  -webkit-appearance: none;
}
.btn-primary { background: var(--rose); border-color: var(--rose); color: var(--rose-ink); }
.btn-sage { background: var(--good); border-color: var(--good); color: #fff; }
.btn-soft { background: var(--pink-soft); border-color: transparent; color: var(--rose); }
.btn-danger { color: var(--bad); border-color: rgba(179, 38, 30, 0.35); background: var(--surface); }
.btn-ghost { background: transparent; border-color: transparent; color: var(--muted); padding: 6px 8px; }
.btn-sm { padding: 5px 10px; font-size: 12px; }
.btn-xs { padding: 4px 8px; font-size: 11px; }
.btn-block { display: block; width: 100%; }

/* Inputs (16px minimum prevents Safari 12 forced auto-zoom!) */
.inp, select.inp, textarea.inp {
  display: block;
  width: 100%;
  font-size: 16px;
  line-height: 1.35;
  padding: 8px 10px;
  border-radius: 12px;
  border: 1px solid var(--sage-edge);
  background: var(--surface);
  color: var(--fg);
  -webkit-appearance: none;
}
select.inp {
  background-image: linear-gradient(45deg, transparent 50%, var(--muted) 50%), linear-gradient(135deg, var(--muted) 50%, transparent 50%);
  background-position: calc(100% - 14px) 50%, calc(100% - 9px) 50%;
  background-size: 5px 5px, 5px 5px;
  background-repeat: no-repeat;
  padding-right: 26px;
}
textarea.inp { min-height: 84px; resize: vertical; }
.lbl {
  display: block;
  font-size: 12px;
  font-weight: 600;
  color: var(--card-muted);
  margin-bottom: 4px;
}
.field { margin-bottom: 9px; }

/* Tags & Badges */
.tag {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: var(--fill-soft);
  color: var(--fg);
}
.tag-rose { background: var(--pink); color: var(--rose); }
.tag-good { background: var(--good-soft); color: var(--good); }
.tag-warn { background: var(--warn-soft); color: var(--warn); }
.tag-bad { background: var(--bad-soft); color: var(--bad); }
.tag-butter { background: var(--butter); color: var(--fg); }

/* Tabs (scrollable horizontal pill bar) */
.tabs {
  display: flex;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  padding-bottom: 4px;
  margin-bottom: 10px;
}
.tab {
  flex: 0 0 auto;
  display: inline-block;
  padding: 7px 12px;
  margin-right: 6px;
  border-radius: 999px;
  font-size: 12.5px;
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
  padding: 8px 0;
  border-bottom: 1px solid var(--line);
}
.item:last-child { border-bottom: 0; }
.item-grow { flex: 1; min-width: 0; word-wrap: break-word; padding: 0 8px; }
.item.done .item-grow { text-decoration: line-through; color: var(--card-muted); }

.chk-btn {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 1.5px solid var(--sage-edge);
  background: var(--fill-soft);
  color: transparent;
  font-size: 15px;
  font-weight: 700;
  line-height: 24px;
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
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 17px;
  line-height: 28px;
  text-align: center;
  padding: 0;
  flex: 0 0 auto;
}
.star-btn.on { color: var(--butter-deep); }

/* Progress bars */
.bar {
  height: 9px;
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
  border-radius: 12px;
  padding: 9px 10px;
}
.stat-v {
  font-size: 18px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}
.stat-k { font-size: 11px; color: var(--muted); }

/* Home Hero */
.hero-chip {
  background: var(--glass);
  border: 1px solid var(--glass-edge);
  border-radius: 18px;
  padding: 14px 16px;
  margin-bottom: 12px;
  box-shadow: var(--shadow);
  -webkit-backdrop-filter: blur(12px);
}
.hero-time {
  font-size: 32px;
  font-weight: 800;
  line-height: 1.08;
  color: var(--rose);
  font-variant-numeric: tabular-nums;
}
.hero-greet { font-size: 18px; font-weight: 700; margin-top: 3px; }

/* Weekly goals 7-day dots */
.wk-goal {
  padding: 9px 0;
  border-top: 1px dashed var(--line);
}
.wk-goal:first-child { border-top: 0; padding-top: 2px; }
.wk-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}
.wk-name { font-weight: 700; font-size: 13.5px; color: var(--card-ink); }
.wk-dot-tint {
  display: inline-block;
  width: 9px; height: 9px;
  border-radius: 50%;
  margin-right: 6px;
  vertical-align: middle;
}
.wk-days { display: grid; grid-template-columns: repeat(7, 1fr); grid-gap: 3px; }
.wk-day { text-align: center; }
.wk-dow { display: block; font-size: 10px; color: var(--card-muted); margin-bottom: 2px; }
.wk-circle {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 1.5px dashed var(--sage-edge);
  background: var(--fill-soft);
  color: #3D2E2A;
  font-size: 12px;
  font-weight: 700;
  line-height: 24px;
  padding: 0;
  margin: 0 auto;
  display: block;
}
.wk-circle.on { border: 1.5px solid transparent; color: #3D2E2A; }
.wk-circle.today { box-shadow: 0 0 0 2px var(--fg); }

/* Mood grid (3 cols on 320px iPhone 5s) */
.mood-grid { display: grid; grid-template-columns: repeat(3, 1fr); grid-gap: 6px; }
.mood-btn {
  display: block;
  width: 100%;
  padding: 9px 4px;
  border-radius: 13px;
  border: 1.5px solid transparent;
  background: var(--fill-soft);
  color: var(--fg);
  text-align: center;
  font-size: 11.5px;
  font-weight: 600;
}
.mood-btn.on {
  background: var(--fill-deep);
  border: 2px dashed var(--sage-line);
  font-weight: 700;
}
.mood-btn svg { display: block; margin: 0 auto 4px auto; }

/* Me Time chips */
.me-grid { display: grid; grid-template-columns: 1fr 1fr; grid-gap: 7px; }
.me-chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 42px;
  padding: 8px 10px;
  border-radius: 12px;
  border: 1px solid var(--sage-edge);
  background: var(--fill-soft);
  color: var(--fg);
  font-size: 13px;
  font-weight: 600;
  text-align: left;
}
.me-chip.on {
  background: var(--fill-deep);
  border-color: var(--sage-line);
  font-weight: 700;
}

/* Calendar grids (no aspect-ratio needed!) */
.cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); grid-gap: 4px; }
.cal-dow { font-size: 10px; color: var(--card-muted); text-align: center; padding-bottom: 2px; font-weight: 700; }
.cal-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 40px;
  border-radius: 10px;
  background: var(--fill-soft);
  color: var(--fg);
  font-size: 12.5px;
  font-weight: 600;
  text-align: center;
  padding: 2px;
}
.cal-cell.blank { background: transparent; }
.cal-cell.today { box-shadow: inset 0 0 0 1.5px var(--fg); }
.cal-cell.selected { background: var(--rose); color: var(--rose-ink); }
.cal-cell.l1 { background: var(--hp1); }
.cal-cell.l2 { background: var(--hp2); }
.cal-cell.l3 { background: var(--hp3); color: #fff; }
.cal-cell.l4 { background: var(--hp4); color: #fff; }
.cal-cell.pnl-pos { background: var(--good-soft); color: var(--good); }
.cal-cell.pnl-neg { background: var(--bad-soft); color: var(--bad); }
.cal-dots { display: flex; justify-content: center; margin-top: 2px; height: 5px; }
.cal-dot { width: 4px; height: 4px; border-radius: 50%; margin: 0 1px; display: inline-block; }
.cal-dot.t { background: #E2BE5E; }
.cal-dot.e { background: #8FB8D8; }
.cal-dot.m { background: #F0A1AE; }
.cal-dot.a { background: #6E9C7E; }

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
.heat-c.future { opacity: 0.3; }

/* Goal tiles */
.goal-tile {
  display: block;
  background: var(--card-fill);
  border: 1px solid var(--glass-edge);
  border-radius: 16px;
  overflow: hidden;
  margin-bottom: 12px;
  box-shadow: var(--shadow);
  color: var(--card-ink);
}
.goal-pic-wrap {
  position: relative;
  width: 100%;
  padding-top: 52%;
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
  color: var(--fg);
  font-size: 11px;
  font-weight: 700;
}
.goal-body { padding: 12px 13px; border-top: 3px solid var(--rose); }
.ring-box { position: relative; flex: 0 0 auto; margin-right: 12px; }
.ring-txt {
  position: absolute;
  top: 0; right: 0; bottom: 0; left: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  font-weight: 700;
}

/* Scrapbook cards */
.scrap {
  background: var(--surface);
  border: 1px solid var(--sage-edge);
  border-radius: 8px 8px 18px 8px;
  padding: 12px;
  margin-bottom: 10px;
  box-shadow: 0 4px 12px rgba(61, 46, 42, 0.08);
}
.scrap.pinned { border-color: var(--rose); }
.scrap-thumb {
  width: 100%;
  max-height: 200px;
  object-fit: cover;
  border-radius: 8px;
  margin-bottom: 8px;
  display: block;
}

/* Photos grid */
.photo-grid { display: grid; grid-template-columns: 1fr 1fr; grid-gap: 8px; }
.photo-card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 6px;
  text-align: center;
}
.photo-card img {
  width: 100%;
  height: 120px;
  object-fit: cover;
  border-radius: 6px;
  display: block;
}

/* Rich text & TipTap document viewer */
.rt-body { font-size: 14.5px; line-height: 1.6; word-wrap: break-word; }
.rt-body h1 { font-size: 20px; margin: 12px 0 6px 0; }
.rt-body h2 { font-size: 17px; margin: 10px 0 5px 0; }
.rt-body h3 { font-size: 15px; margin: 8px 0 4px 0; }
.rt-body p { margin: 0 0 8px 0; }
.rt-body ul, .rt-body ol { padding-left: 20px; margin: 6px 0; }
.rt-body ul.task-list { list-style: none; padding-left: 2px; }
.rt-body ul.task-list li { display: flex; align-items: flex-start; margin-bottom: 5px; }
.rt-body .task-box {
  display: inline-block;
  width: 18px; height: 18px;
  border-radius: 4px;
  border: 1.5px solid var(--sage-line);
  margin-right: 8px;
  margin-top: 2px;
  text-align: center;
  line-height: 15px;
  font-size: 12px;
  font-weight: 700;
  flex: 0 0 auto;
}
.rt-body .task-done .task-box { background: var(--good); border-color: var(--good); color: #fff; }
.rt-body .task-done .task-txt { text-decoration: line-through; opacity: 0.65; }
.rt-body blockquote {
  margin: 8px 0;
  padding: 6px 10px;
  border-left: 3px solid var(--rose);
  background: var(--rose-tint);
  color: var(--card-muted);
  border-radius: 0 8px 8px 0;
}
.rt-body hr { border: 0; border-top: 1px solid var(--line); margin: 12px 0; }
.rt-body pre { background: var(--surface-2); padding: 8px; border-radius: 8px; overflow-x: auto; font-size: 12.5px; }
.rt-body .doc-fig { margin: 10px 0; }
.rt-body .doc-img, .rt-body .rt-img { display: block; width: 100%; border-radius: 10px; margin: 6px 0; }
.tbl-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; margin: 8px 0; }
.doc-tbl, table.simple { width: 100%; border-collapse: collapse; font-size: 13px; }
.doc-tbl th, .doc-tbl td, table.simple th, table.simple td {
  border-bottom: 1px solid var(--line);
  padding: 6px 7px;
  text-align: left;
  vertical-align: top;
}
.doc-tbl th, table.simple th { background: var(--surface-2); font-weight: 700; font-size: 11.5px; color: var(--muted); }

/* Paper document container */
.paper {
  background: #FFFDF9;
  color: #3D2E2A;
  border: 1px solid #E3D6CB;
  border-radius: 12px;
  padding: 14px;
  box-shadow: var(--shadow);
}

/* TradeZella big photo stage + Grade pills */
.tz-stage {
  position: relative;
  background: #1A1514;
  border-radius: 14px;
  overflow: hidden;
  margin-bottom: 10px;
  text-align: center;
}
.tz-stage img {
  display: block;
  width: 100%;
  max-height: 360px;
  object-fit: contain;
  margin: 0 auto;
}
.tz-photo-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  background: rgba(26, 21, 20, 0.9);
  color: #fff;
  font-size: 12px;
}
.tz-info-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 0;
  border-bottom: 1px solid var(--line);
}
.tz-info-row:last-child { border-bottom: 0; }
.tz-info-k { font-size: 12.5px; color: var(--card-muted); font-weight: 600; flex: 0 0 105px; }
.tz-info-v { flex: 1; text-align: right; font-weight: 600; font-size: 13.5px; }

.grade-bar { display: grid; grid-template-columns: repeat(5, 1fr); grid-gap: 4px; margin-top: 6px; }
.grade-btn {
  display: block;
  width: 100%;
  padding: 7px 2px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--fg);
  font-size: 12px;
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
  border-radius: 14px;
  padding: 12px;
  margin-bottom: 10px;
}
.mnq-big { font-size: 30px; font-weight: 800; line-height: 1.1; color: var(--rose); font-variant-numeric: tabular-nums; }
.mnq-banner {
  padding: 9px 11px;
  border-radius: 11px;
  font-size: 12.5px;
  font-weight: 600;
  margin-bottom: 8px;
}
.mnq-lock { background: var(--bad-soft); color: var(--bad); border: 1px solid rgba(179, 38, 30, 0.35); }
.mnq-warn { background: var(--warn-soft); color: var(--warn); border: 1px solid rgba(181, 116, 36, 0.35); }
.mnq-tip { background: var(--good-soft); color: var(--good); border: 1px solid var(--sage-edge); }

/* Chat bubbles */
.chat-box { max-height: 280px; overflow-y: auto; -webkit-overflow-scrolling: touch; margin-bottom: 8px; }
.bubble {
  padding: 9px 11px;
  border-radius: 14px;
  margin-bottom: 7px;
  font-size: 13.5px;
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
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 2px solid rgba(0, 0, 0, 0.15);
  padding: 0;
  vertical-align: middle;
}
.swatch.on { border: 3px solid var(--fg); }

/* Scene picker tiles */
.scene-grid { display: grid; grid-template-columns: 1fr 1fr; grid-gap: 8px; }
.scene-tile {
  display: block;
  width: 100%;
  padding: 6px;
  border-radius: 12px;
  border: 2px solid transparent;
  background: var(--surface-2);
  text-align: left;
}
.scene-tile.on { border-color: var(--rose); background: var(--pink-soft); }
.scene-tile img { display: block; width: 100%; height: 64px; object-fit: cover; border-radius: 8px; margin-bottom: 4px; }

/* Bottom Navigation Bar */
.bnav {
  position: fixed;
  left: 0; right: 0; bottom: 0;
  z-index: 30;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  background: var(--glass-strong);
  border-top: 1px solid var(--line);
  padding: 6px 4px 8px 4px;
  padding-bottom: calc(8px + env(safe-area-inset-bottom, 0px));
  -webkit-backdrop-filter: blur(12px);
}
.bnav-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 10.5px;
  font-weight: 600;
  padding: 4px 2px;
  border-radius: 10px;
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
  border-radius: 20px 20px 0 0;
  padding: 14px 14px 22px 14px;
  box-shadow: 0 -8px 28px rgba(0, 0, 0, 0.25);
}
.sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}
.more-grid { display: grid; grid-template-columns: repeat(3, 1fr); grid-gap: 8px; }
.more-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 12px 6px;
  border-radius: 14px;
  background: var(--surface-2);
  color: var(--fg);
  font-size: 11.5px;
  font-weight: 600;
  text-align: center;
}
.more-tile svg { margin-bottom: 5px; }
.more-tile.active { background: var(--pink-soft); color: var(--rose); }
.sheet-foot { margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--line); text-align: right; }

/* Login screen */
.login-wrap { min-height: 80%; padding-top: 42px; }
.login-card { max-width: 360px; margin: 0 auto; }

/* Collapsible details summary styling */
details > summary { list-style: none; cursor: pointer; font-weight: 700; font-size: 13.5px; color: var(--rose); padding: 4px 0; }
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
