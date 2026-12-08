/* Backstage Dry Hire module. Separate hired-in stock, driven by supplier hire orders. */
(function(){
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const id = prefix => prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2,7);
  const arr = key => { data[key] = Array.isArray(data[key]) ? data[key] : []; return data[key]; };
  const money = n => '£' + (Number(n)||0).toFixed(2);
  const date = d => d ? new Date(d+'T12:00:00').toLocaleDateString('en-GB') : 'Not set';
  const hireDays = (start,end) => start&&end ? Math.max(1,Math.round((new Date(end+'T12:00:00')-new Date(start+'T12:00:00'))/86400000)+1) : 0;
  const orderTotal = order => (order.lines||[]).reduce((sum,line)=>sum+(Number(line.quantity)||0)*(Number(line.ratePerUnitDay)||0)*hireDays(order.start,order.end),0);
  function initDryHire(){
    if(typeof data==='undefined'||!data)return;
    arr('dryHireSuppliers'); arr('dryHireSupplierOrders'); arr('dryHireExternalItems'); arr('dryHireBookings');
    data.dryHireSupplierOrders.forEach(o=>{o.lines=Array.isArray(o.lines)?o.lines:[];});
  }
  function dryHireSupplierForm(){
    openModal('<h2>Add supplier</h2><label>Supplier name<input id="dh_supplier_name" required></label><label>Contact name<input id="dh_supplier_contact"></label><label>Email<input id="dh_supplier_email" type="email"></label><label>Phone<input id="dh_supplier_phone"></label><label>Notes<textarea id="dh_supplier_notes"></textarea></label><div class="actions"><button onclick="dryHireSaveSupplier()">Save supplier</button><button class="secondary" onclick="closeModal()">Cancel</button></div>');
  }
  function dryHireSaveSupplier(){
    const name=document.getElementById('dh_supplier_name').value.trim();
    if(!name){alert('Enter a supplier name.');return;}
    data.dryHireSuppliers.push({id:id('supplier'),name,contact:document.getElementById('dh_supplier_contact').value.trim(),email:document.getElementById('dh_supplier_email').value.trim(),phone:document.getElementById('dh_supplier_phone').value.trim(),notes:document.getElementById('dh_supplier_notes').value.trim(),createdAt:new Date().toISOString()});
    save();closeModal();renderDryHire();
  }
  function dryHireOrderForm(){
    initDryHire();
    const suppliers=data.dryHireSuppliers;
    openModal('<h2>New supplier hire order</h2><p class="muted">Add one or more equipment lines. Confirming the order adds the quantities to the separate hired-in inventory, never to Regency-owned stock.</p><label>Supplier<select id="dh_order_supplier"><option value="">Select supplier</option>'+suppliers.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('')+'</select></label><label>Supplier order reference<input id="dh_order_ref" placeholder="Supplier reference"></label><div class="grid-2"><label>Hire starts<input id="dh_order_start" type="date" required></label><label>Hire ends<input id="dh_order_end" type="date" required></label></div><hr><div class="section-head"><h3>Equipment lines</h3><button type="button" class="secondary" onclick="dryHireAddLine()">＋ Add line</button></div><div id="dh_order_lines"></div><div class="actions"><button onclick="dryHireCreateOrder()">Save draft order</button><button class="secondary" onclick="closeModal()">Cancel</button></div>');
    dryHireAddLine();
  }
  function dryHireAddLine(){
    const host=document.getElementById('dh_order_lines');if(!host)return;
    const lineId=id('line-form');
    const row=document.createElement('div');row.className='card dh-order-line';row.dataset.lineId=lineId;
    row.innerHTML='<div class="section-head"><b>Equipment item</b><button type="button" class="secondary" onclick="this.closest(\'.dh-order-line\').remove()">Remove</button></div><label>Description<input class="dh-line-name" placeholder="e.g. d&b Y7P speaker"></label><div class="grid-2"><label>Category<input class="dh-line-category" placeholder="Audio"></label><label>Quantity<input class="dh-line-qty" type="number" min="1" step="1" value="1"></label></div><div class="grid-2"><label>Cost per unit / day (£)<input class="dh-line-rate" type="number" min="0" step="0.01" value="0"></label><label>Supplier item reference<input class="dh-line-ref"></label></div><label>Notes<textarea class="dh-line-notes"></textarea></label>';
    host.appendChild(row);
  }
  function dryHireCreateOrder(){
    const supplierId=document.getElementById('dh_order_supplier').value;
    const start=document.getElementById('dh_order_start').value,end=document.getElementById('dh_order_end').value;
    const rows=[...document.querySelectorAll('.dh-order-line')];
    const lines=rows.map(row=>({id:id('supplier-line'),name:row.querySelector('.dh-line-name').value.trim(),category:row.querySelector('.dh-line-category').value.trim(),quantity:Math.floor(Number(row.querySelector('.dh-line-qty').value)),ratePerUnitDay:Math.max(0,Number(row.querySelector('.dh-line-rate').value)||0),supplierItemReference:row.querySelector('.dh-line-ref').value.trim(),notes:row.querySelector('.dh-line-notes').value.trim(),returnedQuantity:0}));
    if(!supplierId||!lines.length||lines.some(l=>!l.name||!Number.isFinite(l.quantity)||l.quantity<1)){alert('Choose a supplier and complete a description and valid quantity for every equipment line.');return;}
    if(!start||!end){alert('Enter both the hire start and end dates.');return;}
    if(end<start){alert('The hire end date cannot be before the start date.');return;}
    const supplier=data.dryHireSuppliers.find(s=>s.id===supplierId);
    const order={id:id('supplier-order'),supplierId,supplierName:supplier?.name||'',reference:document.getElementById('dh_order_ref').value.trim(),start,end,status:'Draft',lines,createdAt:new Date().toISOString(),createdBy:typeof currentUserName==='function'?currentUserName():''};
    data.dryHireSupplierOrders.push(order);save();closeModal();renderDryHire();
  }
  function dryHireConfirmOrder(orderId){
    const order=data.dryHireSupplierOrders.find(o=>o.id===orderId);if(!order||order.status!=='Draft')return;
    if(!confirm('Confirm this supplier hire order and add its quantities to the separate hired-in inventory?'))return;
    order.status='Confirmed';order.confirmedAt=new Date().toISOString();
    order.lines.forEach(line=>{
      if(data.dryHireExternalItems.some(x=>x.supplierOrderLineId===line.id))return;
      data.dryHireExternalItems.push({id:id('external-item'),supplierId:order.supplierId,supplierName:order.supplierName,supplierOrderId:order.id,supplierOrderLineId:line.id,name:line.name,category:line.category,quantity:line.quantity,returnedQuantity:0,ratePerUnitDay:line.ratePerUnitDay,supplierItemReference:line.supplierItemReference,notes:line.notes,start:order.start,end:order.end,status:'On hire',createdAt:new Date().toISOString()});
    });
    save();renderDryHire();
  }
  function dryHireReturn(itemId){
    const item=data.dryHireExternalItems.find(x=>x.id===itemId);if(!item)return;
    const outstanding=Math.max(0,Number(item.quantity)-Number(item.returnedQuantity||0));
    openModal('<h2>Record hired-in return</h2><p>'+esc(item.name)+' · '+esc(item.supplierName)+'</p><p>Still out: <b>'+outstanding+'</b></p><label>Quantity returned<input id="dh_return_qty" type="number" min="1" max="'+outstanding+'" value="'+outstanding+'"></label><div class="actions"><button onclick="dryHireSaveReturn(\''+esc(itemId)+'\')">Record return</button><button class="secondary" onclick="closeModal()">Cancel</button></div>');
  }
  function dryHireSaveReturn(itemId){
    const item=data.dryHireExternalItems.find(x=>x.id===itemId);if(!item)return;
    const outstanding=Math.max(0,Number(item.quantity)-Number(item.returnedQuantity||0));
    const qty=Math.floor(Number(document.getElementById('dh_return_qty').value));
    if(!Number.isFinite(qty)||qty<1||qty>outstanding){alert('Enter a return quantity between 1 and '+outstanding+'.');return;}
    item.returnedQuantity=(Number(item.returnedQuantity)||0)+qty;
    item.status=item.returnedQuantity>=item.quantity?'Returned':'Partially returned';
    item.lastReturnedAt=new Date().toISOString();
    const order=data.dryHireSupplierOrders.find(o=>o.id===item.supplierOrderId);
    if(order&&order.lines){const line=order.lines.find(l=>l.id===item.supplierOrderLineId);if(line)line.returnedQuantity=item.returnedQuantity;if(order.lines.every(l=>Number(l.returnedQuantity||0)>=Number(l.quantity||0)))order.status='Returned';else if(order.lines.some(l=>Number(l.returnedQuantity||0)>0))order.status='Partially returned';}
    save();closeModal();renderDryHire();
  }
  function renderDryHire(){
    initDryHire();
    const el=document.getElementById('dryHire');if(!el)return;
    const suppliers=data.dryHireSuppliers,orders=data.dryHireSupplierOrders,items=data.dryHireExternalItems;
    const out=items.reduce((n,x)=>n+Math.max(0,Number(x.quantity)-Number(x.returnedQuantity||0)),0);
    el.innerHTML='<div class="card"><div class="section-head"><div><h2 style="margin:0">Dry Hire</h2><div class="muted">Supplier orders and hired-in equipment, kept separate from owned stock.</div></div><button onclick="dryHireOrderForm()">＋ Supplier order</button></div><div class="detail-stat-grid"><div class="detail-stat"><b>'+orders.length+'</b><span>Supplier orders</span></div><div class="detail-stat"><b>'+items.length+'</b><span>Hired-in lines</span></div><div class="detail-stat"><b>'+out+'</b><span>Items still on hire</span></div></div><div class="actions"><button class="secondary" onclick="dryHireSupplierForm()">＋ Add supplier</button><button class="secondary" onclick="dryHireOrderForm()">＋ New hire order</button></div></div>'+
    '<div class="card"><h3>Hired-in inventory</h3>'+ (items.length?items.map(x=>{const remaining=Math.max(0,Number(x.quantity)-Number(x.returnedQuantity||0));return '<div class="multi-row" style="align-items:flex-start"><div style="flex:1"><b>'+esc(x.name)+'</b><div class="muted">'+esc(x.supplierName)+' · '+esc(x.category||'Uncategorised')+'</div><div class="small muted">Order: '+esc((orders.find(o=>o.id===x.supplierOrderId)||{}).reference||x.supplierOrderId)+' · '+date(x.start)+' to '+date(x.end)+'</div><div class="small">Quantity: '+x.quantity+' · Returned: '+(x.returnedQuantity||0)+' · Outstanding: <b>'+remaining+'</b></div><span class="badge">'+esc(x.status)+'</span></div>'+(remaining?'<button class="secondary" onclick="dryHireReturn(\''+esc(x.id)+'\')">Return</button>':'')+'</div>';}).join(''):'<div class="empty">No hired-in equipment yet. Confirm a supplier hire order to populate this inventory.</div>')+'</div>'+
    '<div class="card"><h3>Supplier orders</h3>'+(orders.length?orders.slice().reverse().map(o=>'<div class="multi-row" style="align-items:flex-start"><div style="flex:1"><b>'+esc(o.supplierName)+'</b><div class="muted">'+esc(o.reference||'No supplier reference')+' · '+date(o.start)+' to '+date(o.end)+'</div><div class="small">'+o.lines.map(l=>esc(l.name)+' × '+l.quantity+' · '+money((Number(l.quantity)||0)*(Number(l.ratePerUnitDay)||0)*hireDays(o.start,o.end))).join('<br>')+'</div><div class="small"><b>Estimated supplier cost: '+money(orderTotal(o))+'</b> · '+hireDays(o.start,o.end)+' hire day(s)</div><span class="badge">'+esc(o.status)+'</span></div>'+(o.status==='Draft'?'<button onclick="dryHireConfirmOrder(\''+esc(o.id)+'\')">Confirm order</button>':'')+'</div>').join(''):'<div class="empty">No supplier orders created yet.</div>')+'</div>'+
    '<div class="card"><div class="section-head"><h3>Suppliers</h3><button class="secondary" onclick="dryHireSupplierForm()">＋ Add</button></div>'+(suppliers.length?suppliers.map(s=>'<div class="multi-row"><div style="flex:1"><b>'+esc(s.name)+'</b><div class="muted">'+esc(s.contact||'')+' '+esc(s.email||'')+'</div></div></div>').join(''):'<div class="empty">No suppliers added yet.</div>')+'</div>';
  }
  window.initDryHire=initDryHire;
  window.renderDryHire=renderDryHire;
  window.dryHireSupplierForm=dryHireSupplierForm;
  window.dryHireSaveSupplier=dryHireSaveSupplier;
  window.dryHireOrderForm=dryHireOrderForm;
  window.dryHireCreateOrder=dryHireCreateOrder;
  window.dryHireAddLine=dryHireAddLine;
  window.dryHireConfirmOrder=dryHireConfirmOrder;
  window.dryHireReturn=dryHireReturn;
  window.dryHireSaveReturn=dryHireSaveReturn;
  function installDryHireIntegration(){
    initDryHire();
    const main=document.querySelector('main');
    if(main&&!document.getElementById('dryHire')){const section=document.createElement('section');section.id='dryHire';section.className='hidden';main.appendChild(section);}
    const notificationBadge=document.getElementById('navNotificationBadge');
    const nav=document.querySelector('.pwa-nav');
    if(nav){
      const notificationButton=nav.querySelector('[data-nav-page="notifications"]');
      if(notificationButton){
        notificationButton.dataset.navPage='dryHire';
        notificationButton.setAttribute('aria-label','Dry Hire');
        notificationButton.innerHTML='<span class="nav-icon"><span class="bs-icon" aria-hidden="true">📦</span></span><span class="nav-label">Dry Hire</span>';
        notificationButton.onclick=()=>showPage('dryHire');
      }
    }
    const header=document.querySelector('.header-statuses');
    if(header&&!document.getElementById('dryHireNotificationBell')){
      const bell=document.createElement('button');bell.type='button';bell.id='dryHireNotificationBell';bell.className='header-status';bell.style.cssText='min-width:42px;justify-content:center;font-size:20px';bell.setAttribute('aria-label','Notifications');bell.title='Notifications';bell.innerHTML='🔔';
      bell.onclick=()=>showPage('notifications');header.appendChild(bell);
      if(notificationBadge)bell.appendChild(notificationBadge);
    }
    if(typeof window.normalizeDataShape==='function'&&!window.normalizeDataShape.__dryHireWrapped){
      const original=window.normalizeDataShape;
      const wrapped=function(){const result=original.apply(this,arguments);initDryHire();return result;};
      wrapped.__dryHireWrapped=true;window.normalizeDataShape=wrapped;
    }
    if(typeof window.mergeCloudData==='function'&&!window.mergeCloudData.__dryHireWrapped){
      const original=window.mergeCloudData;
      const wrapped=function(local,remote){const merged=original.apply(this,arguments);['dryHireSuppliers','dryHireSupplierOrders','dryHireExternalItems','dryHireBookings'].forEach(k=>{if(Array.isArray(local?.[k])||Array.isArray(remote?.[k]))merged[k]=window.mergeCloudCollection?mergeCloudCollection(local?.[k]||[],remote?.[k]||[]):(local?.[k]||remote?.[k]||[]);});return merged;};
      wrapped.__dryHireWrapped=true;window.mergeCloudData=wrapped;
    }
    if(typeof window.cloudDataScore==='function'&&!window.cloudDataScore.__dryHireWrapped){
      const original=window.cloudDataScore;
      const wrapped=function(d){return original.apply(this,arguments)+(d?.dryHireSuppliers?.length||0)+(d?.dryHireSupplierOrders?.length||0)+(d?.dryHireExternalItems?.length||0)+(d?.dryHireBookings?.length||0);};
      wrapped.__dryHireWrapped=true;window.cloudDataScore=wrapped;
    }
    if(typeof window.hasUsefulLocalData==='function'&&!window.hasUsefulLocalData.__dryHireWrapped){
      const original=window.hasUsefulLocalData;
      const wrapped=function(){return original.apply(this,arguments)||!!(data.dryHireSuppliers.length||data.dryHireSupplierOrders.length||data.dryHireExternalItems.length||data.dryHireBookings.length);};
      wrapped.__dryHireWrapped=true;window.hasUsefulLocalData=wrapped;
    }
    if(typeof window.showPage==='function'&&!window.showPage.__dryHireWrapped){
      const original=window.showPage;
      const wrapped=function(page){
        if(page!=='dryHire'){const section=document.getElementById('dryHire');if(section)section.classList.add('hidden');return original.apply(this,arguments);}
        original.call(this,'dashboard');
        document.querySelectorAll('main > section').forEach(section=>section.classList.add('hidden'));
        const section=document.getElementById('dryHire');if(section)section.classList.remove('hidden');
        document.querySelectorAll('.pwa-nav [data-nav-page]').forEach(btn=>{const active=btn.dataset.navPage==='dryHire';btn.classList.toggle('active',active);if(active)btn.setAttribute('aria-current','page');else btn.removeAttribute('aria-current');});
        if(typeof window.syncBackstageMenuActive==='function')window.syncBackstageMenuActive('dryHire');
        renderDryHire();window.scrollTo({top:0,behavior:'smooth'});
      };
      wrapped.__dryHireWrapped=true;window.showPage=wrapped;
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',installDryHireIntegration,{once:true});else installDryHireIntegration();
})();