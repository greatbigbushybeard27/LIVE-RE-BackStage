/* Backstage header quick actions.
 * Preserve the original QR scanner and mirror its visual treatment for the bell.
 * Remove the previous duplicate bell from the header/status strip.
 */
(function(){
  'use strict';
  if(window.__backstageHeaderNotificationsV4)return;
  window.__backstageHeaderNotificationsV3=true;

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

    /* Keep the QR element and all of its original styling untouched. */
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
      bell.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg><span id="headerNotificationBadge" class="header-notification-badge hidden">0</span>';
      bell.addEventListener('click',function(){
        if(typeof window.showPage==='function')window.showPage('notifications');
      });
    }

    /* Reuse the QR button's classes and visual properties, without changing it. */
    bell.className=(qr.className||'')+' header-notifications-button';
    var qrStyle=window.getComputedStyle(qr);
    ['width','height','min-width','min-height','padding','border-radius','background','background-color','color','border','box-shadow','display','align-items','justify-content','font-size'].forEach(function(property){
      var value=qrStyle.getPropertyValue(property);
      if(value)bell.style.setProperty(property,value,'important');
    });
    /* The legacy QR class forces color:#000 in a later stylesheet. Do not inherit it. */
    bell.style.setProperty('color','#a9d8c3','important');
    if(bell.parentNode!==wrap)wrap.appendChild(bell);

    removeOldHeaderBell();

    if(!document.getElementById('backstageHeaderNotificationsStyle')){
      var style=document.createElement('style');
      style.id='backstageHeaderNotificationsStyle';
      style.textContent=
        '.header-quick-actions{position:absolute!important;inset:0!important;z-index:30!important;display:block!important;pointer-events:none!important}'+
        '.header-quick-actions #headerSearchButton{pointer-events:auto!important}'+
        '.header-quick-actions #headerNotificationsButton{position:absolute!important;top:61px!important;right:10px!important;transform:none!important;overflow:visible!important;pointer-events:auto!important;cursor:pointer!important}'+
        '.header-quick-actions #headerNotificationsButton svg{display:block!important;visibility:visible!important;opacity:1!important;width:24px!important;height:24px!important;fill:none!important;stroke:#a9d8c3!important;stroke-width:2!important;stroke-linecap:round!important;stroke-linejoin:round!important;pointer-events:none!important}'+
        '.header-quick-actions #headerNotificationsButton:hover{filter:brightness(1.12)}'+
        '.header-notification-badge{position:absolute!important;top:-6px!important;right:-6px!important;min-width:18px!important;height:18px!important;padding:0 4px!important;border-radius:10px!important;background:#c53b3b!important;color:#fff!important;border:1px solid #050706!important;font-size:10px!important;font-weight:900!important;line-height:16px!important;text-align:center!important;display:flex!important;align-items:center!important;justify-content:center!important;z-index:3!important}'+
        '.header-notification-badge.hidden{display:none!important}'+
        '@media(max-width:520px){.header-quick-actions #headerNotificationsButton{top:54px!important;right:8px!important}}';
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