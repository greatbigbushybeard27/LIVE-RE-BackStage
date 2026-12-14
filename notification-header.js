/* Backstage header notifications.
 * Keep the QR scanner completely untouched. The bell has independent styling
 * and must never inherit the legacy .header-search-button rules.
 */
(function(){
  'use strict';
  if(window.__backstageHeaderNotificationsV9)return;
  window.__backstageHeaderNotificationsV9=true;

  function isBellButton(button){
    if(!button || button.id==='headerNotificationsButton')return false;
    var label=((button.getAttribute('aria-label')||'')+' '+(button.title||'')+' '+(button.textContent||'')).toLowerCase();
    if(/notification|notifications|🔔/.test(label))return true;
    var svg=button.querySelector('svg');
    if(!svg)return false;
    var paths=Array.from(svg.querySelectorAll('path')).map(function(p){return p.getAttribute('d')||'';}).join(' ');
    return /M18 8a6 6 0 0 0-12 0/.test(paths);
  }

  function removeOldHeaderBell(){
    document.querySelectorAll('button').forEach(function(button){
      if(button.id==='headerNotificationsButton')return;
      if(button.closest('.pwa-nav'))return;
      var inHeader=!!button.closest('header');
      var inHeaderStatus=!!button.closest('.header-userbar, .header-statuses, .header-status');
      var notificationClass=/(notification|notify|bell)/i.test(button.className||'');
      if((inHeader||inHeaderStatus||notificationClass) && isBellButton(button))button.remove();
    });
  }

  function install(){
    var qr=document.getElementById('headerSearchButton');
    var header=document.querySelector('header .app-header-inner');
    if(!qr||!header)return;

    /* Strip legacy tile styling from the hamburger only. Preserve its geometry and SVG. */
    var menuButton=document.getElementById('backstageMenuButton');
    if(menuButton){
      menuButton.style.setProperty('background','transparent','important');
      menuButton.style.setProperty('background-color','transparent','important');
      menuButton.style.setProperty('background-image','none','important');
      menuButton.style.setProperty('border-color','transparent','important');
      menuButton.style.setProperty('box-shadow','none','important');
      menuButton.style.setProperty('outline','none','important');
      menuButton.style.setProperty('appearance','none','important');
      menuButton.style.setProperty('-webkit-appearance','none','important');
    }

    /* Move the original QR button into the positioning wrapper without editing it. */
    var wrap=document.getElementById('backstageHeaderQuickActions');
    if(!wrap){
      wrap=document.createElement('div');
      wrap.id='backstageHeaderQuickActions';
      wrap.className='header-quick-actions';
      wrap.setAttribute('aria-label','Quick actions');
      qr.parentNode.insertBefore(wrap,qr);
      wrap.appendChild(qr);
    }else if(qr.parentNode!==wrap){
      wrap.insertBefore(qr,wrap.firstChild);
    }

    var bell=document.getElementById('headerNotificationsButton');
    if(!bell){
      bell=document.createElement('button');
      bell.type='button';
      bell.id='headerNotificationsButton';
      bell.setAttribute('aria-label','Notifications');
      bell.title='Open notifications';
      bell.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" fill="none" stroke="#a9d8c3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span id="headerNotificationBadge" class="header-notification-badge hidden">0</span>';
      bell.addEventListener('click',function(){
        if(typeof window.showPage==='function')window.showPage('notifications');
      });
    }

    /* IMPORTANT: do not copy the QR button class or computed background.
       That class is restyled elsewhere and was creating the black tile. */
    bell.className='header-notifications-button';
    ['width','height','min-width','min-height'].forEach(function(p){bell.style.setProperty(p,'44px','important')});
    bell.style.setProperty('padding','0','important');
    bell.style.setProperty('border-radius','10px','important');
    bell.style.setProperty('background','transparent','important');
    bell.style.setProperty('background-color','transparent','important');
    bell.style.setProperty('color','#a9d8c3','important');
    bell.style.setProperty('border','0','important');
    bell.style.setProperty('box-shadow','none','important');
    bell.style.setProperty('display','flex','important');
    bell.style.setProperty('align-items','center','important');
    bell.style.setProperty('justify-content','center','important');
    bell.style.setProperty('font-size','0','important');
    if(bell.parentNode!==wrap)wrap.appendChild(bell);

    removeOldHeaderBell();

    if(!document.getElementById('backstageHeaderNotificationsStyleV8')){
      var style=document.createElement('style');
      style.id='backstageHeaderNotificationsStyleV8';
      style.textContent=
        '#backstageMenuButton,#backstageMenuButton:hover,#backstageMenuButton:focus,#backstageMenuButton:focus-visible,#backstageMenuButton:active{background:transparent!important;background-color:transparent!important;background-image:none!important;border:0!important;border-color:transparent!important;box-shadow:none!important;outline:0!important;filter:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;appearance:none!important;-webkit-appearance:none!important}'+
        '#backstageMenuButton::before,#backstageMenuButton::after{background:transparent!important;box-shadow:none!important;border:0!important}'+
        '#backstageMenuButton svg{background:transparent!important;fill:none!important}'+
        '.header-quick-actions{position:absolute!important;inset:0!important;z-index:30!important;display:block!important;pointer-events:none!important}'+
        '.header-quick-actions #headerSearchButton{pointer-events:auto!important}'+
        '.header-quick-actions #headerNotificationsButton{position:absolute!important;top:61px!important;right:10px!important;transform:none!important;overflow:visible!important;pointer-events:auto!important;cursor:pointer!important;width:44px!important;height:44px!important;min-width:44px!important;min-height:44px!important;padding:0!important;background:transparent!important;background-color:transparent!important;border:0!important;box-shadow:none!important;color:#a9d8c3!important;display:flex!important;align-items:center!important;justify-content:center!important}'+
        '.header-quick-actions #headerNotificationsButton svg{display:block!important;visibility:visible!important;opacity:1!important;width:24px!important;height:24px!important;fill:none!important;stroke:#a9d8c3!important;stroke-width:2!important;stroke-linecap:round!important;stroke-linejoin:round!important;pointer-events:none!important}'+
        '.header-quick-actions #headerNotificationsButton svg path{fill:none!important;stroke:#a9d8c3!important}'+
        '.header-quick-actions #headerNotificationsButton:hover,.header-quick-actions #headerNotificationsButton:focus,.header-quick-actions #headerNotificationsButton:focus-visible,.header-quick-actions #headerNotificationsButton:active{background:transparent!important;background-color:transparent!important;background-image:none!important;border:0!important;box-shadow:none!important;outline:0!important;filter:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'+
        '.header-notification-badge{position:absolute!important;top:-3px!important;right:-3px!important;min-width:18px!important;height:18px!important;padding:0 4px!important;border-radius:10px!important;background:#c53b3b!important;color:#fff!important;border:1px solid #050706!important;font-size:10px!important;font-weight:900!important;line-height:16px!important;text-align:center!important;display:flex!important;align-items:center!important;justify-content:center!important;z-index:3!important}'+
        '.header-notification-badge.hidden{display:none!important}'+
        '@media(max-width:520px){.header-quick-actions #headerNotificationsButton{top:54px!important;right:8px!important}}';
      /* V9: force both icon controls and their wrapper to have no tile surface. */
      style.textContent +=
        '.header-quick-actions{background:transparent!important;background-color:transparent!important;background-image:none!important;border:0!important;box-shadow:none!important}'+
        '#headerNotificationsButton,#headerNotificationsButton:hover,#headerNotificationsButton:focus,#headerNotificationsButton:focus-visible,#headerNotificationsButton:active{background:transparent!important;background-color:transparent!important;background-image:none!important;border:0!important;border-color:transparent!important;box-shadow:none!important;outline:0!important;filter:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'+
        '#headerNotificationsButton::before,#headerNotificationsButton::after{content:none!important;display:none!important;background:transparent!important;border:0!important;box-shadow:none!important}'+
        '#headerNotificationsButton svg,#headerNotificationsButton svg path{background:transparent!important;fill:none!important}'+
        '#backstageMenuButton::before,#backstageMenuButton::after{content:none!important;display:none!important}';
      document.head.appendChild(style);
    }

    /* Re-apply transparent surfaces if the menu is injected after this script or a theme redraws it. */
    function clearHeaderControlTiles(){
      ['backstageMenuButton','headerNotificationsButton'].forEach(function(id){
        var el=document.getElementById(id);
        if(!el)return;
        var rules={
          background:'transparent',
          'background-color':'transparent',
          'background-image':'none',
          border:'0',
          'border-color':'transparent',
          'box-shadow':'none',
          outline:'0',
          filter:'none',
          'backdrop-filter':'none',
          '-webkit-backdrop-filter':'none',
          appearance:'none',
          '-webkit-appearance':'none'
        };
        Object.keys(rules).forEach(function(property){
          var value=rules[property];
          if(el.style.getPropertyValue(property)!==value || el.style.getPropertyPriority(property)!=='important'){
            el.style.setProperty(property,value,'important');
          }
        });
      });
    }
    clearHeaderControlTiles();
    /* Only watch for the controls being added to the page. Never watch style/class
       attributes here: the browser normalises values such as border:0 to 0px, so
       re-writing styles from an attribute observer retriggers itself forever and
       freezes the app on startup. The !important stylesheet above does the rest. */
    if(!window.__backstageHeaderTileObserver && window.MutationObserver){
      var tilesQueued=false;
      window.__backstageHeaderTileObserver=new MutationObserver(function(){
        if(tilesQueued)return;
        tilesQueued=true;
        requestAnimationFrame(function(){tilesQueued=false;clearHeaderControlTiles();});
      });
      window.__backstageHeaderTileObserver.observe(document.body||document.documentElement,{childList:true,subtree:true});
    }

    window.renderNotificationBadge=function(){
      var badge=document.getElementById('headerNotificationBadge');
      if(!badge||typeof window.unreadNotificationCount!=='function')return;
      var count=window.unreadNotificationCount();
      badge.textContent=count>99?'99+':String(count);
      badge.classList.toggle('hidden',count===0);
    };
    window.renderNotificationBadge();
  }

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});
  else install();
})();