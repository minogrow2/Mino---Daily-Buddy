// Strictly ES5 JavaScript for Safari 12 (iOS 12).
// Rules: ONLY var and function(), NO const/let, NO arrows, NO template literals, NO ?., NO ??, NO ||=/&&=.

const CLASSIC_JS = `(function () {
  "use strict";

  function byId(id) { return document.getElementById(id); }
  function qsa(sel, root) { return (root || document).querySelectorAll(sel); }

  /* 1. Live Asia/Manila clock (UTC+8) on Home Hero */
  function updateClock() {
    var el = byId("classic-clock");
    if (!el) return;
    var now = new Date();
    var utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
    var ph = new Date(utcMs + 8 * 3600000);
    var h = ph.getHours();
    var m = ph.getMinutes();
    var ampm = h >= 12 ? "PM" : "AM";
    var h12 = h % 12;
    if (h12 === 0) h12 = 12;
    el.textContent = h12 + ":" + (m < 10 ? "0" + m : m) + " " + ampm;
  }
  updateClock();
  setInterval(updateClock, 15000);

  /* 2. More bottom sheet drawer */
  var moreBtn = byId("more-open-btn");
  var moreClose = byId("more-close-btn");
  var moreBg = byId("more-backdrop");
  var moreSheet = byId("more-sheet");
  function setMore(open) {
    if (!moreBg || !moreSheet) return;
    moreBg.style.display = open ? "block" : "none";
    moreSheet.style.display = open ? "block" : "none";
  }
  if (moreBtn) moreBtn.addEventListener("click", function () { setMore(true); });
  if (moreClose) moreClose.addEventListener("click", function () { setMore(false); });
  if (moreBg) moreBg.addEventListener("click", function () { setMore(false); });

  /* 3. Confirm dialogs for destructive forms */
  var confirmForms = qsa("form[data-confirm]");
  for (var i = 0; i < confirmForms.length; i++) {
    (function (f) {
      f.addEventListener("submit", function (e) {
        var msg = f.getAttribute("data-confirm");
        if (msg && !window.confirm(msg)) {
          e.preventDefault();
        }
      });
    })(confirmForms[i]);
  }

  /* 4. TradeZella multi-photo carousel (Prev / Next switcher) */
  var stages = qsa("[data-photo-stage]");
  for (var s = 0; s < stages.length; s++) {
    (function (stage) {
      var raw = stage.getAttribute("data-photos") || "[]";
      var urls;
      try { urls = JSON.parse(raw); } catch (e) { urls = []; }
      if (!urls || urls.length <= 1) return;
      var idx = 0;
      var img = stage.querySelector("img");
      var link = stage.querySelector("[data-photo-open]");
      var counter = stage.querySelector("[data-photo-count]");
      var prev = stage.querySelector("[data-photo-prev]");
      var next = stage.querySelector("[data-photo-next]");
      function show() {
        if (img) img.src = urls[idx];
        if (link) link.href = urls[idx];
        if (counter) counter.textContent = (idx + 1) + " / " + urls.length;
      }
      if (prev) prev.addEventListener("click", function () { idx = (idx - 1 + urls.length) % urls.length; show(); });
      if (next) next.addEventListener("click", function () { idx = (idx + 1) % urls.length; show(); });
    })(stages[s]);
  }

  /* 5. Live ES5 MNQ / NQ v2 Position Sizing Calculator */
  var calc = byId("mnq-calc");
  if (calc) {
    var TICK = 0.25;
    function round2(x) { return Math.round(x * 100) / 100; }
    function roundTick(x) { return Math.round(x / TICK) * TICK; }
    function num(id, def) {
      var el = byId(id);
      if (!el) return def;
      var v = parseFloat(el.value);
      return isNaN(v) ? def : v;
    }
    function str(id, def) {
      var el = byId(id);
      return el ? el.value : def;
    }
    function setText(id, txt) {
      var el = byId(id);
      if (el) el.textContent = txt;
    }
    function setDisp(id, show) {
      var el = byId(id);
      if (el) el.style.display = show ? "block" : "none";
    }
    function fmtUsd(n) {
      var sign = n < 0 ? "-" : "";
      var a = Math.abs(n);
      return sign + "$" + a.toFixed(2);
    }

    var state = {};
    try { state = JSON.parse(calc.getAttribute("data-state") || "{}"); } catch (e) { state = {}; }
    var manualRr = false;

    function recalc(fromStop) {
      var dir = str("mnq-dir", "long");
      var inst = str("mnq-inst", "MNQ");
      var mode = str("mnq-mode", "pts");
      var entry = num("mnq-entry", 21000);
      var stopPts = num("mnq-stop-pts", 15);
      var stopPrice = num("mnq-stop-price", entry - 15);
      var rr = num("mnq-rr", 2);
      var baseRisk = num("mnq-base-risk", state.defaultRisk || 200);
      var feeMnq = num("mnq-fee-mnq", 1.20);
      var feeNq = num("mnq-fee-nq", 4.00);
      var overrideEl = byId("mnq-override");
      var override = overrideEl ? overrideEl.checked : false;

      if (mode === "price") {
        stopPts = dir === "long" ? (entry - stopPrice) : (stopPrice - entry);
      }
      stopPts = roundTick(Math.max(0, stopPts));

      if (fromStop && !manualRr && stopPts > 0) {
        rr = stopPts <= 20 ? 2 : 1.5;
        var rrEl = byId("mnq-rr");
        if (rrEl) rrEl.value = String(rr);
      }

      var tgtPts = roundTick(stopPts * rr);
      var stopOut = dir === "long" ? roundTick(entry - stopPts) : roundTick(entry + stopPts);
      var tgtOut = dir === "long" ? roundTick(entry + tgtPts) : roundTick(entry - tgtPts);

      var mult = typeof state.tierMult === "number" ? state.tierMult : 1;
      var buffer = typeof state.buffer === "number" ? state.buffer : 2000;
      var dllLeft = typeof state.dllLeft === "number" ? state.dllLeft : null;
      var locked = !!state.locked && !override;
      var maxMicros = state.maxMicros || 30;
      var wideWarn = state.wideStopWarningPts || 40;

      var rawBudget = round2(baseRisk * mult);
      var effBudget = Math.min(rawBudget, Math.max(0, buffer));
      if (dllLeft !== null) effBudget = Math.min(effBudget, Math.max(0, dllLeft));
      if (locked) effBudget = 0;

      var pv = inst === "NQ" ? 20 : 2;
      var fee = inst === "NQ" ? feeNq : feeMnq;
      var maxQty = inst === "NQ" ? Math.max(1, Math.floor(maxMicros / 10)) : maxMicros;
      var perContract = stopPts * pv + fee;
      var contracts = 0;
      if (stopPts > 0 && effBudget > 0 && perContract > 0) {
        contracts = Math.min(maxQty, Math.floor(effBudget / perContract));
      }

      var actualRisk = round2(contracts * perContract);
      var totalFee = round2(contracts * fee);
      var grossReward = round2(contracts * tgtPts * pv);
      var actualReward = round2(grossReward - totalFee);
      var effRr = actualRisk > 0 ? round2(actualReward / actualRisk) : 0;

      /* Micro-to-Mini Commission Switch check (50K / budget >= $200 only) */
      var mnqMicros = (stopPts > 0 && effBudget > 0) ? Math.min(maxMicros, Math.floor(effBudget / (stopPts * 2 + feeMnq))) : 0;
      var nqOneRisk = round2(stopPts * 20 + feeNq);
      var showMiniSwitch = !locked && effBudget >= 200 && stopPts > 0 && stopPts <= 12.5 && mnqMicros >= 8 && nqOneRisk <= effBudget && inst === "MNQ";

      setText("mnq-out-qty", contracts + " " + inst);
      setText("mnq-out-budget", fmtUsd(effBudget));
      setText("mnq-out-risk", fmtUsd(actualRisk));
      setText("mnq-out-reward", fmtUsd(actualReward));
      setText("mnq-out-fee", fmtUsd(totalFee));
      setText("mnq-out-rr", effRr.toFixed(2) + "R");
      setText("mnq-out-stop", stopOut.toFixed(2) + " (" + stopPts.toFixed(2) + " pts)");
      setText("mnq-out-tgt", tgtOut.toFixed(2) + " (" + tgtPts.toFixed(2) + " pts)");
      setDisp("mnq-wide-warn", stopPts > wideWarn);
      setDisp("mnq-mini-tip", showMiniSwitch);
      if (showMiniSwitch) {
        setText("mnq-mini-tip-txt", "Tight stop (" + stopPts.toFixed(2) + " pts) — switch to 1 NQ Mini instead of " + mnqMicros + " MNQ to save ~60% in commissions.");
      }

      /* Sync hidden quick-log fields */
      var logQty = byId("mnq-log-qty");
      var logRr = byId("mnq-log-rr");
      var logDir = byId("mnq-log-dir");
      var logMkt = byId("mnq-log-mkt");
      var logFee = byId("mnq-log-fee");
      var logRisk = byId("mnq-log-risk");
      var logReward = byId("mnq-log-reward");
      if (logQty) logQty.value = String(contracts);
      if (logRr) logRr.value = String(effRr || rr);
      if (logDir) logDir.value = dir === "long" ? "Buy" : "Sell";
      if (logMkt) logMkt.value = inst;
      if (logFee) logFee.value = String(totalFee);
      if (logRisk) logRisk.value = String(actualRisk);
      if (logReward) logReward.value = String(actualReward);
    }

    var watchIds = ["mnq-dir", "mnq-inst", "mnq-mode", "mnq-entry", "mnq-stop-pts", "mnq-stop-price", "mnq-base-risk", "mnq-fee-mnq", "mnq-fee-nq", "mnq-override"];
    for (var w = 0; w < watchIds.length; w++) {
      (function (id) {
        var el = byId(id);
        if (!el) return;
        var ev = (el.tagName === "SELECT" || el.type === "checkbox") ? "change" : "input";
        el.addEventListener(ev, function () {
          if (id === "mnq-mode") {
            var isPrice = el.value === "price";
            setDisp("mnq-stop-pts-wrap", !isPrice);
            setDisp("mnq-stop-price-wrap", isPrice);
          }
          recalc(id === "mnq-stop-pts" || id === "mnq-stop-price" || id === "mnq-entry");
        });
      })(watchIds[w]);
    }
    var rrEl = byId("mnq-rr");
    if (rrEl) {
      rrEl.addEventListener("change", function () {
        manualRr = true;
        recalc(false);
      });
    }
    var switchBtn = byId("mnq-switch-nq");
    if (switchBtn) {
      switchBtn.addEventListener("click", function () {
        var instEl = byId("mnq-inst");
        if (instEl) {
          instEl.value = "NQ";
          recalc(false);
        }
      });
    }
    var riskBtns = qsa("[data-risk-pick]");
    for (var r = 0; r < riskBtns.length; r++) {
      (function (b) {
        b.addEventListener("click", function () {
          var el = byId("mnq-base-risk");
          if (el) {
            el.value = b.getAttribute("data-risk-pick");
            recalc(false);
          }
        });
      })(riskBtns[r]);
    }
    var logResult = byId("mnq-log-result");
    if (logResult) {
      logResult.addEventListener("change", function () {
        var plEl = byId("mnq-log-pl");
        if (!plEl) return;
        var v = logResult.value;
        if (v === "Win") plEl.value = byId("mnq-log-reward").value || "0";
        else if (v === "Loss") plEl.value = "-" + (byId("mnq-log-risk").value || "0");
        else if (v === "Breakeven") plEl.value = "-" + (byId("mnq-log-fee").value || "0");
      });
    }
    recalc(false);
  }
})();
`;

export async function GET() {
  return new Response(CLASSIC_JS, {
    status: 200,
    headers: {
      "content-type": "application/javascript; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
