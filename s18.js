
/* V71.28 Crew Calendar */
(function(){
 const E=s=>typeof esc==='function'?esc(String(s??'')):String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const pad=n=>String(n).padStart(2,'0'), key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
 const me=()=>typeof currentUser==='function'?currentUser():null, manager=()=>typeof isDirector==='function'&&isDirector();
 const rows=()=>{data.staffCalendar=Array.isArray(data.staffCalendar)?data.staffCalendar:[];return data.staffCalendar};
 const save=()=>{if(typeof persist==='function')persist();else if(typeof saveData==='function')saveData()};
 let month=new Date();month.setDate(1);
 /* removed: superseded renderStaffCalendar (see V71.53 unified roster) */
 window.staffCalendarMove=n=>{month=new Date(month.getFullYear(),month.getMonth()+n,1);renderStaffCalendar()};
 window.staffCalendarSelect=k=>{window._scDate=k;staffCalendarForm('Holiday')};
 window.staffCalendarForm=function(kind){const u=me();if(!u)return;const target=manager()?(data.users||[]).find(x=>String(x.id)===String(window._scUser||u.id))||u:u;const date=window._scDate||key(new Date());if(kind==='Shift'&&(target.staffType||'Full-time')!=='Casual'&&!manager())return alert('Agreed shifts are for casual staff.');openModal(`<h2>${kind==='Shift'?'Add agreed shift':kind==='Holiday'?'Add holiday':'Mark unavailable'}</h2><p class="muted">${E(target.name)}</p><label>From<input lang="en-GB" id="sc_start" type="date" value="${date}"></label><label>To<input lang="en-GB" id="sc_end" type="date" value="${date}"></label><label>Note (optional)<input id="sc_note" maxlength="160"></label><div class="actions"><button class="secondary" onclick="closeModal()">Cancel</button><button onclick="staffCalendarSave('${kind}','${E(target.id)}')">Save</button></div>`)}
 window.staffCalendarSave=function(kind,id){const a=document.getElementById('sc_start').value,b=document.getElementById('sc_end').value,n=document.getElementById('sc_note').value.trim();if(!a||!b||b<a)return alert('Choose a valid date range.');if(kind==='Shift'&&a!==b)return alert('Add agreed shifts one day at a time.');rows().push({id:'sc_'+Date.now(),userId:id,kind,startDate:a,endDate:b,note:n,createdAt:new Date().toISOString()});save();closeModal();renderStaffCalendar()};
 window.staffCalendarDelete=function(id){const u=me(),x=rows().find(r=>r.id===id);if(!x)return;if(String(x.userId)!==String(u?.id)&&!manager())return alert('You can only remove your own entries.');if(!confirm('Remove this calendar entry?'))return;data.staffCalendar=rows().filter(r=>r.id!==id);save();renderStaffCalendar()};
 window.openStaffTypeSettings=function(){if(!manager())return alert('Director access required.');openRegularCrewRecords()};
 const oldShow=window.showPage;if(oldShow&&!oldShow.__sc){window.showPage=function(p){oldShow.apply(this,arguments);const sc=document.getElementById('staffCalendar');if(sc)sc.classList.toggle('hidden',p!=='staffCalendar');if(p==='staffCalendar')renderStaffCalendar()};window.showPage.__sc=true}
 /* Employment category is now managed by Directors in Crew Management. */
})();
