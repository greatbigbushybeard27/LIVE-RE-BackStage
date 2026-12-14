
/* V71.52: authoritative crew booking and employment-type resolver. */
window.isAcceptedCrewBookingV751=function(row){
 if(!row||row.kind!=='Shift'||!row.requestId)return false;
 const uid=String(row.userId),rid=String(row.requestId);
 return (data.staffRequests||[]).some(r=>String(r.id)===rid&&(r.applications||[]).some(a=>String(a.userId)===uid&&a.status==='Accepted'));
};
window.crewEmploymentTypeV751=function(person){
 const values=[person?.staffType,person?.employmentType,person?.employmentCategory,person?.crewType]
  .filter(v=>v!==undefined&&v!==null)
  .map(v=>String(v).trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' '));
 if(values.some(v=>['casual','part time','parttime','part time crew'].includes(v)))return 'Part Time Crew';
 if(values.some(v=>['regular crew','full time','fulltime','full time crew'].includes(v)))return 'Regular Crew';
 return 'Unassigned';
};

/* V71.45 Crew availability and direct shift requests. Extends V71.44 data structures. */
(function(){
'use strict';
const escv=v=>typeof esc==='function'?esc(String(v??'')):String(v??'');
const me=()=>typeof currentUser==='function'?currentUser():null;
const director=()=>typeof isDirector==='function'&&isDirector();
const save=()=>{if(typeof persist==='function')persist();else if(typeof saveData==='function')saveData()};
const list=k=>{data[k]=Array.isArray(data[k])?data[k]:[];return data[k]};
const pad=n=>String(n).padStart(2,'0');
const day=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>new Date(s+'T12:00:00');
const addDays=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return day(d)};
const eachDate=(a,b,fn)=>{for(let d=a,i=0;d<=b&&i<370;d=addDays(d,1),i++)fn(d)};
const typeOf=u=>{const x=[u?.staffType,u?.employmentType,u?.employmentCategory,u?.crewType].filter(v=>v!==undefined&&v!==null).join(' ').toLowerCase();return x.includes('regular')||x.includes('full time')||x.includes('full-time')?'Regular Crew':'Part Time Crew'};
const entries=()=>list('staffCalendar');
const requests=()=>list('staffRequests');
const available=(u,k)=>window.BackstageCrewScheduleV159?window.BackstageCrewScheduleV159.stateFor(u,k):(()=>{const rows=entries().filter(x=>String(x.userId)===String(u.id)&&x.startDate<=k&&x.endDate>=k);if(rows.some(x=>window.isAcceptedCrewBookingV751(x)))return 'booked';if(rows.some(x=>['Holiday','Unavailable','Day Off'].includes(x.kind)))return 'unavailable';if(typeOf(u)==='Regular Crew'&&parse(k).getDay()>0&&parse(k).getDay()<6)return 'available';return rows.some(x=>x.kind==='Available'&&(x.source==='manual'||x.source==='crew-manual'))?'available':'none'})();
const overlap=(a,b,c,d)=>a<=d&&c<=b;
function jobName(id){const all=[...(data.events||[]),...(data.jobs||[]),...(data.portalooJobs||[])];const j=all.find(x=>String(x.id)===String(id));return j?.name||j?.title||'Standalone shift'}
function crewCanAccept(u,r){let ok=true;eachDate(r.startDate,r.endDate,k=>{const state=available(u,k);if(state==='unavailable'||state==='booked')ok=false;});return ok}
function accepted(r){return (r.applications||[]).filter(a=>a.status==='Accepted')}
function quota(r){return r.requestType==='open'?'Open':Math.max(0,Number(r.quota)||0)}
function refresh(){try{renderStaffCalendar()}catch(e){console.warn('Calendar refresh',e)}try{if(typeof renderCrewManagementPage==='function')renderCrewManagementPage()}catch(e){}}

// Employment-type changes preserve red unavailable days; regular weekday availability is derived, not stored.
const oldEmployment=window.setCrewEmploymentType;
window.setCrewEmploymentType=function(userId,value){if(!director())return alert('Director access required.');if(!['Regular Crew','Part Time Crew'].includes(value))return;const u=(data.users||[]).find(x=>String(x.id)===String(userId));if(!u)return;u.staffType=value;u.employmentType=value;u.employmentCategory=value;u.crewType=value;/* Keep personal working and unavailable entries when employment type changes. */save();refresh();};

/* removed: superseded staffRequestForm */;
window.newCrewRequestSourceChanged=function(){const v=document.getElementById('ncr_source')?.value;const w=document.getElementById('ncr_job_wrap');if(w)w.style.display=v==='job'?'block':'none';};
window.saveCrewRequestV745=function(){if(!director())return alert('Director access required.');const start=document.getElementById('ncr_start')?.value,end=document.getElementById('ncr_end')?.value;if(!start||!end||end<start)return alert('Choose a valid date range.');const source=document.getElementById('ncr_source').value,jobId=source==='job'?document.getElementById('ncr_job').value:'',title=document.getElementById('ncr_title').value.trim()||(jobId?jobName(jobId):'Crew shift');const mode=document.getElementById('ncr_mode').value,need=mode==='open'?null:Math.max(1,Math.min(250,Number(document.getElementById('ncr_quota').value)||1));const rec={id:'crewreq_'+Date.now(),jobId,title,startDate:start,endDate:end,startTime:document.getElementById('ncr_time').value,finishTime:document.getElementById('ncr_finish').value,requestType:mode,quota:need,required:{'General Crew':need||0},qualifications:[],notes:document.getElementById('ncr_notes').value.trim(),status:'Open',applications:[],createdBy:me()?.id,createdAt:new Date().toISOString(),workflow:'direct-accept'};requests().push(rec);save();closeModal();refresh();alert('Crew request published. It is now visible in crew profiles.');};
window.acceptCrewRequestV745=function(id){const u=me();if(!u)return;const r=requests().find(x=>String(x.id)===String(id));if(!r||r.status!=='Open')return alert('This request is no longer open.');if((r.applications||[]).some(a=>String(a.userId)===String(u.id)&&a.status==='Accepted'))return alert('You have already accepted this shift.');if(r.requestType!=='open'&&accepted(r).length>=Number(r.quota))return alert('This request is already full.');if(!crewCanAccept(u,r))return alert('You are not marked available for every day of this shift, or you already have a booking. Check your calendar first.');const application={id:'acc_'+Date.now(),userId:u.id,name:u.name,role:'General Crew',status:'Accepted',appliedAt:new Date().toISOString()};r.applications=Array.isArray(r.applications)?r.applications:[];r.applications.push(application);eachDate(r.startDate,r.endDate,k=>{entries().push({id:'shift_'+Date.now()+'_'+Math.random().toString(36).slice(2,7),userId:u.id,kind:'Shift',confirmed:true,status:'Accepted',startDate:k,endDate:k,note:r.title,requestId:r.id});});if(r.requestType!=='open'&&accepted(r).length>=Number(r.quota))r.status='Full';save();renderCrewAvailableShifts();renderStaffCalendar();alert('Shift accepted. It is now confirmed in your Crew Calendar.');};
window.closeCrewRequestV745=function(id){if(!director())return alert('Director access required.');const r=requests().find(x=>String(x.id)===String(id));if(r){r.status='Closed';save();renderCrewAvailableShifts();refresh();}};
window.withdrawCrewRequestV745=function(id){const u=me(),r=requests().find(x=>String(x.id)===String(id));if(!u||!r)return;const a=(r.applications||[]).find(x=>String(x.userId)===String(u.id)&&x.status==='Accepted');if(!a)return alert('No accepted booking found.');if(!confirm('Withdraw from this shift?'))return;a.status='Withdrawn';data.staffCalendar=entries().filter(x=>!(String(x.userId)===String(u.id)&&String(x.requestId)===String(r.id)));if(r.status==='Full'&&r.requestType!=='open')r.status='Open';save();renderCrewAvailableShifts();renderStaffCalendar();};
window.renderCrewAvailableShifts=function(){const u=me();const host=document.getElementById('crewAvailableShifts');if(!host||!u)return;const all=requests().filter(r=>r.workflow==='direct-accept'||r.requestType);const mine=all.filter(r=>r.status==='Open'||accepted(r).some(a=>String(a.userId)===String(u.id)&&a.status==='Accepted'));host.innerHTML=`<div class="profile-section"><h3>📣 Available Shifts</h3><p class="muted">Accept a shift to confirm your place. Quota requests close automatically when full.</p>${mine.length?mine.map(r=>{const count=accepted(r).length,full=r.requestType!=='open'&&count>=Number(r.quota),mineAccepted=accepted(r).some(a=>String(a.userId)===String(u.id));return `<div class="card" style="margin:9px 0"><div class="section-head"><b>${escv(r.title)}</b><span class="badge">${r.status==='Closed'?'Closed':full?'Full':r.requestType==='open'?'Open':'Open'}</span></div><div class="small muted">${r.startDate}${r.endDate!==r.startDate?' to '+r.endDate:''} · ${r.startTime||''}–${r.finishTime||''}</div><p class="small">${r.requestType==='open'?count+' crew accepted · open until Director closes':count+' / '+r.quota+' crew accepted'}${r.notes?'<br>'+escv(r.notes):''}</p>${mineAccepted?'<button class="secondary" onclick="withdrawCrewRequestV745(\''+r.id+'\')">Withdraw acceptance</button>':!full&&r.status==='Open'?'<button onclick="acceptCrewRequestV745(\''+r.id+'\')">Accept Shift</button>':'<span class="small muted">'+(full?'Request full':'Request closed')+'</span>'}</div>`}).join(''):'<p class="muted small">No shifts are currently available.</p>'}</div>`;};

// Calendar: green availability, red unavailable, amber confirmed bookings.
let calDate=new Date();calDate.setDate(1);
/* removed: superseded renderStaffCalendar (see V71.53 unified roster) */
window.crewCalMoveV745=function(n){calDate=new Date(calDate.getFullYear(),calDate.getMonth()+n,1);renderStaffCalendar()};
window.crewAvailabilitySelectV745=function(k){const u=me();if(!u)return;const target=director()?(data.users||[]).find(x=>String(x.id)===String(window._scUser||u.id))||u:u;if(String(target.id)!==String(u.id)&&!director())return;const state=available(target,k);if(state==='booked')return alert('This date already has a confirmed shift.');if(state==='available'&&typeOf(target)==='Regular Crew')return alert('Regular Crew are automatically available on weekdays. Mark a day unavailable to block it.');const current=entries().find(x=>String(x.userId)===String(target.id)&&x.startDate===k&&x.endDate===k&&['Available','Unavailable','Holiday'].includes(x.kind));if(current){current.kind=current.kind==='Available'?'Unavailable':'Available';}else entries().push({id:'avail_'+Date.now(),userId:target.id,kind:state==='available'?'Unavailable':'Available',startDate:k,endDate:k,note:''});save();renderStaffCalendar();};

// Place shift offers directly in the existing My Profile modal.
const oldProfile=window.openCrewProfile;
if(typeof oldProfile==='function'&&!oldProfile.__v745){window.openCrewProfile=function(){oldProfile.apply(this,arguments);const modal=document.getElementById('modalContent')||document.getElementById('modalBody')||document.querySelector('#modal .modal-content')||document.querySelector('.modal-content');if(!modal)return;let root=modal.querySelector('#crewAvailableShifts');if(!root){root=document.createElement('div');root.id='crewAvailableShifts';const anchor=modal.querySelector('.profile-section');if(anchor?.parentNode)anchor.parentNode.insertBefore(root,anchor.nextSibling);else modal.appendChild(root);}renderCrewAvailableShifts();};window.openCrewProfile.__v745=true;}
// Add Request Crew entry to Crew Management landing page.
const oldCrewPage=window.renderCrewManagementPage;
if(typeof oldCrewPage==='function'&&!oldCrewPage.__v745){/* removed: superseded renderCrewManagementPage */;window.renderCrewManagementPage.__v745=true;}
// Existing manager modal also gets a direct shortcut without disturbing its current tools.
const oldHub=window.openCrewManagementHub;
if(typeof oldHub==='function'&&!oldHub.__v745){/* removed: superseded openCrewManagementHub */;window.openCrewManagementHub.__v745=true;}
// Crew requests are managed from Crew Management, not the Crew Calendar.
const priorCalendar=window.renderStaffCalendar;
if(typeof priorCalendar==='function')window.renderStaffCalendar.__v745=true;
})();

