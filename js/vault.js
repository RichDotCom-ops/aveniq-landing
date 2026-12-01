// Backup cloud storage, used only while the main database API rejects logins ("JWT issued at future").
// It saves through the public share functions, under ids made from a private secret kept in your account,
// so nobody can find or read these rows without being logged in as you.
const AQ=window.AQ;
const PART=85000,MAXP=6;
let secret=null;
const clip=(s,n)=>String(s==null?'':s).slice(0,n);
const hex=async s=>{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('')};
const rpc=(f,a)=>AQ.rt().rpc(f,a);
async function getSecret(){
  if(secret)return secret;
  const sb=AQ.sb(),{data}=await sb.auth.getUser();
  let v=data&&data.user&&data.user.user_metadata&&data.user.user_metadata.vault;
  if(typeof v!=='string'||v.length<24){v=AQ.rid(32);const r=await sb.auth.updateUser({data:{vault:v}});if(r.error)throw r.error}
  return secret=v;
}
const rowId=async n=>'U'+(await hex((await getSecret())+':id:'+n)).slice(0,20);
const rowKey=async()=>(await hex((await getSecret())+':key')).slice(0,32);
async function put(name,str){
  const n=Math.ceil(str.length/PART)||1;if(n>MAXP)throw new Error('too large');
  const key=await rowKey();
  const rs=await Promise.all(Array.from({length:n},async(_,k)=>rpc('aveniq_cv_save_share',{p_id:await rowId(name+':'+k),p_key:key,p_title:'v',p_plan:{n,d:str.slice(k*PART,(k+1)*PART)}})));
  const bad=rs.find(r=>r.error);if(bad)throw bad.error;
}
async function get(name){
  const one=async k=>{const r=await rpc('aveniq_cv_get_share',{p_id:await rowId(name+':'+k)});return r.data&&r.data[0]&&r.data[0].plan};
  const f=await one(0);if(!f||typeof f.d!=='string')return null;
  const n=Math.min(MAXP,Math.max(1,f.n|0));let s=f.d;
  for(const p of await Promise.all(Array.from({length:n-1},(_,i)=>one(i+1)))){if(!p||typeof p.d!=='string')return null;s+=p.d}
  return s;
}
async function readIdx(){try{const j=JSON.parse((await get('idx'))||'[]');return Array.isArray(j)?j:[]}catch{return[]}}
async function save(cur){
  const id=/^[0-9a-f-]{36}$/.test(cur.id||'')?cur.id:crypto.randomUUID();
  const row={title:cur.title||'Untitled canvas',notes:cur.notes||'',objs:cur.objs||[],plan:cur.plan||null,share_id:cur.shareId||null,share_key:cur.shareKey||null};
  await put('c'+id,JSON.stringify(row));
  const P=row.plan||{},idx=(await readIdx()).filter(x=>x.id!==id);
  idx.unshift({id,title:clip(row.title,60),updated_at:new Date().toISOString(),share_id:row.share_id,share_key:row.share_key,vault:true,
    plan:{d:[],a:(P.a||[]).slice(0,15).map(x=>({t:clip(x.t,80),o:[],s:[],done:!!x.done})),b:(P.b||[]).slice(0,8).map(x=>({t:clip(x.t,80),o:[],s:[]}))}});
  await put('idx',JSON.stringify(idx.slice(0,40)));
  return id;
}
async function list(){return readIdx()}
async function getRow(id){
  const s=await get('c'+id);if(!s)return null;
  const r=JSON.parse(s);r.id=id;r.updated_at=new Date().toISOString();return r;
}
async function remove(id){
  const key=await rowKey();
  await Promise.all(Array.from({length:MAXP},async(_,k)=>rpc('aveniq_cv_unshare',{p_id:await rowId('c'+id+':'+k),p_key:key})));
  await put('idx',JSON.stringify((await readIdx()).filter(x=>x.id!==id)));
}
if(AQ&&AQ.rt&&AQ.sb){AQ.hooks.vaultSave=save;AQ.hooks.vaultList=list;AQ.hooks.vaultGet=getRow;AQ.hooks.vaultDelete=remove}
