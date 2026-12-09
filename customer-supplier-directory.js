/* BV1.11 shared Customer & Supplier Directory and header notifications. */
(function(){
  'use strict';
  function addHeaderNotification(){
    const qr=document.getElementById('headerSearchButton');
    const host=document.querySelector('.app-header-inner');
    if(!qr||!host)return;
    let button=document.getElementById('headerNotificationsButton');
    if(!button){
      button=document.createElement('button');
      button.type='button';button.id='headerNotificationsButton';button.className='header-notification-button';
      button.setAttribute('aria-label','Open notifications');button.title='Notifications';
      button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg><span id="navNotificationBadge" class="nav-notification-badge hidden">0</span>';
      button.addEventListener('click',function(){if(typeof window.showPage==='function')window.showPage('notifications');});
    }
    /* Keep the bell inside the positioned header, not in the user/status flex row. */
    if(button.parentElement!==host)host.appendChild(button);
    const styles={position:'absolute',top:'60px',right:'10px',left:'auto',bottom:'auto',width:'44px',height:'44px',minWidth:'44px',minHeight:'44px',maxWidth:'44px',padding:'0',margin:'0',borderRadius:'10px',background:'#000',color:'#fff',border:'1px solid #000',boxShadow:'none',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'22px',lineHeight:'1',zIndex:'1500',transform:'none'};
    Object.keys(styles).forEach(function(key){button.style.setProperty(key.replace(/[A-Z]/g,m=>'-'+m.toLowerCase()),styles[key],'important');});
    button.style.setProperty('touch-action','manipulation','important');
    if(!document.getElementById('shared-header-notification-style')){
      const style=document.createElement('style');style.id='shared-header-notification-style';
      style.textContent='.header-notification-button svg{width:23px!important;height:23px!important;fill:none!important;stroke:currentColor!important;stroke-width:1.8!important;stroke-linecap:round!important;stroke-linejoin:round!important}.header-notification-button .nav-notification-badge{position:absolute!important;top:-5px!important;right:-5px!important;margin:0!important;z-index:2!important}';
      document.head.appendChild(style);
    }
    const nav=document.querySelector('.pwa-nav');
    const old=nav?.querySelector('[data-nav-page="notifications"]');
    if(old)old.remove();
    if(nav)nav.style.setProperty('grid-template-columns','repeat(5,minmax(0,1fr))','important');
  }
  function ensureRoles(){
    if(typeof data==='undefined'||!Array.isArray(data.customers))return;
    data.customers.forEach(c=>{if(!Array.isArray(c.roles)||!c.roles.length)c.roles=['customer'];});
  }
  function addRoleControls(prefix,roles){
    const host=document.getElementById('modalBody');if(!host||host.querySelector('#'+prefix+'-role-supplier'))return;
    const actions=host.querySelector('.cust-form-actions');
    const panel=document.createElement('div');panel.className='cust-info';panel.style.margin='10px 0';
    panel.innerHTML='<div class="cust-info-body"><b>Business relationship</b><label style="display:block;margin-top:8px"><input id="'+prefix+'-role-customer" type="checkbox"> Customer</label><label style="display:block;margin-top:8px"><input id="'+prefix+'-role-supplier" type="checkbox"> Supplier</label><small class="cust-muted">A company can be both a customer and a supplier.</small></div>';
    panel.querySelector('#'+prefix+'-role-customer').checked=roles.includes('customer');
    panel.querySelector('#'+prefix+'-role-supplier').checked=roles.includes('supplier');
    if(actions)host.insertBefore(panel,actions);else host.appendChild(panel);
  }
  function readRoles(prefix){
    const roles=[];
    if(document.getElementById(prefix+'-role-customer')?.checked)roles.push('customer');
    if(document.getElementById(prefix+'-role-supplier')?.checked)roles.push('supplier');
    return roles;
  }
  function decorateDirectory(){
    ensureRoles();
    const host=document.getElementById('customers');if(!host)return;
    const filters=host.querySelector('.cust-filters');
    if(filters&&!filters.querySelector('[data-directory-role-filter]')){
      const wrap=document.createElement('span');wrap.dataset.directoryRoleFilter='1';wrap.style.cssText='display:flex;gap:6px;flex-wrap:wrap;width:100%';
      ['All','Customers','Suppliers'].forEach(role=>{
        const b=document.createElement('button');b.type='button';b.textContent=role;b.className=role===window.__directoryRoleFilter?'':'secondary';
        b.addEventListener('click',()=>{window.__directoryRoleFilter=role;decorateDirectory();});
        wrap.appendChild(b);
      });
      filters.appendChild(wrap);
    }
    const filter=window.__directoryRoleFilter||'All';
    const list=Array.isArray(data.customers)?data.customers:[];
    host.querySelectorAll('.cust-person').forEach(button=>{
      const match=button.getAttribute('onclick')?.match(/selectCustomerBV170\(['"]([^'"]+)['"]\)/);
      const c=match?list.find(x=>String(x.id)===String(match[1])):null;
      if(!c)return;
      const roles=Array.isArray(c.roles)&&c.roles.length?c.roles:['customer'];
      const label=roles.map(x=>x==='supplier'?'Supplier':'Customer').join(' & ');
      const small=button.querySelector('.cust-person-meta small');
      if(small)small.textContent=(c.type==='organisation'?'Organisation':'Individual')+' · '+label+(c.type==='organisation'?' · '+(c.contacts||[]).length+' contacts':'');
      button.style.display=filter==='All'||(filter==='Customers'&&roles.includes('customer'))||(filter==='Suppliers'&&roles.includes('supplier'))?'':'none';
    });
    const heading=host.querySelector('.cust-heading h2');
    if(heading&&!heading.textContent.includes('Supplier')){const icon=heading.querySelector('svg');heading.textContent='';if(icon)heading.appendChild(icon);heading.appendChild(document.createTextNode(' Customer & Supplier Directory'));}
    const listHeading=host.querySelector('.cust-panel-head span:first-child');
    if(listHeading)listHeading.textContent=filter==='Suppliers'?'Suppliers':filter==='Customers'?'Customers':'Directory';
    if(filters){const buttons=filters.querySelectorAll('[data-directory-role-filter] button');buttons.forEach(b=>{b.className=b.textContent===filter?'':'secondary';});}
  }
  function installDirectory(){
    if(typeof window.renderCustomerDirectoryBV170!=='function'||window.renderCustomerDirectoryBV170.__sharedDirectory)return;
    const originalRender=window.renderCustomerDirectoryBV170;
    const wrappedRender=function(){const result=originalRender.apply(this,arguments);decorateDirectory();return result;};
    wrappedRender.__sharedDirectory=true;window.renderCustomerDirectoryBV170=wrappedRender;
    const originalNew=window.newCustomerBV170;
    if(typeof originalNew==='function')window.newCustomerBV170=function(type){const result=originalNew.apply(this,arguments);if(type==='organisation')addRoleControls('c170',['customer']);return result;};
    const originalCreate=window.createCustomerBV170;
    if(typeof originalCreate==='function')window.createCustomerBV170=async function(type){const roles=type==='organisation'?readRoles('c170'):['customer'];if(type==='organisation'&&!roles.length)return alert('Select Customer, Supplier or both.');const result=await originalCreate.apply(this,arguments);if(type==='organisation'){const c=(data.customers||[])[(data.customers||[]).length-1];if(c){c.roles=roles;save();window.renderCustomerDirectoryBV170();}}return result;};
    const originalEdit=window.editCustomerBV170;
    if(typeof originalEdit==='function')window.editCustomerBV170=function(id){const result=originalEdit.apply(this,arguments);const c=(data.customers||[]).find(x=>String(x.id)===String(id));if(c&&c.type==='organisation')addRoleControls('ce',c.roles||['customer']);return result;};
    const originalUpdate=window.updateCustomerBV170;
    if(typeof originalUpdate==='function')window.updateCustomerBV170=async function(id){const c=(data.customers||[]).find(x=>String(x.id)===String(id));const roles=c?.type==='organisation'?readRoles('ce'):['customer'];if(c?.type==='organisation'&&!roles.length)return alert('Select Customer, Supplier or both.');const result=await originalUpdate.apply(this,arguments);if(c){c.roles=roles;save();window.renderCustomerDirectoryBV170();}return result;};
    window.renderCustomerDirectoryBV170();
  }
  function start(){addHeaderNotification();ensureRoles();installDirectory();if(!window.__sharedDirectoryRetry){window.__sharedDirectoryRetry=true;let attempts=0;const timer=setInterval(()=>{attempts++;installDirectory();if(typeof window.renderCustomerDirectoryBV170==='function'||attempts>30)clearInterval(timer);},200);}}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
