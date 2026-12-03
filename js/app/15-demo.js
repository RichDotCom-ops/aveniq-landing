"use strict";
/* ---------- guest demo: a taste of the canvas, then a nudge to sign up ---------- */
var DEMO_NOTES='Launch sync - Friday\n\nDecision: ship the beta to 20 teams on Monday.\nDecision: keep pricing free until January.\n\nAction: Sam to finish the onboarding checklist by Thursday.\nAction: Priya to write the launch email.\nAction: Lee to test sign-up on phones.\n\nBlocker: waiting on legal to approve the privacy page.';
function demoOn(){return !me&&view==='app'}
function demoSync(){
  var on=demoOn();document.body.classList.toggle('demo',on);
  var b=$('#demo-bar');if(b)b.hidden=!on;
  var s=$('#save');if(s){var sp=s.querySelector('span');if(sp)sp.textContent=on?'Sign up to save':'Save'}
}
function demoSeed(){
  if(me||(cur&&(cur.notes||'').trim()))return;
  cur.title='Launch sync (demo)';$('#title').value=cur.title;
  $('#notes').value=DEMO_NOTES;cur.notes=DEMO_NOTES;
  organize(1,1);
}
var _go=go;go=function(v,a){_go(v,a);demoSync();if(v==='app'&&demoOn())demoSeed()};
$('#demo-up').onclick=function(){cur.pending=1;save();go('auth','signup')};
$('#demo-in').onclick=function(){cur.pending=1;save();go('auth','login')};
var _demoN=0;
document.addEventListener('input',function(e){
  if(!demoOn()||!e.target.closest('#v-app'))return;
  if(++_demoN===25)toast('Liking it? Sign up free to save your canvas.');
});
