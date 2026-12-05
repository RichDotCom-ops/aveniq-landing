"use strict";
/* ---------- accounts ---------- */
function msg(t,ok){var e=$('#a-err');e.textContent=toStr(t);e.style.color=ok?'var(--g)':'var(--r)'}
function setMode(m){
  mode=m;var r=m==='reset';
  $('.tabs').style.display=r?'none':'flex';
  $('#t-login').className=m==='login'?'on':'';$('#t-signup').className=m==='signup'?'on':'';
  $('#nmw').style.display=m==='signup'?'block':'none';
  $('#emw').style.display=r?'none':'block';
  $('#forgot').style.display=m==='login'?'inline':'none';
  $('#a-go').textContent=r?'Set new password':m==='signup'?'Create account':'Log in';msg('');
  var hh=$('#auth-h'),ss=$('#auth-s');if(hh){hh.textContent=r?'Choose a new password':m==='signup'?'Create your account':'Welcome back';ss.textContent=r?'Pick something you have not used before.':m==='signup'?'Free to start. No credit card.':'Log in to open your canvases.'}
  $('#a-pw').autocomplete=m==='login'?'current-password':'new-password';meter();
}
$('#t-login').onclick=function(){setMode('login')};
$('#t-signup').onclick=function(){setMode('signup')};
$('#forgot').onclick=async function(){var em=$('#a-email').value.trim();if(!/^\S+@\S+\.\S+$/.test(em)){msg('Type your email above first.');return}if(!sb){msg('Accounts work on the live site.');return}var r=await sb.auth.resetPasswordForEmail(em,{redirectTo:location.origin+location.pathname});r.error?msg(r.error.message):msg('Reset link sent. Check your email.',1)};
var fails=0,lockUntil=0;
$('#a-go').onclick=async function(){
  if(!sb){msg('Accounts work on the live site, not in this preview.');return}
  var em=$('#a-email').value.trim().toLowerCase(),pw=$('#a-pw').value,b=this,r;
  if(mode!=='reset'&&!/^\S+@\S+\.\S+$/.test(em)){msg('Enter a valid email.');return}
  if(pw.length<8){msg('Password needs at least 8 characters.');return}
  if(mode==='signup'&&!(/[A-Za-z]/.test(pw)&&/\d/.test(pw))){msg('Use both letters and numbers in your password.');return}
  if(Date.now()<lockUntil){msg('Too many tries. Wait '+Math.ceil((lockUntil-Date.now())/1000)+' seconds.');return}
  var lab=b.textContent;b.textContent='Please wait…';b.disabled=true;msg('');
  try{
    if(mode==='reset'){r=await sb.auth.updateUser({password:pw});if(!r.error){toast('Password updated');go('dash')}}
    else if(mode==='signup'){r=await sb.auth.signUp({email:em,password:pw,options:{data:{name:$('#a-name').value.trim()},emailRedirectTo:location.origin+location.pathname}});if(!r.error&&window.mtrack)mtrack('signup');if(!r.error&&!r.data.session){msg('Check your email to confirm your account, then log in.',1);b.disabled=false;b.textContent=lab;return}}
    else r=await sb.auth.signInWithPassword({email:em,password:pw});
  }catch(e){r={error:{message:'Network problem. Try again.'}}}
  b.disabled=false;b.textContent=lab;
  if(r.error){if(++fails>=5){lockUntil=Date.now()+60000;fails=0}msg(r.error.message);return}
  if(mode==='reset')return;
  setUser(r.data.user);$('#a-pw').value='';
  if(cur&&cur.pending){cur.pending=0;go('app','keep');saveDoc()}else go('dash');
};

function meter(){
  var m=$('#pw-meter'),v=$('#a-pw').value;if(!m)return;
  if(mode==='login'||!v){m.hidden=true;return}
  m.hidden=false;var sc=0;if(v.length>=8)sc++;if(/[A-Za-z]/.test(v)&&/\d/.test(v))sc++;if(v.length>=12)sc++;if(/[^A-Za-z0-9]/.test(v)&&/[A-Z]/.test(v))sc++;
  var bars=m.querySelectorAll('i');for(var i=0;i<4;i++)bars[i].className=i<sc?'on s'+sc:'';
  $('#pw-txt').textContent=['Too short','Weak','Okay','Good','Strong'][sc];
}
$('#a-pw').addEventListener('input',meter);
$('#pw-eye').onclick=function(){var p=$('#a-pw'),show=p.type==='password';p.type=show?'text':'password';this.setAttribute('aria-label',show?'Hide password':'Show password');this.classList.toggle('on',show)};
['#a-email','#a-pw','#a-name'].forEach(function(s){$(s).addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();$('#a-go').click()}})});
