// Small helpers shared by the live-editing modules.
export const ROOM_RE=/^[A-Za-z0-9]{16,32}$/;
export const HEX_RE=/^#[0-9a-fA-F]{6}$/;
export const b64=u8=>{let s='';const c=0x8000;for(let i=0;i<u8.length;i+=c)s+=String.fromCharCode.apply(null,u8.subarray(i,i+c));return btoa(s)};
export const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export const clip=(s,n)=>String(s==null?'':s).slice(0,n);
export const num=(v,lo,hi,d=0)=>{v=Number(v);return Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):d};
export const safeColor=(c,fb)=>HEX_RE.test(c)?c:fb;
export function throttle(fn,ms){
  let t=0,last=0,args;
  return (...a)=>{
    args=a;const now=Date.now();
    if(now-last>=ms){last=now;fn(...args)}
    else if(!t){t=setTimeout(()=>{t=0;last=Date.now();fn(...args)},ms-(now-last))}
  };
}
