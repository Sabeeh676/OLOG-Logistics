/*
 * inject-quicksight.js
 *
 * MAIN-world script for the QuickSight report frame embedded in Amazon's
 * interactive-report page (Daily Sync kind `amazon_reports`). Registered at
 * runtime (lib/quicksight-access.js; document_start, all frames, only once
 * the person allowed the QuickSight host), never in the manifest. Fully
 * SELF-CONTAINED: no chrome.* / ADI_* in this world.
 *
 * Why it exists (live 2026-11-14): the report's tables are drawn on canvas,
 * so their values are nowhere in the DOM. The frame keeps its data socket in
 * a dedicated Web Worker, and the main thread and the worker exchange plain
 * objects. This wraps window.Worker so every worker the page creates is
 * OBSERVED: what the page asks for (START_VIS: which visual, which fields)
 * and the last rows answer per request. content-quicksight.js reads that
 * buffer over window.postMessage.
 *
 * Rules this file keeps, because the page must behave exactly as if the
 * extension were not installed:
 *  - Always call the original Worker / postMessage; never delay, change or
 *    swallow a message; never throw into the page (every observer is in a
 *    try/catch).
 *  - Never read the DOM, cookies, storage, #page-config, request headers or
 *    anything but the message fields listed below.
 *  - Bounded: MAX_CIDS requests and MAX_TOTAL_ROWS rows, oldest dropped.
 */
