;(function (g) {
  /**
   * Pure helpers for reading an embedded QuickSight report (Daily Sync kind
   * `amazon_reports`). No DOM / chrome.* access: content-quicksight.js hands
   * in what it read, and the background re-checks the result with
   * sanitizeDashboard. Runs under node --test.
   *
   * Where the data comes from (live 2026-11-14): tables are drawn on canvas,
   * so no cell is in the DOM. The report's own Web Worker receives every
   * visual's rows; inject-quicksight.js (MAIN world) watches that worker and
   * keeps, per request id (cid), the START_VIS summary and the LAST rows
   * answer. That snapshot comes from the page's world, so everything here
   * treats it as untrusted: only the fields of the contract's Dashboard
   * object are copied, every string and list is capped, and nothing else on
   * an input object (a token, a header, a config blob) can reach the output.
   *
   * Attaches to globalThis.ADI.quicksightCollect AND module.exports.
   */

  var MAX_ROWS = 5000;
  var MAX_COLUMNS = 2000;
  var MAX_VISUALS = 300;
  var MAX_FIELDS = 100;
  var MAX_STR = 300;
  var MAX_VALUE_STR = 2000;
  // The server's per-table answer cap seen on "EOC Detail": exactly this many
  // rows with available === this many means there were more.
  var SERVER_CAP = 500;
  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var TYPE_RE = /^[A-Z][A-Z0-9_]{1,40}$/;
  var SKIP_TYPES = ['NARRATION'];

  function str(v, max) {
    return typeof v === 'string' ? v.slice(0, max || MAX_STR) : '';
  }

  function num(v) {
    return typeof v === 'number' && isFinite(v) ? v : null;
  }

  function own(o, k) {
    return !!o && Object.prototype.hasOwnProperty.call(o, k);
  }

  // A cell value: string (capped), finite number, boolean or null.
  function cell(v) {
    if (typeof v === 'string') return v.slice(0, MAX_VALUE_STR);
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (typeof v === 'boolean') return v;
    return null;
  }

  function isCalc(name) {
    return String(name).indexOf('!calc.') === 0;
  }

  /** The dashboard id in a frame path …/embed/<hex>/dashboards/<id>…, lower-cased, or ''. */
  function dashboardIdFromPath(path) {
    var m = /\/dashboards\/([0-9a-f-]{36})(?:[/?#]|$)/i.exec(String(path || ''));
    return m && UUID_RE.test(m[1]) ? m[1].toLowerCase() : '';
  }

  /**
   * data-automation-context → {type, title}: "TABLE - EOC Detail" →
   * {TABLE, 'EOC Detail'}; "KPI" → {KPI, ''}. Only the FIRST " - " splits, so
   * a title holding " - " stays whole.
   */
  function parseVisualContext(text) {
    var s = String(text || '').trim();
    var at = s.indexOf(' - ');
    var type = (at === -1 ? s : s.slice(0, at)).trim();
    var title = at === -1 ? '' : s.slice(at + 3).trim();
    if (!TYPE_RE.test(type)) return { type: '', title: s.slice(0, MAX_STR) };
    return { type: type, title: title.slice(0, MAX_STR) };
  }

  /** "block-<visualId>" → visualId, or ''. */
  function visualIdFromBlockId(id) {
    var m = /^block-(.{1,200})$/.exec(String(id || ''));
    return m ? m[1] : '';
  }

  /**
   * The parsed #page-type-metadata JSON → {name, columns:{columnId: name}}.
   * Only dashboardMetadata.dashboard.dashboardName, and columnId/name from
   * preparedDataSourceResults[].columns[] and
   * preparedDataSourceOverlays[].calculatedColumns[], are read.
   */
  function extractMetadata(meta, maxColumns) {
    var cap = Number(maxColumns) > 0 ? Math.min(Number(maxColumns), MAX_COLUMNS) : MAX_COLUMNS;
    var dm = meta && typeof meta === 'object' && meta.dashboardMetadata && typeof meta.dashboardMetadata === 'object'
      ? meta.dashboardMetadata : {};
    var columns = {};
    var count = 0;
    function take(list) {
      (Array.isArray(list) ? list : []).forEach(function (c) {
        if (count >= cap || !c || typeof c !== 'object') return;
        var id = str(c.columnId, 200);
        var name = str(c.name, 200);
        if (!id || !name || id === '__proto__' || own(columns, id)) return;
        columns[id] = name;
        count++;
      });
    }
    (Array.isArray(dm.preparedDataSourceResults) ? dm.preparedDataSourceResults : []).forEach(function (r) {
      if (r && typeof r === 'object') take(r.columns);
    });
    (Array.isArray(dm.preparedDataSourceOverlays) ? dm.preparedDataSourceOverlays : []).forEach(function (o) {
      if (o && typeof o === 'object') take(o.calculatedColumns);
    });
    var dash = dm.dashboard && typeof dm.dashboard === 'object' ? dm.dashboard : {};
    return { name: str(dash.dashboardName, 200), columns: columns };
  }

  function cleanFields(list) {
    return (Array.isArray(list) ? list : []).slice(0, MAX_FIELDS).map(function (f) { return str(f); });
  }

  function cleanMetrics(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (m) {
      if (!m || typeof m !== 'object' || out.length >= MAX_FIELDS) return;
      var name = str(m.name);
      if (!name || isCalc(name)) return;
      out.push({ name: name, func: str(m.func, 40) });
    });
    return out;
  }

  // One row → {group, metrics}: `count`, `indexes`,
  // `conditionalFormattingMetrics` and `!calc.*` metrics never survive.
  function cleanRow(r) {
    if (!r || typeof r !== 'object') return null;
    var group = (Array.isArray(r.group) ? r.group : []).slice(0, MAX_FIELDS).map(cell);
    var metrics = {};
    var src = r.metrics && typeof r.metrics === 'object' ? r.metrics
      : (r.current && typeof r.current === 'object' && r.current.metrics && typeof r.current.metrics === 'object'
        ? r.current.metrics : {});
    Object.keys(src).slice(0, MAX_FIELDS).forEach(function (name) {
      if (name === '__proto__' || isCalc(name) || name.length > MAX_STR) return;
      var fns = src[name];
      if (!fns || typeof fns !== 'object') return;
      var o = {};
      Object.keys(fns).slice(0, 10).forEach(function (fn) {
        if (fn.length <= 40 && fn !== '__proto__') o[fn] = cell(fns[fn]);
      });
      metrics[name] = o;
    });
    return { group: group, metrics: metrics };
  }

  /**
   * Rows capped at `maxRows`, with the contract's truncation rule: cut here,
   * cut upstream (`rowsSeen` > kept), or the server's 500-row answer.
   */
  function capRows(rows, available, rowsSeen, maxRows) {
    var cap = Number(maxRows) > 0 ? Math.min(Number(maxRows), MAX_ROWS) : MAX_ROWS;
    var list = Array.isArray(rows) ? rows : [];
    var kept = [];
    for (var i = 0; i < list.length && kept.length < cap; i++) {
      var r = cleanRow(list[i]);
      if (r) kept.push(r);
    }
    var seen = Math.max(num(rowsSeen) || 0, list.length);
    var truncated = seen > kept.length || (kept.length === SERVER_CAP && available === SERVER_CAP);
    return { rows: kept, truncated: truncated };
  }

  /**
   * The MAIN-world snapshot ({entries:[…]}) → one entry per visualId. A visual
   * is asked for more than once (KPIs twice, again after a control settles),
   * so among its answered requests the LAST one that brought rows wins.
   *
   * ⚠ An answer WITH rows always beats a "no data" answer, whatever their
   * order. Seen live 2026-11-13 on the Engine Off Compliance "EOC Summary"
   * pivot: it sends several queries for the one visual, one of which answers
   * NO_DATA_FOUND AFTER the 84-row answer. Plain "last wins" saved that table
   * as empty. "No data" stands only when no request for the visual had rows.
   * Unanswered requests are dropped.
   */
  function latestByVisual(snapshot, dashboardId) {
    var entries = snapshot && Array.isArray(snapshot.entries) ? snapshot.entries : [];
    var want = String(dashboardId || '').toLowerCase();
    var best = Object.create(null);
    entries.forEach(function (e) {
      if (!e || typeof e !== 'object' || e.answered !== true) return;
      var vid = str(e.visualId, 200);
      if (!vid) return;
      // Only this dashboard's visuals (visualId = <dashboardId>_<uuid>).
      var dash = str(e.dashboardId, 64).toLowerCase();
      if (want && dash !== want && vid.toLowerCase().indexOf(want + '_') !== 0) return;
      var seq = num(e.seq) || 0;
      var hasRows = Array.isArray(e.rows) && e.rows.length > 0;
      var cur = own(best, vid) ? best[vid] : null;
      var wins = !cur
        || (hasRows && !cur.hasRows)
        || (hasRows === cur.hasRows && seq >= cur.seq);
      if (wins) best[vid] = { seq: seq, hasRows: hasRows, e: e };
    });
    return Object.keys(best).map(function (k) { return best[k].e; });
  }

  /**
   * The contract's Dashboard object.
   * @param {{dashboardId:string, name:string, columns:object,
   *   sheets:Array<{index,title}>, dom:{[visualId]:{type,title,sheetIndex}},
   *   snapshot:{entries:Array}, maxRows?:number, maxColumns?:number}} o
   */
  function buildDashboard(o) {
    var dashboardId = str(o.dashboardId, 64).toLowerCase();
    var sheets = (Array.isArray(o.sheets) ? o.sheets : []).slice(0, 50).map(function (s, i) {
      return { index: i, title: str(s && s.title, 200) };
    });
    if (!sheets.length) sheets = [{ index: 0, title: '' }];
    var dom = o.dom && typeof o.dom === 'object' ? o.dom : {};
    var latest = latestByVisual(o.snapshot, dashboardId);

    // A visual the DOM never showed takes its sheet from a sibling the DOM did
    // show (same START_VIS sheetId).
    var sheetOfId = Object.create(null);
    latest.forEach(function (e) {
      var d = own(dom, e.visualId) ? dom[e.visualId] : null;
      var sid = str(e.sheetId, 200);
      if (d && sid && !own(sheetOfId, sid)) sheetOfId[sid] = d.sheetIndex;
    });

    var visuals = [];
    latest.forEach(function (e) {
      if (visuals.length >= MAX_VISUALS) return;
      var d = own(dom, e.visualId) && dom[e.visualId] && typeof dom[e.visualId] === 'object' ? dom[e.visualId] : {};
      var type = TYPE_RE.test(str(d.type, 40)) ? d.type : (TYPE_RE.test(str(e.visualType, 40)) ? e.visualType : '');
      if (SKIP_TYPES.indexOf(type) !== -1) return;
      var idx = num(d.sheetIndex);
      if (idx == null) idx = num(sheetOfId[str(e.sheetId, 200)]);
      if (idx == null || idx < 0 || idx >= sheets.length) idx = 0;
      var available = num(e.available);
      var capped = e.noData === true ? { rows: [], truncated: false } : capRows(e.rows, available, e.rowsSeen, o.maxRows);
      visuals.push({
        visualId: str(e.visualId, 200),
        type: type,
        title: str(d.title, MAX_STR).trim(),
        sheetIndex: idx,
        sheetTitle: sheets[idx].title,
        fields: cleanFields(e.fields),
        metrics: cleanMetrics(e.metrics),
        rows: capped.rows,
        available: available,
        noData: e.noData === true,
        truncated: capped.truncated,
      });
    });

    var cols = {};
    var n = 0;
    var colCap = Number(o.maxColumns) > 0 ? Math.min(Number(o.maxColumns), MAX_COLUMNS) : MAX_COLUMNS;
    var src = o.columns && typeof o.columns === 'object' ? o.columns : {};
    Object.keys(src).forEach(function (k) {
      if (n >= colCap || k.length > 200 || k === '__proto__' || typeof src[k] !== 'string') return;
      cols[k] = src[k].slice(0, 200);
      n++;
    });

    return {
      dashboardId: dashboardId,
      name: str(o.name, 200),
      columns: cols,
      sheets: sheets,
      visuals: visuals,
    };
  }

  /**
   * A Dashboard that crossed a message boundary, rebuilt from its own fields
   * only (the background runs this on every QS_COLLECT_RESULT). Returns null
   * when it is not for `want.dashboardId`.
   */
  function sanitizeDashboard(dash, want) {
    if (!dash || typeof dash !== 'object') return null;
    var w = want || {};
    var id = str(dash.dashboardId, 64).toLowerCase();
    if (!UUID_RE.test(id) || (w.dashboardId && id !== String(w.dashboardId).toLowerCase())) return null;
    var visuals = (Array.isArray(dash.visuals) ? dash.visuals : []).map(function (v, i) {
      if (!v || typeof v !== 'object') return null;
      return {
        visualId: str(v.visualId, 200), dashboardId: id, seq: i, answered: true,
        visualType: v.type, sheetId: '', fields: v.fields, metrics: v.metrics,
        rows: v.rows, available: v.available, noData: v.noData === true,
        rowsSeen: 0,
      };
    }).filter(Boolean);
    var dom = Object.create(null);
    (Array.isArray(dash.visuals) ? dash.visuals : []).forEach(function (v) {
      if (v && typeof v === 'object' && typeof v.visualId === 'string') {
        dom[v.visualId] = { type: v.type, title: v.title, sheetIndex: v.sheetIndex };
      }
    });
    var out = buildDashboard({
      dashboardId: id,
      name: str(dash.name, 200) || str(w.name, 200),
      columns: dash.columns,
      sheets: dash.sheets,
      dom: dom,
      snapshot: { entries: visuals },
      maxRows: w.maxRows,
      maxColumns: w.maxColumns,
    });
    // A truncation flag set upstream survives the rebuild.
    out.visuals.forEach(function (v, i) {
      var src = dash.visuals.filter(function (x) { return x && x.visualId === v.visualId; })[0];
      if (src && src.truncated === true) out.visuals[i].truncated = true;
    });
    return out;
  }

  var api = {
    MAX_ROWS: MAX_ROWS,
    MAX_COLUMNS: MAX_COLUMNS,
    SERVER_CAP: SERVER_CAP,
    dashboardIdFromPath: dashboardIdFromPath,
    parseVisualContext: parseVisualContext,
    visualIdFromBlockId: visualIdFromBlockId,
    extractMetadata: extractMetadata,
    cleanRow: cleanRow,
    capRows: capRows,
    latestByVisual: latestByVisual,
    buildDashboard: buildDashboard,
    sanitizeDashboard: sanitizeDashboard,
  };
  g.ADI = g.ADI || {};
  g.ADI.quicksightCollect = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
