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
  async function load(){
    const box=document.getElementById('accountApprovalsList');if(!box)return;
    box.textContent='Loading accounts…';
    const {data:rows,error}=await supabaseClient.rpc('backstage_list_account_links');
    if(error){box.innerHTML=`<p class="muted">${e(error.message)}</p>`;return;}
    const taken=new Set((rows||[]).filter(r=>r.is_active&&r.crew_profile_id).map(r=>String(r.crew_profile_id)));
    const pending=(rows||[]).filter(r=>!r.is_active||!r.crew_profile_id).length;
    box.innerHTML=(pending?`<p><b>${pending} account${pending>1?'s':''} waiting for approval.</b></p>`:'<p class="muted">No accounts waiting for approval.</p>')+
      (rows||[]).map(r=>`<div class="card" style="margin:8px 0;padding:12px">
        <div style="font-weight:600;word-break:break-all">${e(r.email)}</div>
        <div class="muted small">Signed up ${e(when(r.signed_up))} · last sign-in ${e(when(r.last_sign_in))}</div>
        <label class="small" style="display:block;margin-top:8px">Crew profile</label>
        <select onchange="linkBackstageAccount('${e(r.auth_user_id)}',this)">${crewOptions(r.is_active?r.crew_profile_id:'',taken)}</select>
      </div>`).join('');
  }
  window.openAccountApprovals=async function(){
    if(typeof supabaseClient==='undefined'||!supabaseClient){alert('Cloud is not available.');return;}
    const {data:s}=await supabaseClient.auth.getSession();
    if(!s?.session){alert('Please sign in to Backstage Cloud first.');return;}
    openModal(`<h2>Account Approvals</h2><p class="muted">New cloud logins can't see any company data until you link them to a crew profile. Choose "Not approved" to remove someone's access.</p><div id="accountApprovalsList"></div>`);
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
})();
