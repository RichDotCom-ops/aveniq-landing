// Anonymous visit counter. Counts one visit per browser session: which page type, where the visit came from, and phone or desktop.
// No cookies, no IDs, no IP addresses are stored. Visit marrow.team/?me=1 once to stop counting your own visits on this browser.
(function(){
  try{
    if(location.hostname!=='marrow.team'&&location.hostname!=='www.marrow.team')return;
    var q=new URLSearchParams(location.search);
    if(q.get('me')==='1'){try{localStorage.setItem('aq_nocount','1')}catch(e){}return}
    try{if(localStorage.getItem('aq_nocount')==='1'||sessionStorage.getItem('aq_v'))return;sessionStorage.setItem('aq_v','1')}catch(e){}
    var page=q.get('live')?'live':q.get('s')?'share':'home';
    var src=(q.get('utm_source')||'').toLowerCase().replace(/[^a-z0-9.\-]/g,'').slice(0,40);
    if(!src){var r='';try{r=document.referrer?new URL(document.referrer).hostname.toLowerCase():''}catch(e){}
      r=r.replace(/^www\./,'');
      var map=[['instagram','instagram'],['tiktok','tiktok'],['google','google'],['bing','bing'],['facebook','facebook'],['fb.','facebook'],['linkedin','linkedin'],['reddit','reddit'],['t.co','x'],['twitter','x'],['x.com','x'],['youtube','youtube'],['snapchat','snapchat'],['discord','discord'],['slack','slack'],['louisville.edu','louisville.edu']];
      if(!r)src='direct';else if(/marrow\.team$/.test(r))src='internal';else{src=r.slice(0,40);for(var i=0;i<map.length;i++)if(r.indexOf(map[i][0])>-1){src=map[i][1];break}}
      if(!r&&/Instagram|FBAN|FBAV/.test(navigator.userAgent))src='instagram';
      if(!r&&/TikTok|musical_ly|BytedanceWebview/.test(navigator.userAgent))src='tiktok';}
    var K='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxncXFmbnhwdmVmandjcXl2bXh3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyNjE2MDAsImV4cCI6MjExMTgzNzYwMH0.zGf01C-BU1qDnUVNrArGkNNe87Gqshq-MJepZTR-Tsw';
    var mobile=/Mobi|Android|iPhone|iPad/.test(navigator.userAgent);
    fetch('https://lgqqfnxpvefjwcqyvmxw.supabase.co/rest/v1/morrow_visits',{method:'POST',keepalive:true,
      headers:{'Content-Type':'application/json','Prefer':'return=minimal',
        apikey:K,Authorization:'Bearer '+K},
      body:JSON.stringify({page:page,src:src,mobile:mobile})}).catch(function(){});
  }catch(e){}
})();
// Funnel steps: each counted once per browser session (same privacy rules as above: no IDs, no cookies).
(function(){
  var ok=(location.hostname==='marrow.team'||location.hostname==='www.marrow.team');
  var K='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxncXFmbnhwdmVmandjcXl2bXh3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyNjE2MDAsImV4cCI6MjExMTgzNzYwMH0.zGf01C-BU1qDnUVNrArGkNNe87Gqshq-MJepZTR-Tsw';
  var mobile=/Mobi|Android|iPhone|iPad/.test(navigator.userAgent);
  var src='';try{var q=new URLSearchParams(location.search);src=(q.get('utm_source')||'').toLowerCase().replace(/[^a-z0-9.\-]/g,'').slice(0,40);if(!src){var r=document.referrer?new URL(document.referrer).hostname.replace(/^www\./,''):'';src=r?r.slice(0,40):'direct'}}catch(e){}
  try{var s0=sessionStorage.getItem('aq_src');if(s0)src=s0;else sessionStorage.setItem('aq_src',src)}catch(e){}
  window.mtrack=function(ev){
    try{
      if(!ok||localStorage.getItem('aq_nocount')==='1')return;
      var k='aq_e_'+ev;if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,'1');
      fetch('https://lgqqfnxpvefjwcqyvmxw.supabase.co/rest/v1/morrow_events',{method:'POST',keepalive:true,
        headers:{'Content-Type':'application/json','Prefer':'return=minimal',apikey:K,Authorization:'Bearer '+K},
        body:JSON.stringify({ev:ev,src:src,mobile:mobile})}).catch(function(){});
    }catch(e){}
  };
  document.addEventListener('click',function(e){
    var a=e.target&&e.target.closest&&e.target.closest('[data-go]');if(!a)return;
    var g=a.getAttribute('data-go'),arg=a.getAttribute('data-arg');
    if(g==='app')mtrack('try_click');else if(g==='auth'&&arg==='signup')mtrack('signup_click');
  },true);
})();

