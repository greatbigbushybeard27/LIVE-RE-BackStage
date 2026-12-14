
/* V60 Backstage: dedicated director-only submitted induction list + tutorials library */
(function(){'use strict';
const escapeText=v=>typeof esc==='function'?esc(String(v??'')):String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
window.openCasualSubmittedInductions=async function(){
 if(typeof casualDirectorReady==='function'){if(!await casualDirectorReady())return;}
 else {if(typeof isDirector!=='function'||!isDirector()||!cloudSession){alert('Director cloud access is required.');return;}const {data:u,error:ue}=await supabaseClient.auth.getUser();if(ue||!u?.user){alert('Please sign in to Regency Cloud first.');return;}const {data:d,error:de}=await supabaseClient.from('regency_casual_hs_directors').select('user_id').eq('user_id',u.user.id).maybeSingle();if(de||!d){alert('Director cloud access is required.');return;}}
 openModal(`<div class="section-head"><div><h2 style="margin:0">📋 Submitted Inductions</h2><div class="muted">Director-only records of completed Casual Crew Health & Safety inductions.</div></div></div><div id="backstageSubmittedList">Loading submitted forms…</div><button class="secondary" onclick="openCasualCrewManagement()">Back to Casual Crew</button>`);
 const target=document.getElementById('backstageSubmittedList'); if(!target)return;
 try { const {data:rows,error}=await supabaseClient.from('regency_casual_hs_submissions').select('*').order('submitted_at',{ascending:false}).limit(500);
 if(error){target.innerHTML='<p class="muted">Could not load submissions: '+escapeText(error.message)+'</p>';return;}
 if(!rows||!rows.length){target.innerHTML='<p class="muted">No completed casual crew inductions recorded yet.</p>';return;}
 target.innerHTML=rows.map(r=>`<div class="card" style="margin:10px 0"><h3 style="margin:0 0 5px">${escapeText(r.full_name||'Name not recorded')}</h3><p class="muted" style="margin:0 0 8px">${escapeText(r.role||'Role not recorded')} · ${escapeText(r.email||'No email')} ${r.phone?'· '+escapeText(r.phone):''}</p><p class="small">Submitted: ${escapeText(r.submitted_at?new Date(r.submitted_at).toLocaleString():'Date not recorded')}</p><button onclick="viewCasualSubmission('${escapeText(r.id)}')">View acknowledgements & versions</button></div>`).join('');
 } catch(e){target.innerHTML='<p class="muted">Could not load submitted forms. Check the cloud connection and Supabase setup.</p>';}
};
// Put the dedicated button immediately beneath the Casual Crew heading in its management panel.
const originalCasual=window.openCasualCrewManagement;
if(typeof originalCasual==='function'&&!originalCasual.__backstage60){
 const wrapped=async function(){await originalCasual.apply(this,arguments);const modal=document.querySelector('.modal-content,.modal-card,.modal-inner')||document;const heading=[...modal.querySelectorAll('h2')].find(h=>h.textContent.includes('Casual Crew'));if(heading&&!modal.querySelector('#backstageSubmittedInductionsBtn')){const b=document.createElement('button');b.id='backstageSubmittedInductionsBtn';b.style.cssText='width:100%;margin:10px 0 14px';b.textContent='📋 Submitted Inductions';b.onclick=()=>window.openCasualSubmittedInductions();heading.closest('.section-head')?.insertAdjacentElement('afterend',b);}}
 wrapped.__backstage60=true;window.openCasualCrewManagement=wrapped;
}
const TKEY='regency_backstage_tutorial_links_v1';
function readTutorials(){try{return JSON.parse(localStorage.getItem(TKEY)||'[]')}catch(e){return []}}
function isSafeUrl(v){try{const u=new URL(v);return ['https:'].includes(u.protocol)}catch(e){return false}}
window.openBackstageTutorials=function(){
 const rows=readTutorials();
 openModal(`<div class="section-head"><div><h2 style="margin:0">🎬 App Tutorials</h2><div class="muted">Quick guides for using Regency Events Backstage.</div></div></div><div id="backstageTutorialList">${rows.length?rows.map((r,i)=>`<div class="card" style="margin:10px 0"><h3>${escapeText(r.title)}</h3><p class="muted">${escapeText(r.description||'')}</p><button onclick="window.open(${JSON.stringify(r.url)},'_blank','noopener,noreferrer')">▶ Watch tutorial</button></div>`).join(''):'<div class="card"><h3>More tutorials coming soon</h3><p class="muted">Training videos will appear here as they are added.</p></div>'}</div>${typeof isDirector==='function'&&isDirector()?'<hr><h3>Manage tutorials</h3><p class="muted">Add a title and HTTPS video link. You can add your videos later.</p><label for="backstageTutorialTitle">Tutorial title</label><input id="backstageTutorialTitle" placeholder="e.g. Cloud login"><label for="backstageTutorialDesc">Description</label><input id="backstageTutorialDesc" placeholder="What this video teaches"><label for="backstageTutorialUrl">Video link (HTTPS)</label><input id="backstageTutorialUrl" placeholder="https://…"><button onclick="saveBackstageTutorial()">＋ Add tutorial</button>':''}`);
};
window.saveBackstageTutorial=function(){if(typeof isDirector==='function'&&!isDirector()){alert('Director access required.');return;}const title=document.getElementById('backstageTutorialTitle')?.value.trim(),description=document.getElementById('backstageTutorialDesc')?.value.trim()||'',url=document.getElementById('backstageTutorialUrl')?.value.trim();if(!title||!isSafeUrl(url)){alert('Enter a tutorial title and a valid HTTPS video link.');return;}const rows=readTutorials();rows.push({title,description,url});localStorage.setItem(TKEY,JSON.stringify(rows));window.openBackstageTutorials();};

function hook(){if(typeof window.renderDash==='function'&&!window.renderDash.__backstage60){const old=window.renderDash;const f=function(){old.apply(this,arguments);};f.__backstage60=true;window.renderDash=f;}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(hook,200));else setTimeout(hook,200);window.addEventListener('load',()=>setTimeout(hook,500));
})();
