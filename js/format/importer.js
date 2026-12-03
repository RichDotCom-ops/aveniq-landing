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
export async function fileToMarkdown(file){
  if(!file)throw new Error('No file');
  if(file.size>MAX)throw new Error('That file is too large (5 MB max).');
  const name=(file.name||'').toLowerCase();
  if(/\.pdf$/.test(name))throw new Error('PDF import is not supported yet. Copy the text out of the PDF, or save it as Word.');
  if(/\.docx$/.test(name)){
    if(!window.DecompressionStream)throw new Error('This browser cannot open Word files. Try Chrome, Edge or Safari 16.4+.');
    const xml=new TextDecoder().decode(await unzipEntry(await file.arrayBuffer(),'word/document.xml'));
    return docxToMd(xml);
  }
  if(/\.(md|markdown|txt|text)$/.test(name)||/^text\//.test(file.type))return (await file.text()).replace(/\r\n?/g,'\n');
  throw new Error('Use a Markdown, text or Word (.docx) file.');
}
