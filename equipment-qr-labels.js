/* Regency Events Equipment QR Labels v1
 * Persistent per-physical-unit QR identities and 50mm printable label sheets.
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
    const wanted = unitCount(record);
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
  function labelHtml(entry, unit) {
    const r = entry.record;
    const name = r.name || r.title || 'Unnamed equipment';
    const detail = r.description || r.model || r.category || entry.category.label;
    const id = unit.equipmentId || 'AV-' + unit.token.slice(0, 6);
    const unitText = unitCount(r) > 1 ? 'UNIT ' + String(unit.unitNumber).padStart(2, '0') : 'INDIVIDUAL ITEM';
    const url = qrUrl(unit.token);
    return '<article class="re-label">' +
      '<header class="re-label-brand"><img src="./regency-logo.png" alt="Regency Events"><span>Ltd</span></header>' +
      '<div class="re-label-main"><div class="re-label-copy"><h2>' + safeText(name) + '</h2><p>' + safeText(detail) + '</p></div>' +
      '<div class="re-label-qr"><div class="re-qr" data-qr="' + safeText(url) + '"></div></div></div>' +
      '<footer class="re-label-footer"><b>' + safeText(id) + '</b><span>' + safeText(unitText) + '</span></footer>' +
      '</article>';
  }
  function openPrintWindow(entries) {
    const win = window.open('', '_blank');
    if (!win) {
      alert('Please allow pop-ups for Backstage so the label sheet can open for printing.');
      return;
    }
    const labels = entries.map(entry => labelHtml(entry, entry.unit)).join('');
    const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>Regency Events Equipment Labels</title>' +
      '<style>' +
      '@page{size:A4 portrait;margin:13.5mm}*{box-sizing:border-box}body{margin:0;background:#fff;color:#fff;font-family:Arial,Helvetica,sans-serif}' +
      '.toolbar{position:sticky;top:0;background:#f3f4f6;color:#111;padding:10px 14px;display:flex;gap:12px;align-items:center;justify-content:space-between;font:14px Arial;z-index:5}' +
      '.toolbar button{background:#14532d;color:#fff;border:0;border-radius:8px;padding:10px 16px;font-weight:700}' +
      '.sheet{display:grid;grid-template-columns:repeat(3,50mm);grid-auto-rows:50mm;gap:4mm;justify-content:center;padding:10mm 0}' +
      '.re-label{width:50mm;height:50mm;background:#050706;border:1mm solid ' + GREEN + ';border-radius:2.2mm;padding:2.2mm;display:flex;flex-direction:column;overflow:hidden;break-inside:avoid;position:relative}' +
      '.re-label-brand{height:8mm;min-height:8mm;border-bottom:.45mm solid ' + GREEN + ';display:flex;align-items:center;justify-content:space-between;padding:0 1mm 1mm}' +
      '.re-label-brand img{display:block;max-width:37mm;max-height:6.2mm;object-fit:contain;object-position:left center}' +
      '.re-label-brand span{color:#fff;font-size:5pt;font-weight:700}' +
      '.re-label-main{display:flex;align-items:center;gap:1.2mm;flex:1;min-height:0;padding:1.5mm 0}' +
      '.re-label-copy{min-width:0;flex:1;display:flex;flex-direction:column;justify-content:center;overflow:hidden}' +
      '.re-label-copy h2{font-size:10pt;line-height:1.05;margin:0 0 1.4mm;font-weight:800;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}' +
      '.re-label-copy p{font-size:5.5pt;line-height:1.15;margin:0;color:#d1d5db;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}' +
      '.re-label-qr{width:19mm;height:19mm;min-width:19mm;background:#fff;padding:1mm;border-radius:1mm;display:grid;place-items:center}' +
      '.re-qr{width:17mm;height:17mm;display:grid;place-items:center}.re-qr img,.re-qr canvas{width:17mm!important;height:17mm!important;display:block}' +
      '.re-label-footer{height:7mm;min-height:7mm;border-top:.45mm solid ' + GREEN + ';display:flex;align-items:center;justify-content:space-between;gap:1mm;padding:1mm 0 0;color:#fff}' +
      '.re-label-footer b{font-size:7pt;color:#6fbd83;letter-spacing:.2mm}.re-label-footer span{font-size:4.5pt;color:#d1d5db;white-space:nowrap}' +
      '.error{color:#991b1b;background:#fee2e2;padding:12px;margin:12px;font:14px Arial}' +
      '@media print{.toolbar{display:none}.sheet{padding:0;gap:4mm}.re-label{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{background:#fff}}' +
      '</style></head><body><div class="toolbar"><span><b>Regency Events</b> · ' + entries.length + ' equipment label(s) · 50 × 50 mm</span><button onclick="window.print()">Print labels</button></div><main class="sheet">' + labels + '</main>' +
      '<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"><\/script><script>' +
      'window.addEventListener("load",function(){var nodes=document.querySelectorAll(".re-qr");if(!window.QRCode){document.body.insertAdjacentHTML("afterbegin","<div class=error>QR library could not load. Please reconnect to the internet and reopen the labels.</div>");return;}nodes.forEach(function(node){new QRCode(node,{text:node.getAttribute("data-qr"),width:220,height:220,colorDark:"#000000",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M});});});' +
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
    const sectionHead = host.querySelector('.section-head');
    if (sectionHead && !sectionHead.querySelector('.re-print-all')) {
      const button = document.createElement('button');
      button.className = 're-print-all';
      button.textContent = 'Print QR Labels';
      button.style.cssText = 'background:#14532d;border:1px solid #247044;color:#fff;border-radius:10px;padding:10px 13px;font-weight:750;width:auto';
      button.addEventListener('click', () => window.__backstagePrintEquipmentLabels());
      sectionHead.appendChild(button);
    }
    const actions = host.querySelector('.ep-content .ep-actions');
    if (actions && !actions.querySelector('.re-print-selected')) {
      const button = document.createElement('button');
      button.className = 're-print-selected';
      button.textContent = 'Print Label';
      button.style.cssText = 'background:#14532d;border:1px solid #247044;color:#fff;border-radius:10px;padding:10px 13px;font-weight:750;width:auto';
      button.addEventListener('click', () => {
        const active = host.querySelector('.ep-list-item.active');
        if (!active) return;
        const handler = window.__epEditSelected;
        // The selected record is resolved from the visible profile heading and its active category.
        const title = host.querySelector('.ep-title h2');
        const name = title ? title.textContent : '';
        const all = records();
        const record = all.find(item => String(item.name || item.title || '') === name);
        if (record) window.__backstagePrintEquipmentLabels(categoryKeyForRecord(record), record.id);
      });
      actions.appendChild(button);
    }
  }
  function categoryKeyForRecord(record) {
    const d = store();
    for (const category of CATEGORIES) if (Array.isArray(d && d[category.key]) && d[category.key].includes(record)) return category.key;
    return null;
  }

  function showScannedEquipment() {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('equipmentQr');
    if (!token || document.getElementById('re-equipment-qr-view')) return;
    let match = null;
    records().some(entry => {
      const units = Array.isArray(entry.record.qrUnits) ? entry.record.qrUnits : [];
      const unit = units.find(item => item && item.token === token);
      if (unit) { match = { record: entry.record, category: entry.category, unit }; return true; }
      return false;
    });
    if (!match) return;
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
      '<div><small style="color:#9ca3af">UNIT</small><div style="font-weight:700">' + String(u.unitNumber || 1) + ' of ' + unitCount(r) + '</div></div>' +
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
      if (store()) {
        showScannedEquipment();
        clearInterval(timer);
      }
      if (attempts >= 20) clearInterval(timer);
    }, 300);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
