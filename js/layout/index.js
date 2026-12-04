// Workspace shell: a side rail to switch between Document, Canvas, Plan or all three.
const AQ=window.AQ;
function init(){
  const app=document.getElementById('v-app'),ws=app&&app.querySelector('.ws');
  if(!ws||ws.dataset.rail)return;ws.dataset.rail='1';
  const shell=document.createElement('div');shell.className='wsshell';
  const rail=document.createElement('nav');rail.className='rail';rail.setAttribute('aria-label','Workspace sections');
  ws.parentNode.insertBefore(shell,ws);shell.append(rail,ws);
  const NS='http://www.w3.org/2000/svg';
  const P={notes:'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7',sketch:'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3',plan:'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',all:'M3 5h6v14H3zM11 5h4v14h-4zM17 5h4v14h-4z'};
  const ITEMS=[['notes','Document'],['sketch','Canvas'],['plan','Plan'],['all','All three']];
  const btns={};
  let cur;try{cur=localStorage.getItem('aq_view')}catch(e){}
  if(!P[cur])cur='notes';
  ITEMS.forEach(([k,l])=>{
    const b=document.createElement('button');b.type='button';b.title=l;b.setAttribute('aria-label',l);
    const s=document.createElementNS(NS,'svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('class','ri');
    const p=document.createElementNS(NS,'path');p.setAttribute('d',P[k]);s.appendChild(p);
    const t=document.createElement('span');t.textContent=l;
    b.append(s,t);b.onclick=()=>show(k);rail.appendChild(b);btns[k]=b;
  });
  function show(k){
    if(cur!==k){ws.classList.remove('swap');void ws.offsetWidth;ws.classList.add('swap');clearTimeout(show.t);show.t=setTimeout(()=>ws.classList.remove('swap'),260)}
    cur=k;try{localStorage.setItem('aq_view',k)}catch(e){}
    app.classList.remove('v-notes','v-sketch','v-plan','v-all');app.classList.add('v-'+k);
    Object.keys(btns).forEach(x=>btns[x].classList.toggle('on',x===k));
    // paper page view follows the Document section
    const doc=k==='notes';
    if(AQ.hooks&&AQ.hooks.pageSet)AQ.hooks.pageSet(doc);
    setTimeout(()=>{window.dispatchEvent(new Event('resize'));AQ.draw&&AQ.draw()},60);
  }
  AQ.hooks=AQ.hooks||{};AQ.hooks.showSection=show;
  show(cur);
}
if(AQ)init();
