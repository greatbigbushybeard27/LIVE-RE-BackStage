const {chromium}=require('playwright');const fs=require('fs');
const REPO='/home/user/live-re-backstage';
const mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/json','.jpg':'image/jpeg'};
exports.open=async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:793},deviceScaleFactor:+(process.env.DPR||2),serviceWorkers:'block',hasTouch:true,isMobile:true});
 await c.route(()=>true,r=>{const u=r.request().url();if(u.startsWith('http://localhost:8080')){const q=decodeURIComponent(new URL(u).pathname),f=REPO+(q==='/'?'/index.html':q);return fs.existsSync(f)?r.fulfill({path:f,contentType:mime[require('path').extname(f)]||'application/octet-stream'}):r.fulfill({status:404,body:''})}return r.abort()});
 await c.addInitScript(()=>{window.alert=m=>{(window.__al=window.__al||[]).push(String(m))};window.confirm=()=>true});
 const p=await c.newPage();p.on('pageerror',e=>console.log('ERR',e.message));await p.goto('http://localhost:8080/index.html');await p.waitForTimeout(1500);
 await p.evaluate(()=>{document.querySelectorAll('.login-overlay').forEach(e=>e.remove());window.showLoginOverlay=()=>{};
  const d=n=>{const x=new Date();x.setDate(x.getDate()+n);return x.toISOString().slice(0,10)};
  data.users=[{id:'u1',name:'Sam Taylor',role:'crew'},{id:'u2',name:'Alex Reed',role:'crew'},{id:'u3',name:'Jo Marsh',role:'crew'}];localStorage.setItem('regency_current_user','u1');
  data.vans=[{id:'v1',name:'Luton Van',registration:'DEMO 1'},{id:'v2',name:'Transit',registration:'DEMO 2'}];
  data.items=[{id:'i1',name:'Column speaker',asset:'AV-01',category:'Sound',totalQty:4,status:'Out',allocations:[{jobId:'job1',qty:2,date:d(6),endDate:d(7)}]},{id:'i2',name:'Radio microphone kit',asset:'AV-02',category:'Sound',totalQty:2,status:'Out',allocations:[{jobId:'job1',qty:1,date:d(6),endDate:d(7)}]}];
  data.jobs=[{id:'job1',name:'Summer Garden Party',date:d(6),status:'Open'},{id:'job2',name:'Village Fete',date:d(13),status:'Open'}];
  const L=(name,qty)=>({id:name,name,qty});
  data.events=[{id:'e1',name:'Summer Garden Party',date:d(6),onsiteDate:d(5),endDate:d(7),avJobId:'job1',status:'Booked',progress:'Booked',userIds:['u1','u2','u3'],vanIds:['v1'],what3words:'demo.location.here',notes:'Demo job. Park behind the main house.',customer:{name:'Demo Customer',company:'',phone:'',email:''},sections:{marquee:[L('Roof beam',6),L('Leg upright',8),L('Roof sheet',3)],portaloo:[],power:[L('32A extension lead',4)],furniture:[L('Folding chair',60),L('Trestle table',10)],av:[],paChillers:[]},categoryStatuses:{},equipmentHistory:[]},
  {id:'e2',name:'Village Fete',date:d(13),endDate:d(13),avJobId:'job2',status:'Booked',progress:'Booked',userIds:['u2'],vanIds:['v2'],what3words:'',notes:'',customer:{name:'Demo Customer'},sections:{marquee:[],portaloo:[],power:[L('Generator',1)],furniture:[],av:[],paChillers:[]},categoryStatuses:{},equipmentHistory:[]}];
  render();showPage('events');});
 await p.waitForTimeout(600);return {b,p}};
