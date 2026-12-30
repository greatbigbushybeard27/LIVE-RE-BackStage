/* Regency Events Equipment QR Labels v2
 * Persistent per-physical-unit QR identities and printable 50 x 35 mm label sheets (32 per A4).
 * Uses the existing Backstage data/save pipeline; no separate database.
 */
(function () {
  'use strict';

  const CATEGORIES = [
    { key: 'items', label: 'AV Equipment' },
    { key: 'furnitureProps', label: 'Furniture & Props' },
    { key: 'powerEquipment', label: 'Power & Distro' },
    { key: 'paChillersEquipment', label: 'PA Caravans & Chillers' },
    { key: 'handlingEquipment', label: 'Handling Equipment' },
    { key: 'portalooEquipment', label: 'Portaloo Stock' },
    { key: 'marqueeEquipment', label: 'Marquee Stock' }
  ];
  const GREEN = '#14532d';
  const LIGHT_GREEN = '#247044';

  function store() {
    try { if (typeof data !== 'undefined' && data) return data; } catch (_) {}
    return window.data || null;
  }
  function saveData() {
    try { if (typeof window.save === 'function') window.save(); } catch (e) { console.warn('QR label save failed', e); }
  }
  function makeToken() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase();
    return (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)).toUpperCase().slice(-16);
  }
  function safeText(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  }
  function unitCount(record) {
    const n = Number(record && (record.totalQty != null ? record.totalQty : record.quantity));
    return Math.max(1, Math.min(500, Number.isFinite(n) && n > 0 ? Math.floor(n) : 1));
  }
  function ensureUnits(record) {
    if (!record) return [];
    if (!Array.isArray(record.qrUnits)) record.qrUnits = [];
    const wanted = record.qrShared ? 1 : unitCount(record);
    while (record.qrUnits.length < wanted) {
      const token = makeToken();
      record.qrUnits.push({
        token: token,
        equipmentId: 'AV-' + token.slice(0, 6),
        unitNumber: record.qrUnits.length + 1,
        createdAt: new Date().toISOString()
      });
    }
    record.qrUnits.forEach((unit, index) => {
      if (!unit.token) unit.token = makeToken();
      if (!unit.equipmentId) unit.equipmentId = 'AV-' + String(unit.token).replace(/[^A-Z0-9]/gi, '').slice(0, 6).toUpperCase();
      if (!unit.unitNumber) unit.unitNumber = index + 1;
    });
    return record.qrUnits.slice(0, wanted);
  }
  function records() {
    const d = store();
    if (!d) return [];
    return CATEGORIES.flatMap(category => (Array.isArray(d[category.key]) ? d[category.key] : []).map(record => ({ record, category })));
  }
  function qrUrl(token) {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('equipmentQr', token);
    return url.toString();
  }
  function assetUrl(name) {
    try { return new URL('./' + name, window.location.href).toString(); } catch (e) { return './' + name; }
  }
  function unitPayload(record, unit) {
    const count = unitCount(record);
    return {
      id: unit.equipmentId || 'AV-' + String(unit.token).slice(0, 6),
      unitText: record.qrShared && count > 1 ? 'ALL ' + count + ' UNITS' : count > 1 ? 'UNIT ' + String(unit.unitNumber).padStart(2, '0') : 'INDIVIDUAL ITEM',
      url: qrUrl(unit.token)
    };
  }
  /* Groups the flat unit list into one row per equipment record for the print screen. */
  function buildPayload(entries) {
    const groups = [];
    const records = [];
    const byRecord = new Map();
    entries.forEach(entry => {
      const r = entry.record;
      let g = byRecord.get(r);
      if (!g) {
        g = {
          gid: groups.length,
          name: r.name || r.title || 'Unnamed equipment',
          detail: r.description || r.model || r.category || entry.category.label,
          count: unitCount(r),
          shared: !!r.qrShared,
          units: []
        };
        byRecord.set(r, g);
        groups.push(g);
        records.push(r);
      }
      g.units.push(unitPayload(r, entry.unit));
    });
    window.__reQrRecords = records;
    return {
      groups: groups,
      logoBlack: assetUrl('regency-label-logo-onblack.png'),
      logoWhite: assetUrl('regency-label-logo-onwhite.png')
    };
  }
  /* Called from the print window: one shared ID for every unit, or a separate ID for each unit. */
  window.__reQrSetMode = function (gid, shared) {
    const record = (window.__reQrRecords || [])[gid];
    if (!record) return null;
    record.qrShared = !!shared;
    const units = ensureUnits(record);
    saveData();
    return units.map(unit => unitPayload(record, unit));
  };
  /* Runs INSIDE the print window (serialised with toString), so it must not use anything from this file. */
  function printApp(payload) {
    var COLS = 4, ROWS = 8, PER = COLS * ROWS;
    var LS = {};
    function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
    function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
    function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    var state = {
      white: lsGet('re_label_style', 'black') === 'white',
      start: 1,
      dx: parseFloat(lsGet('re_label_dx', '0')) || 0,
      dy: parseFloat(lsGet('re_label_dy', '0')) || 0,
      qty: payload.groups.map(function (g) { return payload.groups.length > 1 ? 0 : g.units.length; }),
      shelf: payload.groups.map(function () { return 0; })
    };
    var qrCache = {};
    var find = document.getElementById('find');
    function qrFor(url) {
      if (qrCache[url]) return qrCache[url];
      var holder = document.createElement('div');
      holder.style.cssText = 'position:absolute;left:-9999px;top:0';
      document.body.appendChild(holder);
      var out = '';
      try {
        new QRCode(holder, { text: url, width: 220, height: 220, colorDark: '#000000', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
        var cv = holder.querySelector('canvas');
        out = cv ? cv.toDataURL('image/png') : (holder.querySelector('img') || {}).src || '';
      } catch (e) {}
      holder.remove();
      qrCache[url] = out;
      return out;
    }
    function slots() {
      var list = [];
      for (var i = 1; i < state.start; i++) list.push(null);
      payload.groups.forEach(function (g, gi) {
        var n = state.qty[gi] || 0;
        for (var k = 0; k < n; k++) list.push({ g: g, u: g.units[k % g.units.length] });
        var sh = state.shelf[gi] || 0;
        for (var j = 0; j < sh; j++) list.push({ g: g, u: g.units[j % g.units.length], shelf: true });
      });
      return list;
    }
    function labelHtml(s) {
      if (!s) return '<div class="lab blank"></div>';
      return '<div class="lab"><div class="lc"><div class="logo"><img src="' + (state.white ? payload.logoWhite : payload.logoBlack) + '" alt="Regency Events"></div>' +
        '<div class="nm">' + esc(s.g.name) + '</div><div class="dt">' + esc(s.g.detail) + '</div>' +
        '<div class="idb"><span>' + (s.shelf ? 'SHELF' : 'ID') + '</span><b>' + esc(s.u.id) + '</b></div></div>' +
        '<div class="rc"><div class="qr"><img src="' + qrFor(s.u.url) + '" alt=""></div><small>' + (s.shelf ? 'SHELF LABEL' : esc(s.u.unitText)) + '</small></div></div>';
    }
    function render() {
      var list = slots();
      var pages = Math.max(1, Math.ceil(list.length / PER));
      var html = '';
      for (var p = 0; p < pages; p++) {
        var cells = '';
        for (var c = 0; c < PER; c++) cells += labelHtml(list[p * PER + c] || null);
        html += '<section class="page"><div class="grid" style="margin-left:' + state.dx + 'mm;margin-top:' + state.dy + 'mm">' + cells + '</div></section>';
      }
      document.getElementById('pages').innerHTML = html;
      document.getElementById('pages').className = 'pages' + (state.white ? ' white' : '');
      var real = list.filter(Boolean).length;
      document.getElementById('sum').textContent = real === 0 ? 'Nothing selected yet: tap + next to the items you want.' : real + ' label' + (real === 1 ? '' : 's') + ' · ' + pages + ' sheet' + (pages === 1 ? '' : 's') + ' (' + PER + ' per sheet)';
      document.getElementById('stBlack').className = state.white ? '' : 'on';
      document.getElementById('stWhite').className = state.white ? 'on' : '';
      fit();
    }
    function fit() {
      var w = Math.min(window.innerWidth, 900) - 16;
      var z = Math.min(1, w / (210 / 25.4 * 96));
      document.documentElement.style.setProperty('--z', z);
    }
    function others(gi) { var t = 0; payload.groups.forEach(function (g, i) { if (i !== gi) t += state.qty[i] || 0; }); return t; }
    function buildRows() {
      var box = document.getElementById('rows');
      box.innerHTML = payload.groups.map(function (g, gi) {
        var mode = g.count > 1 ? '<div class="mode"><span>ID code:</span><button data-s="' + gi + '" data-v="1" class="' + (g.shared ? 'on' : '') + '">Same on all ' + g.count + '</button><button data-s="' + gi + '" data-v="0" class="' + (g.shared ? '' : 'on') + '">Separate for each</button></div>' : '';
        return '<div class="row" data-name="' + esc((g.name + ' ' + g.detail).toLowerCase()) + '"><div class="rtop"><div class="rn"><b>' + esc(g.name) + '</b><small>' + g.units.length + ' ID code' + (g.units.length === 1 ? '' : 's') + (g.count > 1 ? ' · ' + g.count + ' in stock' : '') + '</small></div>' +
          '<div class="qc"><span>Labels</span><button data-m="' + gi + '">−</button><input type="number" min="0" max="640" inputmode="numeric" data-q="' + gi + '" value="' + state.qty[gi] + '"><button data-p="' + gi + '">+</button></div></div>' +
          mode +
          '<div class="rbot"><div class="qc"><span>Shelf labels</span><button data-sm="' + gi + '">−</button><input type="number" min="0" max="640" inputmode="numeric" data-sh="' + gi + '" value="' + state.shelf[gi] + '"><button data-sp="' + gi + '">+</button></div><button class="fill" data-f="' + gi + '">Fill sheet</button></div></div>';
      }).join('');
      if (find) find.oninput();
    }
    var rowsBox = document.getElementById('rows');
    function syncInputs(gi) {
      var q = rowsBox.querySelector('[data-q="' + gi + '"]'), h = rowsBox.querySelector('[data-sh="' + gi + '"]');
      if (q) q.value = state.qty[gi];
      if (h) h.value = state.shelf[gi];
    }
    rowsBox.addEventListener('click', function (ev) {
      var t = ev.target, gi;
      if (t.hasAttribute('data-m')) { gi = +t.getAttribute('data-m'); state.qty[gi] = Math.max(0, (state.qty[gi] || 0) - 1); }
      else if (t.hasAttribute('data-p')) { gi = +t.getAttribute('data-p'); state.qty[gi] = Math.min(640, (state.qty[gi] || 0) + 1); }
      else if (t.hasAttribute('data-sm')) { gi = +t.getAttribute('data-sm'); state.shelf[gi] = Math.max(0, (state.shelf[gi] || 0) - 1); }
      else if (t.hasAttribute('data-sp')) { gi = +t.getAttribute('data-sp'); state.shelf[gi] = Math.min(640, (state.shelf[gi] || 0) + 1); }
      else if (t.hasAttribute('data-f')) {
        gi = +t.getAttribute('data-f');
        var used = (state.start - 1) + others(gi) + (state.shelf[gi] || 0);
        state.qty[gi] = PER - (used % PER);
      } else if (t.hasAttribute('data-s')) {
        gi = +t.getAttribute('data-s');
        var shared = t.getAttribute('data-v') === '1';
        var res = null;
        try { res = window.opener && window.opener.__reQrSetMode ? window.opener.__reQrSetMode(payload.groups[gi].gid, shared) : null; } catch (e) {}
        if (!res) { alert('Could not change the ID code. Please close this window and open the labels again from Backstage.'); return; }
        payload.groups[gi].units = res; payload.groups[gi].shared = shared;
        qrCache = {};
        if (payload.groups.length < 2) state.qty[gi] = shared ? 1 : payload.groups[gi].count;
        else state.qty[gi] = Math.min(state.qty[gi], res.length > 1 ? 640 : state.qty[gi]);
        buildRows();
      } else return;
      syncInputs(gi);
      render();
    });
    rowsBox.addEventListener('input', function (ev) {
      var t = ev.target;
      if (t.hasAttribute('data-q')) { state.qty[+t.getAttribute('data-q')] = Math.max(0, Math.min(640, parseInt(t.value, 10) || 0)); render(); }
      else if (t.hasAttribute('data-sh')) { state.shelf[+t.getAttribute('data-sh')] = Math.max(0, Math.min(640, parseInt(t.value, 10) || 0)); render(); }
    });
    document.getElementById('stBlack').onclick = function () { state.white = false; lsSet('re_label_style', 'black'); render(); };
    document.getElementById('stWhite').onclick = function () { state.white = true; lsSet('re_label_style', 'white'); render(); };
    if (payload.groups.length < 2) find.parentNode.style.display = 'none';
    find.oninput = function () {
      var q = find.value.trim().toLowerCase();
      var rows = document.querySelectorAll('#rows .row');
      for (var i = 0; i < rows.length; i++) rows[i].style.display = (!q || rows[i].getAttribute('data-name').indexOf(q) > -1) ? '' : 'none';
    };
    document.getElementById('start').oninput = function () { state.start = Math.max(1, Math.min(PER, parseInt(this.value, 10) || 1)); render(); };
    document.getElementById('dx').oninput = function () { state.dx = parseFloat(this.value) || 0; lsSet('re_label_dx', state.dx); render(); };
    document.getElementById('dy').oninput = function () { state.dy = parseFloat(this.value) || 0; lsSet('re_label_dy', state.dy); render(); };
    document.getElementById('dx').value = state.dx;
    document.getElementById('dy').value = state.dy;
    document.getElementById('printBtn').onclick = function () { window.print(); };
    window.addEventListener('resize', fit);
    buildRows();
    render();
  }
  var PRINT_CSS = [
    '@page{size:A4 portrait;margin:0}*{box-sizing:border-box}',
    'body{margin:0;background:#e5e7eb;font-family:Arial,Helvetica,sans-serif;color:#111}',
    '.panel{background:#fff;padding:12px 14px;border-bottom:1px solid #d1d5db}',
    '.panel h1{font-size:16px;margin:0 0 4px}.panel .sub{font-size:12px;color:#555;margin-bottom:8px}',
    '.bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}',
    'button{font:inherit;border-radius:8px;padding:9px 14px;font-weight:700;border:2px solid #14532d;background:#fff;color:#14532d}',
    'button.on,#printBtn{background:#14532d;color:#fff}',
    '.row{display:flex;gap:8px;align-items:center;justify-content:space-between;border:1px solid #d1d5db;border-radius:10px;padding:8px 10px;margin:6px 0}',
    '.rn{min-width:0;flex:1}.rn b{display:block;font-size:14px}.rn small{color:#666;font-size:11px}',
    '.qc{display:flex;gap:4px;align-items:center}.qc button{padding:6px 12px;font-size:16px}',
    '.qc input{width:56px;text-align:center;font-size:16px;padding:7px 4px;border:1px solid #9ca3af;border-radius:6px}',
    '.fill{padding:7px 10px;font-size:12px}',
    '.rtop,.rbot{display:flex;gap:8px;align-items:center;justify-content:space-between}.row{flex-direction:column;align-items:stretch}.rbot{margin-top:6px}.qc span{font-size:12px;color:#555;margin-right:2px}',
    '.mode{display:flex;gap:6px;align-items:center;margin-top:6px;font-size:12px;color:#555}.mode button{padding:6px 10px;font-size:12px}.mode button.on{background:#14532d;color:#fff}',
    '.opt{font-size:13px;display:flex;gap:6px;align-items:center}.opt input{width:64px;font-size:15px;padding:6px;border:1px solid #9ca3af;border-radius:6px}',
    '.sum{font-weight:700;font-size:14px}',
    'details{font-size:13px;margin-top:6px}.hint{font-size:12px;color:#555;margin-top:6px}',
    '.err{color:#991b1b;background:#fee2e2;padding:10px;margin:10px;border-radius:8px;font-size:13px}',
    '.pages{padding:8px 0}',
    '@media screen{.page{zoom:var(--z,1);margin:0 auto 10px;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.25)}}',
    '.page{width:210mm;height:297mm;position:relative;overflow:hidden;page-break-after:always;break-after:page}',
    '.grid{display:grid;grid-template-columns:repeat(4,50mm);grid-auto-rows:35mm;column-gap:2mm;row-gap:2mm;padding:1.5mm 0 0 2mm}',
    '.lab{width:50mm;height:35mm;border-radius:2.2mm;padding:1.5mm;display:flex;gap:1.2mm;overflow:hidden;background:#020403;border:.8mm solid #168b36;color:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}',
    '.lab.blank{background:transparent;border:0}',
    '.lc{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:space-between}',
    '.logo{height:9mm}.logo img{display:block;height:9mm;max-width:100%;object-fit:contain;object-position:left center}',
    '.nm{font-size:8.5pt;line-height:1.05;font-weight:900;text-transform:uppercase;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere}',
    '.dt{font-size:5pt;line-height:1.1;text-transform:uppercase;font-weight:700;color:#d1d5db;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}',
    '.idb{display:flex;align-items:baseline;gap:1.2mm;background:#14782f;border-radius:1mm;padding:.8mm 1.4mm}',
    '.idb span{font-size:4.5pt;font-weight:800;letter-spacing:.2mm}.idb b{font-size:7.5pt;letter-spacing:.15mm;white-space:nowrap}',
    '.rc{width:19mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.8mm}',
    '.qr{width:19mm;height:19mm;background:#fff;padding:.8mm;border-radius:1mm}.qr img{width:100%;height:100%;display:block}',
    '.rc small{font-size:3.6pt;color:#d1d5db;text-align:center;line-height:1.1}',
    '.white .lab{background:#fff;color:#000;border:.3mm solid #000}.white .dt,.white .rc small{color:#000}',
    '.white .idb{background:#fff;border:.3mm solid #000;color:#000}.white .qr{padding:0;border-radius:0}',
    '@media print{.panel{display:none}body{background:#fff}.pages{padding:0}.page{margin:0;box-shadow:none;zoom:1}}'
  ].join('');
  function openPrintWindow(entries) {
    const win = window.open('', '_blank');
    if (!win) {
      alert('Please allow pop-ups for Backstage so the label sheet can open for printing.');
      return;
    }
    const payload = JSON.stringify(buildPayload(entries)).replace(/</g, '\\u003c');
    const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>Regency Events Equipment Labels</title><style>' + PRINT_CSS + '</style></head><body>' +
      '<div class="panel"><h1>Regency Events labels</h1><div class="sub">50 × 35 mm labels, 32 per A4 sheet (4 across, 8 down)</div>' +
      '<div class="bar"><button id="stBlack">Black label</button><button id="stWhite">White label (saves ink)</button></div>' +
      '<div class="bar"><input id="find" type="search" placeholder="Search items to add to the sheet" style="flex:1;font-size:16px;padding:9px;border:1px solid #9ca3af;border-radius:8px"></div><div id="rows"></div>' +
      '<div class="bar"><label class="opt">Start at label no. <input id="start" type="number" min="1" max="32" value="1" inputmode="numeric"></label><span class="hint">Use this to carry on with a part-used sheet.</span></div>' +
      '<div class="bar"><span class="sum" id="sum"></span><button id="printBtn">Print</button></div>' +
      '<div class="hint">Print on A4 at 100% / Actual size, with margins set to None. Tap + next to each item you want on the sheet (or type an amount). Each label has its own ID; asking for more labels than there are units repeats them.</div>' +
      '<details><summary>Labels not lining up? Nudge the print</summary><div class="bar"><label class="opt">Right (mm) <input id="dx" type="number" step="0.5" value="0"></label><label class="opt">Down (mm) <input id="dy" type="number" step="0.5" value="0"></label></div><div class="hint">Do a test print on plain paper and hold it against a label sheet to the light. Use negative numbers to move left or up.</div></details></div>' +
      '<div id="pages" class="pages"></div>' +
      '<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"><\/script><script>' +
      'window.addEventListener("load",function(){if(!window.QRCode){document.body.insertAdjacentHTML("afterbegin","<div class=err>QR library could not load. Please reconnect to the internet and reopen the labels.</div>");return;}(' + printApp.toString() + ')(' + payload + ');});' +
      '<\/script></body></html>';
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
  function collectEntries(filterKey, filterId) {
    const d = store();
    if (!d) return [];
    const entries = [];
    CATEGORIES.forEach(category => {
      if (filterKey && category.key !== filterKey) return;
      (Array.isArray(d[category.key]) ? d[category.key] : []).forEach(record => {
        if (filterId && String(record.id) !== String(filterId)) return;
        ensureUnits(record).forEach(unit => entries.push({ record, category, unit }));
      });
    });
    saveData();
    return entries;
  }
  window.__backstagePrintEquipmentLabels = function (categoryKey, recordId) {
    const entries = collectEntries(categoryKey || null, recordId || null);
    if (!entries.length) {
      alert('There is no equipment to label yet.');
      return;
    }
    openPrintWindow(entries);
  };
  window.__backstageEnsureEquipmentQr = function (record) {
    const before = Array.isArray(record && record.qrUnits) ? record.qrUnits.length : 0;
    const units = ensureUnits(record);
    if (units.length !== before) saveData();
    return units;
  };

  function injectButtons() {
    const host = document.getElementById('equipment');
    if (!host) return;
    let changed = false;
    records().forEach(entry => {
      const before = Array.isArray(entry.record.qrUnits) ? entry.record.qrUnits.length : 0;
      if (ensureUnits(entry.record).length !== before) changed = true;
    });
    if (changed) saveData();
    const sectionHead = host.querySelector('.section-head');
    if (sectionHead && !sectionHead.querySelector('.re-print-all')) {
      const button = document.createElement('button');
      button.className = 're-print-all';
      button.textContent = 'Print QR Labels';
      button.style.cssText = 'background:#14532d;border:1px solid #247044;color:#fff;border-radius:10px;padding:10px 13px;font-weight:750;width:auto';
      button.addEventListener('click', () => window.__backstagePrintEquipmentLabels());
      sectionHead.appendChild(button);
    }

  }
  function showScannedEquipment() {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('equipmentQr');
    if (!token) return true;
    if (document.getElementById('re-equipment-qr-view')) return true;
    let match = null;
    records().some(entry => {
      const units = Array.isArray(entry.record.qrUnits) ? entry.record.qrUnits : [];
      const unit = units.find(item => item && item.token === token);
      if (unit) { match = { record: entry.record, category: entry.category, unit }; return true; }
      return false;
    });
    if (!match) return false;
    const r = match.record, u = match.unit;
    const overlay = document.createElement('div');
    overlay.id = 're-equipment-qr-view';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.88);display:grid;place-items:center;padding:18px;font-family:Arial,sans-serif';
    overlay.innerHTML = '<section style="width:min(100%,480px);background:#080b09;border:2px solid ' + GREEN + ';border-radius:18px;padding:20px;color:#fff;box-shadow:0 20px 70px #000">' +
      '<img src="./regency-logo.png" alt="Regency Events" style="display:block;max-width:240px;max-height:58px;object-fit:contain;margin:0 auto 18px">' +
      '<div style="color:#79bd8a;font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase">' + safeText(match.category.label) + ' · ' + safeText(u.equipmentId) + '</div>' +
      '<h1 style="font-size:26px;line-height:1.1;margin:8px 0">' + safeText(r.name || r.title || 'Unnamed equipment') + '</h1>' +
      '<p style="color:#cbd5ce;margin:0 0 16px">' + safeText(r.description || r.model || r.category || '') + '</p>' +
      '<div style="border-top:1px solid ' + GREEN + ';padding-top:12px;display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
      '<div><small style="color:#9ca3af">' + (r.qrShared && unitCount(r) > 1 ? 'QUANTITY' : 'UNIT') + '</small><div style="font-weight:700">' + (r.qrShared && unitCount(r) > 1 ? String(unitCount(r)) + ' (one code for all)' : String(u.unitNumber || 1) + ' of ' + unitCount(r)) + '</div></div>' +
      '<div><small style="color:#9ca3af">STATUS</small><div style="font-weight:700">' + safeText(r.status || r.availability || 'In stock') + '</div></div></div>' +
      '<button id="re-qr-close" style="width:100%;margin-top:18px;padding:12px;border:0;border-radius:10px;background:' + GREEN + ';color:#fff;font-weight:700">Close</button></section>';
    document.body.appendChild(overlay);
    document.getElementById('re-qr-close').addEventListener('click', function () {
      overlay.remove();
      params.delete('equipmentQr');
      const url = new URL(window.location.href);
      url.search = params.toString();
      history.replaceState({}, '', url.toString());
    });
    return true;
  }

  function boot() {
    const host = document.getElementById('equipment');
    if (host && window.MutationObserver) {
      new MutationObserver(injectButtons).observe(host, { childList: true, subtree: true });
      injectButtons();
    }
    let attempts = 0;
    const timer = setInterval(function () {
      attempts++;
      if (store() && showScannedEquipment()) clearInterval(timer);
      if (attempts >= 20) clearInterval(timer);
    }, 300);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
