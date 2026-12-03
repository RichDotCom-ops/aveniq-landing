// A small centered dialog used by Share and Help.
export function modal(title,body){
  const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
  const back=el('div','mdl-back'),box=el('div','mdl');
  back.setAttribute('role','dialog');back.setAttribute('aria-label',title);
  const head=el('div','mdl-h'),x=el('button','ib');x.innerHTML='<svg class="i"><use href="#i-close"/></svg>';x.setAttribute('aria-label','Close');
  head.append(el('h3','',title),x);box.append(head,body);back.appendChild(box);
  const close=()=>{back.remove();document.removeEventListener('keydown',esc)};
  const esc=e=>{if(e.key==='Escape')close()};
  x.onclick=close;back.addEventListener('mousedown',e=>{if(e.target===back)close()});
  document.addEventListener('keydown',esc);document.body.appendChild(back);
  return {close,box};
}
export const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
