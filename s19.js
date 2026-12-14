
/* V71.29 Crew scheduling, shift requests, skills and certificate expiry */
(function(){
'use strict';
const roles=['General Crew','Drivers','Sound Tech','Lighting Tech'];
const quals=['MEWP','Telehandler','CAT C Driver','Forklift'];
const escx=v=>typeof esc==='function'?esc(String(v??'')):String(v??'');
const me=()=>typeof currentUser==='function'?currentUser():null;
const manager=()=>typeof isDirector==='function'&&isDirector();
const save=()=>{if(typeof persist==='function')persist();else if(typeof saveData==='function')saveData()};
const arr=k=>{data[k]=Array.isArray(data[k])?data[k]:[];return data[k]};
const today=()=>new Date().toISOString().slice(0,10);
const docStore=()=>typeof ensureV51==='function'?ensureV51().documents:[];
function skills(u){u.crewRoles=Array.isArray(u.crewRoles)?u.crewRoles:[];u.crewQualifications=Array.isArray(u.crewQualifications)?u.crewQualifications:[];return u}
window.setCrewEmploymentType=function(userId,value){
 if(!manager())return alert('Director access required.');
 if(!['Regular Crew','Part Time Crew'].includes(value))return;
 const u=(data.users||[]).find(x=>String(x.id)===String(userId));if(!u)return;
 u.staffType=value;u.employmentType=value;u.employmentCategory=value;u.crewType=value;save();
};
window.saveCrewCapability=function(userId,field,value,checked){
 if(!manager())return alert('Director access required.');
 const u=(data.users||[]).find(x=>String(x.id)===String(userId));if(!u)return;
 skills(u);if(!['crewRoles','crewQualifications'].includes(field))return;
 u[field]=checked?[...new Set([...u[field],value])]:u[field].filter(x=>x!==value);
 save();
};


window.crewSkillToggle=function(field,value,on){const u=me();if(!u)return;skills(u);u[field]=on?[...new Set([...u[field],value])]:u[field].filter(x=>x!==value);save()};
function expiryStatus(doc){if(!doc.expiryDate)return 'Expiry not entered';const days=Math.ceil((new Date(doc.expiryDate+'T23:59:59')-new Date())/86400000);return days<0?'Expired':days<=30?'Expires soon':'Valid'}
window.setCrewDocExpiry=function(id,v){const d=docStore().find(x=>String(x.id)===String(id));if(!d)return;d.expiryDate=v||'';save();renderMyDocuments();};
window.setCrewDocQualification=function(id,v){const d=docStore().find(x=>String(x.id)===String(id));if(!d)return;d.qualification=v||'';save();renderMyDocuments();};
function patchDocs(){
 if(typeof window.renderMyDocuments!=='function'||window.renderMyDocuments.__v729)return;
 const old=window.renderMyDocuments;
 window.renderMyDocuments=async function(){await old.apply(this,arguments);const u=me(),el=document.getElementById('v51DocList');if(!u||!el)return;
 el.querySelectorAll('.v51-file-row').forEach(row=>{const btn=row.querySelector('button[onclick^="viewV51File"]');if(!btn)return;const id=(btn.getAttribute('onclick').match(/'([^']+)'/)||[])[1],doc=docStore().find(x=>String(x.id)===String(id));if(!doc)return;
 if(!['certificate','qualification','driving_licence'].includes(doc.type))return;
 if(row.querySelector('.v729-doc-meta'))return;
 const meta=document.createElement('div');meta.className='v729-doc-meta';meta.style.cssText='margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap';
 const opts=['MEWP','Telehandler','CAT C Driver','Forklift'].map(q=>`<option ${doc.qualification===q?'selected':''}>${q}</option>`).join('');
 meta.innerHTML=`<label class="small">Qualification <select onchange="setCrewDocQualification('${escx(id)}',this.value)"><option value="">Select if relevant</option>${opts}</select></label><label class="small">Expiry <input lang="en-GB" type="date" value="${escx(doc.expiryDate||'')}" onchange="setCrewDocExpiry('${escx(id)}',this.value)"></label><span class="small">${expiryStatus(doc)}</span>`;
 row.firstElementChild?.appendChild(meta);
 });
 };window.renderMyDocuments.__v729=true;
}
/* Skills are managed centrally by Directors in Crew Management, not in personal profiles. */
function staffRows(){return arr('staffCalendar')}

let calMonth=new Date();calMonth.setDate(1);
function jobLabel(id){const all=[...(data.events||[]),...(data.jobs||[]),...(data.portalooJobs||[])];const j=all.find(x=>String(x.id)===String(id));return j?.name||j?.title||'Staffing request'}
/* removed: superseded staffRequestForm */;
window.saveStaffRequest=function(){
 const start=document.getElementById('sr_start').value,end=document.getElementById('sr_end').value;if(!start||!end||end<start)return alert('Please enter a valid date range.');
 const required={};roles.forEach((r,i)=>required[r]=Math.max(0,Number(document.getElementById('sr_role_'+i).value)||0));
 const qualifications=quals.filter((q,i)=>document.getElementById('sr_qual_'+i).checked);
 if(!Object.values(required).some(x=>x>0)&&!qualifications.length)return alert('Enter at least one crew requirement or qualification.');
 const jobId=document.getElementById('sr_job').value,title=document.getElementById('sr_title').value.trim()||jobLabel(jobId);
 arr('staffRequests').push({id:'req_'+Date.now(),jobId,title,startDate:start,endDate:end,startTime:document.getElementById('sr_time').value,finishTime:document.getElementById('sr_finish').value,required,qualifications,notes:document.getElementById('sr_notes').value,status:'Open',applications:[],createdBy:me()?.id,createdAt:new Date().toISOString()});
 save();closeModal();renderStaffCalendar();
};
window.applyStaffRequest=function(id,role){const u=me();if(!u)return;const r=arr('staffRequests').find(x=>x.id===id);if(!r)return;skills(u);
 if(role&&!u.crewRoles.includes(role))return alert('Your profile does not list '+role+'. Update Skills & Capabilities first.');
 const missing=(r.qualifications||[]).filter(q=>!u.crewQualifications.includes(q));
 const docs=docStore().filter(d=>d.userId===u.id&&d.qualification);
 const invalid=(r.qualifications||[]).filter(q=>{const d=docs.find(x=>x.qualification===q);return !d||!d.expiryDate||expiryStatus(d)!=='Valid'});
 if(missing.length||invalid.length)return alert('Your profile does not show all required qualifications with valid certificate expiry dates: '+[...new Set([...missing,...invalid])].join(', ')+'. Please update My Profile / My Documents.');
 const existing=r.applications.find(a=>String(a.userId)===String(u.id));if(existing)return alert('You have already requested this shift.');
 r.applications.push({id:'app_'+Date.now(),userId:u.id,name:u.name,role:role||'',status:'Pending',appliedAt:new Date().toISOString()});save();renderStaffCalendar();alert('Shift request sent to management.');
};
window.reviewStaffApplication=function(reqId,appId,decision){if(!manager())return alert('Manager access required.');const r=arr('staffRequests').find(x=>x.id===reqId),a=r?.applications.find(x=>x.id===appId);if(!a)return;if(decision==='Accept'){const accepted=r.applications.filter(x=>x.status==='Accepted'&&x.id!==appId&&x.role===a.role);const total=Number(r.required?.[a.role]||0);if(total&&accepted.length>=total)return alert('All '+a.role+' positions are already filled.');a.status='Accepted';staffRows().push({id:'sc_'+Date.now(),userId:a.userId,kind:'Shift',confirmed:true,status:'Accepted',startDate:r.startDate,endDate:r.endDate,note:r.title+' · '+(a.role||'Crew'),requestId:r.id});}else a.status='Declined';save();renderStaffCalendar()};
window.closeStaffRequest=function(id){if(!manager())return;const r=arr('staffRequests').find(x=>x.id===id);if(r){r.status='Closed';save();renderStaffCalendar()}};
let staffCalendarView='week',staffCalendarFilter='All Staff',staffCalendarDate=new Date();
staffCalendarDate.setHours(12,0,0,0);


function staffType(u){
 const values=[u?.staffType,u?.employmentType,u?.employmentCategory,u?.crewType].filter(v=>v!==undefined&&v!==null).map(v=>String(v).trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' '));
 if(values.some(raw=>['casual','part time','parttime','part time crew'].includes(raw)))return 'Part Time Crew';
 if(values.some(raw=>['regular crew','full time','fulltime','full time crew'].includes(raw)))return 'Regular Crew';
 return 'Unassigned';
}
/* removed: superseded setStaffCalendarView (see V71.53 unified roster) */
/* removed: superseded setStaffCalendarFilter (see V71.53 unified roster) */
/* removed: superseded renderStaffCalendar (see V71.53 unified roster) */

window.openStaffDayNote=function(userId,date){
 const u=me(),person=(data.users||[]).find(x=>String(x.id)===String(userId));if(!u||!person)return;
 if(String(u.id)!==String(userId)&&!manager())return alert('You can only view your own personal notes.');
 data.staffCalendarNotes=Array.isArray(data.staffCalendarNotes)?data.staffCalendarNotes:[];
 const rec=data.staffCalendarNotes.find(n=>String(n.userId)===String(userId)&&n.date===date);
 const text=rec?.text||'';
 openModal(`<h2>${escx(person.name)} · ${new Date(date+'T12:00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</h2><p class="muted">Add a private note about this day, such as a half day, appointment or limited hours. Only this crew member and Directors can view it.</p><label>Day note<textarea id="staffDayNoteText" rows="3" maxlength="500" placeholder="e.g. Available for 3 hours, appointment at 13:00...">${escx(text)}</textarea></label><div class="actions"><button class="secondary" onclick="closeModal()">Cancel</button><button onclick="saveStaffDayNote('${escx(userId)}','${date}')">Save note</button>${rec?`<button class="secondary" onclick="deleteStaffDayNote('${escx(userId)}','${date}')">Remove note</button>`:''}</div>`);
};
window.saveStaffDayNote=function(userId,date){
 const u=me();if(!u||(String(u.id)!==String(userId)&&!manager()))return alert('You can only edit your own personal notes.');
 const text=document.getElementById('staffDayNoteText')?.value.trim()||'';
 data.staffCalendarNotes=Array.isArray(data.staffCalendarNotes)?data.staffCalendarNotes:[];
 const i=data.staffCalendarNotes.findIndex(n=>String(n.userId)===String(userId)&&n.date===date);
 if(!text){if(i>=0)data.staffCalendarNotes.splice(i,1)}else if(i>=0){data.staffCalendarNotes[i].text=text;data.staffCalendarNotes[i].updatedAt=new Date().toISOString()}else data.staffCalendarNotes.push({id:'scn_'+Date.now(),userId,date,text,createdAt:new Date().toISOString()});
 save();closeModal();renderStaffCalendar();
};
window.deleteStaffDayNote=function(userId,date){
 const u=me();if(!u||(String(u.id)!==String(userId)&&!manager()))return alert('You can only edit your own personal notes.');
 data.staffCalendarNotes=(data.staffCalendarNotes||[]).filter(n=>!(String(n.userId)===String(userId)&&n.date===date));save();closeModal();renderStaffCalendar();
};

/* removed: superseded staffCalendarToday (see V71.53 unified roster) */
/* removed: superseded staffCalMove (see V71.53 unified roster) */
const oldForm=window.staffCalendarForm;
window.staffCalendarForm=function(kind){if(kind==='Shift'){const u=me();if(!u)return;openModal(`<h2>Add agreed shift</h2><label>Date<input lang="en-GB" type="date" id="sc_start" value="${today()}"></label><label>Note<input id="sc_note"></label><button onclick="staffCalendarSave('Shift','${escx(u.id)}')">Save</button>`);return}oldForm(kind)};
patchDocs();
})();
