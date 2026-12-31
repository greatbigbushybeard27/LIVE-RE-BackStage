/* Built-in how-to guides for the App Tutorials page.
 * Each guide has a short screen-recording video (tutorials/) and written steps.
 * Add a guide by adding one object to GUIDES. The videos use made-up demo data. */
(function(){
  'use strict';
  var GUIDES = [
    {
      id: 'welcome-casey',
      title: 'Welcome to Backstage, with Casey',
      description: 'Casey the flight case shows you round the app.',
      video: 'tutorials/welcome-casey.mp4?v=1',
      poster: 'tutorials/welcome-casey.jpg?v=1',
      length: '3:56',
      stepsTitle: 'What Casey covers',
      steps: [
        '<b>Health & Safety:</b> tap your name, choose <b>My Health & Safety</b>, read or watch everything, and confirm each item.',
        '<b>PPE:</b> if you have not been given yours yet, ask the boss.',
        '<b>Getting around:</b> Dashboard, Jobs, Portaloo, Hire and Dry Hire, plus the bell and the menu.',
        '<b>Crew requests:</b> open your profile and find <b>Available Shifts</b>, then tap <b>Accept Shift</b> or <b>Decline</b>.',
        '<b>Hours:</b> open your profile, choose <b>My Hours</b>, add each shift, then submit your pay period.'
      ]
    },
    {
      id: 'jobs-casey',
      title: 'Jobs, with Casey',
      description: 'How crew view a job, tick off the kit and keep the progress moving.',
      video: 'tutorials/jobs-casey.mp4?v=1',
      poster: 'tutorials/jobs-casey.jpg?v=1',
      length: '3:07',
      stepsTitle: 'What Casey covers',
      steps: [
        '<b>Find your job:</b> tap <b>Jobs</b>. The earliest event is first. Each card shows the dates, customer, vehicle, location and crew.',
        '<b>Getting there:</b> if the job has a location saved, tap <b>Navigate</b> to open it in What3words.',
        '<b>Open Job</b> shows everything, including the overall status bar and the notes at the bottom. Always read the notes.',
        '<b>Build Sheet:</b> tap <b>Show</b> on a section to see the items and how many you need.',
        '<b>Ticking off:</b> tap the circle next to a marquee item once the full number is on the van. Tap it again to undo. Check the other sections against the list.',
        '<b>Progress:</b> tap <b>Loading</b>, <b>Setup</b> or <b>Returned</b> for each section, on the job card or inside the job. Ticking items off does not move the progress. The overall bar works itself out.'
      ],
      tips: [
        'Only tap <b>Returned</b> when the kit is really back at the warehouse. When the last section is marked Returned, the whole job closes and the kit goes back into stock.',
        '<b>Complete</b> closes the whole job and <b>Remove</b> takes an item off it. If you are not sure, ask the boss first.'
      ]
    },
    {
      id: 'join-the-app',
      title: 'How to join the app (new crew)',
      description: 'Sign up from a QR code, wait for a director to approve you, and you are in.',
      video: 'tutorials/join-the-app.mp4?v=1',
      poster: 'tutorials/join-the-app.jpg?v=1',
      length: '0:42',
      steps: [
        'Ask a crew member who is already in the app to open the menu and tap <b>Invite new crew (QR)</b>. It shows a QR code on their phone.',
        'Open your phone\'s <b>camera</b>, point it at the code, and tap the link that appears. The app opens on a sign-up form.',
        'Type your <b>name</b> (as you want it on the crew list), your <b>email</b> and a <b>password</b>. Type the password a second time to confirm it, then tap <b>Request access</b>.',
        'If the app says to check your email, open the email (look in spam too), tap the link to confirm, then come back and log in with your email and password.',
        'You will see <b>Waiting for approval</b>. Leave it open and let your director know you have signed up. While you wait, watch the welcome video from Casey.',
        'When a director approves you, the screen opens the app by itself. You can also tap <b>Check now</b>.',
        'Next time you open the app you will already be logged in. If you are ever logged out, tap <b>Log in / create cloud account</b> and use the same email and password. If you forget your password, tap <b>Forgot password?</b> there.'
      ],
      tips: [
        'Use an email address you check, because password resets are sent there.',
        'Put the app on your home screen so it opens like any other app. <b>iPhone:</b> open the link in Safari, tap the Share button, then <b>Add to Home Screen</b>. <b>Android:</b> open the link in Chrome, tap the ⋮ menu, then <b>Add to Home screen</b>.',
        'You only need one login. Do not sign up twice. If something goes wrong, tell a director.'
      ]
    },
    {
      id: 'scan-a-quote',
      title: 'Scan a quote to create a booking',
      description: 'Take a photo of a quote and the app fills in the new job for you.',
      video: 'tutorials/scan-a-quote.mp4?v=1',
      poster: 'tutorials/scan-a-quote.jpg?v=1',
      length: '0:48',
      steps: [
        'Tap <b>Jobs</b> at the bottom of the screen, then tap <b>Create job</b>.',
        'Tap <b>Scan a quote to fill this in</b>. Take a photo of the quote, or choose one from your gallery. If the quote has more than one page, choose all the pages together, or scan the first page and tap <b>Add another page</b> for each of the others.',
        'Wait a few seconds while the phone reads the quote. The very first time it also downloads the reader, so it takes a little longer. The photo is read on your phone. It is not saved or sent anywhere.',
        'Check the form. <b>Green</b> boxes were filled in from the quote and <b>amber</b> boxes need a look. It fills the job name, the event date, the customer, and a note with the quote number and customer address. Prices are never used.',
        'Type in the <b>contact name</b>, because quotes do not show one. Add the email, phone, saved location and crew as you normally would.',
        'Tap <b>Create event job</b>.',
        'The equipment screen lists every line from the quote. Good matches with your stock are already chosen. For each line you can pick a different stock item, choose <b>Not in my stock yet: add as written</b> (and pick which section it goes under), or choose <b>Leave this line out</b>. Check the quantities.',
        'Tap <b>Add the chosen equipment</b>. If there is not enough free stock for a line, the app tells you which one and adds nothing for it. Change the quantity or the choice, then tap the button again. The job then opens with the equipment on it.'
      ],
      tips: [
        'Lay the quote flat in good light with the whole page in the photo. Straight-on photos read best, though a slight tilt is fixed automatically.',
        'The reader can misread a letter or number, so always check the names and quantities before you create the job.',
        'Lines added as written are not linked to stock yet, so no stock is reserved for them. You can edit or remove them from the job like any other line.'
      ]
    }
  ];

  function card(g){
    return '<div class="card" style="margin:10px 0" id="tut_' + g.id + '">' +
      '<h3 style="margin:0 0 4px">' + g.title + '</h3>' +
      '<p class="muted" style="margin:0 0 10px">' + g.description + (g.length ? ' · Video ' + g.length : '') + '</p>' +
      '<video controls playsinline preload="none" poster="' + g.poster + '" style="width:100%;max-width:420px;border-radius:12px;background:#000;display:block;margin:0 auto 12px">' +
      '<source src="' + g.video + '" type="video/mp4">Your browser cannot play this video.</video>' +
      '<details open><summary style="cursor:pointer;font-weight:700;margin-bottom:8px">' + (g.stepsTitle || 'Step by step') + '</summary>' +
      '<ol style="padding-left:20px;margin:0 0 10px;line-height:1.5">' + g.steps.map(function(s){ return '<li style="margin-bottom:6px">' + s + '</li>'; }).join('') + '</ol>' +
      (g.tips && g.tips.length ? '<div class="small muted" style="margin-top:6px"><b>Good to know</b><ul style="padding-left:18px;margin:4px 0 0">' + g.tips.map(function(t){ return '<li style="margin-bottom:4px">' + t + '</li>'; }).join('') + '</ul></div>' : '') +
      '</details></div>';
  }

  // Opens one guide in a pop-up (used from the login screen, where the App Tutorials page is not reachable).
  function openGuide(id){
    var g = GUIDES.filter(function(x){ return x.id === id; })[0]; if (!g || typeof openModal !== 'function') return;
    openModal(card(g));
  }
  window.openJoinGuide = function(){
    openGuide('join-the-app');
    var body = document.getElementById('modalBody'), c = body && body.querySelector('#tut_join-the-app');
    if (c && !c.querySelector('#joinGuideActions')) {
      c.insertAdjacentHTML('beforeend', '<div id="joinGuideActions" class="actions" style="margin-top:12px"><button onclick="closeModal();openJoinSignup()">Sign up now</button><button class="secondary" onclick="closeModal();showLoginOverlay()">Back to log in</button></div>');
    }
  };

  // A "New here?" button on the login screen
  function hookLogin(){
    if (typeof window.showLoginOverlay !== 'function' || window.showLoginOverlay.__guide) return;
    var orig = window.showLoginOverlay;
    var f = function(){
      var r = orig.apply(this, arguments);
      try {
        var box = document.getElementById('crewLoginOverlay'), cardEl = box && box.querySelector('.login-card');
        if (cardEl && !cardEl.querySelector('#loginHowTo')) {
          var cu = typeof currentUser === 'function' ? currentUser() : null;
          if (!cu) {
            var b = document.createElement('button'); b.type = 'button'; b.id = 'loginHowTo'; b.className = 'secondary';
            b.style.cssText = 'width:100%;margin:8px 0'; b.textContent = '📖 New here? How to join (video)';
            b.onclick = function(){ var o = document.getElementById('crewLoginOverlay'); if (o) o.remove(); window.openJoinGuide(); };
            var first = cardEl.querySelector('button'); var anchor = null;
            cardEl.querySelectorAll('button').forEach(function(x){ if (!anchor && /cloud account/i.test(x.textContent)) anchor = x; });
            (anchor || first || cardEl).insertAdjacentElement(anchor || first ? 'afterend' : 'beforeend', b);
          }
        }
      } catch (e) { console.warn('login how-to', e); }
      return r;
    };
    f.__guide = true; window.showLoginOverlay = f;
  }
  hookLogin();

  function addGuides(){
    var el = document.getElementById('appTutorials'); if (!el || el.querySelector('#tut_builtin')) return;
    var host = el.querySelector('.card'); if (!host) return;
    var box = document.createElement('div'); box.id = 'tut_builtin';
    box.innerHTML = '<h3 style="margin:14px 0 2px">Step-by-step guides</h3><div class="muted small">Short videos and written steps, made with demo data.</div>' + GUIDES.map(card).join('');
    var head = host.querySelector('.section-head');
    if (head) head.insertAdjacentElement('afterend', box); else host.insertAdjacentElement('afterbegin', box);
  }

  function hook(){
    if (typeof window.renderAppTutorialsPage !== 'function' || window.renderAppTutorialsPage.__guides) return;
    var orig = window.renderAppTutorialsPage;
    var f = function(){ var r = orig.apply(this, arguments); try { addGuides(); } catch (e) { console.warn('guides', e); } return r; };
    f.__guides = true; window.renderAppTutorialsPage = f;
  }
  hook();
  window.BackstageGuides = { GUIDES: GUIDES, addGuides: addGuides, openGuide: openGuide };
})();
