// Everything that arrives from another person is treated as untrusted and rebuilt field by field.
import {clip,num} from './util.js';
const TYPES=['pen','box','circ','arrow','sticky'];
const C=1e6;
export function cleanObj(o,oid){
  if(!o||typeof o!=='object'||!TYPES.includes(o.t))return null;
  const r={t:o.t,oid,ts:num(o.ts,0,9e15,0),wd:num(o.wd,.1,60,2.5)};
  if(o.t==='pen'){
    if(!Array.isArray(o.p))return null;
    r.p=o.p.slice(0,5000).map(p=>Array.isArray(p)?[num(p[0],-C,C),num(p[1],-C,C)]:null).filter(Boolean);
    if(r.p.length<2)return null;
  }else if(o.t==='arrow'){
    r.x=num(o.x,-C,C);r.y=num(o.y,-C,C);r.x2=num(o.x2,-C,C);r.y2=num(o.y2,-C,C);
  }else if(o.t==='sticky'){
    r.x=num(o.x,-C,C);r.y=num(o.y,-C,C);r.l=clip(o.l,200);
  }else{
    r.x=num(o.x,-C,C);r.y=num(o.y,-C,C);r.w=num(o.w,-C,C);r.h=num(o.h,-C,C);r.l=clip(o.l,200);
    if(o.tpl)r.tpl=1;
  }
  return r;
}
// Preview strokes (shown while someone is still drawing)
export function cleanPreview(o){
  const c=cleanObj(o,'p');if(c)return c;
  if(o&&o.t==='pen'&&Array.isArray(o.p)&&o.p.length){return {t:'pen',oid:'p',ts:0,wd:num(o.wd,.1,60,2.5),p:o.p.slice(0,5000).map(p=>Array.isArray(p)?[num(p[0],-C,C),num(p[1],-C,C)]:null).filter(Boolean)}}
  return null;
}
export function cleanPeer(p){
  if(!p||typeof p!=='object')return null;
  return {id:clip(p.id,40),name:clip(p.name,24)||'Guest',host:p.host===true};
}
