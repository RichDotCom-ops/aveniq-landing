"use strict";
/* ---------- boot ---------- */
var dft=g('aq_draft',null);
if(dft&&((toStr(dft.notes).trim())||(Array.isArray(dft.objs)&&dft.objs.length)||toStr(dft.title).trim())){cur=dft;cur.plan=sanitizePlan(cur.plan);if(cur.id&&!/^[0-9a-f-]{36}$/.test(cur.id))cur.id=null;$('#open0').innerHTML='Resume your canvas '+ic('arrow')}else cur=blank();

$('#notes').oninput=function(){changed()};
$('#title').oninput=function(){persist()};
$('#nclr').onclick=function(){$('#notes').value='';changed()};
two('#wipe','Canvas cleared',function(){$('#menu').classList.remove('on');cur=blank();fill()});
$('#more').onclick=function(e){e.stopPropagation();$('#menu').classList.toggle('on')};
$$('#tabbar [data-tab]').forEach(function(b){b.onclick=function(){setTab(b.dataset.tab)}});
$('#org2').onclick=async function(){await organize();if(cur.plan)setTab('plan',1)};
setTab('notes');
$('#auto').checked=autoOn;$('#auto').onchange=function(){autoOn=this.checked;sv('aq_auto',autoOn);if(autoOn)auto()};

var TPL={
  sync:{t:'Meeting sync',n:'Decision: \nAction: \nBlocker: ',s:['Updates','Discuss','Decide','Assign owners']},
  bug:{t:'Bug fix plan',n:'Blocker: \nAction: Reproduce the bug\nAction: Find the root cause\nAction: Write the fix\nAction: Test on phone and desktop\nAction: Ship it',s:['Reproduce','Root cause','Fix','Test','Ship']},
  kick:{t:'Project kickoff',n:'Decision: \nAction: \nBlocker: ',s:['Goal','Tasks','Owners','Launch']}
};
function tplShapes(L){var bw=document.querySelector('.bw'),W=bw.clientWidth||340,H=bw.clientHeight||420,cols=W<520?2:L.length,rows=Math.ceil(L.length/cols),gx=24,w=Math.min(150,(W-gx*(cols+1))/cols),h=54,gy=Math.max(16,Math.min(70,(H-60-rows*h)/rows)),o=[],pos=[];L.forEach(function(l,i){var x=gx+(i%cols)*(w+gx),y=30+Math.floor(i/cols)*(h+gy);pos.push([x,y]);o.push({t:'box',x:x,y:y,w:w,h:h,l:toStr(l),tpl:1})});for(var i=0;i<L.length-1;i++){var a=pos[i],b=pos[i+1];o.push(Math.floor(i/cols)===Math.floor((i+1)/cols)?{t:'arrow',x:a[0]+w,y:a[1]+h/2,x2:b[0],y2:b[1]+h/2}:{t:'arrow',x:a[0]+w/2,y:a[1]+h,x2:b[0]+w/2,y2:b[1]})}return o}
function tplShow(){$('#tpls').style.display=(!$('#notes').value.trim()&&!objs.length)?'flex':'none'}
$('#tpls').onclick=function(e){var k=e.target.dataset.tpl;if(!k)return;var t=TPL[k];cur.title=t.t;cur.notes=t.n;cur.objs=tplShapes(t.s);fill();draw();changed()};
document.addEventListener('keydown',function(e){
  if(view!=='app')return;
  var m=e.metaKey||e.ctrlKey,typing=/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName),k=(e.key||'').toLowerCase();
  if(e.key==='Escape'){if(isFs){e.preventDefault();exitFs();return}if(recording){e.preventDefault();stopRecording();return}}
  if(k==='f'&&!m&&!typing&&!e.altKey){e.preventDefault();isFs?exitFs():enterFs();return}
  if(k==='h'&&!m&&!typing&&!e.altKey){var pb=$('.tb[data-t="pan"]');if(pb)pb.click();return}
  if((k==='+'||k==='=')&&!typing){e.preventDefault();var r=cv.getBoundingClientRect();zoomAt(r.width/2,r.height/2,1.25);return}
  if(k==='-'&&!typing){e.preventDefault();var r2=cv.getBoundingClientRect();zoomAt(r2.width/2,r2.height/2,1/1.25);return}
  if(k==='0'&&!typing){e.preventDefault();resetView();return}
  if(m&&k==='enter'){e.preventDefault();organize();if(cur.plan)setTab('plan',1);return}
  if(m&&k==='s'){e.preventDefault();$('#save').click();return}
  if(m&&k==='z'&&!typing){e.preventDefault();$('#undo').click();return}
  if(m||e.altKey||typing)return;
  var t={'1':'pen','2':'box','3':'circ','4':'arrow','5':'sticky','6':'erase'}[k];
  if(t){var b=$('.tb[data-t="'+t+'"]');if(b)b.click()}
});
tplShow();
if(sb){sb.auth.getSession().then(function(r){var u=r.data.session&&r.data.session.user;setUser(u);if(u&&view==='landing'&&!/[?&]s=/.test(location.search))go('dash')});sb.auth.onAuthStateChange(function(ev,s){setUser(s&&s.user);if(ev==='PASSWORD_RECOVERY')go('auth','reset')})}
nav();shareView();
