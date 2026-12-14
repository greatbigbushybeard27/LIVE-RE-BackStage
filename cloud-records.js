/* Backstage per-record cloud sync.
 *
 * The app keeps working on one in-memory `data` object. In the cloud each list
 * entry (job, item, timesheet line, ...) is its own row in backstage_records
 * with a version number; values that are not lists of records with text ids
 * (settings, history, ...) are stored whole as '_doc' rows.
 *
 * This file is pure sync logic. index.html decides when to load and save.
 *
 *  - baseline: for every record, the version and a content hash this device
 *    last agreed with the server. Diffing data against it gives local edits.
 *  - push: sends only changed/new/deleted records; the server refuses any
 *    record that someone else changed first and returns their version.
 *  - delta: fetches rows changed since the last sync and applies those this
 *    device has not edited itself.
 */
(function(){
  'use strict';
  if (window.BackstageRecords) return;

  var ORG = 'regency-events';
  var TABLE = 'backstage_records';
  var BASE_KEY = 'regency_records_baseline_v1';
  var CLIENT_KEY = 'regency_records_client_id';
  var CONFLICT_KEY = 'regency_sync_conflicts_v1';
  var TOKEN_FIELD = '_syncToken';
  var SKIP = { _cloudInitialized: 1, _cloudSavedAt: 1, _syncToken: 1 };
  var SEP = '\u0001';
  var PAGE = 1000;

  function key(c, id){ return c + SEP + id; }
  function randomId(){
    try { return Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(12)), function(b){ return ('0' + b.toString(16)).slice(-2); }).join(''); }
    catch (e) { return String(Date.now()) + Math.random().toString(16).slice(2); }
  }
  var clientId = (function(){
    var v = null; try { v = localStorage.getItem(CLIENT_KEY); } catch (e) {}
    if (!v) { v = randomId(); try { localStorage.setItem(CLIENT_KEY, v); } catch (e) {} }
    return v;
  })();

  // Key-order independent JSON, so re-ordered keys do not count as an edit.
  function stable(v){
    if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) return '[' + v.map(function(x){ return x === undefined || typeof x === 'function' ? 'null' : stable(x); }).join(',') + ']';
    if (typeof v.toJSON === 'function') return stable(v.toJSON());
    var keys = Object.keys(v).filter(function(k){ return v[k] !== undefined && typeof v[k] !== 'function'; }).sort();
    return '{' + keys.map(function(k){ return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
  }
  // Two 32-bit FNV-1a passes: a cheap change detector, not a security hash.
  function hash(str){
    var h1 = 0x811c9dc5, h2 = 0x01000193 ^ str.length;
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      h1 ^= c; h1 = Math.imul(h1, 0x01000193);
      h2 ^= c; h2 = Math.imul(h2, 0x5bd1e995); h2 ^= h2 >>> 15;
    }
    return (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
  }
  function hashOf(v){ return hash(stable(v)); }
  function clone(v){ return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

  function isRecordList(v){
    if (!Array.isArray(v)) return false;
    var seen = {};
    for (var i = 0; i < v.length; i++) {
      var e = v[i];
      if (!e || typeof e !== 'object' || Array.isArray(e) || typeof e.id !== 'string' || e.id === '' || seen[e.id]) return false;
      seen[e.id] = 1;
    }
    return true;
  }

  /* ---------- baseline ---------- */
  var base = null;
  function loadBase(){
    try { var b = JSON.parse(localStorage.getItem(BASE_KEY) || 'null'); if (b && b.recs && b.kinds) return b; } catch (e) {}
    return null;
  }
  function saveBase(){ try { localStorage.setItem(BASE_KEY, JSON.stringify(base)); } catch (e) { console.warn('Backstage sync: could not store sync baseline', e); } }
  base = loadBase();

  // The baseline is only trusted alongside the exact local data it was saved
  // with: both carry the same token.
  function baselineMatches(state){ return !!(base && state && state[TOKEN_FIELD] && state[TOKEN_FIELD] === base.token); }
  function stampState(state){ if (base && state) state[TOKEN_FIELD] = base.token; }
  function newToken(){ if (base) base.token = randomId(); }
  function forgetBaseline(){ base = null; try { localStorage.removeItem(BASE_KEY); } catch (e) {} }

  /* ---------- split local data into records ---------- */
  function split(state, kinds){
    var entries = {}, outKinds = {}, present = {}, k;
    kinds = kinds || {};
    for (k in kinds) outKinds[k] = kinds[k];           // keep stored order
    Object.keys(state || {}).forEach(function(name){
      if (SKIP[name]) return;
      var value = state[name];
      if (value === undefined) return;
      var kind = kinds[name] || (isRecordList(value) ? 'records' : 'doc');
      if (kind === 'records' && !isRecordList(value)) kind = 'doc';
      outKinds[name] = kind;
      present[name] = 1;
      if (kind === 'records') {
        value.forEach(function(e, i){ entries[key(name, e.id)] = { c: name, id: e.id, data: e, idx: i }; });
      } else {
        entries[key('_doc', name)] = { c: '_doc', id: name, data: value };
      }
    });
    entries[key('_meta', 'kinds')] = { c: '_meta', id: 'kinds', data: outKinds };
    return { entries: entries, kinds: outKinds, present: present };
  }

  function newPos(state, entry){
    var arr = state[entry.c], i, b, prev = null, next = null;
    for (i = entry.idx - 1; i >= 0 && prev === null; i--) { b = base.recs[key(entry.c, arr[i].id)]; if (b && !b.del) prev = b.p; }
    for (i = entry.idx + 1; i < arr.length && next === null; i++) { b = base.recs[key(entry.c, arr[i].id)]; if (b && !b.del) next = b.p; }
    if (prev !== null && next !== null) return (prev + next) / 2;
    if (prev !== null) return prev + 1;
    if (next !== null) return next - 1;
    return entry.idx + 1;
  }

  // Versions the server refused (no permission), so the same version is not
  // sent again, e.g. when the app re-applies its own defaults on opening.
  function wasRefused(k, b, h){
    var d = base.denied && base.denied[k];
    return !!(d && b && d.v === b.v && d.h === h);
  }

  // Local edits since the baseline, as save-function change entries.
  function diff(state){
    if (!base) return [];
    var s = split(state, base.kinds), changes = [], k, e, b, h;
    for (k in s.entries) {
      e = s.entries[k]; b = base.recs[k]; h = hashOf(e.data);
      if (b && !b.del && b.h === h) continue;
      if (wasRefused(k, b, h)) continue;                        // already refused: do not resend
      var ch = { c: e.c, id: e.id, v: b ? b.v : 0, data: e.data, h: h };
      if (e.c !== '_doc' && e.c !== '_meta') ch.pos = (b && !b.del) ? b.p : newPos(state, e);
      changes.push(ch);
    }
    for (k in base.recs) {
      b = base.recs[k];
      if (b.del || s.entries[k]) continue;
      var c = k.slice(0, k.indexOf(SEP)), id = k.slice(k.indexOf(SEP) + 1);
      if (c === '_meta' || c === '_doc') continue;                 // whole values are never removed
      if (!s.present[c]) continue;                                  // list missing entirely: leave alone
      if (wasRefused(k, b, 'deleted')) continue;
      changes.push({ c: c, id: id, v: b.v, del: true });
    }
    return changes;
  }

  /* ---------- server rows ---------- */
  async function fetchRows(client, since){
    var rows = [], from = 0;
    for (;;) {
      var q = client.from(TABLE).select('collection,record_id,data,pos,version,deleted,updated_at,updated_client').eq('org_id', ORG);
      // Overlap by two minutes: a save that committed late is never skipped.
      // Rows already applied are ignored by their version number.
      q = since ? q.gte('updated_at', new Date(Date.parse(since) - 120000).toISOString()) : q.eq('deleted', false);
      var res = await q.order('collection', { ascending: true }).order('record_id', { ascending: true }).range(from, from + PAGE - 1);
      if (res.error) throw res.error;
      rows = rows.concat(res.data || []);
      if (!res.data || res.data.length < PAGE) break;
      from += PAGE;
    }
    return rows;
  }
  function maxStamp(rows, current){
    var m = current || '';
    rows.forEach(function(r){ if (r.updated_at && (!m || Date.parse(r.updated_at) > Date.parse(m))) m = r.updated_at; });
    return m || null;
  }

  // Build data from a full set of rows and make it the baseline.
  function adopt(rows){
    var kindsRow = rows.find(function(r){ return r.collection === '_meta' && r.record_id === 'kinds' && !r.deleted; });
    var kinds = (kindsRow && kindsRow.data) || {};
    var state = {}, recs = {}, groups = {};
    Object.keys(kinds).forEach(function(n){ if (kinds[n] === 'records') state[n] = []; });
    rows.forEach(function(r){
      recs[key(r.collection, r.record_id)] = { v: Number(r.version), h: hashOf(r.data), p: Number(r.pos) || 0, del: !!r.deleted };
      if (r.deleted || r.collection === '_meta') return;
      if (r.collection === '_doc') { state[r.record_id] = r.data; return; }
      (groups[r.collection] = groups[r.collection] || []).push(r);
    });
    Object.keys(groups).forEach(function(c){
      state[c] = groups[c].sort(function(a, b){ return (Number(a.pos) - Number(b.pos)) || (a.record_id < b.record_id ? -1 : a.record_id > b.record_id ? 1 : 0); }).map(function(r){ return r.data; });
    });
    base = { kinds: clone(kinds), recs: recs, stamp: maxStamp(rows, null), token: randomId() };
    saveBase();
    state[TOKEN_FIELD] = base.token;
    return state;
  }

  function findIndex(arr, id){ for (var i = 0; i < arr.length; i++) if (arr[i] && arr[i].id === id) return i; return -1; }

  // Apply one server row to `state` unless this device has its own edit of
  // that record waiting to be saved (the save then resolves it).
  function applyRow(state, row, toCloud){
    if (!base) return false;
    var c = row.collection, id = row.record_id, k = key(c, id), b = base.recs[k], v = Number(row.version);
    if (b && b.v >= v) return false;
    var local, localHash = null;
    if (c === '_meta') local = state && base.kinds;
    else if (c === '_doc') local = state[id];
    else if (Array.isArray(state[c])) { var i0 = findIndex(state[c], id); local = i0 >= 0 ? state[c][i0] : undefined; }
    if (local !== undefined) localHash = hashOf(toCloud ? toCloud(clone(local)) : local);
    var listPresent = c === '_doc' || c === '_meta' || Array.isArray(state[c]);
    var localEdited = b
      ? (b.del ? local !== undefined : (local === undefined ? (c !== '_doc' && listPresent) : (localHash !== b.h && !wasRefused(k, b, localHash))))
      : local !== undefined;
    if (c !== '_meta' && localEdited) return false;

    if (c === '_meta') {
      base.kinds = clone(row.data || {});
      Object.keys(base.kinds).forEach(function(n){ if (base.kinds[n] === 'records' && !Array.isArray(state[n])) state[n] = []; });
    } else if (c === '_doc') {
      if (row.deleted) delete state[id]; else state[id] = row.data;
    } else {
      if (!Array.isArray(state[c])) state[c] = [];
      if (base.kinds[c] !== 'records') base.kinds[c] = 'records';
      var arr = state[c], i = findIndex(arr, id);
      if (row.deleted) { if (i >= 0) arr.splice(i, 1); }
      else if (i >= 0) arr[i] = row.data;
      else {
        var p = Number(row.pos) || 0, at = arr.length;
        for (var j = 0; j < arr.length; j++) { var bj = base.recs[key(c, arr[j].id)]; if (bj && !bj.del && bj.p > p) { at = j; break; } }
        arr.splice(at, 0, row.data);
      }
    }
    base.recs[k] = { v: v, h: hashOf(row.data), p: Number(row.pos) || 0, del: !!row.deleted };
    if (base.denied) delete base.denied[k];
    return true;
  }

  function label(c, d){
    var n = d && (d.name || d.title || d.itemName || d.customer || d.registration || d.date);
    var kind = { hours: 'Timesheet entry', jobs: 'Job', events: 'Event', items: 'Item', users: 'Crew profile', vans: 'Van', customers: 'Customer', tasks: 'Task', expenseClaims: 'Expense claim', staffCalendar: 'Calendar entry' }[c] || (c === '_doc' ? 'Setting' : c);
    return kind + (n ? ' “' + String(n).slice(0, 60) + '”' : '');
  }
  function stashConflict(entry, theirs){
    try {
      var list = JSON.parse(localStorage.getItem(CONFLICT_KEY) || '[]');
      list.unshift({ at: new Date().toISOString(), collection: entry.c, id: entry.id, mine: entry.del ? null : entry.data, theirs: theirs });
      localStorage.setItem(CONFLICT_KEY, JSON.stringify(list.slice(0, 50)));
    } catch (e) {}
  }

  // Send local edits. Returns { sent, conflicts:[labels], denied:[labels], at }.
  // denied: changes this login may not make (put back to the stored version).
  // payload: a cloud-form copy of the data (photo links as references).
  // live: the app's data object, where other people's winning versions go.
  async function push(client, payload, live){
    if (!base) throw new Error('No sync baseline on this device. Download the shared company data first.');
    var changes = diff(payload);
    if (!changes.length) return { sent: 0, conflicts: [], denied: [], at: base.stamp };
    var res = await client.rpc('backstage_save_records', {
      p_org: ORG, p_client: clientId,
      p_changes: changes.map(function(ch){ var o = { c: ch.c, id: ch.id, v: ch.v }; if (ch.del) o.del = true; else o.data = ch.data; if (ch.pos !== undefined) o.pos = ch.pos; return o; })
    });
    if (res.error) throw res.error;
    var out = res.data || {}, byKey = {};
    changes.forEach(function(ch){ byKey[key(ch.c, ch.id)] = ch; });
    (out.saved || []).forEach(function(s){
      var ch = byKey[key(s.c, s.id)]; if (!ch) return;
      base.recs[key(s.c, s.id)] = { v: Number(s.v), h: ch.del ? (base.recs[key(s.c, s.id)] || {}).h : ch.h, p: ch.pos !== undefined ? ch.pos : ((base.recs[key(s.c, s.id)] || {}).p || 0), del: !!ch.del };
      if (s.c === '_meta') base.kinds = clone(ch.data);
      if (base.denied) delete base.denied[key(s.c, s.id)];
    });
    var labels = [], denied = [];
    (out.conflicts || []).forEach(function(cf){
      var ch = byKey[key(cf.c, cf.id)];
      // A refused change (no permission) is not kept: the stored version comes back.
      if (!cf.denied) stashConflict(ch || { c: cf.c, id: cf.id }, cf.data);
      var row = { collection: cf.c, record_id: cf.id, data: cf.data, pos: cf.pos, version: cf.v, deleted: cf.del, updated_at: cf.updated_at };
      // Theirs wins: drop our baseline entry for it so applyRow replaces our copy.
      delete base.recs[key(cf.c, cf.id)];
      forceApply(live, row);
      if (cf.denied && ch) {
        base.denied = base.denied || {};
        base.denied[key(cf.c, cf.id)] = { v: Number(cf.v), h: ch.del ? 'deleted' : ch.h };
      }
      if (cf.c !== '_meta') (cf.denied ? denied : labels).push(label(cf.c, (ch && ch.data) || cf.data));
    });
    // base.stamp is left alone: only a fetch may move it forward.
    newToken(); stampState(live); saveBase();
    return { sent: changes.length, conflicts: labels, denied: denied, at: base.stamp };
  }

  function forceApply(state, row){
    var c = row.collection, id = row.record_id;
    if (c === '_doc') { if (row.deleted) delete state[id]; else state[id] = row.data; }
    else if (c === '_meta') { base.kinds = clone(row.data || {}); }
    else {
      if (!Array.isArray(state[c])) state[c] = [];
      var arr = state[c], i = findIndex(arr, id);
      if (row.deleted) { if (i >= 0) arr.splice(i, 1); }
      else if (i >= 0) arr[i] = row.data; else arr.push(row.data);
    }
    base.recs[key(c, id)] = { v: Number(row.version), h: hashOf(row.data), p: Number(row.pos) || 0, del: !!row.deleted };
  }

  // Fetch everything changed since the last sync and apply it.
  async function pullChanges(client, state, toCloud){
    var rows = await fetchRows(client, base.stamp);
    var applied = 0;
    rows.forEach(function(r){ if (applyRow(state, r, toCloud)) applied++; });
    base.stamp = maxStamp(rows, base.stamp);
    if (applied) { newToken(); stampState(state); }
    saveBase();
    return applied;
  }

  window.BackstageRecords = {
    clientId: clientId,
    hasBaseline: function(){ return !!base; },
    baselineMatches: baselineMatches,
    forgetBaseline: forgetBaseline,
    stamp: function(){ return base && base.stamp; },
    fetchAll: function(client){ return fetchRows(client, null); },
    adopt: adopt,
    pending: function(state){ return diff(state).length; },
    push: push,
    pullChanges: pullChanges,
    applyRealtime: function(state, row, toCloud){
      if (!base || row.updated_client === clientId) return false;
      var changed = applyRow(state, row, toCloud);
      if (changed) { newToken(); stampState(state); saveBase(); }
      return changed;
    },
    // exposed for tests
    _diff: diff, _hashOf: hashOf, _stable: stable, _isRecordList: isRecordList, _base: function(){ return base; }
  };
})();
