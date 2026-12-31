/* Joining the app as new crew.
 *  - "Invite new crew" shows a QR code (any logged-in person can show it).
 *  - A new person scans it, enters name / email / password, and waits on a
 *    "waiting for approval" screen that opens the app by itself once a director approves.
 *  - Directors get a banner when someone is waiting, and approve in one tap, which also
 *    creates the crew profile (see account-approvals.js).
 */
(function(){
  'use strict';
  var $ = function(id){ return document.getElementById(id); };
  var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function appUrl(){ return location.origin + location.pathname.replace(/index\.html$/, ''); }
  function joinUrl(){ return appUrl() + '?join=1'; }

  /* ---------------- QR "Invite new crew" ---------------- */
  window.openJoinApp = function(){
    openModal('<h2>📲 Invite new crew</h2><p class="muted">Ask them to open their phone camera and scan this code. It opens the app and asks for their name, email and a password. A director then approves them.</p>' +
      '<div id="join_qr" style="background:#fff;padding:12px;border-radius:12px;width:max-content;margin:12px auto"></div>' +
      '<div class="small muted" style="text-align:center;word-break:break-all;margin-bottom:10px">' + esc(joinUrl()) + '</div>' +
      '<div class="actions"><button id="join_share" class="secondary">Share the link</button></div>' +
      '<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">Put the app on their home screen</summary>' +
      '<p class="small"><b>iPhone:</b> open the link in Safari, tap the Share button, then <b>Add to Home Screen</b>.<br><b>Android:</b> open the link in Chrome, tap the ⋮ menu, then <b>Add to Home screen</b> (or <b>Install app</b>).</p></details>');
    try {
      var box = $('join_qr');
      if (window.QRCode) new QRCode(box, { text: joinUrl(), width: 220, height: 220, correctLevel: QRCode.CorrectLevel.M });
      else box.textContent = 'The QR code could not load. Share the link below instead.';
    } catch (e) { console.warn('QR failed', e); }
    var sh = $('join_share');
    if (sh) sh.onclick = function(){
      if (navigator.share) navigator.share({ title: 'Regency Backstage', text: 'Join the Regency Backstage app', url: joinUrl() }).catch(function(){});
      else if (navigator.clipboard) navigator.clipboard.writeText(joinUrl()).then(function(){ sh.textContent = 'Link copied'; });
    };
  };

  /* ---------------- new person: sign up ---------------- */
  window.openJoinSignup = function(){
    var ov = $('crewLoginOverlay'); if (ov) ov.remove();
    openModal('<div class="cloud-modal-head"><div><h2 style="margin:0">Join Regency Backstage</h2></div></div>' +
      '<p class="muted">Enter your details. A director will approve you, then you are in.</p>' +
      '<label>Your name</label><input id="join_name" autocomplete="name" placeholder="First and last name">' +
      '<label>Email</label><input id="join_email" type="email" autocomplete="email" placeholder="you@example.com">' +
      '<label>Password (at least 6 characters)</label><input id="join_pw" type="password" autocomplete="new-password">' +
      '<label>Confirm password</label><input id="join_pw2" type="password" autocomplete="new-password">' +
      '<div class="actions"><button id="join_go" onclick="submitJoin()">Request access</button></div>' +
      '<div id="join_msg" class="small" style="margin-top:10px"></div>' +
      '<button class="secondary" style="width:100%;margin-top:10px" onclick="closeModal();openJoinGuide()">📖 How does joining work? (video)</button>' +
      '<button class="secondary" style="width:100%;margin-top:10px" onclick="closeModal();cloudAuthModal()">I already have an account</button>');
  };
  window.cloudSignUp = window.openJoinSignup;     // the old "Create account" button now opens this form

  window.submitJoin = async function(){
    var name = ($('join_name').value || '').trim(), email = ($('join_email').value || '').trim(), pw = $('join_pw').value || '', pw2 = $('join_pw2').value || '';
    var msg = $('join_msg'), go = $('join_go');
    var bad = function(t){ msg.style.color = '#ff9a9a'; msg.textContent = t; };
    if (name.length < 2) return bad('Please enter your name.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return bad('Please enter a valid email address.');
    if (pw.length < 6) return bad('The password must be at least 6 characters.');
    if (pw !== pw2) return bad('The two passwords do not match.');
    if (typeof supabaseClient === 'undefined' || !supabaseClient || !supabaseClient.auth) return bad('No connection to the cloud. Check your signal and try again.');
    go.disabled = true; msg.style.color = '#9be7b5'; msg.textContent = 'Setting up your account…';
    try {
      var r = await supabaseClient.auth.signUp({ email: email, password: pw, options: { data: { display_name: name }, emailRedirectTo: appUrl() } });
      if (r.error) throw r.error;
      if (r.data && r.data.session) { closeModal(); setTimeout(checkApproval, 400); return; }
      // No session: either the email must be confirmed first, or the address already has an account.
      if (r.data && r.data.user && Array.isArray(r.data.user.identities) && r.data.user.identities.length === 0) { go.disabled = false; return bad('That email already has an account. Tap "I already have an account" to log in.'); }
      msg.style.color = '#9be7b5';
      msg.textContent = 'Almost there. Check your email and tap the link to confirm, then log in. (Look in spam if you cannot see it.) After that a director will approve you.';
    } catch (e) {
      go.disabled = false;
      bad(/already|registered/i.test(e.message || '') ? 'That email already has an account. Tap "I already have an account" to log in.' : (e.message || 'Something went wrong. Please try again.'));
    }
  };

  /* ---------------- new person: waiting for approval ---------------- */
  var pollTimer = null, checking = false;
  function showPending(name){
    var box = $('joinPending');
    if (box) return;   // already showing: redrawing on every check would restart the welcome video
    if (!box) { box = document.createElement('div'); box.id = 'joinPending'; box.className = 'login-overlay'; box.style.cssText = 'z-index:2147483000;overflow-y:auto;align-items:flex-start'; document.body.appendChild(box); }
    box.innerHTML = '<div class="login-card" style="margin:auto"><div class="login-brand"><img src="regency-app-logo.png" alt="Regency Events"></div>' +
      '<h2>Waiting for approval</h2>' +
      '<p class="muted" style="text-align:center">Thanks' + (name ? ', <b>' + esc(name) + '</b>' : '') + '. A director needs to approve you before you can use the app.</p>' +
      '<p class="muted small" style="text-align:center">You can leave this screen open. It opens the app by itself as soon as you are approved.</p>' +
      '<div id="joinPendingMsg" class="small" style="text-align:center;margin:8px 0"></div>' +
      '<h3 style="text-align:center;margin:12px 0 6px">🎬 While you wait, meet Casey</h3>' +
      '<video id="joinWelcomeVideo" controls playsinline preload="none" poster="tutorials/welcome-casey.jpg?v=1" style="width:auto;max-width:100%;height:min(56vh,480px);aspect-ratio:9/16;border-radius:12px;background:#000;display:block;margin:0 auto 12px">' +
      '<source src="tutorials/welcome-casey.mp4?v=1" type="video/mp4">Your browser cannot play this video.</video>' +
      '<button style="width:100%;margin:8px 0" onclick="checkJoinApproval(true)">Check now</button>' +
      '<button class="secondary" style="width:100%;margin:8px 0" onclick="joinPendingLogout()">Log out</button></div>';
    box.classList.remove('hidden');
  }
  function hidePending(){ var b = $('joinPending'); if (b) b.remove(); if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; } }
  window.joinPendingLogout = async function(){ hidePending(); try { await cloudLogout(); } catch (e) {} };

  async function checkApproval(manual){
    if (checking) return; checking = true;
    try {
      if (typeof supabaseClient === 'undefined' || !supabaseClient || typeof cloudSession === 'undefined' || !cloudSession) { hidePending(); return; }
      var res = await supabaseClient.rpc('backstage_is_member');
      if (res.error) { var m = $('joinPendingMsg'); if (m && manual) m.textContent = 'Could not check just now. Check your signal.'; schedule(); return; }
      if (res.data === true) {
        var wasPending = !!$('joinPending'), v = $('joinWelcomeVideo');
        // Approved part-way through the welcome video: let them finish, or go in straight away.
        if (wasPending && !manual && v && !v.paused && !v.ended) { showApproved(v); return; }
        await enterApp(wasPending);
        return;
      }
      alertDirectors();
      var meta = (cloudSession.user && cloudSession.user.user_metadata) || {};
      showPending(meta.display_name || '');
      var mm = $('joinPendingMsg'); if (mm && manual) mm.textContent = 'Not approved yet.';
      schedule();
    } finally { checking = false; }
  }
  async function enterApp(wasPending){
    hidePending();
    if (wasPending) {
      try { await ensureCloudCrew(); await cloudLoad(); await ensureCloudCrew(); render(); } catch (e) { console.warn('post-approval load', e); }
    }
  }
  function showApproved(v){
    if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
    var m = $('joinPendingMsg'); if (!m || $('joinEnterApp')) return;
    m.innerHTML = '<b>🎉 You are approved!</b> Finish the video, or go straight in.<button id="joinEnterApp" style="width:100%;margin:8px 0">Open the app</button>';
    $('joinEnterApp').onclick = function(){ enterApp(true); };
    v.addEventListener('ended', function(){
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function(){});
      if ($('joinPending')) enterApp(true);
    }, { once: true });
  }
  // Tell the directors' phones, once per account (the server also enforces once).
  async function alertDirectors(){
    try {
      var uid = cloudSession && cloudSession.user && cloudSession.user.id; if (!uid) return;
      var key = 'bs_signup_alert_' + uid;
      if (localStorage.getItem(key)) return;
      var r = await supabaseClient.functions.invoke('notify-new-signup', { body: {} });
      if (!r.error) localStorage.setItem(key, '1');
      else console.warn('Could not alert directors', r.error);
    } catch (e) { console.warn('Could not alert directors', e); }
  }
  function schedule(){ if (pollTimer) clearTimeout(pollTimer); pollTimer = setTimeout(function(){ checkApproval(false); }, 10000); }
  window.checkJoinApproval = function(manual){ return checkApproval(!!manual); };

  /* ---------------- directors: someone is waiting ---------------- */
  var alertDismissed = false, alertTimer = null;
  async function checkWaiting(){
    try {
      if (typeof isDirector !== 'function' || !isDirector() || typeof supabaseClient === 'undefined' || !supabaseClient || typeof cloudSession === 'undefined' || !cloudSession) return;
      var r = await supabaseClient.rpc('backstage_list_account_links');
      if (r.error) return;
      var n = (r.data || []).filter(function(x){ return !x.crew_profile_id; }).length;
      showWaiting(n);
    } catch (e) { /* not a director on the server: nothing to show */ }
  }
  function showWaiting(n){
    var b = $('joinWaitingBar');
    if (!n || alertDismissed) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'joinWaitingBar'; b.style.cssText = 'position:fixed;left:10px;right:10px;bottom:96px;z-index:900;background:#14301f;border:1px solid #2f8f62;border-radius:14px;padding:10px 12px;display:flex;gap:8px;align-items:center;box-shadow:0 6px 24px rgba(0,0,0,.5)'; document.body.appendChild(b); }
    b.innerHTML = '<div style="flex:1;font-weight:600">👋 ' + n + (n === 1 ? ' person is' : ' people are') + ' waiting for approval</div>' +
      '<button style="padding:8px 12px" onclick="openAccountApprovals()">Review</button>' +
      '<button class="secondary" style="padding:8px 10px" aria-label="Dismiss" onclick="dismissJoinWaiting()">×</button>';
  }
  window.dismissJoinWaiting = function(){ alertDismissed = true; var b = $('joinWaitingBar'); if (b) b.remove(); };
  window.refreshJoinWaiting = function(){ checkWaiting(); };

  /* ---------------- start-up ---------------- */
  function start(){
    var tries = 0;
    var t = setInterval(function(){
      tries++;
      if (typeof supabaseClient !== 'undefined' && supabaseClient && supabaseClient.auth) {
        clearInterval(t);
        try { supabaseClient.auth.onAuthStateChange(function(ev){ if (ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION' || ev === 'TOKEN_REFRESHED') setTimeout(function(){ checkApproval(false); checkWaiting(); }, 900); if (ev === 'SIGNED_OUT') { hidePending(); showWaiting(0); } }); } catch (e) {}
        setTimeout(function(){ checkApproval(false); checkWaiting(); }, 1800);
        if (alertTimer) clearInterval(alertTimer);
        alertTimer = setInterval(checkWaiting, 120000);
        // Opened from the phone alert for a new sign-up
        try {
          if (new URLSearchParams(location.search).get('approvals') === '1') {
            history.replaceState(null, '', location.pathname);
            var n = 0, w = setInterval(function(){
              n++;
              if (typeof isDirector === 'function' && isDirector() && typeof cloudSession !== 'undefined' && cloudSession && typeof openAccountApprovals === 'function') { clearInterval(w); openAccountApprovals(); }
              else if (n > 40) clearInterval(w);
            }, 500);
          }
        } catch (e) {}
        // Opened from the QR code
        try {
          var q = new URLSearchParams(location.search);
          if (q.get('join') === '1') {
            history.replaceState(null, '', location.pathname);
            setTimeout(function(){ if (typeof cloudSession === 'undefined' || !cloudSession) openJoinSignup(); }, 1500);
          }
        } catch (e) {}
      } else if (tries > 60) clearInterval(t);
    }, 300);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.BackstageJoin = { joinUrl: joinUrl, checkApproval: checkApproval, checkWaiting: checkWaiting };
})();
