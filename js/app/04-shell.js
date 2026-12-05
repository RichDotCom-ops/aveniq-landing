"use strict";
/* ---------- fullscreen ---------- */
function enterFs(){if(isFs)return;isFs=true;fsPrevTab=tab;var z=$('#zs');$$('.z').forEach(function(x){x.classList.remove('fs')});z.classList.add('fs');document.body.classList.add('fs-open');var b=$('#fs');b.classList.add('on');b.setAttribute('aria-pressed','true');b.innerHTML='<svg class="i"><use href="#i-collapse"/></svg>';requestAnimationFrame(function(){fit();setTimeout(fit,120)});if(z.requestFullscreen){try{z.requestFullscreen().catch(function(){})}catch(e){}}}
function exitFs(){if(!isFs)return;isFs=false;$('#zs').classList.remove('fs');document.body.classList.remove('fs-open');var b=$('#fs');b.classList.remove('on');b.setAttribute('aria-pressed','false');b.innerHTML='<svg class="i"><use href="#i-expand"/></svg>';if(document.fullscreenElement&&document.exitFullscreen){try{document.exitFullscreen().catch(function(){})}catch(e){}}setTab(fsPrevTab);requestAnimationFrame(function(){fit();setTimeout(fit,120)})}
$('#fs').onclick=function(){isFs?exitFs():enterFs()};
document.addEventListener('fullscreenchange',function(){if(!document.fullscreenElement&&isFs)exitFs()});

function go(v,arg){
  if(v==='app'&&window.mtrack)mtrack('app_open');
  stopRecording();if(isFs)exitFs();
  if((v==='dash'||v==='set')&&!me){v='auth';arg='login'}
  if(v!=='share'&&/[?&]s=/.test(location.search))try{history.replaceState(null,'',location.pathname)}catch(e){}
  $$('.view').forEach(function(e){e.classList.remove('on')});
  view=v;var target=$('#v-'+v);if(!target)return;target.classList.add('on');window.scrollTo(0,0);nav();
  if(v==='auth')setMode(arg||'login');
  if(v==='dash')dash();
  if(v==='set'){$('#s-name').value=me.name;$('#s-email').value=me.email;$('#s-theme').value=g('aq_theme','system');$('#s-pw').value=''}
  if(v==='app'){openApp(arg);setTab(tab);presenceInit();if(H.enter)H.enter()}else{renderPresence()}
}
document.addEventListener('click',function(e){
  var t=e.target.closest('[data-go]');if(t){e.preventDefault();go(t.dataset.go,t.dataset.arg);return}
  var a=e.target.closest('a[href^="#"]');if(a&&view!=='landing'&&a.getAttribute('href')!=='#')go('landing');
  if(!e.target.closest('.mw'))$('#menu').classList.remove('on');
});
