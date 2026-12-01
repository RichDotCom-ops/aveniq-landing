// Keeps a <textarea> and a shared Y.Text identical, and keeps your caret where it was.
function mapIndex(i,delta){
  let oldPos=0,out=i;
  for(const op of delta){
    if(op.retain)oldPos+=op.retain;
    else if(typeof op.insert==='string'){if(oldPos<i)out+=op.insert.length}
    else if(op.delete){if(oldPos<i)out-=Math.min(op.delete,i-oldPos);oldPos+=op.delete}
  }
  return Math.max(0,out);
}
export function bindText(ta,ytext,doc,origin){
  const fromTextarea=()=>{
    const v=ta.value,old=ytext.toString();
    if(v===old)return;
    let s=0;const m=Math.min(old.length,v.length);
    while(s<m&&old.charCodeAt(s)===v.charCodeAt(s))s++;
    let e=0;
    while(e<m-s&&old.charCodeAt(old.length-1-e)===v.charCodeAt(v.length-1-e))e++;
    doc.transact(()=>{
      const del=old.length-s-e;if(del>0)ytext.delete(s,del);
      const ins=v.slice(s,v.length-e);if(ins)ytext.insert(s,ins);
    },origin);
  };
  const onRemote=(ev,tr)=>{
    if(tr.origin===origin)return;
    const a=ta.selectionStart,b=ta.selectionEnd,top=ta.scrollTop;
    ta.value=ytext.toString();
    try{ta.setSelectionRange(mapIndex(a,ev.delta),mapIndex(b,ev.delta))}catch{}
    ta.scrollTop=top;
  };
  ytext.observe(onRemote);
  return {fromTextarea,toTextarea(){ta.value=ytext.toString()},destroy(){ytext.unobserve(onRemote)}};
}
