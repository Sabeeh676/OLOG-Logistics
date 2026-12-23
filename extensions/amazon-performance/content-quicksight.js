/*
 * content-quicksight.js
 *
 * ISOLATED-world script for the QuickSight report frame inside Amazon's
 * interactive-report page (Daily Sync kind `amazon_reports`). Registered at
 * runtime after lib/quicksight-collect.js (lib/quicksight-access.js), only
 * once the person allowed the QuickSight host; never in the manifest.
 *
 * Acts only in a frame whose path has /embed/ and /dashboards/ (the small
 * embedControl frame and any other QuickSight page get no listener at all).
 * It answers one request from background (lib/amazon-reports-flow.js):
 *
 *   QS_COLLECT {runId, dashboardId, name, timing}
 *     -> acknowledged at once ({ok:true}), then run detached: wait for the
 *        report to settle, read the sheet tabs, walk every sheet (the only
 *        thing it ever clicks), then send ONE
 *        QS_COLLECT_RESULT {runId, ok, dashboard | reason}.
 *   QS_TICK {runId} -> a nudge to re-check now (background-tab timers are slow).
 *
 * What it reads: the visual titles/types from [data-automation-id=
 * "analysis_visual"] and their block-<visualId> ancestors, the sheet tab
 * titles, `#page-type-metadata` textContent (column names and the dashboard
 * name), and inject-quicksight.js's buffer of what the report's worker
 * received. ⚠ The sibling #page-config holds session tokens: it is never
 * read. Nothing is stored, logged or sent except the Dashboard object.
 */
