// Browser check: NODE_PATH=$(npm root -g) node tests/smoke.js   (serve the repo on :8099 first)
const {chromium}=require('playwright');
(async()=>{
  const b=await chromium.launch();let fail=0;
  for(const [name,vp] of [['desktop',{width:1280,height:800}],['phone',{width:390,height:780}]]){
    const p=await (await b.newContext({viewport:vp})).newPage(),errs=[];
    p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
    const t=Date.now();await p.goto('http://localhost:8099/index.html',{waitUntil:'load'});const ms=Date.now()-t;
    await p.waitForTimeout(800);
    const o=await p.evaluate(()=>({w:document.documentElement.scrollWidth,c:innerWidth,h1:!!document.querySelector('#hero-title')}));
    const bad=errs.filter(e=>!/supabase|fetch|Failed to/i.test(e));
    console.log(name,'load',ms+'ms','overflow',o.w-o.c,'errors',bad.length,bad[0]||'');
    if(o.w-o.c>2||bad.length||!o.h1)fail++;
  }
  await b.close();process.exit(fail?1:0);
})();