(function () {
  'use strict';

  var TAG = 'ADI_QS';
  var MAX_CIDS = 400;
  var MAX_TOTAL_ROWS = 80000;
  var MAX_ROWS = 5000;
  var MAX_FIELDS = 100;
  var MAX_STR = 300;
  var MAX_VALUE_STR = 2000;

  try {
    if (!/\.quicksight\.aws\.amazon\.com$/i.test(location.host)) return;
    if (location.pathname.indexOf('/embed/') === -1) return;
    if (window.__adiQsHooked) return;
    Object.defineProperty(window, '__adiQsHooked', { value: true, enumerable: false });
  } catch (e) {
    return;
  }

  // Captured now (document_start, before any page script), so a page that
  // later replaces one of these cannot change what this file does.
  var W = window;
  var OrigWorker = W.Worker;
  if (typeof OrigWorker !== 'function' || typeof Proxy !== 'function' || typeof Reflect !== 'object') return;
  var origPost = OrigWorker.prototype.postMessage;
  var addListener = EventTarget.prototype.addEventListener;
  var apply = Reflect.apply;
  var construct = Reflect.construct;
  var defineProp = Object.defineProperty;
  var dateNow = Date.now;
  var winPost = W.postMessage;
  var origin = location.origin;

  function now() {
    return apply(dateNow, Date, []);
  }

  // --- buffer -----------------------------------------------------------------

  // Prototype-less maps: a cid can never collide with an inherited key.
  var entries = Object.create(null); // cid -> entry
  var order = []; // cids, oldest first
  var open = Object.create(null); // cid -> true while a request waits for its answer
  var totalRows = 0;
  var seq = 0;
  var lastActivityAt = 0;
  var workers = 0;

  function s(v, max) {
    return typeof v === 'string' ? v.slice(0, max || MAX_STR) : '';
  }

  function cell(v) {
    if (typeof v === 'string') return v.slice(0, MAX_VALUE_STR);
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (typeof v === 'boolean') return v;
    return null;
  }

  function drop(cid) {
    var e = entries[cid];
    if (!e) return;
    totalRows -= e.rows ? e.rows.length : 0;
    delete entries[cid];
    delete open[cid];
    var i = order.indexOf(cid);
    if (i !== -1) order.splice(i, 1);
  }

  function entryFor(cid) {
    if (entries[cid]) return entries[cid];
    var e = {
      cid: cid, seq: 0, visualId: '', dashboardId: '', sheetId: '', visualType: '',
      fields: [], metrics: [], rows: null, rowsSeen: 0, available: null, noData: false, answered: false,
    };
    entries[cid] = e;
    order.push(cid);
    while (order.length > MAX_CIDS) drop(order[0]);
    return e;
  }

  function cidOf(v) {
    return s(v, 100);
  }

  function trimRow(r) {
    if (!r || typeof r !== 'object') return null;
    var group = [];
    var g = Array.isArray(r.group) ? r.group : [];
    for (var i = 0; i < g.length && i < MAX_FIELDS; i++) group.push(cell(g[i]));
    var metrics = {};
    var src = r.current && typeof r.current === 'object' && r.current.metrics && typeof r.current.metrics === 'object'
      ? r.current.metrics : {};
    var names = Object.keys(src);
    for (var j = 0; j < names.length && j < MAX_FIELDS; j++) {
      var name = names[j];
      if (name === '__proto__' || name.indexOf('!calc.') === 0 || name.length > MAX_STR) continue;
      var fns = src[name];
      if (!fns || typeof fns !== 'object') continue;
      var o = {};
      var keys = Object.keys(fns);
      for (var k = 0; k < keys.length && k < 10; k++) {
        if (keys[k] !== '__proto__') o[keys[k]] = cell(fns[keys[k]]);
      }
      metrics[name] = o;
    }
    return { group: group, metrics: metrics };
  }

  // main -> worker: remember what each START_VIS asked for.
  function onMainMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.messageType === 'CANCEL_QUERY') {
      lastActivityAt = now();
      return;
    }
    if (msg.messageType !== 'SEND_QUERY') return;
    var req = msg.payload && msg.payload.request;
    if (!req || typeof req !== 'object' || req.type !== 'START_VIS') return;
    var cid = cidOf(req.cid);
    if (!cid) return;
    lastActivityAt = now();
    var r = req.request && typeof req.request === 'object' ? req.request : {};
    var grp = r.cfg && typeof r.cfg === 'object' && r.cfg.group && typeof r.cfg.group === 'object' ? r.cfg.group : {};
    var e = entryFor(cid);
    e.visualId = s(r.visualId, 200);
    e.dashboardId = s(r.dashboardId, 64);
    e.sheetId = s(r.sheetId, 200);
    e.visualType = s(r.visualType, 40);
    e.fields = [];
    var f = Array.isArray(grp.fields) ? grp.fields : [];
    for (var i = 0; i < f.length && i < MAX_FIELDS; i++) e.fields.push(s(f[i] && f[i].name));
    e.metrics = [];
    var m = Array.isArray(grp.metrics) ? grp.metrics : [];
    for (var j = 0; j < m.length && e.metrics.length < MAX_FIELDS; j++) {
      var name = s(m[j] && m[j].name);
      if (name && name.indexOf('!calc.') !== 0) e.metrics.push({ name: name, func: s(m[j].func, 40) });
    }
    open[cid] = true;
  }

  // worker -> main: keep the LAST rows answer per request.
  function onWorkerMessage(msg) {
    if (!msg || typeof msg !== 'object' || msg.messageType !== 'SOCKET_RECEIVE') return;
    var p = msg.payload && typeof msg.payload === 'object' ? msg.payload : {};
    var data = p.data && typeof p.data === 'object' ? p.data : {};
    var status = p.status;
    lastActivityAt = now();
    var cid = cidOf(data.cid);
    if (!cid) return;
    if (status === 'message') {
      var rows = Array.isArray(data.data) ? data.data : [];
      var e = entryFor(cid);
      totalRows -= e.rows ? e.rows.length : 0;
      var kept = [];
      for (var i = 0; i < rows.length && kept.length < MAX_ROWS; i++) {
        var r = trimRow(rows[i]);
        if (r) kept.push(r);
      }
      e.rows = kept;
      e.rowsSeen = rows.length;
      e.available = typeof data.available === 'number' && isFinite(data.available) ? data.available : null;
      e.noData = false;
      e.answered = true;
      e.seq = ++seq;
      totalRows += kept.length;
      delete open[cid];
      while (totalRows > MAX_TOTAL_ROWS && order.length > 1) drop(order[0] === cid ? order[1] : order[0]);
    } else if (status === 'NO_DATA_FOUND' || data.status === 'NO_DATA_FOUND') {
      var n = entryFor(cid);
      totalRows -= n.rows ? n.rows.length : 0;
      n.rows = [];
      n.rowsSeen = 0;
      n.noData = true;
      n.answered = true;
      n.seq = ++seq;
      delete open[cid];
    } else if (status === 'START_VIS_DONE' || status === 'STOP_VIS_DONE') {
      delete open[cid];
    }
  }

  function observe(worker) {
    workers++;
    apply(addListener, worker, ['message', function (ev) {
      try { onWorkerMessage(ev && ev.data); } catch (e) { /* never break the page */ }
    }]);
    // Instance-level, so Worker.prototype stays untouched for everything else.
    defineProp(worker, 'postMessage', {
      configurable: true,
      writable: true,
      enumerable: false,
      value: function postMessage() {
        try { onMainMessage(arguments[0]); } catch (e) { /* never break the page */ }
        return apply(origPost, this, arguments);
      },
    });
  }

  // A Proxy keeps `new`, `instanceof`, subclassing (new.target), static
  // properties and `Worker.prototype` exactly as they were.
  var Wrapped = new Proxy(OrigWorker, {
    construct: function (target, args, newTarget) {
      var w = construct(target, args, newTarget);
      try { observe(w); } catch (e) { /* the page still gets its worker */ }
      return w;
    },
  });
  try {
    W.Worker = Wrapped;
  } catch (e) {
    return;
  }

  // --- bridge to content-quicksight.js -----------------------------------------

  function snapshot() {
    var out = [];
    for (var i = 0; i < order.length; i++) {
      var e = entries[order[i]];
      out.push({
        cid: e.cid, seq: e.seq, visualId: e.visualId, dashboardId: e.dashboardId, sheetId: e.sheetId,
        visualType: e.visualType, fields: e.fields, metrics: e.metrics, rows: e.rows || [],
        rowsSeen: e.rowsSeen, available: e.available, noData: e.noData, answered: e.answered,
      });
    }
    return out;
  }

  function pendingCount() {
    var n = 0;
    for (var k in open) n++; // eslint-disable-line no-unused-vars
    return n;
  }

  addListener.call(W, 'message', function (ev) {
    try {
      if (ev.source !== W || ev.origin !== origin) return;
      var d = ev.data;
      if (!d || typeof d !== 'object' || d.source !== TAG || d.dir !== 'req') return;
      var out = { source: TAG, dir: 'res', id: s(d.id, 64), query: s(d.query, 20) };
      if (d.query === 'activity') {
        out.quietMs = lastActivityAt ? now() - lastActivityAt : -1;
        out.pending = pendingCount();
        out.entries = order.length;
        out.workers = workers;
      } else if (d.query === 'snapshot') {
        out.entries = snapshot();
        out.workers = workers;
      } else if (d.query === 'reset') {
        entries = Object.create(null);
        order = [];
        open = Object.create(null);
        totalRows = 0;
      } else {
        return;
      }
      apply(winPost, W, [out, origin]);
    } catch (e) {
      /* never break the page */
    }
  });
})();
