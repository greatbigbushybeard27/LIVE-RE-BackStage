/* Backstage navigation and launch repair. Injected by the service worker so the 6.6 MB app shell stays untouched. */
(function(){
  'use strict';
  if(window.__backstageNavigationRepair)return;
  window.__backstageNavigationRepair=true;
  function addStyles(){
    if(document.getElementById('bv111-navigation-repair-style'))return;
    const style=document.createElement('style');
    style.id='bv111-navigation-repair-style';
    style.textContent=`
      .app-header-inner{position:relative}
      .header-search-button{right:62px!important;top:10px!important;width:44px!important;height:44px!important;min-width:44px!important;padding:0!important;border-radius:12px!important;background:#111!important;color:#f2b45b!important;border:1px solid #8d6839!important;box-shadow:0 2px 8px #0008!important;display:flex!important;align-items:center!important;justify-content:center!important;font-size:25px!important;z-index:21!important}
      .header-search-button:hover,.header-search-button:focus,.header-search-button:active{background:#1b1b1b!important;color:#ffc875!important;border-color:#c18a45!important}
      .header-notification-button{position:absolute;right:10px;top:10px;width:44px;height:44px;min-width:44px;padding:0;border-radius:12px;background:#111;color:#f2b45b;border:1px solid #8d6839;box-shadow:0 2px 8px #0008;display:flex;align-items:center;justify-content:center;z-index:21;cursor:pointer}
      .header-notification-button svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
      .header-notification-button:hover,.header-notification-button:focus-visible{background:#1b1b1b;color:#ffc875;border-color:#c18a45;outline:none}
      .header-notification-badge{position:absolute;top:-6px;right:-6px;min-width:17px;height:17px;padding:0 4px;border-radius:10px;background:#b93434;color:#fff;border:1px solid #111;font-size:10px;font-weight:800;line-height:15px;text-align:center;display:flex;align-items:center;justify-content:center}
      .header-notification-badge.hidden{display:none!important}
      @media(max-width:520px){.header-search-button{right:60px!important}.header-notification-button{right:8px}}
    `;
    document.head.appendChild(style);
  }
  function updateBadge(){
    const badge=document.getElementById('headerNotificationBadge');
    if(!badge)return;
    try{
      const count=typeof unreadNotificationCount==='function'?unreadNotificationCount():0;
      badge.textContent=count>99?'99+':String(count);
      badge.classList.toggle('hidden',count===0);
    }catch(error){console.warn('Backstage notification badge unavailable',error);}
  }
  function repairNavigation(){
    addStyles();
    const nav=document.querySelector('.pwa-nav');
    if(nav){
      nav.querySelectorAll('[data-nav-page="notifications"]').forEach(button=>button.remove());
      const dryHire=nav.querySelector('[data-nav-page="hireVehicles"]');
      if(dryHire){dryHire.setAttribute('aria-label','Dry Hire');const label=dryHire.querySelector('.nav-label');if(label)label.textContent='Dry Hire';}
    }
    const qr=document.getElementById('headerSearchButton');
    const header=document.querySelector('.app-header-inner');
    if(qr&&header&&!document.getElementById('headerNotificationButton')){
      const bell=document.createElement('button');
      bell.type='button';bell.id='headerNotificationButton';bell.className='header-notification-button';
      bell.setAttribute('aria-label','Notifications');bell.title='Notifications';
      bell.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg><span id="headerNotificationBadge" class="header-notification-badge hidden">0</span>';
      bell.addEventListener('click',function(){if(typeof showPage==='function')showPage('notifications');});
      header.appendChild(bell);
    }
    updateBadge();
    if(typeof renderNotificationBadge==='function'&&!renderNotificationBadge.__bv111){
      const badgeRenderer=function(){updateBadge();};
      badgeRenderer.__bv111=true;
      window.renderNotificationBadge=badgeRenderer;
    }
  }
  function initialise(){
    repairNavigation();
    try{if(typeof render==='function')render();}catch(error){console.error('Backstage launch render failed',error);}
    updateBadge();
    try{if(typeof syncBackstageMenuActive==='function')syncBackstageMenuActive('dashboard');}catch(error){}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initialise,{once:true});
  else initialise();
  window.addEventListener('load',initialise,{once:true});
})();
