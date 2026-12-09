/* Backstage Dry Hire and Cross Hire module. Cross-hired stock remains separate from Regency-owned inventory. */
(function(){
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const id = prefix => prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2,7);
  const arr = key => { data[key] = Array.isArray(data[key]) ? data[key] : []; return data[key]; };
  const date = d => d ? new Date(d+'T12:00:00').toLocaleDateString('en-GB') : 'Not set';
  let dryHireBaseStockAvailable = null;
  function initDryHire(){
    if(typeof data==='undefined'||!data)return;
    arr('dryHireSuppliers'); arr('dryHireSupplierOrders'); arr('dryHireExternalItems'); arr('dryHireBookings');
    data.customers=Array.isArray(data.customers)?data.customers:[];let directoryChanged=false;
    data.customers.forEach(c=>{if(!Array.isArray(c.roles)||!c.roles.length)c.roles=['customer'];});
    data.dryHireSuppliers.forEach(s=>{let c=data.customers.find(x=>x.type==='organisation'&&String(x.name||'').trim().toLowerCase()===String(s.name||'').trim().toLowerCase());if(!c){c={id:'cust_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8),type:'organisation',name:s.name||'Supplier',roles:['supplier'],phone:s.phone||'',email:s.email||'',address:'',billingAddress:'',notes:s.notes||'',contacts:[],createdAt:s.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};data.customers.push(c);directoryChanged=true;}else if(!c.roles.includes('supplier')){c.roles.push('supplier');directoryChanged=true;}if(s.directoryId!==c.id){s.directoryId=c.id;directoryChanged=true;}});
    data.customers.filter(c=>c.type==='organisation'&&(c.roles||[]).includes('supplier')).forEach(c=>{if(!data.dryHireSuppliers.some(s=>s.directoryId===c.id||String(s.name||'').trim().toLowerCase()===String(c.name||'').trim().toLowerCase())){data.dryHireSuppliers.push({id:id('supplier'),directoryId:c.id,name:c.name,contact:(c.contacts||[])[0]?.name||'',email:c.email||'',phone:c.phone||'',notes:c.notes||'',createdAt:c.createdAt||new Date().toISOString()});directoryChanged=true;}});
    if(directoryChanged&&typeof save==='function')save();
    data.dryHireSupplierOrders.forEach(o=>{o.lines=Array.isArray(o.lines)?o.lines:[];delete o.cost;delete o.totalCost;o.lines.forEach(line=>{delete line.ratePerUnitDay;delete line.cost;});});
    data.dryHireExternalItems.forEach(item=>{delete item.ratePerUnitDay;delete item.cost;});
    data.dryHireBookings.forEach(b=>{b.lines=Array.isArray(b.lines)?b.lines:[];b.status=b.status||'Booked';});
  }
  function dryHireJobOptions(selected){
    const entries=[];
    (data.events||[]).forEach(j=>entries.push({value:'EVENT:'+j.id,label:(j.name||'Event')+' · '+(j.date||j.startDate||'Event')}));
    (data.jobs||[]).forEach(j=>entries.push({value:'AV:'+j.id,label:(j.name||j.title||'AV job')+' · '+(j.date||j.startDate||'AV job')}));
    (data.portalooJobs||[]).forEach(j=>entries.push({value:'PORTALOO:'+j.id,label:(j.name||j.customerName||j.site||'Portaloo job')+' · '+(j.startDate||'Portaloo')}));
    return '<option value="">Not linked to a job</option>'+entries.map(j=>'<option value="'+esc(j.value)+'" '+(j.value===selected?'selected':'')+'>'+esc(j.label)+'</option>').join('');
  }
  function dryHireJobName(ref){
    if(!ref)return '';
    const [type,...rest]=String(ref).split(':');const jobId=rest.join(':');
    const list=type==='EVENT'?data.events:type==='AV'?data.jobs:type==='PORTALOO'?data.portalooJobs:[];
    const j=(list||[]).find(x=>String(x.id)===String(jobId));
    return j?(j.name||j.title||j.customerName||j.site||'Job'):'Linked job';
  }
  function dryHireSupplierForm(){
    openModal('<h2>Add supplier</h2><label>Supplier name<input id="dh_supplier_name" required></label><label>Contact name<input id="dh_supplier_contact"></label><label>Email<input id="dh_supplier_email" type="email"></label><label>Phone<input id="dh_supplier_phone"></label><label>Notes<textarea id="dh_supplier_notes"></textarea></label><div class="actions"><button onclick="dryHireSaveSupplier()">Save supplier</button><button class="secondary" onclick="closeModal()">Cancel</button></div>');
  }
  function dryHireSaveSupplier(){
    const name=document.getElementById('dh_supplier_name').value.trim();
    if(!name){alert('Enter a supplier name.');return;}
    data.customers=Array.isArray(data.customers)?data.customers:[];let company=data.customers.find(c=>c.type==='organisation'&&String(c.name||'').trim().toLowerCase()===name.toLowerCase());if(!company){company={id:'cust_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8),type:'organisation',name,roles:['supplier'],phone:document.getElementById('dh_supplier_phone').value.trim(),email:document.getElementById('dh_supplier_email').value.trim(),address:'',billingAddress:'',notes:document.getElementById('dh_supplier_notes').value.trim(),contacts:[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};data.customers.push(company);}else{company.roles=Array.isArray(company.roles)?company.roles:['customer'];if(!company.roles.includes('supplier'))company.roles.push('supplier');company.phone=company.phone||document.getElementById('dh_supplier_phone').value.trim();company.email=company.email||document.getElementById('dh_supplier_email').value.trim();company.updatedAt=new Date().toISOString();}if(!data.dryHireSuppliers.some(s=>s.directoryId===company.id||String(s.name||'').trim().toLowerCase()===name.toLowerCase()))data.dryHireSuppliers.push({id:id('supplier'),directoryId:company.id,name:company.name,contact:document.getElementById('dh_supplier_contact').value.trim(),email:company.email||'',phone:company.phone||'',notes:company.notes||'',createdAt:company.createdAt||new Date().toISOString()});
    save();closeModal();renderDryHire();
  }
  function dryHireOrderForm(){
    initDryHire();
    const suppliers=data.dryHireSuppliers;
    openModal('<h2>New Cross Hire Order</h2><p class="muted">Record equipment hired in from another company for a Regency job. Confirming adds it to the separate Cross Hire Inventory, never to Regency-owned stock.</p><label>Cross Hire Supplier<select id="dh_order_supplier"><option value="">Select supplier</option>'+suppliers.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('')+'</select></label><label>Supplier order reference<input id="dh_order_ref" placeholder="Supplier reference"></label><label>Link to Regency job / event<select id="dh_order_job">'+dryHireJobOptions('')+'</select></label><div class="grid-2"><label>Hire starts<input id="dh_order_start" type="date" required></label><label>Hire ends<input id="dh_order_end" type="date" required></label></div><hr><div class="section-head"><h3>Equipment lines</h3><button type="button" class="secondary" onclick="dryHireAddLine()">＋ Add line</button></div><div id="dh_order_lines"></div><div class="actions"><button onclick="dryHireCreateOrder()">Save draft order</button><button class="secondary" onclick="closeModal()">Cancel</button></div>');
    dryHireAddLine();
  }
  function dryHireAddLine(){
    const host=document.getElementById('dh_order_lines');if(!host)return;
    const lineId=id('line-form');
    const row=document.createElement('div');row.className='card dh-order-line';row.dataset.lineId=lineId;
    row.innerHTML='<div class="section-head"><b>Equipment item</b><button type="button" class="secondary" onclick="this.closest(\'.dh-order-line\').remove()">Remove</button></div><label>Description<input class="dh-line-name" placeholder="e.g. d&b Y7P speaker"></label><div class="grid-2"><label>Category<input class="dh-line-category" placeholder="Audio"></label><label>Quantity<input class="dh-line-qty" type="number" min="1" step="1" value="1"></label></div><div class="grid-2"><label>Supplier item reference<input class="dh-line-ref"></label><span></span></div><label>Notes<textarea class="dh-line-notes"></textarea></label>';
    host.appendChild(row);
  }
  function dryHireCreateOrder(){
    const supplierId=document.getElementById('dh_order_supplier').value;
    const start=document.getElementById('dh_order_start').value,end=document.getElementById('dh_order_end').value;
    const rows=[...document.querySelectorAll('.dh-order-line')];
    const lines=rows.map(row=>({id:id('supplier-line'),name:row.querySelector('.dh-line-name').value.trim(),category:row.querySelector('.dh-line-category').value.trim(),quantity:Math.floor(Number(row.querySelector('.dh-line-qty').value)),supplierItemReference:row.querySelector('.dh-line-ref').value.trim(),notes:row.querySelector('.dh-line-notes').value.trim(),returnedQuantity:0}));
    if(!supplierId||!lines.length||lines.some(l=>!l.name||!Number.isFinite(l.quantity)||l.quantity<1)){alert('Choose a supplier and complete a description and valid quantity for every equipment line.');return;}
    if(!start||!end){alert('Enter both the hire start and end dates.');return;}
    if(end<start){alert('The hire end date cannot be before the start date.');return;}
    const supplier=data.dryHireSuppliers.find(s=>s.id===supplierId);
    const jobRef=document.getElementById('dh_order_job')?.value||'';
    const order={id:id('supplier-order'),supplierId,supplierName:supplier?.name||'',reference:document.getElementById('dh_order_ref').value.trim(),jobRef,jobName:dryHireJobName(jobRef),start,end,status:'Draft',lines,createdAt:new Date().toISOString(),createdBy:typeof currentUserName==='function'?currentUserName():''};
    data.dryHireSupplierOrders.push(order);save();closeModal();renderDryHire();
  }
  function dryHireConfirmOrder(orderId){
    const order=data.dryHireSupplierOrders.find(o=>o.id===orderId);if(!order||order.status!=='Draft')return;
    if(!confirm('Confirm this Cross Hire order and add its quantities to the separate Cross Hire Inventory?'))return;
    order.status='Confirmed';order.confirmedAt=new Date().toISOString();
    order.lines.forEach(line=>{
      if(data.dryHireExternalItems.some(x=>x.supplierOrderLineId===line.id))return;
      data.dryHireExternalItems.push({id:id('external-item'),supplierId:order.supplierId,supplierName:order.supplierName,supplierOrderId:order.id,supplierOrderLineId:line.id,name:line.name,category:line.category,quantity:line.quantity,returnedQuantity:0,supplierItemReference:line.supplierItemReference,notes:line.notes,start:order.start,end:order.end,status:'On hire',createdAt:new Date().toISOString()});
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

  function dryHireDateOverlap(aStart,aEnd,bStart,bEnd){
    return !!(aStart&&aEnd&&bStart&&bEnd&&aStart<=bEnd&&aEnd>=bStart);
  }
  function dryHireBookingIsActive(booking){
    return !['Cancelled','Canceled','Complete','Closed'].includes(String(booking?.status||'Booked'));
  }
  function dryHireReserved(sourceType,itemId,start,end,excludeBookingId){
    return (data.dryHireBookings||[]).filter(b=>String(b.id)!==String(excludeBookingId||'')&&dryHireBookingIsActive(b)&&dryHireDateOverlap(start,end,b.start,b.end))
      .reduce((sum,b)=>sum+(b.lines||[]).filter(l=>l.sourceType===sourceType&&String(l.itemId)===String(itemId)).reduce((n,l)=>n+(Number(l.quantity)||0),0),0);
  }
  function dryHireAvailable(sourceType,itemId,start,end,excludeBookingId){
    if(!start||!end||end<start)return 0;
    if(sourceType==='owned'){
      const item=(data.items||[]).find(x=>String(x.id)===String(itemId));
      if(!item)return 0;
      const base=typeof dryHireBaseStockAvailable==='function'?dryHireBaseStockAvailable(item,start,'',end):(typeof stockAvailable==='function'?stockAvailable(item,start,'',end):Math.max(0,(Number(item.totalQty)||1)-(item.allocations||[]).reduce((n,a)=>n+(Number(a.qty)||0),0)));
      return Math.max(0,base-dryHireReserved('owned',itemId,start,end,excludeBookingId));
    }
    if(sourceType==='external'){
      const item=(data.dryHireExternalItems||[]).find(x=>String(x.id)===String(itemId));
      if(!item||start<String(item.start||'')||end>String(item.end||'')||Number(item.returnedQuantity||0)>=Number(item.quantity||0))return 0;
      const base=Math.max(0,Number(item.quantity||0)-Number(item.returnedQuantity||0));
      return Math.max(0,base-dryHireReserved('external',itemId,start,end,excludeBookingId));
    }
    return 0;
  }
  function dryHireAvailableItems(sourceType,start,end,excludeBookingId){
    if(sourceType==='owned')return (data.items||[]).filter(x=>dryHireAvailable('owned',x.id,start,end,excludeBookingId)>0).map(x=>({id:x.id,name:x.name,category:x.category||'Uncategorised',available:dryHireAvailable('owned',x.id,start,end,excludeBookingId)}));
    if(sourceType==='external')return (data.dryHireExternalItems||[]).filter(x=>dryHireAvailable('external',x.id,start,end,excludeBookingId)>0).map(x=>({id:x.id,name:x.name,category:x.category||'Uncategorised',supplierName:x.supplierName||'',available:dryHireAvailable('external',x.id,start,end,excludeBookingId)}));
    return [];
  }
  function dryHireBookingForm(bookingId){
    initDryHire();
    const existing=data.dryHireBookings.find(b=>String(b.id)===String(bookingId))||null;
    if(bookingId&&!existing)return alert('Customer booking not found.');
    const b=existing||{id:id('dry-booking'),status:'Booked',lines:[]};
    openModal('<h2>'+(existing?'Edit customer booking':'New customer booking')+'</h2>'+
      '<label>Customer / organisation<input id="dh_booking_customer" value="'+esc(b.customer||'')+'" placeholder="Customer name" required></label>'+
      '<div class="grid-2"><label>Email<input id="dh_booking_email" type="email" value="'+esc(b.email||'')+'"></label><label>Phone<input id="dh_booking_phone" value="'+esc(b.phone||'')+'"></label></div>'+
      '<label>Booking reference<input id="dh_booking_ref" value="'+esc(b.reference||'')+'" placeholder="Optional customer reference"></label>'+
      '<div class="grid-2"><label>Hire starts<input id="dh_booking_start" type="date" value="'+esc(b.start||'')+'" onchange="dryHireRefreshBookingLines()"></label><label>Hire ends<input id="dh_booking_end" type="date" value="'+esc(b.end||'')+'" onchange="dryHireRefreshBookingLines()"></label></div>'+
      '<input type="hidden" id="dh_booking_pool" value="owned"><p class="small muted">Customer collection and return only. Regency-owned equipment is reserved for the hire period. No Regency delivery or setup.</p>'+
      '<div class="section-head"><h3>Equipment required</h3><button type="button" class="secondary" onclick="dryHireAddBookingLine()">＋ Add line</button></div>'+
      '<div id="dh_booking_lines"></div>'+
      '<label>Booking notes<textarea id="dh_booking_notes">'+esc(b.notes||'')+'</textarea></label>'+
      '<div class="actions"><button onclick="dryHireSaveBooking(\''+esc(b.id)+'\')">Save booking</button>'+(existing?'<button class="danger" onclick="dryHireCancelBooking(\''+esc(b.id)+'\')">Cancel booking</button>':'')+'<button class="secondary" onclick="closeModal()">Close</button></div>');
    document.getElementById('dh_booking_pool').value=b.sourcePool||'both';
    window._dryHireBookingEditingId=b.id;
    dryHireRenderBookingLines(existing?b.lines:[]);
  }
  function dryHireRenderBookingLines(lines){
    const host=document.getElementById('dh_booking_lines');if(!host)return;
    host.innerHTML='';
    (lines&&lines.length?lines:[{sourceType:document.getElementById('dh_booking_pool')?.value==='external'?'external':'owned',itemId:'',quantity:1}]).forEach(line=>dryHireAddBookingLine(line));
  }
  function dryHireAddBookingLine(line){
    const host=document.getElementById('dh_booking_lines');if(!host)return;
    line=line||{sourceType:document.getElementById('dh_booking_pool')?.value==='external'?'external':'owned',itemId:'',quantity:1};
    const row=document.createElement('div');row.className='card dh-booking-line';row.style.margin='8px 0';row.dataset.lineId=id('booking-line');
    row.innerHTML='<div class="section-head"><b>Equipment line</b><button type="button" class="secondary" onclick="this.closest(\'.dh-booking-line\').remove()">Remove</button></div>'+
      '<input type="hidden" class="dh-booking-source" value="owned">'+
      '<label>Equipment<select class="dh-booking-item"></select></label>'+
      '<div class="grid-2"><label>Quantity<input class="dh-booking-qty" type="number" min="1" step="1" value="'+Math.max(1,Number(line.quantity)||1)+'"></label><div class="small muted dh-booking-availability" style="padding-top:24px"></div></div>';
    host.appendChild(row);
    const source=row.querySelector('.dh-booking-source');source.value='owned';
    row.dataset.selectedItemId=line.itemId||'';
    dryHireRefreshBookingLine(row);
  }
  function dryHireRefreshBookingLine(row){
    if(!row)return;
    const start=document.getElementById('dh_booking_start')?.value||'',end=document.getElementById('dh_booking_end')?.value||'';
    const sourceSelect=row.querySelector('.dh-booking-source');if(sourceSelect)sourceSelect.value='owned';
    const source='owned';
    const select=row.querySelector('.dh-booking-item');if(!select)return;
    const previous=row.dataset.selectedItemId||select.value||'';
    const items=dryHireAvailableItems(source,start,end,window._dryHireBookingEditingId);
    if(!start||!end){select.innerHTML='<option value="">Choose hire dates first</option>';select.disabled=true;}
    else if(!items.length){select.innerHTML='<option value="">No Regency equipment available for these dates</option>';select.disabled=true;}
    else{select.disabled=false;select.innerHTML='<option value="">Select Regency equipment</option>'+items.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+' · '+esc(x.category)+' · '+x.available+' available</option>').join('');}
    if(items.some(x=>String(x.id)===String(previous)))select.value=previous;
    row.dataset.selectedItemId=select.value||'';
    select.onchange=()=>{row.dataset.selectedItemId=select.value;dryHireUpdateBookingAvailability(row)};
    dryHireUpdateBookingAvailability(row);
  }
  function dryHireUpdateBookingAvailability(row){
    if(!row)return;
    const source=row.querySelector('.dh-booking-source')?.value||'owned',itemId=row.querySelector('.dh-booking-item')?.value||'';
    const start=document.getElementById('dh_booking_start')?.value||'',end=document.getElementById('dh_booking_end')?.value||'';
    const available=itemId?dryHireAvailable(source,itemId,start,end,window._dryHireBookingEditingId):0;
    const label=row.querySelector('.dh-booking-availability');if(label)label.textContent=!start||!end?'Choose hire start and end dates to load Regency-owned equipment.':!itemId?'Select available Regency equipment.':(available+' available for these dates');
    const qty=row.querySelector('.dh-booking-qty');if(qty){qty.max=String(available);if(Number(qty.value)>available)qty.value=String(available||1);}
  }
  function dryHireRefreshBookingLines(){
    document.querySelectorAll('#dh_booking_lines .dh-booking-line').forEach(row=>dryHireRefreshBookingLine(row));
  }
  function dryHireSaveBooking(bookingId){
    const customer=document.getElementById('dh_booking_customer')?.value.trim()||'';
    const start=document.getElementById('dh_booking_start')?.value||'',end=document.getElementById('dh_booking_end')?.value||'';
    if(!customer)return alert('Enter the customer or organisation name.');
    if(!start||!end)return alert('Enter both hire dates.');
    if(end<start)return alert('Hire end date cannot be before the start date.');
    const rows=[...document.querySelectorAll('#dh_booking_lines .dh-booking-line')];
    if(!rows.length)return alert('Add at least one equipment line.');
    const lines=rows.map(row=>({sourceType:'owned',itemId:row.querySelector('.dh-booking-item').value,quantity:Math.floor(Number(row.querySelector('.dh-booking-qty').value)||0)}));
    if(lines.some(l=>!l.itemId||l.quantity<1))return alert('Select equipment and a valid quantity for every line.');
    const merged=new Map();
    lines.forEach(l=>{const key=l.sourceType+'|'+l.itemId;merged.set(key,(merged.get(key)||0)+l.quantity)});
    const cleanLines=[...merged.entries()].map(([key,quantity])=>{const [sourceType,itemId]=key.split('|');return {sourceType,itemId,quantity}});
    for(const line of cleanLines){
      const available=dryHireAvailable(line.sourceType,line.itemId,start,end,bookingId);
      if(line.quantity>available){
        const item=line.sourceType==='owned'?(data.items||[]).find(x=>String(x.id)===String(line.itemId)):(data.dryHireExternalItems||[]).find(x=>String(x.id)===String(line.itemId));
        return alert((item?.name||'Selected equipment')+' has only '+available+' available for '+start+' to '+end+'. The booking has not been saved.');
      }
    }
    let booking=data.dryHireBookings.find(b=>String(b.id)===String(bookingId));
    if(!booking){booking={id:bookingId||id('dry-booking'),createdAt:new Date().toISOString()};data.dryHireBookings.push(booking);}
    booking.customer=customer;booking.email=document.getElementById('dh_booking_email')?.value.trim()||'';
    booking.phone=document.getElementById('dh_booking_phone')?.value.trim()||'';
    booking.reference=document.getElementById('dh_booking_ref')?.value.trim()||'';
    booking.start=start;booking.end=end;booking.sourcePool='owned';
    booking.notes=document.getElementById('dh_booking_notes')?.value.trim()||'';
    booking.lines=cleanLines.map(line=>{
      const item=line.sourceType==='owned'?(data.items||[]).find(x=>String(x.id)===String(line.itemId)):(data.dryHireExternalItems||[]).find(x=>String(x.id)===String(line.itemId));
      return {...line,nameSnapshot:item?.name||'Equipment',categorySnapshot:item?.category||'',supplierName:item?.supplierName||'',supplierOrderId:item?.supplierOrderId||''};
    });
    booking.status='Booked';booking.updatedAt=new Date().toISOString();booking.updatedBy=typeof currentUserName==='function'?currentUserName():'';
    save();closeModal();renderDryHire();
  }
  function dryHireCancelBooking(bookingId){
    const booking=data.dryHireBookings.find(b=>String(b.id)===String(bookingId));if(!booking)return;
    if(!confirm('Cancel this customer booking? Its reserved quantities will be released.'))return;
    booking.status='Cancelled';booking.cancelledAt=new Date().toISOString();booking.updatedAt=booking.cancelledAt;
    save();closeModal();renderDryHire();
  }

  function renderDryHire(){
    initDryHire();
    const el=document.getElementById('dryHire');if(!el)return;
    const suppliers=data.dryHireSuppliers,orders=data.dryHireSupplierOrders,items=data.dryHireExternalItems;
    const out=items.reduce((n,x)=>n+Math.max(0,Number(x.quantity)-Number(x.returnedQuantity||0)),0);
    el.innerHTML='<div class="card"><div class="section-head"><div><h2 style="margin:0">Dry Hire</h2><div class="muted">Customer collection bookings and Cross Hire from other rental companies. Cross-hired equipment stays separate from Regency-owned stock.</div></div><div class="actions"><button onclick="dryHireBookingForm()">＋ Customer booking</button><button class="secondary" onclick="dryHireOrderForm()">＋ Cross Hire order</button></div></div><div class="detail-stat-grid"><div class="detail-stat"><b>'+orders.length+'</b><span>Cross Hire orders</span></div><div class="detail-stat"><b>'+items.length+'</b><span>Cross Hire lines</span></div><div class="detail-stat"><b>'+out+'</b><span>Items still on hire</span></div></div><div class="actions"><button class="secondary" onclick="dryHireSupplierForm()">＋ Add supplier</button></div></div>'+
    '<div class="card"><div class="section-head"><h3>Customer Dry Hire bookings</h3><button class="secondary" onclick="dryHireBookingForm()">＋ New booking</button></div>'+(data.dryHireBookings.length?data.dryHireBookings.slice().reverse().map(b=>'<div class="multi-row" style="align-items:flex-start"><div style="flex:1;min-width:0"><b>'+esc(b.customer||'Customer')+'</b><div class="muted">'+date(b.start)+' to '+date(b.end)+' · '+esc(b.reference||'No reference')+'</div><div class="small">'+(b.lines||[]).map(l=>esc(l.nameSnapshot||'Equipment')+' × '+l.quantity).join('<br>')+'</div><div class="small muted">Customer collects and returns · No Regency delivery or setup</div><span class="badge">'+esc(b.status||'Booked')+'</span></div>'+(dryHireBookingIsActive(b)?'<button class="secondary" onclick="dryHireBookingForm(\''+esc(b.id)+'\')">Edit</button>':'')+'</div>').join(''):'<div class="empty">No customer bookings yet. Create a customer collection booking for Regency-owned equipment.</div>')+'</div>' +
    '<div class="card"><h3>Cross Hire Inventory</h3>'+ (items.length?items.map(x=>{const remaining=Math.max(0,Number(x.quantity)-Number(x.returnedQuantity||0));return '<div class="multi-row" style="align-items:flex-start"><div style="flex:1"><b>'+esc(x.name)+'</b><div class="muted">'+esc(x.supplierName)+' · '+esc(x.category||'Uncategorised')+'</div><div class="small muted">Order: '+esc((orders.find(o=>o.id===x.supplierOrderId)||{}).reference||x.supplierOrderId)+' · '+date(x.start)+' to '+date(x.end)+'</div><div class="small">Quantity: '+x.quantity+' · Returned: '+(x.returnedQuantity||0)+' · Outstanding: <b>'+remaining+'</b></div><span class="badge">'+esc(x.status)+'</span></div>'+(remaining?'<button class="secondary" onclick="dryHireReturn(\''+esc(x.id)+'\')">Return</button>':'')+'</div>';}).join(''):'<div class="empty">No cross-hired equipment yet. Confirm a Cross Hire order to populate this inventory.</div>')+'</div>'+
    '<div class="card"><h3>Cross Hire for Regency jobs</h3>'+(orders.length?orders.slice().reverse().map(o=>'<div class="multi-row" style="align-items:flex-start"><div style="flex:1"><b>'+esc(o.supplierName)+'</b><div class="muted">'+esc(o.reference||'No supplier reference')+' · '+date(o.start)+' to '+date(o.end)+'</div>'+(o.jobRef?'<div class="small">Job: <b>'+esc(o.jobName||dryHireJobName(o.jobRef))+'</b></div>':'<div class="small muted">Not linked to a job</div>')+'<div class="small">'+o.lines.map(l=>esc(l.name)+' × '+l.quantity).join('<br>')+'</div><span class="badge">'+esc(o.status)+'</span></div>'+(o.status==='Draft'?'<button onclick="dryHireConfirmOrder(\''+esc(o.id)+'\')">Confirm order</button>':'')+'</div>').join(''):'<div class="empty">No Cross Hire orders created yet.</div>')+'</div>' +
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
  window.dryHireBookingForm=dryHireBookingForm;
  window.dryHireAddBookingLine=dryHireAddBookingLine;
  window.dryHireRefreshBookingLines=dryHireRefreshBookingLines;
  window.dryHireRefreshBookingLine=dryHireRefreshBookingLine;
  window.dryHireSaveBooking=dryHireSaveBooking;
  window.dryHireCancelBooking=dryHireCancelBooking;
  function installDryHireIntegration(){
    initDryHire();
    // Make customer Dry Hire reservations visible to every existing stock availability check,
    // so ordinary job allocations cannot take equipment already promised to a customer.
    if(typeof window.stockAvailable==='function'&&!window.stockAvailable.__dryHireWrapped){
      const originalStockAvailable=window.stockAvailable;
      dryHireBaseStockAvailable=originalStockAvailable;
      const wrappedStockAvailable=function(item,start='',excludeJobId='',endDate=''){
        const base=originalStockAvailable.apply(this,arguments);
        if(!item||!item.id||!start)return base;
        return Math.max(0,base-dryHireReserved('owned',item.id,start,endDate||start));
      };
      wrappedStockAvailable.__dryHireWrapped=true;
      window.stockAvailable=wrappedStockAvailable;
    }
    const main=document.querySelector('main');
    if(main&&!document.getElementById('dryHire')){const section=document.createElement('section');section.id='dryHire';section.className='hidden';main.appendChild(section);}
    const notificationBadge=document.getElementById('navNotificationBadge');
    const nav=document.querySelector('.pwa-nav');
    if(nav){
      const notificationButton=nav.querySelector('[data-nav-page="notifications"]');
      if(notificationButton){
        notificationButton.dataset.navPage='dryHire';
        notificationButton.setAttribute('aria-label','Dry Hire');
        notificationButton.innerHTML='<span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 8 9 5 9-5"/><path d="M3 8v9l9 5 9-5V8"/><path d="M12 13v9"/></svg></span><span class="nav-label">Dry Hire</span>';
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