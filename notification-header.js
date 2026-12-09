/* Backstage header quick actions.
 * Keep the original QR scanner control untouched; add a matching bell below it.
 * Remove the previous duplicate bell from the header/status strip.
 */
(function(){
  'use strict';
  if(window.__backstageHeaderNotificationsV2)return;
  window.__backstageHeaderNotificationsV2=true;

  function isBellButton(button){
    if(!button || button.id==='headerNotificationsButton')return false;
    var label=((button.getAttribute('aria-label')||'')+' '+(button.title||'')+' '+(button.textContent||'')).toLowerCase();
    if(/notification|notifications|🔔/.test(label))return true;
    var svg=button.querySelector('svg');
    if(!svg)return false;
    var paths=Array.from(svg.querySelectorAll('path')).map(function(p){return p.getAttribute('d')||'';}).join(' ');
    return /M18 9a6 6 0 0 0-12 0/.test(paths);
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

    /* Do not change the QR button's class, contents, dimensions or styling. */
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
      bell.className='header-notifications-button';
      bell.setAttribute('aria-label','Notifications');
      bell.title='Open notifications';
      bell.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg><span id="headerNotificationBadge" class="header-notification-badge hidden">0</span>';
      bell.addEventListener('click',function(){
        if(typeof window.showPage==='function')window.showPage('notifications');
      });
    }
    if(bell.parentNode!==wrap)wrap.appendChild(bell);

    removeOldHeaderBell();

    /* Style only the new notification button. The existing QR scanner CSS is left alone. */
    if(!document.getElementById('backstageHeaderNotificationsStyle')){
      var style=document.createElement('style');
      style.id='backstageHeaderNotificationsStyle';
      style.textContent=
        '.header-quick-actions{position:absolute!important;inset:0!important;z-index:30!important;display:block!important;pointer-events:none!important}'+
        '.header-quick-actions #headerSearchButton{pointer-events:auto!important}'+
        '.header-quick-actions #headerNotificationsButton{position:absolute!important;top:61px!important;right:10px!important;width:44px!important;height:44px!important;min-width:44px!important;min-height:44px!important;padding:0!important;border-radius:10px!important;background:#050706!important;color:#a9d8c3!important;border:1px solid #526158!important;box-shadow:0 2px 7px #0005!important;display:flex!important;align-items:center!important;justify-content:center!important;line-height:1!important;pointer-events:auto!important}'+
        '.header-quick-actions #headerNotificationsButton svg{display:block!important;width:23px!important;height:23px!important;fill:none!important;stroke:currentColor!important;stroke-width:1.8!important;stroke-linecap:round!important;stroke-linejoin:round!important}'+
        '.header-quick-actions #headerNotificationsButton:hover{background:#17251d!important;border-color:#d18a43!important}'+
        '.header-notification-badge{position:absolute!important;top:-6px!important;right:-6px!important;min-width:18px!important;height:18px!important;padding:0 4px!important;border-radius:10px!important;background:#c53b3b!important;color:#fff!important;border:1px solid #050706!important;font-size:10px!important;font-weight:900!important;line-height:16px!important;text-align:center!important;display:flex!important;align-items:center!important;justify-content:center!important;z-index:3!important}'+
        '.header-notification-badge.hidden{display:none!important}'+
        '@media(max-width:520px){.header-quick-actions #headerNotificationsButton{top:54px!important;right:8px!important;width:40px!important;height:40px!important;min-width:40px!important;min-height:40px!important}}';
      document.head.appendChild(style);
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
