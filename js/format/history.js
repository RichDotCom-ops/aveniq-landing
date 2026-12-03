// Version history kept on this device: a snapshot every few minutes of editing, on Save, and before big changes.
const MAX_SNAPS=40;
export function createHistory(AQ){
  const key=()=>'aq_hist_'+((AQ.state().cur&&AQ.state().cur.id)||'draft');
  const read=()=>{try{return JSON.parse(localStorage.getItem(key()))||[]}catch(e){return[]}};
  const write=a=>{try{localStorage.setItem(key(),JSON.stringify(a.slice(0,MAX_SNAPS)))}catch(e){try{localStorage.setItem(key(),JSON.stringify(a.slice(0,8)))}catch(e2){}}};
  const words=s=>(s.trim().match(/\S+/g)||[]).length;
  function snap(label,force){
    const ta=AQ.$('#notes'),notes=ta.value,title=AQ.$('#title').value;
    if(!notes.trim()&&!force)return false;
    const a=read();if(a[0]&&a[0].notes===notes&&a[0].title===title)return false;
    if(notes.length>200000)return false;
    a.unshift({t:Date.now(),label:label||'Auto',title,notes});write(a);return true;
  }
  return {snap,list:read,words,
    restore(i){const a=read(),s=a[i];if(!s)return false;snap('Before restore',true);const ta=AQ.$('#notes');ta.value=s.notes;AQ.$('#title').value=s.title||'';ta.dispatchEvent(new Event('input',{bubbles:true}));AQ.$('#title').dispatchEvent(new Event('input',{bubbles:true}));return true}};
}
