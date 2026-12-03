"use strict";
/* ---------- share ---------- */
function rid(n){var a=new Uint8Array(n),s='',c='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';crypto.getRandomValues(a);a.forEach(function(x){s+=c.charAt(x%62)});return s}
$('#sl').onclick=async function(){
  if(!cur.plan)await organize();if(!cur.plan)return;
  if(!sb){toast('Sharing works on the live site');return}
  if(!cur.shareId){cur.shareId=rid(12);cur.shareKey=rid(24)}
  var title=$('#title').value.trim()||'Meeting plan',id=cur.shareId,key=cur.shareKey,plan=sanitizePlan(cur.plan);
  persist();var url=location.origin+location.pathname+'?s='+id;var ok=false;
  for(var n=0;n<3&&!ok;n++){try{var r=await sbA.rpc('aveniq_cv_save_share',{p_id:id,p_key:key,p_title:title,p_plan:plan});if(!r.error)ok=true;else await new Promise(function(ok){setTimeout(ok,1500)})}catch(e){await new Promise(function(ok){setTimeout(ok,1500)})}}
  if(!ok){toast('Link could not go live. Tap Share Link again.');return}
  if(navigator.share){navigator.share({title:title,url:url}).catch(function(){copy(url,'Link copied.')})}else copy(url,'Link copied. Anyone with it can view this plan.');
};
async function shareView(){
  var m=location.search.match(/[?&]s=([A-Za-z0-9]{8,24})/);if(!m)return;
  go('share');$('#sh-t').textContent='Loading…';$('#sh-b').innerHTML='';
  var r;try{r=sb?await sbA.rpc('aveniq_cv_get_share',{p_id:m[1]}):{error:1}}catch(e){r={error:1}}
  if(r.error||!r.data||!r.data.length){$('#sh-t').textContent='Link not found';$('#sh-b').innerHTML='<p class="empty">This plan doesn’t exist, was removed, or couldn’t be loaded.</p>';return}
  $('#sh-t').textContent=toStr(r.data[0].title)||'Meeting plan';$('#sh-b').innerHTML=html(r.data[0].plan,1);document.title=(toStr(r.data[0].title)||'Plan')+' · Morrow';
}