(function () {
  'use strict';
  if (globalThis.__ADI_QS_CS__) return;
  globalThis.__ADI_QS_CS__ = true;
  if (!/\.quicksight\.aws\.amazon\.com$/i.test(location.host)) return;
  if (location.pathname.indexOf('/embed/') === -1 || location.pathname.indexOf('/dashboards/') === -1) return;
  var QC = globalThis.ADI && globalThis.ADI.quicksightCollect;
  if (!QC) return;

  var TAG = 'ADI_QS';
  var running = null; // {runId, nudge}
  var finished = Object.create(null); // runIds already answered

  // --- bridge to inject-quicksight.js (MAIN world) ----------------------------

  var waiters = Object.create(null);
  var nextId = 0;
  window.addEventListener('message', function (e) {
    if (e.source !== window || e.origin !== location.origin) return;
    var d = e.data;
    if (!d || typeof d !== 'object' || d.source !== TAG || d.dir !== 'res' || typeof d.id !== 'string') return;
    var w = waiters[d.id];
    if (!w) return;
    delete waiters[d.id];
    w(d);
  });

  function ask(query, timeoutMs) {
    return new Promise(function (resolve) {
      var id = 'q' + (++nextId) + '-' + Math.random().toString(36).slice(2, 8);
      var timer = setTimeout(function () {
        delete waiters[id];
        resolve(null);
      }, timeoutMs);
      waiters[id] = function (d) {
        clearTimeout(timer);
        resolve(d);
      };
      window.postMessage({ source: TAG, dir: 'req', id: id, query: query }, location.origin);
    });
  }

  function clamp(v, lo, hi, dflt) {
    var n = Number(v);
    if (!(n >= lo)) return dflt;
    return Math.min(n, hi);
  }

  function timingOf(t) {
    t = t && typeof t === 'object' ? t : {};
    return {
      quietMs: clamp(t.quietMs, 500, 20000, 4000),
      minMs: clamp(t.minMs, 0, 30000, 3000),
      maxMs: clamp(t.maxMs, 5000, 120000, 45000),
      budgetMs: clamp(t.budgetMs, 10000, 300000, 140000),
      maxRows: clamp(t.maxRows, 1, QC.MAX_ROWS, QC.MAX_ROWS),
      maxColumns: clamp(t.maxColumns, 1, QC.MAX_COLUMNS, QC.MAX_COLUMNS),
    };
  }

  // Settled = the worker has been quiet for quietMs (no open request, or
  // quiet twice as long), after at least minMs; never past maxMs. After a
  // sheet click the quiet must follow activity seen since the click (or a
  // grace of 3× quiet), so the previous sheet's quiet does not count. On the
  // first sheet, nothing at all seen yet means keep waiting.
  function settle(t, deadline, run, afterClick) {
    var start = Date.now();
    return new Promise(function (resolve) {
      var done = false;
      var busy = false;
      var sawHook = false;
      var timer = null;
      function finish(settled) {
        if (done) return;
        done = true;
        clearInterval(timer);
        run.nudge = null;
        resolve({ settled: settled, hook: sawHook });
      }
      function check() {
        if (done || busy) return;
        var el = Date.now() - start;
        if (el >= t.maxMs || Date.now() >= deadline) {
          finish(false);
          return;
        }
        busy = true;
        ask('activity', 2000).then(function (a) {
          busy = false;
          if (done || !a) return;
          sawHook = true;
          var quiet = typeof a.quietMs === 'number' && a.quietMs >= 0 ? a.quietMs : el;
          var calm = quiet >= t.quietMs && (a.pending === 0 || quiet >= 2 * t.quietMs);
          var fresh = afterClick ? (quiet < el || el >= 3 * t.quietMs) : a.entries > 0;
          if (el >= t.minMs && calm && fresh) finish(true);
        });
      }
      timer = setInterval(check, 500);
      run.nudge = check;
      check();
    });
  }

  function text(el) {
    return String((el && el.textContent) || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  }

  function readTabs() {
    return Array.prototype.slice.call(document.querySelectorAll('[role="tab"]')).map(function (el) {
      return { el: el, title: text(el), selected: el.getAttribute('aria-selected') === 'true' };
    });
  }

  // The visible visuals belong to the open sheet; the first sheet a visual is
  // seen on is its sheet.
  function readVisuals(sheetIndex, dom) {
    var all = Array.prototype.slice.call(document.querySelectorAll('[data-automation-id="analysis_visual"]'));
    var shown = all.filter(function (el) {
      try { return el.getClientRects().length > 0; } catch (e) { return true; }
    });
    (shown.length ? shown : all).forEach(function (el) {
      var block = el.closest('[id^="block-"]');
      var vid = block ? QC.visualIdFromBlockId(block.id) : '';
      if (!vid || dom[vid]) return;
      var p = QC.parseVisualContext(el.getAttribute('data-automation-context'));
      dom[vid] = { type: p.type, title: p.title, sheetIndex: sheetIndex };
    });
  }

  // #page-type-metadata ONLY (never #page-config, its sibling with tokens).
  function readMetadata(maxColumns) {
    try {
      var el = document.getElementById('page-type-metadata');
      var raw = el ? el.textContent || '' : '';
      if (!raw || raw.length > 30 * 1024 * 1024) return { name: '', columns: {} };
      return QC.extractMetadata(JSON.parse(raw), maxColumns);
    } catch (e) {
      return { name: '', columns: {} };
    }
  }

  function progress(runId, sheet, of) {
    try {
      chrome.runtime.sendMessage({ type: 'QS_COLLECT_PROGRESS', runId: runId, sheet: sheet, of: of }).catch(function () {});
    } catch (e) {
      /* background asleep: progress is optional */
    }
  }

  async function collect(msg, run) {
    var t = timingOf(msg.timing);
    var deadline = Date.now() + t.budgetMs;
    var dom = Object.create(null);
    var first = await settle(t, deadline, run, false);
    if (!first.hook) return { ok: false, reason: 'no_worker_hook' };

    var tabs = readTabs();
    var sheets = [{ title: '' }];
    var partial = false;
    if (!tabs.length) {
      readVisuals(0, dom);
    } else {
      sheets = tabs.map(function (x) { return { title: x.title }; });
      var at = 0;
      tabs.forEach(function (x, i) { if (x.selected) at = i; });
      readVisuals(at, dom);
      progress(run.runId, 1, tabs.length);
      var done = 1;
      for (var i = 0; i < tabs.length; i++) {
        if (i === at) continue;
        if (Date.now() >= deadline) {
          partial = true;
          break;
        }
        var now = readTabs(); // the tab strip can re-render after a click
        if (!now[i]) continue;
        now[i].el.click(); // a sheet tab: the only click this script makes
        await settle(t, deadline, run, true);
        readVisuals(i, dom);
        progress(run.runId, ++done, tabs.length);
      }
    }

    var meta = readMetadata(t.maxColumns);
    var snap = await ask('snapshot', 10000);
    if (!snap) return { ok: false, reason: 'no_worker_hook' };
    var dash = QC.buildDashboard({
      dashboardId: msg.dashboardId,
      name: meta.name || String(msg.name || ''),
      columns: meta.columns,
      sheets: sheets,
      dom: dom,
      snapshot: { entries: snap.entries },
      maxRows: t.maxRows,
      maxColumns: t.maxColumns,
    });
    if (!dash.visuals.length) {
      return { ok: false, reason: snap.workers ? 'no_visuals' : 'no_worker_seen', hidden: document.visibilityState === 'hidden' };
    }
    return { ok: true, dashboard: dash, partial: partial };
  }

  function send(runId, res) {
    finished[runId] = true;
    try {
      chrome.runtime.sendMessage(Object.assign({ type: 'QS_COLLECT_RESULT', runId: runId }, res)).catch(function () {});
    } catch (e) {
      /* background gone: its own timeout reports the dashboard */
    }
  }

  chrome.runtime.onMessage.addListener(function (msg, _sender, sendResponse) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'QS_TICK') {
      if (running && running.runId === msg.runId && running.nudge) running.nudge();
      return;
    }
    if (msg.type !== 'QS_COLLECT') return;
    var runId = typeof msg.runId === 'string' ? msg.runId.slice(0, 64) : '';
    if (!runId) return;
    var mine = QC.dashboardIdFromPath(location.pathname);
    if (!mine || mine !== String(msg.dashboardId || '').toLowerCase()) {
      sendResponse({ ok: false, reason: 'wrong_dashboard' });
      return;
    }
    // A repeat of a request already taken (its first answer got lost).
    if ((running && running.runId === runId) || finished[runId]) {
      sendResponse({ ok: true, already: true });
      return;
    }
    var run = { runId: runId, nudge: null };
    running = run;
    sendResponse({ ok: true });
    collect(msg, run)
      .catch(function () { return { ok: false, reason: 'collect_failed' }; })
      .then(function (res) {
        if (running === run) running = null;
        send(runId, res);
      });
  });
})();
