"use strict";
/* ---------- comments and @mentions ---------- */
(function(){
  var panel,listEl,ta,sugEl,quoteEl,cnt,btn,pendingQuote='',MAXC=120;
  function myKey(){if(me)return String(me.id).slice(0,12);try{return localStorage.getItem('aq_uid')||'guest'}catch(e){return'guest'}}
  function myName(){if(me)return me.name;var l=H.liveMe&&H.liveMe();return l&&l.name?l.name:'Guest'}
  function myColor(){var l=H.liveMe&&H.liveMe();return l&&l.color?l.color:colorFor(me?me.id:myKey())}
  function mode(){return H.liveMode&&H.liveMode()||'edit'}
  function all(){if(!cur)return[];if(!Array.isArray(cur.comments))cur.comments=[];return cur.comments}
  function vis(){return all().filter(function(c){return!c.x})}
  function safeC(c){return/^#[0-9a-f]{3,8}$/i.test(String(c||''))?c:'#16803c'}
  function clean(c){
    if(!c||typeof c!=='object'||!/^[A-Za-z0-9]{6,20}$/.test(String(c.id||'')))return null;
    return{id:String(c.id),u:String(c.u||'').slice(0,40),n:toStr(c.n).slice(0,24)||'Guest',c:safeC(c.c),t:toStr(c.t).slice(0,500),q:toStr(c.q).slice(0,160),at:+c.at||Date.now(),r:c.r?1:0,x:c.x?1:0,v:+c.v||0}
  }
  function firstWord(n){return toStr(n).split(/\s+/)[0].toLowerCase()}
  function mentionsMe(c){var me1=firstWord(myName());if(!me1)return false;var m=c.t.match(/@[\w-]+/g)||[];return m.some(function(x){return x.slice(1).toLowerCase()===me1})}
  function fmt(t){return esc(t).replace(/@([\w-]+)/g,function(_,w){var mine=w.toLowerCase()===firstWord(myName());return'<span class="cmen'+(mine?' me':'')+'">@'+w+'</span>'})}
  function render(){
    if(!panel)return;
    var l=vis().slice().sort(function(a,b){return a.r-b.r||b.at-a.at}),open=l.filter(function(c){return!c.r}).length;
    cnt.textContent=l.length?l.length+(open!==l.length?' · '+open+' open':''):'';
    if(btn){var n=btn.querySelector('.cmn');n.textContent=open||'';n.hidden=!open}
    var ro=mode()==='view';panel.classList.toggle('ro',ro);
    listEl.innerHTML=l.length?l.map(function(c){
      var own=c.u===myKey()||(H.liveHost&&H.liveHost());
      return'<article class="cmc'+(c.r?' done':'')+'" data-id="'+c.id+'"><div class="cmh"><i style="background:'+c.c+'"></i><b>'+esc(c.n)+'</b><time>'+esc(ago(c.at))+'</time></div>'
        +(c.q?'<button class="cmq" data-q="'+c.id+'" title="Jump to this text">“'+esc(c.q)+'”</button>':'')
        +'<p>'+fmt(c.t)+'</p><div class="cma">'+(ro?'':'<button data-r="'+c.id+'">'+(c.r?'Reopen':'Resolve')+'</button>')+(own&&!ro?'<button data-d="'+c.id+'">Delete</button>':'')+'</div></article>';
    }).join(''):'<p class="cme">No comments yet. Select some text in your notes, then tap <b>Comment</b>, or just write below. Use @name to mention someone.</p>';
  }
  function build(){
    if(panel)return;
    panel=document.createElement('aside');panel.className='cmp';panel.hidden=true;panel.setAttribute('aria-label','Comments');
    panel.innerHTML='<div class="cmt"><h3>Comments</h3><span class="cmcount"></span><button class="ib" id="cm-x" aria-label="Close comments">&times;</button></div><div class="cml" aria-live="polite"></div>'
      +'<div class="cmcomp"><div class="cmqt" hidden></div><div class="cmsug" hidden></div><textarea class="in" rows="2" maxlength="500" placeholder="Write a comment. @name mentions someone."></textarea><div class="acts"><button class="btn sm" id="cm-post">Comment</button><span class="cmro">View-only link: you can read comments but not add them.</span></div></div>';
    document.body.appendChild(panel);
    listEl=panel.querySelector('.cml');ta=panel.querySelector('textarea');sugEl=panel.querySelector('.cmsug');quoteEl=panel.querySelector('.cmqt');cnt=panel.querySelector('.cmcount');
    panel.querySelector('#cm-x').onclick=close;
    panel.querySelector('#cm-post').onclick=post;
    ta.addEventListener('keydown',function(e){if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();post()}if(e.key==='Escape'){if(!sugEl.hidden)sugEl.hidden=true;else close()}});
    ta.addEventListener('input',suggest);
    sugEl.addEventListener('mousedown',function(e){var b=e.target.closest('[data-s]');if(!b)return;e.preventDefault();pick(b.dataset.s)});
    quoteEl.addEventListener('click',function(e){if(e.target.closest('button')){pendingQuote='';showQuote()}});
    listEl.addEventListener('click',function(e){
      var r=e.target.closest('[data-r]'),d=e.target.closest('[data-d]'),q=e.target.closest('[data-q]');
      if(r)edit(r.dataset.r,function(c){c.r=c.r?0:1});
      if(d&&confirm('Delete this comment?'))edit(d.dataset.d,function(c){c.x=1;c.t='';c.q=''});
      if(q){var c=all().filter(function(x){return x.id===q.dataset.q})[0];if(c)jump(c.q)}
    });
  }
  function jump(q){var n=$('#notes'),i=n.value.indexOf(q);if(i<0){toast('That text was changed or removed.');return}if(typeof setTab==='function')try{setTab('notes',1)}catch(e){}n.focus();n.setSelectionRange(i,i+q.length)}
  function showQuote(){if(!quoteEl)return;quoteEl.hidden=!pendingQuote;quoteEl.innerHTML=pendingQuote?'<span>On: “'+esc(pendingQuote)+'”</span><button type="button" aria-label="Remove quote">&times;</button>':''}
  function people(){
    var set={},out=[];
    function add(n){n=toStr(n).split(/\s+/)[0];if(!n||n.length<2||n.length>20)return;var k=n.toLowerCase();if(set[k]||k===firstWord(myName()))return;set[k]=1;out.push(n)}
    try{(typeof presenceList!=='undefined'&&presenceList||[]).forEach(function(p){add(p.name)})}catch(e){}
    var nm=($('#notes').value.match(/@[A-Za-z][\w-]{1,19}/g)||[]);nm.forEach(function(x){add(x.slice(1))});
    var STOP={Action:1,Decision:1,Blocker:1,This:1,That:1,These:1,They:1,Then:1,Need:1,Also:1,Please:1,Someone:1,Everyone:1,Team:1};
    var nn=$('#notes').value,mm,re=/\b([A-Z][a-z]{2,14}) (?:to|will|should|can|owns|is)\b/g;
    while((mm=re.exec(nn))&&out.length<30)if(!STOP[mm[1]])add(mm[1]);
    if(cur&&cur.plan&&cur.plan.a)cur.plan.a.forEach(function(x){(x.o||[]).forEach(add)});
    vis().forEach(function(c){add(c.n)});
    return out;
  }
  function suggest(){
    var v=ta.value,pos=ta.selectionStart,m=/@([\w-]*)$/.exec(v.slice(0,pos));
    if(!m){sugEl.hidden=true;return}
    var q=m[1].toLowerCase(),l=people().filter(function(n){return n.toLowerCase().indexOf(q)===0}).slice(0,5);
    if(!l.length){sugEl.hidden=true;return}
    sugEl.innerHTML=l.map(function(n){return'<button type="button" data-s="'+esc(n)+'">@'+esc(n)+'</button>'}).join('');sugEl.hidden=false;
  }
  function pick(n){var pos=ta.selectionStart,v=ta.value,b=v.slice(0,pos).replace(/@[\w-]*$/,'@'+n+' ');ta.value=b+v.slice(pos);ta.setSelectionRange(b.length,b.length);sugEl.hidden=true;ta.focus()}
  function push(c){if(H.liveSend&&H.liveActive&&H.liveActive())H.liveSend('cmt',{c:c})}
  function edit(id,fn){var c=all().filter(function(x){return x.id===id})[0];if(!c)return;fn(c);c.v=(c.v||0)+1;persist();render();push(c)}
  function post(){
    if(mode()==='view'){toast('This link is view-only.');return}
    var t=ta.value.trim();if(!t)return;
    if(vis().length>=MAXC){toast('This canvas has the maximum of '+MAXC+' comments. Delete some first.');return}
    var c={id:rid(10),u:myKey(),n:myName(),c:myColor(),t:t.slice(0,500),q:pendingQuote,at:Date.now(),r:0,x:0,v:1};
    all().push(c);ta.value='';pendingQuote='';showQuote();sugEl.hidden=true;persist();render();push(c);
    listEl.scrollTop=0;
  }
  function merge(raw,who){
    var c=clean(raw);if(!c)return false;
    var cur1=all().filter(function(x){return x.id===c.id})[0];
    if(!cur1){
      if(vis().length>=MAXC*2)return false;
      all().push(c);
      if(!c.x&&!c.r&&c.u!==myKey()&&mentionsMe(c)){toast(c.n+' mentioned you in a comment');if(window.AQ&&AQ.sound)AQ.sound('mention')}
      else if(!c.x&&c.u!==myKey()&&panel&&panel.hidden&&window.AQ&&AQ.sound)AQ.sound('msg');
      return true;
    }
    if(c.v>cur1.v){Object.assign(cur1,c);return true}
    return false;
  }
  H.onCmt=function(p,who){
    var ch=false;
    if(p&&p.c)ch=merge(p.c,who);
    if(p&&Array.isArray(p.all))p.all.slice(0,MAXC*2).forEach(function(x){if(merge(x,who))ch=true});
    if(ch){persist();render()}
  };
  H.cmtAll=function(){
    if(!(H.liveSend&&H.liveActive&&H.liveActive()))return;
    var l=all().slice(-MAXC);for(var i=0;i<l.length;i+=15)H.liveSend('cmt',{all:l.slice(i,i+15)});
  };
  function open(quote){
    build();
    if(typeof quote==='string')pendingQuote=quote;showQuote();
    panel.hidden=false;document.body.classList.add('cm-open');render();
    if(mode()!=='view')setTimeout(function(){ta.focus()},40);
  }
  function close(){if(panel)panel.hidden=true;document.body.classList.remove('cm-open')}
  function fromSelection(){
    var n=$('#notes'),s=n.value.slice(n.selectionStart,n.selectionEnd).replace(/\s+/g,' ').trim();
    open(s&&s.length<=160?s:'');
  }
  H.comments=function(){if(panel&&!panel.hidden)close();else fromSelection()};
  H.commentSel=fromSelection;
  function addBtn(){
    var live=$('#live');if(!live||$('#cm-btn'))return;
    btn=document.createElement('button');btn.className='btn ghost sm';btn.id='cm-btn';btn.title='Comments and @mentions';
    btn.innerHTML=ic('sticky')+'<span class="cmlab">Comment</span><span class="cmn" hidden></span>';
    live.parentNode.insertBefore(btn,live);
    btn.addEventListener('mousedown',function(e){e.preventDefault()});
    btn.onclick=function(){H.comments()};
  }
  addBtn();
  var _g=go;go=function(v,a){_g(v,a);if(v==='app'){addBtn();render();showQuote()}if(v!=='app')close()};
  setInterval(function(){if(panel&&!panel.hidden)render()},30000);
})();
