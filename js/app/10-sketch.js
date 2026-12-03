"use strict";
/* ---------- sketch ---------- */
var cv=$('#cv'),cx=cv.getContext('2d');
function fit(){var r=cv.getBoundingClientRect();if(!r.width||!r.height)return;dpr=window.devicePixelRatio||1;cv.width=r.width*dpr;cv.height=r.height*dpr;draw()}
window.addEventListener('resize',function(){if(view==='app')fit()});
if(window.ResizeObserver)new ResizeObserver(function(){if(view==='app')fit()}).observe(document.querySelector('.bw'));
function ink(){return getComputedStyle(document.documentElement).getPropertyValue('--ink').trim()||'#000'}
function wrap(t,x,y,w,lh){var s=toStr(t);var ws=s.split(' '),l='',ls=[];ws.forEach(function(wd){var n=l?l+' '+wd:wd;if(cx.measureText(n).width>w&&l){ls.push(l);l=wd}else l=n});ls.push(l);ls.forEach(function(s,i){cx.fillText(s,x,y+i*lh)})}
function one(o){
  if(!o||typeof o!=='object')return;
  var c=inkc||ink();cx.strokeStyle=c;cx.fillStyle=c;cx.lineWidth=o.wd||2.5;cx.lineCap='round';cx.lineJoin='round';cx.font='600 14px Inter,sans-serif';cx.textAlign='center';cx.textBaseline='middle';
  if(o.t==='pen'&&Array.isArray(o.p)){cx.beginPath();o.p.forEach(function(p,i){i?cx.lineTo(p[0],p[1]):cx.moveTo(p[0],p[1])});cx.stroke()}
  else if(o.t==='box'){cx.beginPath();cx.roundRect?cx.roundRect(o.x,o.y,o.w,o.h,8):cx.rect(o.x,o.y,o.w,o.h);cx.stroke();if(o.l)wrap(o.l,o.x+o.w/2,o.y+o.h/2,Math.abs(o.w)-12,17)}
  else if(o.t==='circ'){cx.beginPath();cx.ellipse(o.x+o.w/2,o.y+o.h/2,Math.abs(o.w/2),Math.abs(o.h/2),0,0,7);cx.stroke();if(o.l)wrap(o.l,o.x+o.w/2,o.y+o.h/2,Math.abs(o.w)*.7,17)}
  else if(o.t==='arrow'){var a=Math.atan2(o.y2-o.y,o.x2-o.x);cx.beginPath();cx.moveTo(o.x,o.y);cx.lineTo(o.x2,o.y2);cx.moveTo(o.x2-14*Math.cos(a-.45),o.y2-14*Math.sin(a-.45));cx.lineTo(o.x2,o.y2);cx.lineTo(o.x2-14*Math.cos(a+.45),o.y2-14*Math.sin(a+.45));cx.stroke()}
  else if(o.t==='sticky'){cx.save();cx.fillStyle='#fff3a3';cx.shadowColor='rgba(0,0,0,.2)';cx.shadowBlur=8;cx.shadowOffsetY=3;cx.fillRect(o.x,o.y,130,96);cx.restore();cx.fillStyle='#2a2400';cx.textAlign='left';cx.textBaseline='top';wrap(o.l,o.x+10,o.y+10,110,17)}
}
function draw(){inkc=ink();cx.setTransform(dpr,0,0,dpr,0,0);cx.clearRect(0,0,cv.width,cv.height);cx.setTransform(dpr*vscale,0,0,dpr*vscale,dpr*vx,dpr*vy);objs.forEach(one);if(dr)one(dr);if(H.drawRemote)H.drawRemote(cx);updateZoomLabel()}
function bb(o){if(!o||typeof o!=='object')return[0,0,0,0];if(o.t==='pen'&&Array.isArray(o.p)&&o.p.length){var xs=o.p.map(function(p){return p[0]}),ys=o.p.map(function(p){return p[1]});return[Math.min.apply(0,xs),Math.min.apply(0,ys),Math.max.apply(0,xs),Math.max.apply(0,ys)]}if(o.t==='arrow')return[Math.min(o.x,o.x2),Math.min(o.y,o.y2),Math.max(o.x,o.x2),Math.max(o.y,o.y2)];if(o.t==='sticky')return[o.x,o.y,o.x+130,o.y+96];return[Math.min(o.x,o.x+o.w),Math.min(o.y,o.y+o.h),Math.max(o.x,o.x+o.w),Math.max(o.y,o.y+o.h)]}
function hit(o,x,y){if(!o)return false;if(o.t==='pen'&&Array.isArray(o.p))return o.p.some(function(p){return Math.abs(p[0]-x)<9/vscale&&Math.abs(p[1]-y)<9/vscale});var b=bb(o);var pad=6/vscale;return x>=b[0]-pad&&x<=b[2]+pad&&y>=b[1]-pad&&y<=b[3]+pad}
function toWorld(e){var r=cv.getBoundingClientRect();var sx=e.clientX-r.left,sy=e.clientY-r.top;return[(sx-vx)/vscale,(sy-vy)/vscale]}
function toScreen(x,y){return[x*vscale+vx,y*vscale+vy]}
function updateZoomLabel(){var p=Math.round(vscale*100);$('#zoom-pct').textContent=p+'%'}
function zoomAt(sx,sy,factor){var wx=(sx-vx)/vscale,wy=(sy-vy)/vscale;var ns=Math.max(MINSCALE,Math.min(MAXSCALE,vscale*factor));vx=sx-wx*ns;vy=sy-wy*ns;vscale=ns;draw()}
function resetView(){vx=0;vy=0;vscale=1;draw()}
$('#zoom-in').onclick=function(){var r=cv.getBoundingClientRect();zoomAt(r.width/2,r.height/2,1.25)};
$('#zoom-out').onclick=function(){var r=cv.getBoundingClientRect();zoomAt(r.width/2,r.height/2,1/1.25)};
$('#zoom-reset').onclick=resetView;
function ask(x,y,cb){var i=document.createElement('input'),d=0;i.className='ask';var s=toScreen(x,y);i.style.left=Math.max(4,Math.min(s[0],cv.clientWidth-160))+'px';i.style.top=Math.max(4,Math.min(s[1],cv.clientHeight-40))+'px';i.placeholder='Label, then Enter';document.querySelector('.bw').appendChild(i);i.focus();function done(){if(d)return;d=1;var v=toStr(i.value.trim());i.remove();cb(v);draw();changed()}i.onkeydown=function(e){if(e.key==='Enter')done();if(e.key==='Escape'){i.value='';done()}};i.onblur=done}
$$('.tb[data-t]').forEach(function(b){b.onclick=function(){tool=b.dataset.t;$$('.tb[data-t]').forEach(function(x){x.classList.toggle('on',x===b)})}});
$('#undo').onclick=function(){objs.pop();draw();changed()};
$('#clr').onclick=function(){objs.length=0;draw();changed();toast('Canvas cleared')};
$$('#cv-size button').forEach(function(b){b.onclick=function(){brush=parseFloat(b.dataset.size)||2.5;$$('#cv-size button').forEach(function(x){x.classList.toggle('on',x===b)})}});
cv.addEventListener('pointerdown',function(e){
  cv.setPointerCapture(e.pointerId);var w=toWorld(e);
  if(tool==='pan'||spaceDown||e.button===1||e.button===2||e.shiftKey){pan={sx:e.clientX,sy:e.clientY,ox:vx,oy:vy};return}
  if(tool==='erase'){for(var i=objs.length-1;i>=0;i--)if(hit(objs[i],w[0],w[1])){objs.splice(i,1);break}draw();changed();return}
  if(tool==='sticky'){var s={t:'sticky',x:w[0]-65,y:w[1]-48,l:''};ask(s.x,s.y,function(v){if(v){s.l=v;objs.push(s)}});return}
  if(tool==='pen'){inkc=ink();dr={t:'pen',p:[w],wd:brush/vscale};seg(w,[w[0]+.01,w[1]+.01]);return}
  dr=tool==='arrow'?{t:'arrow',x:w[0],y:w[1],x2:w[0],y2:w[1],wd:brush/vscale}:{t:tool,x:w[0],y:w[1],w:0,h:0,l:'',s:w,wd:brush/vscale};
});
function seg(a,b){cx.save();cx.setTransform(dpr*vscale,0,0,dpr*vscale,dpr*vx,dpr*vy);cx.strokeStyle=inkc;cx.lineWidth=brush/vscale;cx.lineCap='round';cx.beginPath();cx.moveTo(a[0],a[1]);cx.lineTo(b[0],b[1]);cx.stroke();cx.restore()}
function sched(){if(raf)return;raf=requestAnimationFrame(function(){raf=0;draw()})}
cv.addEventListener('pointermove',function(e){
  if(pan){vx=pan.ox+(e.clientX-pan.sx);vy=pan.oy+(e.clientY-pan.sy);sched();return}
  if(!dr)return;
  if(dr.t==='pen'){var ev=(e.getCoalescedEvents&&e.getCoalescedEvents())||[];if(!ev.length)ev=[e];ev.forEach(function(x){var p=toWorld(x);seg(dr.p[dr.p.length-1],p);dr.p.push(p)});return}
  var w=toWorld(e);if(dr.t==='arrow'){dr.x2=w[0];dr.y2=w[1]}else{dr.w=w[0]-dr.x;dr.h=w[1]-dr.y}sched();
});
function up(){if(pan){pan=null;return}if(!dr)return;var o=dr;dr=null;if(o.t==='pen'){if(o.p.length>2)objs.push(o)}else if(o.t==='arrow'){if(Math.hypot(o.x2-o.x,o.y2-o.y)>12/vscale)objs.push(o)}else if(Math.abs(o.w)>16/vscale&&Math.abs(o.h)>16/vscale){objs.push(o);ask(o.x+o.w/2-60/vscale,o.y+o.h/2-14/vscale,function(v){o.l=v})}draw();changed()}
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
cv.addEventListener('contextmenu',function(e){e.preventDefault()});
cv.addEventListener('wheel',function(e){e.preventDefault();
  if(e.ctrlKey||e.metaKey){var r=cv.getBoundingClientRect();zoomAt(e.clientX-r.left,e.clientY-r.top,e.deltaY<0?1.08:1/1.08);return} /* pinch or Ctrl+scroll zooms */
  var dx=e.shiftKey&&!e.deltaX?e.deltaY:e.deltaX,dy=e.shiftKey&&!e.deltaX?0:e.deltaY;vx-=dx;vy-=dy;sched() /* plain scroll moves around */
},{passive:false});
var pinch=null;
cv.addEventListener('touchstart',function(e){if(e.touches.length===2){var t1=e.touches[0],t2=e.touches[1];pinch={d:Math.hypot(t1.clientX-t2.clientX,t1.clientY-t2.clientY),scale:vscale}}},{passive:true});
cv.addEventListener('touchmove',function(e){if(pinch&&e.touches.length===2){e.preventDefault();var t1=e.touches[0],t2=e.touches[1];var d=Math.hypot(t1.clientX-t2.clientX,t1.clientY-t2.clientY);var r=cv.getBoundingClientRect();var sx=(t1.clientX+t2.clientX)/2-r.left,sy=(t1.clientY+t2.clientY)/2-r.top;var target=pinch.scale*(d/pinch.d);var ns=Math.max(MINSCALE,Math.min(MAXSCALE,target));var wx=(sx-vx)/vscale,wy=(sy-vy)/vscale;vx=sx-wx*ns;vy=sy-wy*ns;vscale=ns;sched()}},{passive:false});
cv.addEventListener('touchend',function(){pinch=null},{passive:true});
document.addEventListener('keydown',function(e){if(view!=='app')return;if(e.code==='Space'&&!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)){spaceDown=true;cv.style.cursor='grab';e.preventDefault()}});
document.addEventListener('keyup',function(e){if(e.code==='Space'){spaceDown=false;cv.style.cursor='crosshair'}});
