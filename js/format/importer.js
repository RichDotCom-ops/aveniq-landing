// Turns a Markdown, text or Word (.docx) file into Markdown text. No libraries: a .docx is a zip.
const MAX=5*1024*1024;
async function inflate(bytes){
  const ds=new DecompressionStream('deflate-raw');
  const w=ds.writable.getWriter();w.write(bytes);w.close();
  return new Uint8Array(await new Response(ds.readable).arrayBuffer());
}
async function unzipEntry(buf,name){
  const dv=new DataView(buf),u8=new Uint8Array(buf);
  let e=-1;for(let i=u8.length-22;i>=Math.max(0,u8.length-70000);i--){if(dv.getUint32(i,true)===0x06054b50){e=i;break}}
  if(e<0)throw new Error('Not a Word file');
  const n=dv.getUint16(e+10,true);let p=dv.getUint32(e+16,true);
  for(let k=0;k<n;k++){
    if(dv.getUint32(p,true)!==0x02014b50)break;
    const method=dv.getUint16(p+10,true),csize=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),off=dv.getUint32(p+42,true);
    const fn=new TextDecoder().decode(u8.subarray(p+46,p+46+nl));
    if(fn===name){
      const ln=dv.getUint16(off+26,true),lx=dv.getUint16(off+28,true),start=off+30+ln+lx;
      const data=u8.subarray(start,start+csize);
      return method===0?data:await inflate(data);
    }
    p+=46+nl+xl+cl;
  }
  throw new Error('Not a Word file');
}
const unesc=s=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
function docxToMd(xml){
  const out=[];
  for(const pm of xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)){
    const p=pm[0];let text='';
    for(const rm of p.matchAll(/<w:r[ >][\s\S]*?<\/w:r>/g)){
      const r=rm[0];let t='';
      for(const x of r.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>/g))t+=x[1]!=null?unesc(x[1]):' ';
      if(!t)continue;
      const b=/<w:b\/>|<w:b w:val="(1|true)"/.test(r),i=/<w:i\/>|<w:i w:val="(1|true)"/.test(r);
      if(t.trim()){if(b&&i)t='***'+t.trim()+'*** ';else if(b)t='**'+t.trim()+'** ';else if(i)t='*'+t.trim()+'* '}
      text+=t;
    }
    text=text.replace(/\s+$/,'');
    const st=/<w:pStyle w:val="([^"]+)"/.exec(p),hs=st&&/^Heading([1-3])$|^Title$/i.exec(st[1]);
    if(!text){out.push('');continue}
    if(hs)out.push('#'.repeat(hs[1]?+hs[1]:1)+' '+text);
    else if(/<w:numPr>/.test(p))out.push('- '+text);
    else out.push(text);
  }
  return out.join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
async function pdfToMarkdown(buf){
  let pdfjs;
  try{pdfjs=await import('../../vendor/pdfjs/pdf.min.mjs')}catch(e){throw new Error('Could not load the PDF reader. Check your connection and try again.')}
  pdfjs.GlobalWorkerOptions.workerSrc=new URL('../../vendor/pdfjs/pdf.worker.min.mjs',import.meta.url).href;
  let doc;
  try{doc=await pdfjs.getDocument({data:new Uint8Array(buf),isEvalSupported:false,disableFontFace:true}).promise}
  catch(e){throw new Error(e&&e.name==='PasswordException'?'That PDF is password protected.':'That does not look like a readable PDF.')}
  const pages=Math.min(doc.numPages,60),out=[];
  for(let n=1;n<=pages;n++){
    const tc=await (await doc.getPage(n)).getTextContent();
    let y=null,line='',ly=0,lines=[];
    const flush=()=>{if(line.trim())lines.push({s:line.trim(),y:ly});line=''};
    for(const it of tc.items){
      if(typeof it.str!=='string')continue;
      const yy=Math.round(it.transform[5]);
      if(y!==null&&Math.abs(yy-y)>3)flush();
      if(!line)ly=yy;
      line+=(line&&!/\s$/.test(line)&&it.str&&!/^\s/.test(it.str)?' ':'')+it.str;y=yy;
      if(it.hasEOL){flush();y=null}
    }
    flush();
    // a blank line wherever the gap between lines is clearly bigger than normal line spacing
    const gaps=[];for(let i=1;i<lines.length;i++){const g=lines[i-1].y-lines[i].y;if(g>0)gaps.push(g)}
    const med=gaps.length?Math.min(...gaps):0;
    let para='';const ps=[];
    lines.forEach((l,i)=>{
      const g=i?lines[i-1].y-l.y:0;
      const label=i&&/[.!?:]$/.test(lines[i-1].s)&&/^(\d+[.)]\s|[-\u2022*]\s|[A-Z][A-Za-z ]{1,20}:)/.test(l.s);
      if(i&&(g>med*1.35||g<0||label)&&para){ps.push(para);para=''}
      para+=(para?' ':'')+l.s;
    });
    if(para)ps.push(para);
    out.push(ps.join('\n\n'));
  }
  const text=out.join('\n\n').replace(/\n{3,}/g,'\n\n').trim();
  if(!text)throw new Error('No text found. This PDF looks like a scan or pictures, which Marrow cannot read yet.');
  return (doc.numPages>pages?'<!-- Only the first '+pages+' pages were imported. -->\n\n':'')+text;
}
export async function fileToMarkdown(file){
  if(!file)throw new Error('No file');
  if(file.size>MAX)throw new Error('That file is too large (5 MB max).');
  const name=(file.name||'').toLowerCase();
  if(/\.pdf$/.test(name)||file.type==='application/pdf')return pdfToMarkdown(await file.arrayBuffer());
  if(/\.docx$/.test(name)){
    if(!window.DecompressionStream)throw new Error('This browser cannot open Word files. Try Chrome, Edge or Safari 16.4+.');
    const xml=new TextDecoder().decode(await unzipEntry(await file.arrayBuffer(),'word/document.xml'));
    return docxToMd(xml);
  }
  if(/\.(md|markdown|txt|text)$/.test(name)||/^text\//.test(file.type))return (await file.text()).replace(/\r\n?/g,'\n');
  throw new Error('Use a PDF, Markdown, text or Word (.docx) file.');
}
