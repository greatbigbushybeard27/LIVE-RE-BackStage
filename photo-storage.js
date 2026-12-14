/* Backstage photo storage.
 *
 * Photos live in the private Supabase bucket "regency-photos" instead of inside
 * the shared regency_state record. The cloud record stores short references
 * ("sbphoto:photos/<sha256>.jpg"); in memory those become signed links, so all
 * existing <img src="${x.photo}"> code keeps working unchanged.
 *
 *  - uploadPending(): before each cloud save, any photo still held as a
 *    data:image URL (new photos from any screen, and older stored ones) is
 *    uploaded and swapped for a link. On failure it stays inline, as before.
 *  - toCloud(payload): signed links -> references, for the saved record.
 *  - schedule(): after data is loaded, references -> signed links.
 */
(function(){
  'use strict';
  if (window.BackstagePhotos) return;

  var BUCKET = 'regency-photos';
  var REF = 'sbphoto:';
  var TTL_SECONDS = 7 * 24 * 3600;        // signed link lifetime
  var RENEW_BEFORE_MS = 24 * 3600 * 1000; // re-sign when under a day remains
  var CACHE_KEY = 'regency_photo_links_v1';
  var SIGNED = /^https:\/\/[^/]+\/storage\/v1\/object\/sign\/regency-photos\/([^?#]+)\?token=/;
  var TYPES = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

  function client(){ return typeof supabaseClient !== 'undefined' ? supabaseClient : null; }
  function appData(){ return typeof data !== 'undefined' ? data : null; }

  var links = {};
  try { links = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {}; } catch (e) { links = {}; }
  function saveLinks(){
    var now = Date.now();
    Object.keys(links).forEach(function(p){ if (!links[p] || links[p].exp < now) delete links[p]; });
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(links)); } catch (e) {}
  }
  function fresh(path){ var l = links[path]; return !!(l && l.exp - Date.now() > RENEW_BEFORE_MS); }

  // Storage path for a reference or one of our signed links; null otherwise.
  function pathOf(s){
    if (typeof s !== 'string') return null;
    if (s.indexOf(REF) === 0) return s.slice(REF.length);
    var m = s.match(SIGNED);
    return m ? decodeURIComponent(m[1]) : null;
  }

  // Visit every string in an object tree. inPhoto is true below any key whose
  // name contains "photo". A visitor's non-undefined return replaces the value.
  function walk(root, visit){
    if (!root || typeof root !== 'object') return;
    var stack = [[root, false]];
    while (stack.length) {
      var top = stack.pop(), node = top[0], ctx = top[1], i, v, r;
      if (Array.isArray(node)) {
        for (i = 0; i < node.length; i++) {
          v = node[i];
          if (typeof v === 'string') { r = visit(v, ctx); if (r !== undefined) node[i] = r; }
          else if (v && typeof v === 'object') stack.push([v, ctx]);
        }
      } else {
        var keys = Object.keys(node);
        for (i = 0; i < keys.length; i++) {
          var k = keys[i], c = ctx || /photo/i.test(k);
          v = node[k];
          if (typeof v === 'string') { r = visit(v, c); if (r !== undefined) node[k] = r; }
          else if (v && typeof v === 'object') stack.push([v, c]);
        }
      }
    }
  }

  async function sign(paths){
    var c = client(), list = paths.filter(function(p){ return !fresh(p); });
    if (!c || !list.length) return;
    for (var i = 0; i < list.length; i += 100) {
      var res = await c.storage.from(BUCKET).createSignedUrls(list.slice(i, i + 100), TTL_SECONDS);
      if (res.error) { console.warn('Backstage photos: could not get photo links', res.error); return; }
      var exp = Date.now() + TTL_SECONDS * 1000;
      (res.data || []).forEach(function(row){ if (row && row.path && row.signedUrl && !row.error) links[row.path] = { url: row.signedUrl, exp: exp }; });
    }
    saveLinks();
  }

  // References and old links in the loaded data -> current signed links.
  async function resolveOnce(){
    var need = {};
    walk(appData(), function(s){ var p = pathOf(s); if (p && !fresh(p)) need[p] = 1; });
    var paths = Object.keys(need);
    if (paths.length) await sign(paths);
    var changed = false;
    walk(appData(), function(s){
      var p = pathOf(s), l = p && links[p];
      if (l && l.url !== s) { changed = true; return l.url; }
    });
    if (changed && typeof render === 'function') { try { render(); } catch (e) { console.warn(e); } }
  }

  var running = null, again = false, timer = null, autoMoveTried = false;
  function resolve(){
    if (running) { again = true; return running; }
    running = (async function(){
      try { do { again = false; await resolveOnce(); } while (again); }
      catch (e) { console.warn('Backstage photos: link refresh failed', e); }
      finally { running = null; }
    })();
    return running;
  }

  function hasInlinePhotos(){
    var found = false;
    walk(appData(), function(s, inPhoto){ if (!found && inPhoto && s.indexOf('data:image/') === 0) found = true; });
    return found;
  }

  // Moves photos already stored inline: a director's device triggers one save
  // per session, which uploads them through uploadPending().
  function maybeMoveExisting(){
    if (autoMoveTried) return;
    try {
      if (!(typeof isDirector === 'function' && isDirector())) return;
      if (!(typeof cloudIsReady === 'function' && cloudIsReady())) return;
      if (typeof cloudDirty !== 'undefined' && cloudDirty) return;
      if (typeof cloudVersion === 'undefined' || !cloudVersion) return;
      if (!hasInlinePhotos()) return;
      autoMoveTried = true;
      if (typeof scheduleCloudPush === 'function') scheduleCloudPush();
    } catch (e) { console.warn(e); }
  }

  function schedule(){
    clearTimeout(timer);
    timer = setTimeout(function(){ resolve().then(maybeMoveExisting); }, 0);
  }

  function decode(durl){
    var m = /^data:(image\/[a-z0-9.+-]+);base64,([\s\S]*)$/i.exec(durl);
    if (!m) throw new Error('Not a base64 image');
    var type = m[1].toLowerCase(), ext = TYPES[type];
    if (!ext) throw new Error('Unsupported image type ' + type);
    var bin = atob(m[2]), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { bytes: bytes, type: type === 'image/jpg' ? 'image/jpeg' : type, ext: ext };
  }

  async function hashHex(bytes){
    var buf = await crypto.subtle.digest('SHA-256', bytes);
    return Array.prototype.map.call(new Uint8Array(buf), function(b){ return ('0' + b.toString(16)).slice(-2); }).join('');
  }

  function alreadyThere(error){
    var code = String((error && (error.statusCode || error.status)) || '');
    return code === '409' || /already exists|duplicate/i.test(String(error && error.message || ''));
  }

  // Upload every inline photo in the app data. Returns how many were moved.
  async function uploadPending(){
    var c = client();
    if (!c || !c.storage || !appData()) return 0;
    var pending = {};
    walk(appData(), function(s, inPhoto){ if (inPhoto && s.indexOf('data:image/') === 0) pending[s] = null; });
    var inline = Object.keys(pending);
    if (!inline.length) return 0;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;

    var next = 0;
    async function worker(){
      while (next < inline.length) {
        var durl = inline[next++];
        try {
          var img = decode(durl);
          var path = 'photos/' + (await hashHex(img.bytes)) + '.' + img.ext;
          var up = await c.storage.from(BUCKET).upload(path, new Blob([img.bytes], { type: img.type }), { contentType: img.type, cacheControl: '31536000', upsert: false });
          if (up.error && !alreadyThere(up.error)) throw up.error;
          pending[durl] = path;
        } catch (e) {
          console.warn('Backstage photos: upload failed, keeping this photo in the shared record for now', e);
        }
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()]);

    var paths = inline.map(function(d){ return pending[d]; }).filter(Boolean);
    if (!paths.length) return 0;
    try { await sign(paths); } catch (e) { console.warn(e); }
    walk(appData(), function(s, inPhoto){
      var p = inPhoto && pending[s];
      if (p) return links[p] ? links[p].url : REF + p;
    });
    if (typeof persistMainData === 'function') { try { persistMainData(); } catch (e) {} }
    if (typeof render === 'function') { try { render(); } catch (e) {} }
    return paths.length;
  }

  // Saved record keeps stable references, never expiring links.
  function toCloud(payload){
    walk(payload, function(s){
      if (s.indexOf(REF) === 0) return;
      var p = pathOf(s);
      if (p) return REF + p;
    });
    return payload;
  }

  // Signed links last a week; refresh when the app comes back after a long gap.
  document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'visible') schedule(); });

  window.BackstagePhotos = {
    schedule: schedule,
    resolve: resolve,
    uploadPending: uploadPending,
    toCloud: toCloud,
    pathOf: pathOf,
    hasInlinePhotos: hasInlinePhotos
  };
  schedule();
})();
