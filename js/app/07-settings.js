"use strict";
/* ---------- settings ---------- */
$('#s-save').onclick=async function(){
  var t=$('#s-theme').value,pw=$('#s-pw').value;
  if(pw&&pw.length<8){toast('Password needs at least 8 characters');return}
  sv('aq_theme',t);theme(t);var nm=$('#s-name').value.trim()||me.name;
  if(sb){var d={data:{name:nm}};if(pw)d.password=pw;var r=await sb.auth.updateUser(d);if(r.error){toast(r.error.message);return}$('#s-pw').value=''}
  me.name=nm;toast('Settings saved');if(presenceChannel){try{presenceChannel.track({id:me.id,name:me.name,color:colorFor(me.id),ts:Date.now()})}catch(e){}}
};
$('#s-theme').onchange=function(){theme(this.value)};
$('#s-out').onclick=function(){try{localStorage.removeItem(dkey())}catch(e){}presenceStop();me=null;sv('aq_draft',null);cur=blank();go('landing');if(sb)sb.auth.signOut()};
function two(id,message,fn){$(id).onclick=function(){var b=this;if(!armed[id]){armed[id]=1;b.dataset.o=b.textContent;b.textContent='Tap again to confirm';setTimeout(function(){armed[id]=0;b.textContent=b.dataset.o},3000)}else{armed[id]=0;b.textContent=b.dataset.o;fn();toast(message)}}}
two('#s-clr','All canvases deleted',function(){if(sb&&me)sb.from(T).delete().eq('user_id',me.id)});
