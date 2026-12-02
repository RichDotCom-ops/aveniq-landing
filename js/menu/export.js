// Download and print: Markdown, plain text, sketch image, and a print / PDF view.
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export function createExport(AQ){
  const title=()=>(AQ.$('#title').value.trim()||'Untitled canvas');
  const notes=()=>AQ.$('#notes').value;
  const plan=()=>AQ.state().cur.plan;
  const item=x=>typeof x==='string'?{t:x,o:[]}:x;
  const tail=x=>(x.o&&x.o.length?' ('+x.o.join(' ')+')':'')+(x.due?' - due '+x.due:'')+(x.pri==='high'?' [high priority]':'');
  function md(){
    const P=plan(),out=['# '+title(),''];
    if(P){
      if(P.sum)out.push('> '+P.sum,'');
      out.push('## Decisions');(P.d||[]).forEach(x=>out.push('- '+item(x).t));if(!(P.d||[]).length)out.push('- none');
      out.push('','## Action items');(P.a||[]).forEach(x=>{x=item(x);out.push('- ['+(x.done?'x':' ')+'] '+x.t+tail(x))});if(!(P.a||[]).length)out.push('- none');
      out.push('','## Blockers');(P.b||[]).forEach(x=>out.push('- '+item(x).t));if(!(P.b||[]).length)out.push('- none');
      if((P.f||[]).length){out.push('','## Flow');P.f.forEach(f=>out.push('- '+f))}
      out.push('');
    }
    out.push('## Notes','',notes());
    return out.join('\n');
  }
  function download(name,mime,data){
    const url=data instanceof Blob?URL.createObjectURL(data):URL.createObjectURL(new Blob([data],{type:mime}));
    const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),4000);
  }
  const slug=()=>title().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'canvas';
  function sketchPng(cb){
    const cv=AQ.$('#cv');if(!cv||!cv.width){cb(null);return}
    const c=document.createElement('canvas');c.width=cv.width;c.height=cv.height;
    const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(cv,0,0);
    c.toBlob(cb,'image/png');
  }
  function print(){
    const P=plan(),has=AQ.state().objs.length>0;
    const list=(a,f)=>(a||[]).length?'<ul>'+a.map(f).join('')+'</ul>':'<p class="n">None</p>';
    const draw=done=>{
      sketchPng(blob=>{
        const reader=new FileReader();
        reader.onload=()=>done(has&&blob?'<h2>Sketch</h2><img src="'+reader.result+'" style="max-width:100%;border:1px solid #ddd">':'');
        if(has&&blob)reader.readAsDataURL(blob);else done('');
      });
    };
    draw(img=>{
      const body='<h1>'+esc(title())+'</h1>'+(P&&P.sum?'<p class="s">'+esc(P.sum)+'</p>':'')+
        (P?'<h2>Decisions</h2>'+list(P.d,x=>'<li>'+esc(item(x).t)+'</li>')+'<h2>Action items</h2>'+list(P.a,x=>{x=item(x);return '<li>'+(x.done?'&#9745; ':'&#9744; ')+esc(x.t+tail(x))+'</li>'})+'<h2>Blockers</h2>'+list(P.b,x=>'<li>'+esc(item(x).t)+'</li>'):'')+
        '<h2>Notes</h2><pre>'+esc(notes())+'</pre>'+img;
      const f=document.createElement('iframe');f.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0';document.body.appendChild(f);
      const d=f.contentDocument;d.open();
      d.write('<!doctype html><title>'+esc(title())+'</title><style>body{font:14px/1.5 system-ui,sans-serif;max-width:720px;margin:24px auto;color:#111}h1{margin:0 0 8px}h2{margin:22px 0 6px;font-size:16px}pre{white-space:pre-wrap;font:inherit}.s{color:#555}.n{color:#888}li{margin:3px 0}</style>'+body);
      d.close();
      setTimeout(()=>{try{f.contentWindow.focus();f.contentWindow.print()}catch{}setTimeout(()=>f.remove(),2000)},300);
    });
  }
  return {
    md,
    downloadMd:()=>download(slug()+'.md','text/markdown',md()),
    downloadTxt:()=>download(slug()+'.txt','text/plain',title()+'\n\n'+notes()),
    downloadPng:()=>sketchPng(b=>b?download(slug()+'-sketch.png','image/png',b):AQ.toast('Nothing to export yet.')),
    print
  };
}
