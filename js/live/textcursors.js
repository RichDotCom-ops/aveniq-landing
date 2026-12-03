// Other people's carets and selections inside the notes text, anchored with Yjs relative positions
// so they stay in the right place while text is edited around them.
import {throttle,safeColor} from './util.js';
const PROPS=['boxSizing','width','paddingTop','paddingRight','paddingBottom','paddingLeft','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth','fontFamily','fontSize','fontWeight','fontStyle','letterSpacing','lineHeight','textTransform','textIndent','tabSize','whiteSpace','wordWrap','overflowWrap','wordBreak'];
export function createTextCursors(AQ,Y,doc,ytext,send){
  const ta=AQ.$('#notes'),host=ta.parentNode;
  const layer=document.createElement('div');layer.className='tc-layer';layer.setAttribute('aria-hidden','true');
  const inner=document.createElement('div');inner.className='tc-in';layer.appendChild(inner);host.appendChild(layer);
  const mirror=document.createElement('div');mirror.className='tc-mirror';mirror.setAttribute('aria-hidden','true');document.body.appendChild(mirror);
  const peers=new Map(); // id -> {name,color,a,b,t}
  function place(){
    layer.style.left=ta.offsetLeft+ta.clientLeft+'px';layer.style.top=ta.offsetTop+ta.clientTop+'px';
    layer.style.width=ta.clientWidth+'px';layer.style.height=ta.clientHeight+'px';
    inner.style.transform='translateY('+(-ta.scrollTop)+'px)';
  }
  function syncMirror(){
    const cs=getComputedStyle(ta);
    PROPS.forEach(p=>{mirror.style[p]=cs[p]});
    mirror.style.width=ta.clientWidth+'px';mirror.style.paddingTop=cs.paddingTop;mirror.style.borderWidth='0';
    mirror.style.whiteSpace='pre-wrap';mirror.style.overflowWrap='break-word';
  }
  // text before index a, a span for a..b, then the rest: rects come from the span
  function measure(a,b){
    const v=ta.value;a=Math.max(0,Math.min(a,v.length));b=Math.max(a,Math.min(b,v.length));
    mirror.textContent='';
    mirror.appendChild(document.createTextNode(v.slice(0,a)));
    const mid=document.createElement('span');mid.textContent=v.slice(a,b)||'​';mirror.appendChild(mid);
    mirror.appendChild(document.createTextNode(v.slice(b)||'​'));
    const base=mirror.getBoundingClientRect();
    const rects=[...mid.getClientRects()].map(r=>({x:r.left-base.left,y:r.top-base.top,w:r.width,h:r.height}));
    const lh=parseFloat(getComputedStyle(ta).lineHeight)||(parseFloat(getComputedStyle(ta).fontSize)*1.5);
    return {rects,lh};
  }
  function idx(rel){
    try{const abs=Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(rel),doc);return abs&&abs.type===ytext?abs.index:-1}catch(e){return -1}
  }
  function paint(){
    inner.textContent='';place();
    const now=Date.now();let any=false;
    peers.forEach((p,id)=>{
      if(now-p.t>15000){peers.delete(id);return}
      const a=idx(p.a),b=p.b?idx(p.b):a;if(a<0||b<0)return;
      const s=Math.min(a,b),e=Math.max(a,b);
      if(!any){syncMirror();any=true}
      const m=measure(s,e);
      if(e>s){m.rects.forEach(r=>{if(r.w<1)return;const d=document.createElement('div');d.className='tc-sel';d.style.cssText='left:'+r.x+'px;top:'+r.y+'px;width:'+r.w+'px;height:'+r.h+'px;background:'+p.color;inner.appendChild(d)})}
      const c=measure(b,b).rects[0];if(!c)return;
      const caret=document.createElement('div');caret.className='tc-caret';caret.style.cssText='left:'+c.x+'px;top:'+c.y+'px;height:'+m.lh+'px;background:'+p.color;
      const tag=document.createElement('span');tag.className='tc-name';tag.textContent=p.name;tag.style.background=p.color;caret.appendChild(tag);inner.appendChild(caret);
    });
  }
  const redraw=throttle(paint,60);
  const onText=()=>redraw();
  ytext.observe(onText);
  ta.addEventListener('scroll',redraw);window.addEventListener('resize',redraw);
  // ---- send my selection ----
  let lastKey='';
  const sendSel=throttle(()=>{
    if(document.activeElement!==ta)return;
    const a=ta.selectionStart,b=ta.selectionEnd;if(ta.value!==ytext.toString())return;
    const key=a+':'+b;if(key===lastKey)return;lastKey=key;
    try{
      const ra=Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(ytext,a));
      const rb=b!==a?Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(ytext,b)):null;
      send('tcur',{a:ra,b:rb});
    }catch(e){}
  },80);
  const gone=()=>{lastKey='';send('tcur',{off:1})};
  ['keyup','click','input','select','focus'].forEach(ev=>ta.addEventListener(ev,sendSel));
  document.addEventListener('selectionchange',sendSel);
  ta.addEventListener('blur',gone);
  const tick=setInterval(()=>{if(peers.size)paint()},4000);
  const okRel=r=>r&&typeof r==='object'&&JSON.stringify(r).length<400;
  return {
    onMessage(m,who){
      if(!m||!who)return;
      if(m.off){peers.delete(who.id);redraw();return}
      if(!okRel(m.a)||(m.b!=null&&!okRel(m.b)))return;
      peers.set(who.id,{name:who.name,color:safeColor(who.color,'#16803c'),a:m.a,b:m.b||null,t:Date.now()});
      if(peers.size>50){const k=peers.keys().next().value;peers.delete(k)}
      redraw();
    },
    forget(id){peers.delete(id);redraw()},
    destroy(){try{ytext.unobserve(onText)}catch(e){}clearInterval(tick);ta.removeEventListener('scroll',redraw);window.removeEventListener('resize',redraw);document.removeEventListener('selectionchange',sendSel);ta.removeEventListener('blur',gone);layer.remove();mirror.remove()}
  };
}
