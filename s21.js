
/* V71.46: restore roster-style crew calendar and add an individual profile calendar. */
(function(){
'use strict';
let rosterView='week', rosterDate=new Date(); rosterDate.setHours(12,0,0,0);
let personalDate=new Date(); personalDate.setHours(12,0,0,0);
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>new Date(s+'T12:00:00');
const fmt=d=>d.toLocaleDateString('en-GB',{day:'numeric',month:'short'});

const getState=(person,k)=>{
 const records=(data.staffCalendar||[]).filter(x=>String(x.userId)===String(person.id)&&x.startDate<=k&&x.endDate>=k);
 if(records.some(x=>window.isAcceptedCrewBookingV751(x)))return 'available';
 if(records.some(x=>['Holiday','Unavailable','Day Off'].includes(x.kind)))return 'unavailable';
 const values=[person.staffType,person.employmentType,person.employmentCategory,person.crewType].filter(v=>v!=null).map(v=>String(v).trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' '));
 const partTime=values.some(v=>['casual','part time','parttime','part time crew'].includes(v));
 const regular=!partTime&&values.some(v=>['regular crew','full time','fulltime','full time crew'].includes(v));
 if(regular&&parse(k).getDay()>0&&parse(k).getDay()<6)return 'available';
 if(records.some(x=>x.kind==='Available'&&(x.source==='manual'||x.source==='crew-manual')))return 'available';
 return 'none';
};
function visibleDates(view,date){
 let start=new Date(date),count=1;
 if(view==='week'){start.setDate(start.getDate()-((start.getDay()+6)%7));count=7;}
 if(view==='month'){start=new Date(date.getFullYear(),date.getMonth(),1,12);count=new Date(date.getFullYear(),date.getMonth()+1,0).getDate();}
 return Array.from({length:count},(_,i)=>{const d=new Date(start);d.setDate(start.getDate()+i);return d;});
}

/* removed: superseded setStaffCalendarView (see V71.53 unified roster) */
/* removed: superseded staffCalendarToday (see V71.53 unified roster) */
/* removed: superseded staffCalMove (see V71.53 unified roster) */
/* removed: superseded renderStaffCalendar (see V71.53 unified roster) */
window.setStaffCalendarDateV746=function(v){if(!v)return;rosterDate=parse(v);window.renderStaffCalendar();};
window.setStaffCalendarFilterV746=function(v){window._v746StaffFilter=v;window.renderStaffCalendar();};
function renderPersonalCalendar(){
 const host=document.getElementById('crewPersonalCalendarV746'),u=typeof currentUser==='function'?currentUser():null;if(!host||!u)return;
 const first=new Date(personalDate.getFullYear(),personalDate.getMonth(),1,12),offset=(first.getDay()+6)%7,count=new Date(personalDate.getFullYear(),personalDate.getMonth()+1,0).getDate();
 const cells=Array(offset).fill('<div class="v746-pempty"></div>');
 for(let n=1;n<=count;n++){const d=new Date(personalDate.getFullYear(),personalDate.getMonth(),n,12),k=key(d),state=getState(u,k),cls=state==='available'?'available':state==='unavailable'?'unavailable':state==='booked'?'booked':'empty',label='';cells.push(`<button class="v746-pday ${cls}" onclick="crewRosterAvailabilityV748('${u.id}','${k}')"><b>${n}</b></button>`);}
 host.innerHTML=`<style>#crewPersonalCalendarV746 .v746-pgrid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}#crewPersonalCalendarV746 .v746-pday{min-width:0;min-height:48px;padding:3px;border:1px solid var(--regency-border);border-radius:6px;background:var(--regency-panel-2);color:var(--regency-text)}#crewPersonalCalendarV746 .v746-pday b,#crewPersonalCalendarV746 .v746-pday small{display:block}#crewPersonalCalendarV746 .v746-pday small{font-size:8px}#crewPersonalCalendarV746 .available{background:rgba(42,125,75,.32);border-color:#438b5d}#crewPersonalCalendarV746 .unavailable{background:rgba(160,55,55,.32);border-color:#a94c4c}#crewPersonalCalendarV746 .booked{background:rgba(42,125,75,.32);border-color:#438b5d}#crewPersonalCalendarV746 .v746-pempty{min-height:1px}</style><div class="section-head"><div><h3 style="margin:0">🗓️ My Availability Calendar</h3><p class="muted small">Your personal availability and confirmed shifts.</p></div><div class="actions"><button class="secondary" onclick="window.movePersonalCalendarV746(-1)">‹</button><b>${personalDate.toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</b><button class="secondary" onclick="window.movePersonalCalendarV746(1)">›</button></div></div><div class="actions" style="margin-bottom:8px"><button class="secondary" onclick="window.personalCalendarTodayV746()">Today</button><label class="small">Go to date <input lang="en-GB" type="date" value="${key(personalDate)}" onchange="window.setPersonalCalendarDateV746(this.value)"></label></div><div class="v746-pgrid">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=>`<span class="small muted" style="text-align:center">${x}</span>`).join('')}${cells.join('')}</div>`;
}
window.movePersonalCalendarV746=function(n){personalDate=new Date(personalDate.getFullYear(),personalDate.getMonth()+n,1,12);renderPersonalCalendar();};
window.personalCalendarTodayV746=function(){personalDate=new Date();personalDate.setHours(12,0,0,0);renderPersonalCalendar();};
window.setPersonalCalendarDateV746=function(v){if(!v)return;personalDate=parse(v);renderPersonalCalendar();};
const oldAvailabilityClick=window.crewAvailabilitySelectV745;if(typeof oldAvailabilityClick==='function'){window.crewAvailabilitySelectV745=function(k){oldAvailabilityClick(k);renderPersonalCalendar();};}
// Add the personal calendar to the existing My Profile modal, after Available Shifts.
const priorProfile=window.openCrewProfile;
if(typeof priorProfile==='function'&&!priorProfile.__v746){window.openCrewProfile=function(){priorProfile.apply(this,arguments);const modal=document.getElementById('modalContent')||document.getElementById('modalBody')||document.querySelector('#modal .modal-content')||document.querySelector('.modal-content');if(!modal)return;let box=modal.querySelector('#crewPersonalCalendarV746');if(!box){box=document.createElement('div');box.id='crewPersonalCalendarV746';box.className='card';const shifts=modal.querySelector('#crewAvailableShifts');if(shifts?.parentNode)shifts.parentNode.insertBefore(box,shifts.nextSibling);else modal.appendChild(box);}renderPersonalCalendar();};window.openCrewProfile.__v746=true;}
})();
