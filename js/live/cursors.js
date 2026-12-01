// Other people's pointers and the strokes they are drawing right now.
import {cleanPreview} from './validate.js';
import {throttle,clip,num,safeColor} from './util.js';
export function createCursors(AQ,send,me){
  const peers=new Map(),strokes=new Map();
  const sent=new Map(); // sid -> number of pen points already sent
  const redraw=throttle(()=>AQ.sched(),30);
  function line(cx,pts,col,wd){cx.beginPath();pts.forEach((p,i)=>i?cx.lineTo(p[0],p[1]):cx.moveTo(p[0],p[1]));cx.strokeStyle=col;cx.lineWidth=wd;cx.lineCap='round';cx.lineJoin='round';cx.stroke()}
  function preview(cx,o,col){
    const w=o.wd||2.5;
    if(o.t==='pen')line(cx,o.p,col,w);
    else if(o.t==='arrow')line(cx,[[o.x,o.y],[o.x2,o.y2]],col,w);
    else if(o.t==='box'){cx.strokeStyle=col;cx.lineWidth=w;cx.strokeRect(o.x,o.y,o.w,o.h)}
    else if(o.t==='circ'){cx.beginPath();cx.ellipse(o.x+o.w/2,o.y+o.h/2,Math.abs(o.w/2),Math.abs(o.h/2),0,0,7);cx.strokeStyle=col;cx.lineWidth=w;cx.stroke()}
  }
  function drawRemote(cx){
    const v=AQ.state(),now=Date.now();
    strokes.forEach((s,id)=>{if(now-s.t>8000){strokes.delete(id);return}cx.save();preview(cx,s.obj,s.color);cx.restore()});
    cx.save();cx.setTransform(v.dpr,0,0,v.dpr,0,0);
    peers.forEach(p=>{
      if(now-p.t>6000)return;
      const x=p.x*v.vs+v.vx,y=p.y*v.vs+v.vy;
      cx.fillStyle=p.color;cx.beginPath();cx.moveTo(x,y);cx.lineTo(x,y+17);cx.lineTo(x+5,y+13);cx.lineTo(x+10,y+22);cx.lineTo(x+13,y+20);cx.lineTo(x+8,y+12);cx.lineTo(x+14,y+12);cx.closePath();cx.fill();
      cx.font='600 11px Inter,sans-serif';const w=cx.measureText(p.name).width+12;
      cx.fillRect(x+12,y+20,w,18);cx.fillStyle='#fff';cx.textBaseline='middle';cx.textAlign='left';cx.fillText(p.name,x+18,y+29);
    });
    cx.restore();
  }
  function onCursor(m,who){
    if(!m||!who)return;
    peers.set(who.id,{name:who.name,color:who.color,x:num(m.x,-1e6,1e6),y:num(m.y,-1e6,1e6),t:Date.now()});
    redraw();
  }
  function onStroke(m,who){
    if(!m||!who||typeof m.sid!=='string'||m.sid.length>40)return;
    if(m.end){setTimeout(()=>{strokes.delete(m.sid);redraw()},500);return}
    let s=strokes.get(m.sid);
    if(Array.isArray(m.add)){
      if(!s)s={obj:{t:'pen',wd:num(m.wd,.1,60,2.5),p:[]},color:who.color,t:0};
      for(const p of m.add.slice(0,400))if(Array.isArray(p)&&s.obj.p.length<5000)s.obj.p.push([num(p[0],-1e6,1e6),num(p[1],-1e6,1e6)]);
      s.t=Date.now();strokes.set(m.sid,s);
    }else if(m.obj){
      const c=cleanPreview(m.obj);if(!c)return;
      strokes.set(m.sid,{obj:c,color:who.color,t:Date.now()});
    }
    redraw();
  }
  function dropStroke(oid){if(strokes.delete(oid))redraw()}
  // ---- local side
  const sendCursor=throttle((x,y)=>send('cur',{x,y}),50);
  const sendDrag=throttle(()=>{
    const dr=AQ.state().dr;if(!dr)return;
    if(!dr.oid)dr.oid=AQ.rid(12);
    if(dr.t==='pen'){
      const from=sent.get(dr.oid)||0;if(dr.p.length<=from)return;
      send('stk',{sid:dr.oid,wd:dr.wd,add:dr.p.slice(from,from+300)});sent.set(dr.oid,Math.min(dr.p.length,from+300));
    }else{
      send('stk',{sid:dr.oid,obj:{t:dr.t,x:dr.x,y:dr.y,w:dr.w,h:dr.h,x2:dr.x2,y2:dr.y2,wd:dr.wd}});
    }
  },60);
  let lastSid='';
  function attach(cv){
    const move=e=>{const w=AQ.toWorld(e);sendCursor(w[0],w[1]);const d=AQ.state().dr;if(d){sendDrag();lastSid=d.oid||lastSid}};
    const end=()=>{if(lastSid){send('stk',{sid:lastSid,end:1});sent.delete(lastSid);lastSid=''}};
    cv.addEventListener('pointermove',move);cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end);
    return ()=>{cv.removeEventListener('pointermove',move);cv.removeEventListener('pointerup',end);cv.removeEventListener('pointercancel',end)};
  }
  return {drawRemote,onCursor,onStroke,dropStroke,attach,forget(id){peers.delete(id)},clear(){peers.clear();strokes.clear()}};
}
