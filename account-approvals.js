/* Backstage account approvals.
 * Since the shared company data is limited to approved accounts, a director
 * links each new cloud login to a crew profile here. Uses the database
 * functions backstage_list_account_links / backstage_link_account, which only
 * registered directors can call.
 */
(function(){
  'use strict';
  function e(v){return typeof esc==='function'?esc(String(v??'')):String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  function when(v){if(!v)return 'never';const d=new Date(v);return Number.isNaN(d.getTime())?'':d.toLocaleDateString('en-GB');}
  function crewOptions(selected,taken){
    const users=(((typeof data!=='undefined'&&data)?data.users:null)||[]).filter(u=>u&&u.id).slice().sort((a,b)=>String(a.name).localeCompare(String(b.name)));
    return '<option value="">Not approved</option>'+users.map(u=>{
      const busy=taken.has(String(u.id))&&String(u.id)!==String(selected||'');
      return `<option value="${e(u.id)}" ${String(u.id)===String(selected||'')?'selected':''} ${busy?'disabled':''}>${e(u.name)}${busy?' (already linked)':''}</option>`;
    }).join('');
  }
  var lastRows=[];
  function guessProfile(name,taken){
    const n=String(name||'').trim().toLowerCase(); if(!n)return '';
    const users=(((typeof data!=='undefined'&&data)?data.users:null)||[]);
    const hit=users.find(u=>u&&u.id&&String(u.name||'').trim().toLowerCase()===n&&!taken.has(String(u.id)));
    return hit?String(hit.id):'';
  }
  async function load(){
    const box=document.getElementById('accountApprovalsList');if(!box)return;
    box.textContent='Loading accounts…';
    const {data:rows,error}=await supabaseClient.rpc('backstage_list_account_links');
    if(error){box.innerHTML=`<p class="muted">${e(error.message)}</p>`;return;}
    lastRows=rows||[];
    const taken=new Set(lastRows.filter(r=>r.is_active&&r.crew_profile_id).map(r=>String(r.crew_profile_id)));
    const isNew=r=>!r.crew_profile_id;
    const waiting=lastRows.filter(r=>!r.is_active||!r.crew_profile_id);
    const head=waiting.length?`<p><b>${waiting.length} account${waiting.length>1?'s':''} waiting for approval.</b></p>`:'<p class="muted">No accounts waiting for approval.</p>';
    box.innerHTML=head+lastRows.map((r,i)=>{
      const suggest=guessProfile(r.display_name,taken);
      const title=r.display_name?`${e(r.display_name)}`:e(r.email);
      const sub=r.display_name?`<div class="muted small" style="word-break:break-all">${e(r.email)}</div>`:'';
      const pendingNew=!r.is_active&&isNew(r);
      const approveNew=pendingNew?`<label class="small" style="display:block;margin-top:8px">Name for the new crew member</label><input id="aa_name_${i}" value="${e(r.display_name||String(r.email||'').split('@')[0])}"><button style="width:100%;margin-top:8px" onclick="approveNewCrew(${i})">✅ Approve as new crew member</button><div class="muted small" style="margin:8px 0 2px">Or link them to a crew profile that already exists:</div>`:'<label class="small" style="display:block;margin-top:8px">Crew profile</label>';
      return `<div class="card" style="margin:8px 0;padding:12px">
        <div style="font-weight:700;font-size:17px">${title}${pendingNew?' <span class="badge" style="margin-left:6px">New</span>':''}</div>${sub}
        <div class="muted small">Signed up ${e(when(r.signed_up))} · last sign-in ${e(when(r.last_sign_in))}</div>
        ${approveNew}
        <select onchange="linkBackstageAccount('${e(r.auth_user_id)}',this)">${crewOptions(r.is_active?r.crew_profile_id:'',taken)}</select>
        ${(!r.is_active&&suggest)?'<div class="muted small">A crew profile called this already exists. If it is the same person, choose it from the list above instead of approving as new.</div>':''}
      </div>`;
    }).join('');
    if(typeof refreshJoinWaiting==='function')refreshJoinWaiting();
  }
  window.openAccountApprovals=async function(){
    if(typeof supabaseClient==='undefined'||!supabaseClient){alert('Cloud is not available.');return;}
    const {data:s}=await supabaseClient.auth.getSession();
    if(!s?.session){alert('Please sign in to Backstage Cloud first.');return;}
    openModal(`<h2>Account Approvals</h2><p class="muted">New cloud logins can't see any company data until you link them to a crew profile. Choose "Not approved" to remove someone's access.</p><div id="phoneAlertHint"></div><div id="accountApprovalsList"></div>`);
    try{
      const on=('Notification' in window)&&Notification.permission==='granted';
      const h=document.getElementById('phoneAlertHint');
      if(h&&!on)h.innerHTML='<div class="card" style="margin:8px 0;padding:12px"><b>🔔 Get a phone alert when someone signs up</b><div class="muted small" style="margin:4px 0 8px">Turn on notifications for this device and you will be told straight away, even when the app is closed.</div><button onclick="closeModal();openNotificationSettings()">Turn on phone alerts</button></div>';
    }catch(_){}
    await load();
  };
  window.linkBackstageAccount=async function(authUserId,select){
    const profile=select.value;
    const label=profile?select.options[select.selectedIndex].text:'Not approved';
    if(!confirm(profile?`Give this account access as ${label}?`:'Remove this account\'s access to company data?')){await load();return;}
    select.disabled=true;
    const {error}=await supabaseClient.rpc('backstage_link_account',{p_auth_user_id:authUserId,p_crew_profile_id:profile||null});
    if(error)alert('Could not update: '+error.message);
    await load();
  };
  window.approveNewCrew=async function(i){
    const r=lastRows[i]; if(!r)return;
    const input=document.getElementById('aa_name_'+i);
    const name=String(input&&input.value||'').trim();
    if(name.length<2){alert('Enter the crew member\'s name.');return;}
    const users=data.users=data.users||[];
    if(users.some(u=>String(u.name||'').trim().toLowerCase()===name.toLowerCase())){
      if(!confirm(`A crew member called "${name}" already exists. Create another one with the same name?\n\nTap Cancel to link this login to the existing profile instead.`))return;
    }
    if(!confirm(`Approve ${name} and create their crew profile?`))return;
    const btn=input&&input.parentElement&&input.parentElement.querySelector('button'); if(btn)btn.disabled=true;
    const profile={id:makeId('user'),name,role:normalizeRole('crew'),email:r.email,loginEnabled:false,authUserId:String(r.auth_user_id),joinedViaApp:true,joinedAt:new Date().toISOString()};
    users.push(profile);
    try{logActivity({itemName:name,action:'Crew member approved from app sign-up',at:new Date().toISOString()});}catch(_){}
    save();
    try{await cloudPush();}catch(_){}
    const {error}=await supabaseClient.rpc('backstage_link_account',{p_auth_user_id:r.auth_user_id,p_crew_profile_id:profile.id});
    if(error){
      const k=users.findIndex(u=>u.id===profile.id); if(k>=0)users.splice(k,1); save();
      alert('Could not approve: '+error.message);
    }
    await load();
    try{renderCrewManagementPage&&renderCrewManagementPage();}catch(_){}
  };
})();
