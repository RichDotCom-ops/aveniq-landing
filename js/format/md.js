// Tiny, safe Markdown renderer: everything is escaped first, then a few patterns become tags.
const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function inline(t){
  t=esc(t);
  t=t.replace(/`([^`]+)`/g,'<code>$1</code>');
  t=t.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>');
  t=t.replace(/(^|[^*])\*([^*\s][^*]*)\*/g,'$1<em>$2</em>');
  t=t.replace(/~~([^~]+)~~/g,'<del>$1</del>');
  t=t.replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  t=t.replace(/(^|[\s(])@([A-Za-z0-9_.-]+)/g,'$1<span class="mention">@$2</span>');
  return t;
}
export function render(src){
  const out=[];let list=null,para=[];
  const flushP=()=>{if(para.length){out.push('<p>'+para.map(inline).join('<br>')+'</p>');para=[]}};
  const flushL=()=>{if(list){out.push('</'+list+'>');list=null}};
  for(const raw of String(src||'').split('\n')){
    const line=raw.replace(/\s+$/,'');let m;
    if(!line.trim()){flushP();flushL();continue}
    if((m=/^(#{1,3})\s+(.*)$/.exec(line))){flushP();flushL();out.push('<h'+m[1].length+'>'+inline(m[2])+'</h'+m[1].length+'>');continue}
    if(/^(-{3,}|\*{3,})$/.test(line.trim())){flushP();flushL();out.push('<hr>');continue}
    if((m=/^>\s?(.*)$/.exec(line))){flushP();flushL();out.push('<blockquote>'+inline(m[1])+'</blockquote>');continue}
    if((m=/^\s*[-*]\s+(.*)$/.exec(line))){flushP();if(list!=='ul'){flushL();out.push('<ul>');list='ul'}out.push('<li>'+inline(m[1])+'</li>');continue}
    if((m=/^\s*\d+[.)]\s+(.*)$/.exec(line))){flushP();if(list!=='ol'){flushL();out.push('<ol>');list='ol'}out.push('<li>'+inline(m[1])+'</li>');continue}
    flushL();para.push(line);
  }
  flushP();flushL();
  return out.join('');
}
