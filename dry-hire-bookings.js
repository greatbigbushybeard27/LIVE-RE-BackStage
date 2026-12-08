/* Customer quotations and bookings for Backstage Dry Hire.
   Owned stock remains in data.items. Supplier stock remains in dryHireExternalItems.
   Only confirmed customer bookings reserve quantities. */
(function(){
'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const id=p=>p+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7);
const money=n=>'£'+(Number(n)||0).toFixed(2);
const days=(a,b)=>a&&b?Math.max(1,Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000)+1):0;
const overlap=(a,b,c,d)=>!!(a&&b&&c&&d&&a<=d&&c<=b);
function init(){data.dryHireBookings=Array.isArray(data.dryHireBookings)?data.dryHireBookings:[];data.dryHireExternalItems=Array.isArray(data.dryHireExternalItems)?data.dryHireExternalItems:[];data.items=Array.isArray(data.items)?data.items:[];}
function jobDates(jobId){
 let x=(data.events||[]).find(e=>String(e.id)===String(jobId)||String(e.avJobId)===String(jobId));
 if(x)return {start:x.startDate||x.date||'',end:x.endDate||x.date||''};
 x=(data.jobs||[]).find(e=>String(e.id)===String(jobId));
 if(x)return {start:x.startDate||x.date||'',end:x.endDate||x.date||''};
 x=(data.portalooJobs||[]).find(e=>String(e.id)===String(jobId));
 return x?{start:x.startDate||x.date||'',end:x.endDate||x.date||''}:null;
}
function available(type,itemId,start,end,excludeId){
 if(!start||!end||end<start)return 0;
 const external=type==='external';
 const item=(external?data.dryHireExternalItems:data.items).find(x=>String(x.id)===String(itemId));
 if(!item)return 0;
 let base=external?Math.max(0,(Number(item.quantity)||0)-(Number(item.returnedQuantity)||0)):1;
 if(external&&(!item.start||!item.end||start<item.start||end>item.end))return 0;
 if(!external&&(item.status==='Out'||item.jobId)){
  const jd=item.jobId?jobDates(item.jobId):null;
  if(!jd||!overlap(start,end,jd.start,jd.end))base=0;
 }
 const reserved=data.dryHireBookings.filter(b=>b.status==='Confirmed'&&b.id!==excludeId&&overlap(start,end,b.start,b.end))
 .reduce((n,b)=>n+(b.lines||[]).filter(l=>l.sourceType===type&&String(l.sourceId)===String(itemId)).reduce((q,l)=>q+(Number(l.quantity)||0),0),0);
 return Math.max(0,base-reserved);
}
function totals(b){
 const d=days(b.start,b.end);
 return (b.lines||[]).reduce((t,l)=>{t.customer+=(Number(l.quantity)||0)*(Number(l.customerRatePerDay)||0)*d;t.cost+=(Number(l.quantity)||0)*(Number(l.supplierCostPerDay)||0)*d;return t;},{customer:0,cost:0});
}
function itemFor(l){return l.sourceType==='external'?data.dryHireExternalItems.find(x=>x.id===l.sourceId):data.items.find(x=>x.id===l.sourceId);}
function refreshItems(){
 const type=document.getElementById('dhb_source')?.value||'owned',start=document.getElementById('dhb_start')?.value||'',end=document.getElementById('dhb_end')?.value||'',sel=document.getElementById('dhb_item');
 if(!sel)return;
 const arr=type==='external'?data.dryHireExternalItems:data.items;
 sel.innerHTML='<option value="">Choose equipment</option>'+arr.map(x=>'<option value="'+esc(x.id)+'" '+(available(type,x.id,start,end,window.dhBookingEditingId||null)<1?'disabled':'')+'>'+esc(x.name)+' · '+available(type,x.id,start,end,window.dhBookingEditingId||null)+' available</option>').join('');
}
function renderLines(){
 const host=document.getElementById('dhb_lines');if(!host)return;
 const start=document.getElementById('dhb_start').value,end=document.getElementById('dhb_end').value;
 host.innerHTML=(window.dhBookingDraftLines||[]).map((l,i)=>'<div class="multi-row"><div style="flex:1"><b>'+esc(l.name)+'</b><div class="small muted">'+(l.sourceType==='external'?'Supplier hire':'Owned')+' · Qty '+l.quantity+' · '+money(l.customerRatePerDay)+'/unit/day</div><div class="small">Line total: '+money(l.quantity*l.customerRatePerDay*days(start,end))+'</div></div><button class="secondary" onclick="dryHireRemoveDraftLine('+i+')">Remove</button></div>').join('')||'<div class="empty">No equipment added yet.</div>';
 const t=totals({start,end,lines:window.dhBookingDraftLines||[]}),el=document.getElementById('dhb_total');
 if(el)el.innerHTML='Customer total: <b>'+money(t.customer)+'</b> · Supplier cost: '+money(t.cost)+' · Gross margin: '+money(t.customer-t.cost);
 refreshItems();
}
function openForm(bookingId){
 init();const b=bookingId?data.dryHireBookings.find(x=>x.id===bookingId):null;
 window.dhBookingEditingId=b?.id||null;window.dhBookingDraftLines=b?(b.lines||[]).map(x=>({...x})):[];
 const today=new Date().toISOString().slice(0,10),start=b?.start||today,end=b?.end||start;
 openModal('<h2>'+(b?'Edit quotation / booking':'New customer quotation')+'</h2><p class="muted">Use owned equipment, supplier-hired equipment, or a mixture. Only confirmed bookings reserve stock.</p>'+
 '<div class="grid-2"><label>Hire starts<input id="dhb_start" type="date" value="'+esc(start)+'" onchange="dryHireBookingDatesChanged()"></label><label>Hire ends<input id="dhb_end" type="date" value="'+esc(end)+'" onchange="dryHireBookingDatesChanged()"></label></div>'+
 '<label>Customer name<input id="dhb_customer" value="'+esc(b?.customerName||'')+'"></label><label>Company<input id="dhb_company" value="'+esc(b?.customerCompany||'')+'"></label>'+
 '<div class="grid-2"><label>Email<input id="dhb_email" type="email" value="'+esc(b?.customerEmail||'')+'"></label><label>Phone<input id="dhb_phone" value="'+esc(b?.customerPhone||'')+'"></label></div>'+
 '<label>Customer / PO reference<input id="dhb_ref" value="'+esc(b?.customerReference||'')+'"></label><hr><h3>Add equipment</h3>'+
 '<label>Source<select id="dhb_source" onchange="dryHireBookingSourceChanged()"><option value="owned">Regency-owned</option><option value="external">Supplier-hired</option></select></label>'+
 '<label>Equipment<select id="dhb_item"><option value="">Choose equipment</option></select></label>'+
 '<div class="grid-2"><label>Quantity<input id="dhb_qty" type="number" min="1" step="1" value="1"></label><label>Customer rate / unit / day (£)<input id="dhb_rate" type="number" min="0" step="0.01" value="0"></label></div>'+
 '<div id="dhb_cost_hint" class="small muted">Owned equipment has no supplier hire cost.</div><button type="button" class="secondary" onclick="dryHireAddDraftLine()">＋ Add equipment line</button>'+
 '<div id="dhb_lines" style="margin-top:12px"></div><div id="dhb_total" class="card" style="margin-top:12px"></div>'+
 '<label>Notes<textarea id="dhb_notes" rows="3">'+esc(b?.notes||'')+'</textarea></label><div class="actions"><button onclick="dryHireSaveBooking()">Save quote</button><button class="secondary" onclick="closeModal()">Cancel</button></div>');
 if(b?.lines?.[0])document.getElementById('dhb_source').value=b.lines[0].sourceType||'owned';
 document.getElementById('dhb_source').addEventListener('change',()=>{const h=document.getElementById('dhb_cost_hint');if(h)h.textContent=document.getElementById('dhb_source').value==='external'?'Supplier cost is taken from the supplier hire order.':'Owned equipment has no supplier hire cost.';});
 renderLines();
}
function addLine(){
 const type=document.getElementById('dhb_source').value,sourceId=document.getElementById('dhb_item').value;
 const start=document.getElementById('dhb_start').value,end=document.getElementById('dhb_end').value;
 const qty=Math.floor(Number(document.getElementById('dhb_qty').value)||0),rate=Math.max(0,Number(document.getElementById('dhb_rate').value)||0);
 if(!sourceId)return alert('Choose an equipment item.');
 if(!start||!end||end<start)return alert('Enter valid hire dates first.');
 const avail=available(type,sourceId,start,end,window.dhBookingEditingId||null);
 if(qty<1||qty>avail)return alert('Only '+avail+' of this item are available for those dates.');
 const item=(type==='external'?data.dryHireExternalItems:data.items).find(x=>String(x.id)===String(sourceId));
 if(!item)return alert('Equipment item not found.');
 const old=window.dhBookingDraftLines.find(x=>x.sourceType===type&&x.sourceId===String(sourceId));
 if(old){if(Number(old.quantity)+qty>avail)return alert('Only '+avail+' are available.');old.quantity+=qty;old.customerRatePerDay=rate;}
 else window.dhBookingDraftLines.push({id:id('booking-line'),sourceType:type,sourceId:String(sourceId),name:item.name,category:item.category||'',quantity:qty,customerRatePerDay:rate,supplierCostPerDay:type==='external'?(Number(item.ratePerUnitDay)||0):0,supplierId:type==='external'?item.supplierId||null:null,supplierName:type==='external'?item.supplierName||'':'',supplierOrderId:type==='external'?item.supplierOrderId||null:null});
 renderLines();
}
function removeLine(i){window.dhBookingDraftLines.splice(i,1);renderLines();}
function saveBooking(){
 init();const start=document.getElementById('dhb_start').value,end=document.getElementById('dhb_end').value;
 if(!start||!end||end<start)return alert('Enter a valid hire date range.');
 if(!window.dhBookingDraftLines.length)return alert('Add at least one equipment line.');
 const customerName=document.getElementById('dhb_customer').value.trim(),customerCompany=document.getElementById('dhb_company').value.trim();
 if(!customerName&&!customerCompany)return alert('Enter a customer name or company.');
 const old=window.dhBookingEditingId?data.dryHireBookings.find(x=>x.id===window.dhBookingEditingId):null;
 const b={...(old||{}),id:old?.id||id('dry-booking'),start,end,customerName,customerCompany,customerEmail:document.getElementById('dhb_email').value.trim(),customerPhone:document.getElementById('dhb_phone').value.trim(),customerReference:document.getElementById('dhb_ref').value.trim(),notes:document.getElementById('dhb_notes').value.trim(),lines:window.dhBookingDraftLines.map(x=>({...x})),status:old?.status||'Draft',createdAt:old?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
 if(old?.status==='Confirmed'){const bad=b.lines.find(l=>Number(l.quantity)>available(l.sourceType,l.sourceId,start,end,b.id));if(bad)return alert(bad.name+' is no longer available for those dates.');}
 data.dryHireBookings=data.dryHireBookings.filter(x=>x.id!==b.id);data.dryHireBookings.push(b);save();closeModal();renderDryHire();
}
function setStatus(bookingId,status){
 init();const b=data.dryHireBookings.find(x=>x.id===bookingId);if(!b)return;
 if(status==='Confirmed'){
  const bad=(b.lines||[]).find(l=>Number(l.quantity)>available(l.sourceType,l.sourceId,b.start,b.end,b.id));
  if(bad)return alert(bad.name+' is not available in the required quantity for '+b.start+' to '+b.end+'.');
  if(!confirm('Confirm this booking? Equipment will be reserved for these dates.'))return;
 }
 if(status==='Cancelled'&&!confirm('Cancel this booking and release its reserved quantities?'))return;
 b.status=status;b.updatedAt=new Date().toISOString();save();renderDryHire();
}
function renderPanel(){
 init();const host=document.getElementById('dryHire');if(!host)return;
 const list=data.dryHireBookings.slice().sort((a,b)=>String(b.updatedAt||b.createdAt).localeCompare(String(a.updatedAt||a.createdAt)));
 const quotes=list.filter(b=>b.status==='Draft'||b.status==='Sent').length,confirmed=list.filter(b=>b.status==='Confirmed').length;
 let html='<div class="card"><div class="section-head"><div><h3 style="margin:0">Customer quotations & bookings</h3><div class="muted">Owned and hired-in equipment, customer pricing and supplier costs.</div></div><button onclick="dryHireBookingForm()">＋ New quote</button></div>'+
 '<div class="detail-stat-grid"><div class="detail-stat"><b>'+list.length+'</b><span>Quotes / bookings</span></div><div class="detail-stat"><b>'+quotes+'</b><span>Open quotes</span></div><div class="detail-stat"><b>'+confirmed+'</b><span>Confirmed bookings</span></div></div>';
 if(!list.length)html+='<div class="empty">No customer quotations or bookings yet.</div>';
 list.forEach(b=>{const t=totals(b);html+='<div class="multi-row" style="align-items:flex-start"><div style="flex:1;min-width:0"><b>'+esc(b.customerCompany||b.customerName||'Customer')+'</b><div class="muted">'+esc(b.customerReference||'No reference')+' · '+esc(b.start)+' to '+esc(b.end)+' · '+days(b.start,b.end)+' day(s)</div><div class="small">'+(b.lines||[]).map(l=>esc(l.name)+' × '+l.quantity+' ('+(l.sourceType==='external'?'Hired in':'Owned')+')').join('<br>')+'</div><div class="small">Customer: <b>'+money(t.customer)+'</b> · Supplier: '+money(t.cost)+' · Margin: '+money(t.customer-t.cost)+'</div><span class="badge">'+esc(b.status||'Draft')+'</span></div><div class="actions" style="flex-direction:column;align-items:stretch"><button class="secondary" onclick="dryHireBookingForm(\''+esc(b.id)+'\')">Edit</button>';
 if(b.status==='Draft'||b.status==='Sent')html+='<button onclick="dryHireBookingStatus(\''+esc(b.id)+'\',\'Confirmed\')">Confirm</button>';
 if(b.status==='Draft')html+='<button class="secondary" onclick="dryHireBookingStatus(\''+esc(b.id)+'\',\'Sent\')">Mark sent</button>';
 if(b.status==='Confirmed')html+='<button class="secondary" onclick="dryHireBookingStatus(\''+esc(b.id)+'\',\'Completed\')">Complete</button>';
 if(b.status!=='Cancelled'&&b.status!=='Completed')html+='<button class="secondary" onclick="dryHireBookingStatus(\''+esc(b.id)+'\',\'Cancelled\')">Cancel</button>';
 html+='</div></div>';});
 html+='</div>';host.insertAdjacentHTML('beforeend',html);
}
function install(){
 init();
 if(typeof window.renderDryHire==='function'&&!window.renderDryHire.__bookingWrapped){
  const original=window.renderDryHire;
  const wrapped=function(){const r=original.apply(this,arguments);renderPanel();return r;};
  wrapped.__bookingWrapped=true;window.renderDryHire=wrapped;
 }
}
window.dryHireBookingForm=openForm;
window.dryHireBookingDatesChanged=()=>{refreshItems();renderLines();};
window.dryHireBookingSourceChanged=refreshItems;
window.dryHireAddDraftLine=addLine;
window.dryHireRemoveDraftLine=removeLine;
window.dryHireSaveBooking=saveBooking;
window.dryHireBookingStatus=setStatus;
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})();