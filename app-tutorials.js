/* Built-in how-to guides for the App Tutorials page.
 * Each guide has a short screen-recording video (tutorials/) and written steps.
 * Add a guide by adding one object to GUIDES. The videos use made-up demo data. */
(function(){
  'use strict';
  var GUIDES = [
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
      '<details open><summary style="cursor:pointer;font-weight:700;margin-bottom:8px">Step by step</summary>' +
      '<ol style="padding-left:20px;margin:0 0 10px;line-height:1.5">' + g.steps.map(function(s){ return '<li style="margin-bottom:6px">' + s + '</li>'; }).join('') + '</ol>' +
      (g.tips && g.tips.length ? '<div class="small muted" style="margin-top:6px"><b>Good to know</b><ul style="padding-left:18px;margin:4px 0 0">' + g.tips.map(function(t){ return '<li style="margin-bottom:4px">' + t + '</li>'; }).join('') + '</ul></div>' : '') +
      '</details></div>';
  }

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
  window.BackstageGuides = { GUIDES: GUIDES, addGuides: addGuides };
})();
