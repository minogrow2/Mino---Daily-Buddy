// Strictly ES5 JavaScript for Safari 12 (iOS 12).
// Zero full-page refreshes: single-round-trip AJAX navigation & form submission + instant optimistic toggles.
// Rules: ONLY var and function(), NO const/let, NO arrows, NO template literals, NO ?., NO ??, NO ||=/&&=.

const CLASSIC_JS = String.raw`(function () {
  "use strict";

  function byId(id) { return document.getElementById(id); }
  function qsa(sel, root) { return (root || document).querySelectorAll(sel); }
  function closestEl(el, tag) {
    var cur = el;
    var upper = tag.toUpperCase();
    while (cur && cur !== document) {
      if (cur.tagName === upper) return cur;
      cur = cur.parentNode;
    }
    return null;
  }

  /* 1. Slim top progress bar */
  var barTimer = null;
  function barStart() {
    var b = byId("classic-bar");
    if (!b) return;
    if (barTimer) { clearTimeout(barTimer); barTimer = null; }
    b.className = "busy";
  }
  function barDone() {
    var b = byId("classic-bar");
    if (!b) return;
    b.className = "done";
    barTimer = setTimeout(function () { b.className = ""; }, 260);
  }

  /* 2. Live Asia/Manila clock (UTC+8) on Home Hero */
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

  /* 3. More bottom sheet drawer */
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

  /* 4. Update active bottom nav & More drawer state after AJAX navigation */
  function syncNavActive(pathname) {
    var links = qsa("[data-nav]");
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      var href = a.getAttribute("data-nav");
      var on = href === "/" ? pathname === "/" : (pathname === href || pathname.indexOf(href + "/") === 0);
      var cls = a.className.replace(/\bactive\b/g, "").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
      a.className = on ? (cls + " active") : cls;
    }
  }

  /* 5. Re-bind dynamic widgets inside #classic-main (photo carousel + MNQ v2 calculator) */
  function initPhotoStages() {
    var stages = qsa("[data-photo-stage]");
    for (var s = 0; s < stages.length; s++) {
      (function (stage) {
        if (stage.getAttribute("data-bound") === "1") return;
        stage.setAttribute("data-bound", "1");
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
  }

  function initMnqCalc() {
    var calc = byId("mnq-calc");
    if (!calc || calc.getAttribute("data-bound") === "1") return;
    calc.setAttribute("data-bound", "1");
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
      return sign + "$" + Math.abs(n).toFixed(2);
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
      rrEl.addEventListener("change", function () { manualRr = true; recalc(false); });
    }
    var switchBtn = byId("mnq-switch-nq");
    if (switchBtn) {
      switchBtn.addEventListener("click", function () {
        var instEl = byId("mnq-inst");
        if (instEl) { instEl.value = "NQ"; recalc(false); }
      });
    }
    var riskBtns = qsa("[data-risk-pick]");
    for (var r = 0; r < riskBtns.length; r++) {
      (function (b) {
        b.addEventListener("click", function () {
          var el = byId("mnq-base-risk");
          if (el) { el.value = b.getAttribute("data-risk-pick"); recalc(false); }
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

  function initWidgets() {
    updateClock();
    initPhotoStages();
    initMnqCalc();
  }
  initWidgets();

  /* 6. Scroll container helpers (#classic-scroll locked app-shell) & AJAX payload swap */
  function getScroller() { return byId("classic-scroll"); }
  function getScrollY() {
    var sc = getScroller();
    return sc ? sc.scrollTop : (window.pageYOffset || document.documentElement.scrollTop || 0);
  }
  function setScrollY(y) {
    var sc = getScroller();
    if (sc) sc.scrollTop = y;
    else window.scrollTo(0, y);
  }
  function scrollToEl(el) {
    if (!el) return;
    var sc = getScroller();
    if (sc) {
      var top = 0;
      var cur = el;
      while (cur && cur !== sc) {
        top += cur.offsetTop || 0;
        cur = cur.offsetParent;
      }
      sc.scrollTop = Math.max(0, top - 8);
    } else if (el.scrollIntoView) {
      el.scrollIntoView();
    }
  }

  function applyAjaxPayload(data, opts) {
    if (!data) return false;
    if (data.redirect) {
      window.location.href = data.redirect;
      return true;
    }
    var mainEl = byId("classic-main");
    var flashEl = byId("classic-flash");
    var styleEl = byId("classic-theme-style");
    if (!mainEl) return false;

    if (typeof data.style === "string" && styleEl) {
      styleEl.textContent = data.style;
    }
    if (typeof data.isDark === "boolean") {
      if (data.isDark) document.documentElement.setAttribute("data-theme", "dark");
      else document.documentElement.removeAttribute("data-theme");
    }
    if (typeof data.sceneKey === "string") {
      document.documentElement.setAttribute("data-scene", data.sceneKey);
    }
    if (typeof data.title === "string") {
      document.title = data.title;
    }
    if (typeof data.flash === "string" && flashEl) {
      flashEl.innerHTML = data.flash;
    }
    if (typeof data.main === "string") {
      mainEl.innerHTML = data.main;
    }
    if (typeof data.pathname === "string") {
      syncNavActive(data.pathname);
    }
    if (opts && opts.push && data.url && window.history && window.history.pushState) {
      if (window.location.pathname + window.location.search !== data.url) {
        window.history.pushState({ classic: 1 }, "", data.url);
      }
    } else if (opts && opts.replace && data.url && window.history && window.history.replaceState) {
      window.history.replaceState({ classic: 1 }, "", data.url);
    }

    initWidgets();

    if (opts && opts.keepScroll) {
      setScrollY(opts.scrollY || 0);
    } else if (opts && opts.scrollToId) {
      scrollToEl(byId(opts.scrollToId));
    } else if (opts && opts.scrollTop) {
      setScrollY(0);
    }
    return true;
  }

  /* 7. Build FormData safely in Safari 12 (skip empty <input type="file"> to avoid WebKit stall bug) */
  function buildSafeFormData(form) {
    var fd = new FormData();
    var els = form.elements;
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (!el.name || el.disabled) continue;
      var t = (el.type || "").toLowerCase();
      if (t === "submit" || t === "button" || t === "reset") continue;
      if ((t === "checkbox" || t === "radio") && !el.checked) continue;
      if (t === "file") {
        if (el.files && el.files.length > 0) {
          for (var f = 0; f < el.files.length; f++) {
            fd.append(el.name, el.files[f]);
          }
        }
        continue;
      }
      fd.append(el.name, el.value);
    }
    return fd;
  }

  /* 8. Instant optimistic visual feedback on toggle taps (0ms response feel) + sync hidden toggle inputs */
  function flipHidden(form, names) {
    for (var i = 0; i < names.length; i++) {
      var inp = form.querySelector("input[name='" + names[i] + "']");
      if (inp && (inp.value === "0" || inp.value === "1")) {
        inp.value = inp.value === "1" ? "0" : "1";
        return;
      }
    }
  }

  function applyOptimisticToggle(form) {
    var btn = form.querySelector("button[type='submit'], button:not([type])");
    if (!btn) return;
    var cls = btn.className || "";
    if (cls.indexOf("chk-btn") !== -1) {
      var on = /\bon\b/.test(cls);
      btn.className = on ? cls.replace(/\bon\b/g, "") : (cls + " on");
      btn.innerHTML = on ? "" : "&#10003;";
      var li = closestEl(form, "li");
      if (li && li.className.indexOf("item") !== -1) {
        li.className = on ? li.className.replace(/\bdone\b/g, "") : (li.className + " done");
      }
      flipHidden(form, ["on", "done", "bought"]);
    } else if (cls.indexOf("star-btn") !== -1) {
      var starred = /\bon\b/.test(cls);
      btn.className = starred ? cls.replace(/\bon\b/g, "") : (cls + " on");
      btn.innerHTML = starred ? "&#9734;" : "&#9733;";
      flipHidden(form, ["priority", "on"]);
    } else if (cls.indexOf("wk-circle") !== -1) {
      var wkOn = /\bon\b/.test(cls);
      btn.className = wkOn ? cls.replace(/\bon\b/g, "") : (cls + " on");
      btn.innerHTML = wkOn ? "" : "&#10003;";
      flipHidden(form, ["on"]);
    } else if (cls.indexOf("me-chip") !== -1) {
      var meOn = /\bon\b/.test(cls);
      btn.className = meOn ? cls.replace(/\bon\b/g, "") : (cls + " on");
      var spans = btn.getElementsByTagName("span");
      if (spans.length >= 2) spans[spans.length - 1].innerHTML = meOn ? "+" : "&#10003;";
      flipHidden(form, ["on"]);
    } else if (cls.indexOf("mood-btn") !== -1) {
      var grid = form.parentNode;
      if (grid) {
        var others = qsa(".mood-btn", grid);
        for (var m = 0; m < others.length; m++) {
          others[m].className = others[m].className.replace(/\bon\b/g, "");
        }
      }
      btn.className = cls + " on";
    } else if (cls.indexOf("grade-btn") !== -1) {
      var bar = form.parentNode;
      if (bar) {
        var gbtns = qsa(".grade-btn", bar);
        for (var g = 0; g < gbtns.length; g++) {
          gbtns[g].style.opacity = "0.55";
        }
      }
      btn.style.opacity = "1";
    } else {
      btn.style.opacity = "0.65";
    }
  }

  /* 9. AJAX GET navigation */
  var activeGetXhr = null;
  var SHELL_VER = "4";
  var navEpoch = 0;
  function ajaxNavigate(url, opts) {
    navEpoch += 1;
    var myEpoch = navEpoch;
    if (activeGetXhr) {
      try { activeGetXhr.abort(); } catch (e) {}
      activeGetXhr = null;
    }
    barStart();
    var xhr = new XMLHttpRequest();
    activeGetXhr = xhr;
    xhr.open("GET", url, true);
    xhr.setRequestHeader("X-Classic-Ajax", "1");
    xhr.setRequestHeader("X-Classic-Ver", SHELL_VER);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (activeGetXhr === xhr) activeGetXhr = null;
      barDone();
      if (xhr.status === 0 || myEpoch !== navEpoch) return;
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var data = JSON.parse(xhr.responseText);
          if (applyAjaxPayload(data, opts)) return;
        } catch (e) {}
      }
      window.location.href = url;
    };
    xhr.send(null);
  }

  /* 10. Serialized FIFO AJAX POST queue (1 round-trip, zero page refresh, no rapid-tap races) */
  var postQueue = [];
  var postBusy = false;

  function flushPostQueue() {
    if (postBusy || postQueue.length === 0) return;
    postBusy = true;
    var job = postQueue.shift();
    barStart();

    var xhr = new XMLHttpRequest();
    xhr.open("POST", job.action, true);
    xhr.setRequestHeader("X-Classic-Ajax", "1");
    xhr.setRequestHeader("X-Classic-Ver", SHELL_VER);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      postBusy = false;
      if (postQueue.length > 0) {
        /* More rapid taps queued: keep user's optimistic DOM intact until final queued save settles */
        flushPostQueue();
        return;
      }
      barDone();
      if (job.epoch !== navEpoch) return; /* User already navigated away while save completed */
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var data = JSON.parse(xhr.responseText);
          var curPath = window.location.pathname;
          var changedPage = typeof data.pathname === "string" && data.pathname !== curPath;
          var scrollY = getScrollY();
          if (
            applyAjaxPayload(
              data,
              changedPage
                ? { push: true, scrollTop: true }
                : { replace: true, keepScroll: true, scrollY: scrollY }
            )
          ) {
            return;
          }
        } catch (e) {}
      }
      window.location.reload();
    };
    xhr.send(job.fd);
  }

  function submitFormAjax(form) {
    var msg = form.getAttribute("data-confirm");
    if (msg && !window.confirm(msg)) return;

    var method = (form.getAttribute("method") || "get").toLowerCase();
    var action = form.getAttribute("action") || window.location.pathname;

    if (method === "get") {
      var pairs = [];
      var els = form.elements;
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (!el.name || el.disabled) continue;
        if ((el.type === "checkbox" || el.type === "radio") && !el.checked) continue;
        pairs.push(encodeURIComponent(el.name) + "=" + encodeURIComponent(el.value));
      }
      var target = action + (pairs.length ? ("?" + pairs.join("&")) : "");
      ajaxNavigate(target, { push: true, scrollTop: true });
      return;
    }

    if (action === "/classic/login" || action.indexOf("/auth/") === 0 || action.indexOf("/classic") !== 0) {
      form.submit();
      return;
    }

    /* Capture FormData BEFORE optimistic flip modifies hidden inputs */
    var fd = buildSafeFormData(form);
    applyOptimisticToggle(form);
    postQueue.push({ action: action, fd: fd, epoch: navEpoch });
    flushPostQueue();
  }

  /* Global delegated submit handler */
  document.addEventListener("submit", function (e) {
    var form = closestEl(e.target, "form");
    if (!form) return;
    var action = form.getAttribute("action") || "";
    if (action === "/classic/login" || action.indexOf("/auth/") === 0) return;
    e.preventDefault();
    submitFormAjax(form);
  });

  /* Delegated auto-submit selects (no inline this.form.submit()) */
  document.addEventListener("change", function (e) {
    var el = e.target;
    if (!el || el.getAttribute("data-autosubmit") !== "1") return;
    var form = closestEl(el, "form");
    if (form) submitFormAjax(form);
  });

  /* Global delegated link handler for instant SPA-like navigation */
  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = closestEl(e.target, "a");
    if (!a) return;
    if (a.getAttribute("target") || a.hasAttribute("download")) return;
    var href = a.getAttribute("href");
    if (!href || href.charAt(0) === "#") return;
    if (href.indexOf("http://") === 0 || href.indexOf("https://") === 0) return;
    if (href.indexOf("classic=") !== -1 || href.indexOf("/auth/") === 0 || href.indexOf("/_next/") === 0 || href.indexOf("/img/") === 0) return;

    e.preventDefault();
    setMore(false);

    var samePath = a.pathname === window.location.pathname;
    var scrollToDay = samePath && a.getAttribute("data-pick-day") === "1";
    var keepScroll = samePath && !scrollToDay && (href.indexOf("trade=") !== -1 || href.indexOf("page=") !== -1 || href.indexOf("m=") !== -1 || href.indexOf("y=") !== -1 || href.indexOf("mode=") !== -1);
    var savedY = getScrollY();

    ajaxNavigate(href, {
      push: true,
      keepScroll: keepScroll,
      scrollY: savedY,
      scrollToId: scrollToDay ? "day-panel" : null,
      scrollTop: !keepScroll && !scrollToDay
    });
  });

  /* 11. iOS 12 Home Screen WebClip viewport lock & overscroll boundary guard */
  function isEditing() {
    var a = document.activeElement;
    if (!a || !a.tagName) return false;
    var t = a.tagName.toUpperCase();
    return t === "INPUT" || t === "TEXTAREA" || t === "SELECT";
  }

  function syncAppHeight() {
    var app = byId("classic-app");
    if (app) {
      var h = window.innerHeight || document.documentElement.clientHeight;
      if (h > 100) app.style.height = h + "px";
    }
    if (!isEditing() && (window.pageYOffset || document.documentElement.scrollTop || 0) !== 0) {
      window.scrollTo(0, 0);
    }
  }
  syncAppHeight();
  window.addEventListener("resize", syncAppHeight);
  window.addEventListener("orientationchange", function () {
    syncAppHeight();
    setTimeout(syncAppHeight, 150);
    setTimeout(syncAppHeight, 400);
  });
  window.addEventListener("scroll", function () {
    if (!isEditing() && (window.pageYOffset || 0) !== 0) {
      window.scrollTo(0, 0);
    }
  });
  document.addEventListener("focusout", function () {
    setTimeout(syncAppHeight, 80);
    setTimeout(syncAppHeight, 320);
  });

  function hasClass(el, cls) {
    if (!el || !el.className || typeof el.className !== "string") return false;
    return (" " + el.className + " ").indexOf(" " + cls + " ") !== -1;
  }

  function findHorizScroller(el) {
    var cur = el;
    while (cur && cur !== document && cur !== document.body) {
      if (hasClass(cur, "tabs") || hasClass(cur, "heat-scroll") || hasClass(cur, "tbl-wrap")) return cur;
      cur = cur.parentNode;
    }
    return null;
  }

  function findVertScroller(el) {
    var cur = el;
    while (cur && cur !== document && cur !== document.body) {
      if (cur.id === "classic-scroll") return cur;
      if (cur.id === "more-sheet") return cur;
      if ((hasClass(cur, "chat-box") || (cur.tagName && cur.tagName.toUpperCase() === "TEXTAREA")) && cur.scrollHeight > cur.clientHeight + 1) {
        return cur;
      }
      cur = cur.parentNode;
    }
    return null;
  }

  var touchStartX = 0;
  var touchStartY = 0;
  var touchVert = null;
  var touchHoriz = null;

  document.addEventListener("touchstart", function (e) {
    if (!e.touches || e.touches.length !== 1) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    touchVert = findVertScroller(e.target);
    touchHoriz = findHorizScroller(e.target);

    /* 1px iOS 12 edge-nudge: keeps scroll gesture owned by #classic-scroll instead of root WebClip view */
    if (touchVert && touchVert.scrollHeight > touchVert.clientHeight) {
      var st = touchVert.scrollTop;
      var maxSt = touchVert.scrollHeight - touchVert.clientHeight;
      if (st <= 0) touchVert.scrollTop = 1;
      else if (st >= maxSt) touchVert.scrollTop = Math.max(0, maxSt - 1);
    }
  }, { passive: true });

  document.addEventListener("touchmove", function (e) {
    if (!e.touches || e.touches.length !== 1) return;
    var dx = e.touches[0].clientX - touchStartX;
    var dy = e.touches[0].clientY - touchStartY;

    /* Allow horizontal pill-bar / heatmap / table swipes */
    if (touchHoriz && Math.abs(dx) >= Math.abs(dy)) return;

    /* Block dragging bottom bar, backdrop, or non-scrollable chrome from lifting the WebClip viewport */
    if (!touchVert) {
      e.preventDefault();
      return;
    }

    var st = touchVert.scrollTop;
    var maxSt = touchVert.scrollHeight - touchVert.clientHeight;
    if (maxSt <= 0) {
      e.preventDefault();
      return;
    }
    if ((dy > 0 && st <= 0) || (dy < 0 && st >= maxSt)) {
      e.preventDefault();
    }
  }, { passive: false });

  /* Browser Back / Forward support */
  window.addEventListener("popstate", function () {
    ajaxNavigate(window.location.pathname + window.location.search, { push: false, scrollTop: true });
  });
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
