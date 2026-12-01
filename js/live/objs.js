// Keeps the sketch (a list of shapes) and a shared Y.Map identical. Each shape has its own id,
// so two people drawing at once never overwrite each other.
import {cleanObj} from './validate.js';
export function bindObjs(AQ,doc,ymap,origin){
  const known=new Map(); // oid -> json that is already in the shared map
  const strip=o=>{const r={};for(const k in o)if(k!=='s')r[k]=o[k];return r};
  function push(){
    const list=AQ.state().objs,seen=new Set();
    doc.transact(()=>{
      for(const o of list){
        if(!o||typeof o!=='object')continue;
        if(!o.oid)o.oid=AQ.rid(12);
        if(!o.ts)o.ts=Date.now();
        seen.add(o.oid);
        if(o.t==='pen'&&known.has(o.oid))continue; // finished strokes never change
        const j=JSON.stringify(strip(o));
        if(known.get(o.oid)!==j){ymap.set(o.oid,j);known.set(o.oid,j)}
      }
      for(const k of Array.from(ymap.keys()))if(!seen.has(k)){ymap.delete(k);known.delete(k)}
    },origin);
  }
  function pull(){
    const old=new Map(AQ.state().objs.filter(o=>o&&o.oid).map(o=>[o.oid,o])),arr=[],ids=[];
    ymap.forEach((v,k)=>{
      if(known.get(k)===v&&old.has(k)){arr.push(old.get(k));ids.push(k);return}
      let o;try{o=JSON.parse(v)}catch{return}
      const c=cleanObj(o,k);if(c){arr.push(c);ids.push(k);known.set(k,v)}
    });
    for(const k of Array.from(known.keys()))if(!ymap.has(k))known.delete(k);
    arr.sort((a,b)=>a.ts-b.ts||(a.oid<b.oid?-1:1));
    AQ.setObjs(arr);
    return ids;
  }
  return {push,pull};
}
