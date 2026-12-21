/* Backstage Quotes inbox (directors only).
 * Quote PDFs emailed to a dedicated Gmail account are forwarded by a small Google script to the
 * quote-inbox edge function, which stores them privately. Here a director sees them, opens one
 * (it is read on this phone by the quote scanner), and the booking is created after a check.
 * The secret for the Gmail script is made here, in the browser; only its hash is saved. */
(function(){
  'use strict';
  var VERSION = 10;
  var FN_URL = 'https://ocavwsnobededtjtyrxu.supabase.co/functions/v1/quote-inbox';
  var BUCKET = 'quote-inbox', rows = [], activeRow = null;
  var $ = function(id){ return document.getElementById(id); };
  var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function ok(){ return typeof supabaseClient !== 'undefined' && supabaseClient && typeof isDirector === 'function' && isDirector(); }

  async function hex(buf){ return Array.prototype.map.call(new Uint8Array(buf), function(b){ return b.toString(16).padStart(2, '0'); }).join(''); }
  async function makeToken(){
    var raw = crypto.getRandomValues(new Uint8Array(32)); var token = await hex(raw);
    var h = await hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));
    return { token: token, hash: h };
  }
  function script(token, id){
    return "// Backstage quote inbox. Script version " + VERSION + ", setup code ID " + id + ". Runs in the quotes Gmail account.\n" +
"var URL = '" + FN_URL + "';\n" +
"var TOKEN = '" + token + "';\n" +
"function check() {\n" +
"  var done = GmailApp.getUserLabelByName('Backstage-done') || GmailApp.createLabel('Backstage-done');\n" +
"  var threads = GmailApp.search('newer_than:14d', 0, 40);\n" +
"  var looked = 0, sent = 0;\n" +
"  threads.forEach(function (t) {\n" +
"    if (t.getLabels().some(function (l) { return l.getName() === 'Backstage-done'; })) return;\n" +
"    var retry = false, hadPdf = false;\n" +
"    t.getMessages().forEach(function (m) {\n" +
"      m.getAttachments().forEach(function (a) {\n" +
"        var n = a.getName();\n" +
"        if (!/\\.pdf$/i.test(n) || a.getSize() > 9 * 1024 * 1024) return;\n" +
"        hadPdf = true; looked++;\n" +
"        var r = UrlFetchApp.fetch(URL, { method: 'post', contentType: 'application/json', muteHttpExceptions: true,\n" +
"          payload: JSON.stringify({ token: TOKEN, from: m.getFrom(), subject: m.getSubject(), messageId: m.getId(), filename: n,\n" +
"                                    pdfBase64: Utilities.base64Encode(a.getBytes()) }) });\n" +
"        var c = r.getResponseCode();\n" +
"        if (c === 200) sent++;\n" +
"        Logger.log(n + ' -> server said ' + c + ' ' + r.getContentText().slice(0, 100));\n" +
"        if (c >= 500 || c === 401) retry = true;  // server trouble or wrong setup code: try again later\n" +
"      });\n" +
"    });\n" +
"    if (hadPdf && !retry) t.addLabel(done);\n" +
"  });\n" +
"  Logger.log('recent emails: ' + threads.length + ', PDFs sent: ' + looked + ', accepted: ' + sent);\n" +
"}\n" +
"function install() {\n" +
"  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });\n" +
"  ScriptApp.newTrigger('check').timeBased().everyMinutes(5).create();\n" +
"  check();\n" +
"}\n" +
"// Run this if you want every email looked at again.\n" +
"function reset() {\n" +
"  var l = GmailApp.getUserLabelByName('Backstage-done');\n" +
"  if (l) l.getThreads().forEach(function (t) { t.removeLabel(l); });\n" +
"}\n";
  }

  async function refreshBadge(){
    if (!ok()) return;
    try {
      var r = await supabaseClient.rpc('backstage_inbox_status'); if (r.error || !r.data) return;
      var n = r.data.waiting || 0, b = $('qiBadge');
      if (b) { b.textContent = n; b.style.display = n ? 'inline-block' : 'none'; }
    } catch (e) {}
  }

  window.openQuoteInbox = async function(){
    if (!ok()) { alert('Only directors can open the Quotes inbox.'); return; }
    openModal('<h2>📥 Quotes inbox</h2><p class="muted">Quotes emailed to your quotes Gmail account appear here. Open one and it fills in a new booking for you to check.</p><div id="qiList" class="muted">Loading…</div><div style="margin-top:14px"><b>🔎 Find an earlier quote</b><input id="qiSearch" type="search" placeholder="Quote number, organisation or file name" oninput="searchQuoteInbox()"><div id="qiFound" class="muted small"></div></div><div style="margin-top:12px"><button class="secondary" onclick="openQuoteInboxSetup()">⚙️ Set up / change the Gmail link</button></div>');
    var r = await supabaseClient.from('backstage_quote_inbox').select('*').eq('status', 'new').order('received_at', { ascending: false }).limit(50);
    rows = r.data || [];
    var el = $('qiList'); if (!el) return;
    if (r.error) { el.textContent = 'Could not load: ' + r.error.message; return; }
    if (!rows.length) { el.innerHTML = 'Nothing waiting. 🎉'; return; }
    draw();
    readDetails();
    purgeOld();
  };

  // Quotes that have been handled stay findable for 60 days, then they are cleared.
  async function purgeOld(){
    try {
      var cut = new Date(Date.now() - 60 * 864e5).toISOString();
      var r = await supabaseClient.from('backstage_quote_inbox').select('id,storage_path').neq('status', 'new').lt('handled_at', cut).limit(50);
      if (r.error || !r.data || !r.data.length) return;
      await supabaseClient.storage.from(BUCKET).remove(r.data.map(function(x){ return x.storage_path; }));
      await supabaseClient.from('backstage_quote_inbox').delete().in('id', r.data.map(function(x){ return x.id; }));
    } catch (e) { console.warn(e); }
  }

  var found = [], searchTimer = null;
  window.searchQuoteInbox = function(){
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async function(){
      var box = $('qiSearch'), out = $('qiFound'); if (!box || !out) return;
      var term = box.value.trim().toLowerCase();
      if (term.length < 2) { found = []; out.textContent = ''; return; }
      out.textContent = 'Searching…';
      var r = await supabaseClient.from('backstage_quote_inbox').select('*').neq('status', 'new').order('received_at', { ascending: false }).limit(200);
      if (r.error) { out.textContent = 'Could not search: ' + r.error.message; return; }
      found = (r.data || []).filter(function(x){ return [x.quote_no, x.customer, x.filename, x.subject, x.from_email].join(' ').toLowerCase().indexOf(term) >= 0; });
      if (!found.length) { out.textContent = 'No earlier quote matches that. If the quote email is older, it was cleared or never arrived.'; return; }
      out.innerHTML = found.map(function(x, i){
        var tag = x.status === 'created' ? 'Booking made' : 'Dismissed';
        return '<div class="card" style="margin:8px 0;padding:10px"><div><b>' + (x.quote_no ? 'Quote ' + esc(x.quote_no) : esc(x.filename)) + '</b></div><div class="small" style="color:#9be0bf">' + tag + '</div>' +
          (x.customer ? '<div>🏢 ' + esc(x.customer) + '</div>' : '') + (x.event_date ? '<div>📅 Event ' + esc(dateText(x.event_date)) + '</div>' : '') +
          '<div style="display:flex;gap:8px;margin-top:10px"><button style="flex:1" onclick="openQuoteFromInbox(' + i + ', true)">Open this quote</button><button class="secondary" style="flex:1" onclick="restoreInboxQuote(' + i + ')">Put back in inbox</button></div></div>';
      }).join('');
    }, 250);
  };
  window.restoreInboxQuote = async function(i){
    var x = found[i]; if (!x) return;
    var r = await supabaseClient.from('backstage_quote_inbox').update({ status: 'new', handled_at: null }).eq('id', x.id);
    if (r.error) { alert('Could not put it back: ' + r.error.message); return; }
    openQuoteInbox(); refreshBadge();
  };

  function dateText(d){ var m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return d || ''; return parseInt(m[3], 10) + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][parseInt(m[2], 10) - 1] + ' ' + m[1]; }

  function card(q, i){
    var QS = window.BackstageQuoteScan, known = q.details_read || q.quote_no || q.customer;
    var existing = (QS && q.quote_no && QS.findExisting) ? QS.findExisting(q.quote_no) : null;
    var title = q.quote_no ? 'Quote ' + esc(q.quote_no) : (known ? esc(q.filename) : 'Reading the quote…');
    return '<div class="card" style="margin:8px 0;padding:12px"><div style="font-size:1.1em"><b>' + title + '</b>' + (existing ? ' <span class="small" style="color:#f0c27b">· already booked, will offer to update</span>' : '') + '</div>' +
      (q.customer ? '<div>🏢 ' + esc(q.customer) + '</div>' : '') +
      (q.event_date ? '<div>📅 Event ' + esc(dateText(q.event_date)) + '</div>' : '') +
      '<div class="small muted" style="margin-top:4px">Received ' + esc(new Date(q.received_at).toLocaleString('en-GB')) + ' · from ' + esc(q.from_email) + '<br>' + esc(q.filename) + '</div>' +
      '<div style="display:flex;gap:8px;margin-top:10px"><button style="flex:1" onclick="openQuoteFromInbox(' + i + ')">' + (existing ? 'Open this quote' : 'Create booking') + '</button><button class="secondary" style="flex:0 0 auto" onclick="dismissInboxQuote(' + i + ')">Dismiss</button></div></div>';
  }
  function draw(){
    var el = $('qiList'); if (!el) return;
    el.innerHTML = rows.map(card).join('');
  }

  // Read each new quote once on this phone; save the quote number, organisation and event date for everyone.
  var reading = false;
  async function readDetails(){
    if (reading) return; reading = true;
    try {
      var QS = window.BackstageQuoteScan; if (!QS || !QS.readPdf || !QS.parseQuote) return;
      for (var n = 0; n < rows.length; n++) {
        var q = rows[n]; if (q.details_read) continue;
        var got = { quote_no: null, customer: null, event_date: null };
        try {
          var d = await supabaseClient.storage.from(BUCKET).download(q.storage_path);
          if (d.error || !d.data) continue;
          var text = await QS.readPdf(new File([d.data], q.filename || 'quote.pdf', { type: 'application/pdf' }), function(){});
          var p = QS.parseQuote(text);
          got = { quote_no: p.quoteNo || null, customer: p.customerName || null, event_date: p.eventDate || null };
        } catch (e) { console.warn('Could not read quote details', e); }
        var u = await supabaseClient.from('backstage_quote_inbox').update({ quote_no: got.quote_no, customer: got.customer, event_date: got.event_date, details_read: true }).eq('id', q.id);
        if (!u.error) { q.quote_no = got.quote_no; q.customer = got.customer; q.event_date = got.event_date; q.details_read = true; }
        else { q.details_read = true; }
        draw();
      }
    } finally { reading = false; }
  }


  window.openQuoteFromInbox = async function(i, fromFound){
    var q = (fromFound ? found : rows)[i]; if (!q) return;
    var el = $(fromFound ? 'qiFound' : 'qiList'); if (el) el.insertAdjacentHTML('afterbegin', '<div class="small muted" id="qiBusy">Opening the quote…</div>');
    var d = await supabaseClient.storage.from(BUCKET).download(q.storage_path);
    if (d.error || !d.data) { alert('That quote file is no longer stored (quotes handled before today, and quotes older than 60 days, are cleared). It can be sent again from the quotes email.'); var b = $('qiBusy'); if (b) b.remove(); return; }
    var file = new File([d.data], q.filename || 'quote.pdf', { type: 'application/pdf' });
    activeRow = q;
    closeModal(); newEventJob();
    await window.BackstageQuoteScan.scanFiles([file]);
  };

  window.dismissInboxQuote = async function(i){
    var q = rows[i]; if (!q) return;
    if (!confirm('Dismiss this quote? It leaves the inbox, and you can still find it again with Find a quote.')) return;
    var r = await supabaseClient.from('backstage_quote_inbox').update({ status: 'dismissed', handled_at: new Date().toISOString() }).eq('id', q.id);
    if (r.error) { alert('Could not dismiss: ' + r.error.message); return; }
    openQuoteInbox(); refreshBadge();
  };

  // If this page was opened a long time ago it may still be running an old copy of this file.
  async function isStale(){
    try {
      var t = await (await fetch('quote-inbox.js?' + Date.now(), { cache: 'no-store' })).text();
      var m = t.match(/var VERSION = (\d+);/);
      return !!(m && parseInt(m[1], 10) > VERSION);
    } catch (e) { return false; }
  }

  window.openQuoteInboxSetup = async function(){
    if (!ok()) return;
    if (await isStale()) {
      openModal('<h2>⚙️ Update needed</h2><p>This copy of the app is out of date. Press the button, then open Quotes inbox → ⚙️ again.</p><button onclick="location.reload()">Update the app now</button>');
      return;
    }
    var r = await supabaseClient.rpc('backstage_inbox_status'); var st = r.data || { senders: [] };
    openModal('<h2>⚙️ Gmail link</h2>' +
      '<p class="small muted">1. Create a Gmail account just for quotes. 2. Make your quoting system send (or BCC) each quote to it. 3. Below, say who the quotes come from, then make the setup code and paste it into Google Apps Script in that account.</p>' +
      '<label>Allowed senders (one per line: an email or @domain). Quotes from anyone else are ignored.</label>' +
      '<textarea id="qiSenders" rows="3" style="width:100%;padding:11px;border:1px solid #d1d5db;border-radius:9px;font:inherit">' + esc((st.senders || []).join('\n')) + '</textarea>' +
      '<button onclick="saveInboxSenders()">Save senders</button>' +
      '<p class="small muted">Setup tool version ' + VERSION + (st.code_id ? ' · active setup code ID <b>' + esc(st.code_id) + '</b>' : '') + '</p><hr><p class="small">Link status: <b>' + (st.has_token ? 'a setup code has been made' : 'not set up yet') + '</b>' + (st.last_received ? ' · last quote ' + esc(new Date(st.last_received).toLocaleString('en-GB')) : '') + '</p>' +
      '<button onclick="makeInboxSetupCode()">' + (st.has_token ? 'Make a new setup code (old one stops working)' : 'Make setup code') + '</button><div id="qiCode"></div>');
  };

  window.saveInboxSenders = async function(){
    var list = ($('qiSenders').value || '').split(/[\n,;]+/).map(function(x){ return x.trim(); }).filter(Boolean);
    var r = await supabaseClient.rpc('backstage_inbox_set_senders', { p_senders: list });
    alert(r.error ? 'Could not save: ' + r.error.message : 'Saved.');
  };

  window.makeInboxSetupCode = async function(){
    var t = await makeToken();
    var r = await supabaseClient.rpc('backstage_inbox_set_token', { p_hash: t.hash });
    if (r.error) { alert('Could not make the code: ' + r.error.message); return; }
    var id = t.hash.slice(0, 6), code = script(t.token, id);
    $('qiCode').innerHTML = '<p class="small" style="font-size:15px"><b>Setup code ID: ' + id + '</b>. After you paste, the first line of the script must say <b>setup code ID ' + id + '</b>. If it does not, you pasted an old copy.</p><p class="small"><b>Copy this now.</b> It is shown once and is not saved anywhere. In the quotes Gmail account open script.google.com, start a new project, delete what is there, paste this, press Save, choose <b>install</b> from the function list and press Run, then allow access.</p><textarea id="qiScript" rows="8" readonly style="width:100%;font:12px monospace"></textarea><button onclick="copyInboxScript()">Copy</button>';
    $('qiScript').value = code;
  };
  window.copyInboxScript = function(){
    var t = $('qiScript'); t.focus(); t.select(); t.setSelectionRange(0, t.value.length);
    var ok1 = false; try { ok1 = document.execCommand('copy'); } catch (e) {}
    if (ok1) { alert('Copied. Now paste it into Apps Script.'); return; }
    try { navigator.clipboard.writeText(t.value).then(function(){ alert('Copied. Now paste it into Apps Script.'); }, function(){ alert('Your phone did not allow copying. The whole script is selected: press and hold the highlighted text and choose Copy.'); }); }
    catch (e) { alert('Your phone did not allow copying. The whole script is selected: press and hold the highlighted text and choose Copy.'); }
  };

  async function markDone(row, ev){
    try {
      await supabaseClient.from('backstage_quote_inbox').update({ status: 'created', created_event_id: ev.id, handled_at: new Date().toISOString() }).eq('id', row.id);
      refreshBadge();
    } catch (e) { console.warn(e); }
  }

  // Once the booking made (or updated) from an inbox quote is saved, mark it done.
  function hook(){
    if (window.BackstageQuoteScan) window.BackstageQuoteScan.onUpdated = function(ev){ if (activeRow) { var r = activeRow; activeRow = null; markDone(r, ev); } };
    if (typeof window.addEventJob !== 'function' || window.addEventJob.__qi) return;
    var orig = window.addEventJob;
    window.addEventJob = async function(){
      var row = activeRow, before = (data.events || []).length;
      var r = await orig.apply(this, arguments);
      if (row && (data.events || []).length > before) {
        activeRow = null;
        var ev = data.events[data.events.length - 1];
        markDone(row, ev);
      }
      return r;
    };
    window.addEventJob.__qi = true;
  }

  function start(){
    hook();
    var n = 0, t = setInterval(function(){
      n++;
      if (ok() && typeof cloudSession !== 'undefined' && cloudSession) {
        clearInterval(t); var mb = $('menuQuoteInbox'); if (mb) mb.style.display = ''; refreshBadge(); setInterval(refreshBadge, 120000);
        if (new URLSearchParams(location.search).get('inbox') === '1') { history.replaceState(null, '', location.pathname); openQuoteInbox(); }
      } else if (n > 60) clearInterval(t);
    }, 1000);
  }
  if (typeof window !== 'undefined') { window.BackstageQuoteInbox = { makeToken: makeToken, script: script }; start(); }
})();
