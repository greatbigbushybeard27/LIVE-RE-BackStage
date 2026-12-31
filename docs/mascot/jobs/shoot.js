const fs=require('fs');(async()=>{const {b,p}=await require('./lib').open();const D=JSON.parse(fs.readFileSync('rigJ/time.json'));
const T=(i,s,f)=>{const L=D.sents[i],e=s+1<L.length?L[s+1]:D.scenes[i].ve;return L[s]+(e-L[s])*f};
const imgs=[],taps=[],zooms=[];let n=0,last=0;
await p.addStyleTag({content:'*{transition:none!important;animation:none!important;caret-color:transparent!important;-webkit-tap-highlight-color:transparent!important}'});
const shot=async t=>{if(t<last-1e-6)console.log('WARN time goes back',t.toFixed(2),last.toFixed(2));last=t;const f=`scr/${String(n++).padStart(4,'0')}.jpg`;await p.screenshot({path:'rigJ/'+f,type:'jpeg',quality:93});imgs.push([+t.toFixed(3),f])};
const el=s=>p.locator(s).first();const box=async s=>{const x=await el(s).boundingBox();if(!x)throw Error('no box '+s);return x};
const S='#modal .sheet';
const setY=(m,y)=>p.evaluate(([m,y])=>{m?document.querySelector('#modal .sheet').scrollTop=y:scrollTo(0,y)},[m,y]);
const getY=m=>p.evaluate(m=>m?document.querySelector('#modal .sheet').scrollTop:scrollY,m);
const scroll=async(t,m,y,d=.8)=>{const a=await getY(m);await setY(m,y);y=await getY(m);const k=Math.round(d*30);for(let i=1;i<=k;i++){const u=i/k,e=u*u*(3-2*u);await setY(m,a+(y-a)*e);await shot(t+i/30)}};
const to=async(t,m,sel,top,d=.8)=>{const x=await box(sel);await scroll(t,m,await getY(m)+x.y-top,d)};
const tap=async(t,sel,act)=>{const x=await box(sel);const c=[x.x+x.width/2,x.y+x.height/2];if(c[1]>790||c[1]<0)console.log('WARN off screen',sel,c);taps.push([t,...c]);if(act!==false){await el(sel).evaluate(e=>e.click());await p.waitForTimeout(180);await shot(t+.06)}};
const zoom=async(t0,t1,sel,pad=6,h)=>{const x=await box(sel);if(x.y<-2||x.y+(h||x.height)>795)console.log('WARN zoom off screen',sel,JSON.stringify(x));zooms.push([t0,t1,Math.max(0,x.x-pad),Math.max(0,x.y-pad),Math.min(390,x.width+2*pad),(h||x.height)+2*pad])};
const ev=f=>p.evaluate(f);const cat=(k)=>`#modalBody .v58-category-card:has(h3:has-text("${k}"))`;const stat=k=>`#modalBody .event-category-status-card:has-text("${k}")`;
const row=k=>`.event-card-progress-row:has-text("${k}")`;
// start on the dashboard
await ev(()=>{showPage('dashboard');scrollTo(0,0)});await p.waitForTimeout(400);await shot(0);
// 1 find
await tap(T(1,0,.45),'button:has-text("Jobs"):visible >> nth=-1');
await ev(()=>scrollTo(0,0));await shot(T(1,0,.45)+.1);
await scroll(T(1,1,.35),0,620,1.5);await scroll(T(1,2,.25),0,0,1.2);
// 2 card
await to(T(2,0,.1),0,'.event-redesign-card',60,.9);await zoom(T(2,1,.05),T(2,1,.97),'.event-date-panel');await zoom(T(2,2,.12),T(2,2,1)+.4,'.event-info-rows');
// 3 navigate
await to(T(3,0,.0),0,'.event-redesign-card .maps-btn',430,1);await zoom(T(3,1,.12),T(3,1,1)+.35,'.event-redesign-card .maps-btn',6);await tap(T(3,1,.48),'.event-redesign-card .maps-btn',false);
// 4 open
await tap(T(4,0,.45),'.event-redesign-card button:has-text("Open Job")');await zoom(T(4,1,.05),T(4,1,1),'#modalBody .job-summary',4,96);
await scroll(T(4,2,.1),1,99999,1.7);await zoom(T(4,3,-.1),T(4,3,1)+.4,'#modalBody .card:has(h3:text-is("Notes"))');
// 5 build sheet
await to(T(5,0,.0),1,'#modalBody h3:text-is("Build Sheet")',110,1);await scroll(T(5,1,.35),1,(await getY(1))+150,1);
await to(T(5,1,.8),1,cat('Marquee'),130,.6);await tap(T(5,2,.12),cat('Marquee')+' .v58-hide-btn');await zoom(T(5,2,.42),T(5,2,1)+.4,'.v58-marquee-group');
// 6 ticking
await zoom(T(6,1,.1),T(6,5,1)+.4,'.v58-marquee-group');const c=i=>`.v58-round-check >> nth=${i}`;
await tap(T(6,2,.62),c(0));await tap(T(6,2,.93),c(1));await tap(T(6,4,.5),c(1));await tap(T(6,5,.85),c(1));
// 7 others
await to(T(7,0,-.05),1,cat('Furniture'),200,.7);await tap(T(7,0,.5),cat('Furniture')+' .v58-hide-btn');await zoom(T(7,1,.05),T(7,1,1)+.4,cat('Furniture'));
// 8 progress
await to(T(8,0,-.2),1,stat('Marquee'),250,1.2);await zoom(T(8,1,.0),T(8,4,1)+.5,stat('Marquee'));
await tap(T(8,3,.88),stat('Marquee')+' button:has-text("Loading")');await tap(T(8,4,.85),stat('Marquee')+' button:has-text("Setup")');
// 9 quick way
await scroll(T(9,0,-.5),1,0,.6);await tap(T(9,0,.55),'#modal button:has-text("Close")');await to(T(9,0,.62),0,'.event-progress-section',150,.7);
await zoom(T(9,1,.05),T(9,1,.46),row('Power'));await tap(T(9,1,.36),row('Power')+' .step:has-text("Loading")',false);
await el(row('Power')+' .step:has-text("Loading")').evaluate(e=>e.click());await p.waitForTimeout(250);await ev(()=>{document.querySelector('#modal .sheet').scrollTop=0});
await shot(T(9,1,.5));await zoom(T(9,1,.6),T(9,1,1)+.3,'#modalBody .job-summary',4,96);
await to(T(9,2,-.15),1,'.v58-marquee-group',240,.8);await zoom(T(9,2,.2),T(9,2,.62),'.v58-marquee-group');
await to(T(9,2,.7),1,stat('Marquee'),250,.6);await zoom(T(9,2,.85),T(9,3,1)+.3,stat('Marquee'));
await scroll(T(10,0,-.25),1,0,.6);
await zoom(T(10,0,.6),T(10,3,1)+.5,'#modalBody .job-summary',4,96);
await ev(()=>{for(const k of['power','furniture','av'])setEventCategoryStatus('e1',k,'Setup')});await p.waitForTimeout(150);await shot(T(10,2,.8));
await ev(()=>{const d=n=>{const x=new Date();x.setDate(x.getDate()+n);return x.toISOString().slice(0,10)};const e=data.events[0];window.__dt=[e.date,e.onsiteDate,e.endDate];Object.assign(e,{date:d(-3),onsiteDate:d(-4),endDate:d(-2)});viewEventJob('e1')});await p.waitForTimeout(150);await shot(T(10,3,.8));
// 11 returned
await to(T(11,0,.1),1,stat('AV Equipment'),330,1);await zoom(T(11,1,.02),T(11,2,.42),stat('AV Equipment'));await tap(T(11,1,.2),stat('AV Equipment')+' button:has-text("Returned")',false);
await ev(()=>{const s=document.querySelector('#modal .sheet'),y=s.scrollTop;for(const k of['marquee','power','furniture'])setEventCategoryStatus('e1',k,'Returned');document.querySelector('#modal .sheet').scrollTop=y});await shot(T(11,1,.98));
await tap(T(11,2,.32),stat('AV Equipment')+' button:has-text("Returned")');await scroll(T(11,2,.45),1,0,.45);await zoom(T(11,2,.62),T(11,2,1)+.5,'#modalBody .job-summary',4,96);
console.log('status after last Returned:',await ev(()=>data.events[0].status));
// 12 two buttons (job put back to normal behind the scenes)
await ev(()=>{const e=data.events[0];[e.date,e.onsiteDate,e.endDate]=window.__dt;reopenEventJob('e1');while(!document.getElementById('modal').classList.contains('hidden'))closeModal();renderEvents();const c=document.querySelector('.event-redesign-card button.danger');scrollTo(0,scrollY+c.getBoundingClientRect().top-520)});await p.waitForTimeout(200);await shot(T(12,0,.0));
await zoom(T(12,0,.75),T(12,1,.47),'.event-redesign-card button.danger',5);await tap(T(12,1,.12),'.event-redesign-card button.danger',false);
await ev(()=>{viewEventJob('e1');const c=[...document.querySelectorAll('#modalBody .v58-category-card')].find(x=>/AV Equipment/.test(x.innerText));if(/Show/.test(c.innerText.slice(0,40)))v58ToggleSection('e1','av');const z=[...document.querySelectorAll('#modalBody .v58-category-card')].find(x=>/AV Equipment/.test(x.innerText));z.scrollIntoView({block:'start'});document.querySelector('#modal .sheet').scrollTop-=120});await p.waitForTimeout(200);await shot(T(12,1,.46));
await zoom(T(12,1,.54),T(12,2,.55),'.v585-av-row');await tap(T(12,1,.62),'.v585-av-row button:has-text("Remove")',false);
zooms.unshift([13.25,14.95,0,728,390,65]);fs.writeFileSync('rigJ/track.json',JSON.stringify({imgs,taps,zooms}));console.log(imgs.length,taps.length,zooms.length);await b.close()})().catch(e=>{console.error(e);process.exit(1)})
