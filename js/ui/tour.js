"use strict";
/* Guided tour with a moving helper cursor, plus a floating help menu. */
(function(){
var KEY='aq_tour_done2',running=false,idx=0,steps=[],els={},idleT=0,nudged=false;
function seen(){try{return localStorage.getItem(KEY)==='1'}catch(e){return false}}
function mark(){try{localStorage.setItem(KEY,'1')}catch(e){}}
function vis(sel){var l=sel.split('|');for(var i=0;i<l.length;i++){var e=document.querySelector(l[i]);if(e){var r=e.getBoundingClientRect();if(r.width>4&&r.height>4&&e.offsetParent!==null)return e}}return null}
var ALL=[
 {s:'#title',t:'Name your canvas',d:'Click here to give it a title. It saves as you type.',tab:'notes'},
 {s:'#notes|.z[data-z=notes]',t:'Write or paste notes',d:'Type meeting bullets or paste a chat log. Tag owners with @name.',tab:'notes'},
 {s:'#mic',t:'Talk instead of type',d:'Tap the mic and speak. Your words turn into notes. Tap Stop when you are done.',tab:'notes'},
 {s:'#zs|.z[data-z=sketch]',t:'Sketch your idea',d:'Draw shapes, sticky notes and arrows. Pinch or scroll to zoom.',tab:'sketch'},
 {s:'#org|#org2',t:'Organize Plan',d:'One tap turns notes and sketches into decisions, actions with owners, and blockers.',tab:'plan'},
 {s:'#plan',t:'Your plan appears here',d:'Tick actions off as you finish them. It updates whenever you organize again.',tab:'plan'},
 {s:'#live',t:'Work together live',d:'Start a live session and share the link. You will see each other type and draw. Tap the people pill to see who is here. As the host you choose, per person, who can edit, comment or only view, and you can remove someone. Close the tab and come back: the same session resumes, even on another device.',tab:'notes',opt:1},
 {s:'#share-btn',t:'Share with the right access',d:'Copy a link that lets people edit, only comment, or only view. Export or print from here too.',tab:'notes'},
 {s:'#call-btn',t:'Talk face to face',d:'Start a call inside the canvas. Turn on CC for live captions, switch between floating, side-by-side and full screen, and tap Summarize to get an AI recap in the chat.',tab:'notes',opt:1},
 {s:'#chat-btn',t:'Chat with your team',d:'Message everyone in the session. Type @name to mention someone. If they are away, it waits in their inbox. Ask the AI by writing hey morrow (or @morrow), or tap the spark button and just say it.',tab:'notes',opt:1},
 {s:'#chat-btn',t:'Ask Morrow AI anything',d:'Write it like you would to a teammate: "hey morrow, what is left?", "tell Sam to send the deck Friday", "remind us tomorrow at 9", "mark the budget task done", "write an agenda in the notes" or "organize it". It knows your notes, sketch, plan and call captions. It also spots tasks, decisions and blockers in the chat and offers to add them with one tap.',tab:'notes',opt:1},
 {s:'#plan',t:'Edit your plan',d:'Use the pencil to edit an item, the bin to delete it, or the Add button for your own. Made a mistake? Tap Undo in the message that appears. Organizing again keeps the things you changed.',tab:'plan'},
 {s:'#menubar',t:'More in the menus',d:'File has PDF import and export. Insert has Comment on selection, so teammates can reply and @mention each other. Help has this tour and the bug report button.',tab:'notes'},
 {s:'#save',t:'Save it',d:'Save keeps the canvas in your account so you can open it from any device.',tab:'notes'}
];
function build(){
  if(els.root)return;
  var r=document.createElement('div');r.className='tour';r.hidden=true;
  r.innerHTML='<div class="t-spot"></div><div class="t-cur" aria-hidden="true"><i class="t-ring"></i><svg viewBox="0 0 24 24" width="30" height="30"><path d="M4 2l16 9-7 2-3 7z" fill="#12361f" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg></div><div class="t-card" role="dialog" aria-live="polite" aria-label="Guided tour"><div class="t-n"></div><h4></h4><p></p><div class="t-btns"><button class="btn ghost sm t-skip">Skip</button><span style="flex:1"></span><button class="btn ghost sm t-back">Back</button><button class="btn sm t-next">Next</button></div></div>';
  document.body.appendChild(r);
  els={root:r,spot:r.querySelector('.t-spot'),cur:r.querySelector('.t-cur'),card:r.querySelector('.t-card'),n:r.querySelector('.t-n'),h:r.querySelector('h4'),p:r.querySelector('p'),next:r.querySelector('.t-next'),back:r.querySelector('.t-back')};
  r.querySelector('.t-skip').onclick=end;els.next.onclick=function(){show(idx+1)};els.back.onclick=function(){show(idx-1)};
  document.addEventListener('keydown',function(e){if(!running)return;if(e.key==='Escape')end();if(e.key==='ArrowRight'||e.key==='Enter')show(idx+1);if(e.key==='ArrowLeft')show(idx-1)});
  window.addEventListener('resize',function(){if(running)place()});
}
function place(){
  var st=steps[idx];if(!st)return;var e=vis(st.s);
  var vw=innerWidth,vh=innerHeight,c=els.card;
  if(!e){els.spot.style.opacity=0;c.style.left=Math.max(12,(vw-c.offsetWidth)/2)+'px';c.style.top=Math.max(12,(vh-c.offsetHeight)/2)+'px';moveCur(vw/2,vh/2);return}
  var r=e.getBoundingClientRect(),pad=6;
  els.spot.style.opacity=1;els.spot.style.left=r.left-pad+'px';els.spot.style.top=r.top-pad+'px';els.spot.style.width=r.width+pad*2+'px';els.spot.style.height=r.height+pad*2+'px';
  var cw=c.offsetWidth,ch=c.offsetHeight,x=Math.min(Math.max(12,r.left+r.width/2-cw/2),vw-cw-12),y=r.bottom+18;
  if(y+ch>vh-12)y=r.top-ch-18;if(y<12)y=Math.min(vh-ch-12,r.top+16);
  c.style.left=x+'px';c.style.top=y+'px';
  moveCur(Math.min(vw-20,Math.max(10,r.left+r.width*.6)),r.top+Math.min(r.height*.6,60));
}
function moveCur(x,y){els.cur.style.transform='translate('+x+'px,'+y+'px)';els.cur.classList.remove('click');void els.cur.offsetWidth;setTimeout(function(){els.cur.classList.add('click')},700)}
function show(i){
  if(i<0)i=0;if(i>=steps.length){end(true);return}
  idx=i;var st=steps[i];
  if(st.tab&&!vis(st.s)&&typeof setTab==='function')try{setTab(st.tab,1)}catch(e){}
  var e=vis(st.s);if(e&&e.scrollIntoView)try{e.scrollIntoView({block:'nearest',behavior:'smooth'})}catch(x){}
  els.n.textContent='Step '+(i+1)+' of '+steps.length;els.h.textContent=st.t;els.p.textContent=st.d;
  els.next.textContent=i===steps.length-1?'Done':'Next';els.back.style.visibility=i?'visible':'hidden';
  setTimeout(place,e?260:200);
}
function start(){
  if(running)return;if(typeof view!=='undefined'&&view!=='app'){if(typeof go==='function')go('app','draft')}
  build();hideBubble();
  setTimeout(function(){
    steps=ALL.filter(function(s){return s.opt?!!vis(s.s):true});
    if(!steps.length)return;running=true;idx=0;els.root.hidden=false;document.body.classList.add('touring');
    els.cur.style.transform='translate('+innerWidth/2+'px,'+(innerHeight+40)+'px)';show(0)
  },350);
}
function end(done){running=false;if(els.root)els.root.hidden=true;document.body.classList.remove('touring');mark();if(done&&typeof toast==='function')toast('You are set. Tap the ? any time for help.')}

/* "Everything Morrow can do": a plain guide to every feature */
var GUIDE=[
 ['Write and capture',[
  ['Notes','Your document is a full page. One toolbar has the mic, formatting, font and size. Type, paste a chat log, or tap the mic and talk. Tag owners with @name. Start fast with a template (Meeting sync, Bug fix plan).'],
  ['Sketch','Draw boxes, circles, arrows and sticky notes. Pinch or scroll to zoom. Press F for full screen.'],
  ['Formatting','Bold, headings, lists, links, find and replace, import a file, and version history are in the notes toolbar.']]],
 ['Turn it into a plan',[
  ['Organize Plan','One tap makes decisions, actions with owners and deadlines, and blockers from your notes, sketch and call captions.'],
  ['Edit it your way','Use the pencil on an item to edit it, the bin to delete it, or Add for your own. Undo appears after each change. Organizing again keeps what you changed or ticked.'],
  ['Tick things off','Tick actions as they finish. Morrow-added items are kept even when you re-organize.']]],
 ['Work together',[
  ['Live sessions','Tap Live, share the link, and you all type and draw together. Close the tab and come back: the session resumes, even on another device.'],
  ['Who is here','Tap the people pill. The host picks per person: can edit, can comment, or view only. The host can also remove someone.'],
  ['Share','See who has access and change it: Owner, Editor, Commenter or Viewer. Copy an invite link for each role, remove someone, or reset links so old ones stop working. Export or print from here too.'],
  ['Comments','Select text and use Insert, Comment on selection. Teammates reply and @mention each other.']]],
 ['Talk',[
  ['Calls','Start a call inside the canvas. CC turns on captions (they also work on Safari and Firefox). Switch between floating, side by side and full screen. Drag the edge of the panel to resize it, or tap the arrow to collapse it to a small bar so your document gets the whole screen. The call keeps going while you switch between Document, Canvas and Plan. Summarize gives an AI recap in the chat.'],
  ['Chat','Open it any time. On your own it is a private line to Morrow AI; in a live session it is the team chat. Message the session. @name mentions someone; if they are away, it waits in their inbox next time they open Morrow.'],
  ['Reminders','Ask Morrow to remind you or the team. They show up when people next open Morrow.']]],
 ['Morrow AI (your teammate in the chat)',[
  ['Just ask','Write "hey morrow" or "@morrow" and then plain words. Typos and slang are fine.'],
  ['Questions','"what is left?", "who is blocked?", "summarize the call". It reads your notes, sketch, plan and captions.'],
  ['Get things done','"tell Sam to send the deck Friday", "remind us tomorrow at 9", "mark the budget task done", "add a blocker: waiting on legal".'],
  ['Write and organize','"write an agenda in the notes" adds text to the end of your notes. "organize it" builds the plan.'],
  ['It notices things','When someone says "I will send the deck Friday" or "we decided to launch Dec 12", a small card offers to add it to the plan. Tick Always to add these automatically.'],
  ['Voice','Tap the spark button in the chat and say it out loud.']]],
 ['Your dashboard',[
  ['Find things','Search your canvases and sort them. Canvases with open work or a live session come first, and a Live badge shows who is in one now.']]],
 ['On your phone',[
  ['Tabs','Use Notes, Sketch, Organize and Plan at the bottom. When you tap to type, the tabs hide so you have room, and come back when you are done.']]],
 ['New and improved',[
  ['Faster and steadier AI','Shorter answers, quicker replies, and it retries by itself if the AI is busy.'],
  ['Calls','More networks connect, and captions work in more browsers.'],
  ['Cleaner design','New icons, a calmer phone layout and bigger tap targets.']]]
];
function guide(){
  var o=document.getElementById('guide');
  if(!o){
    o=document.createElement('div');o.id='guide';o.className='guide';o.setAttribute('role','dialog');o.setAttribute('aria-label','Everything Morrow can do');
    var h='<div class="g-in"><div class="g-h"><h3>Everything Morrow can do</h3><button class="ib g-x" aria-label="Close"><svg class="i"><use href="#i-close"/></svg></button></div><p class="g-sub">Tap a section to open it.</p>';
    GUIDE.forEach(function(sec,i){
      h+='<details'+(i<2?' open':'')+'><summary>'+sec[0]+'</summary>';
      sec[1].forEach(function(it){h+='<div class="g-i"><b>'+it[0]+'</b><span>'+it[1].replace(/&/g,'&amp;').replace(/</g,'&lt;')+'</span></div>'});
      h+='</details>';
    });
    h+='<div class="g-f"><button class="btn sm" id="g-tour">Take the quick tour</button><button class="btn ghost sm" data-feedback>Send feedback</button></div></div>';
    o.innerHTML=h;document.body.appendChild(o);
    o.addEventListener('click',function(e){if(e.target===o||e.target.closest('.g-x'))o.hidden=true});
    o.querySelector('#g-tour').onclick=function(){o.hidden=true;start()};
    o.querySelector('[data-feedback]').addEventListener('click',function(){o.hidden=true});
    document.addEventListener('keydown',function(e){if(e.key==='Escape')o.hidden=true});
  }
  o.hidden=false;
}
/* help button + menu */
var fab,menu,bubble;
function hideBubble(){if(bubble)bubble.hidden=true}
function buildHelp(){
  fab=document.createElement('button');fab.className='helpfab';fab.id='helpfab';fab.setAttribute('aria-label','Help');fab.innerHTML='<svg class="i" style="width:22px;height:22px"><use href="#i-help"/></svg>';fab.hidden=true;
  menu=document.createElement('div');menu.className='helpmenu';menu.hidden=true;
  menu.innerHTML='<button data-h="guide">Everything Morrow can do</button><button data-h="tour">Take the quick tour</button><button data-feedback class="hfb">Send feedback or report a bug</button><div class="hk"><b>Shortcuts</b><span><kbd>Ctrl/Cmd</kbd>+<kbd>Enter</kbd> Organize</span><span><kbd>1</kbd>-<kbd>6</kbd> Pen, box, circle, arrow, sticky, eraser</span><span><kbd>F</kbd> Fullscreen sketch</span><span><kbd>+</kbd> <kbd>-</kbd> <kbd>0</kbd> Zoom</span><span><kbd>hey morrow</kbd> in chat: ask, assign, remind, write notes</span></div><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a><p>Morrow is in beta. Things may change.</p>';
  bubble=document.createElement('div');bubble.className='helpbubble';bubble.hidden=true;bubble.innerHTML='<b>Need a hand?</b> I can show you around.<button class="btn sm">Show me</button>';
  document.body.appendChild(fab);document.body.appendChild(menu);document.body.appendChild(bubble);
  fab.onclick=function(){menu.hidden=!menu.hidden;hideBubble()};
  menu.querySelector('[data-feedback]').addEventListener('click',function(){menu.hidden=true});menu.querySelector('[data-h=tour]').onclick=function(){menu.hidden=true;start()};menu.querySelector('[data-h=guide]').onclick=function(){menu.hidden=true;guide()};
  bubble.querySelector('button').onclick=start;
  var mm=document.getElementById('menu');
  if(mm&&!mm.querySelector('.mhelp')){
    var h0=document.createElement('button');h0.className='mhelp';h0.style.display='none';h0.textContent='Everything Morrow can do';h0.onclick=function(){mm.classList.remove('on');mm.hidden=true;guide()};
    var h1=document.createElement('button');h1.className='mhelp';h1.style.display='none';h1.textContent='Take the quick tour';h1.onclick=function(){mm.classList.remove('on');mm.hidden=true;start()};
    var h2=document.createElement('button');h2.className='mhelp';h2.style.display='none';h2.setAttribute('data-feedback','');h2.textContent='Send feedback or report a bug';
    mm.insertBefore(h2,mm.firstChild);mm.insertBefore(h1,mm.firstChild);mm.insertBefore(h0,mm.firstChild);
  }
  document.addEventListener('click',function(e){if(!menu.hidden&&!e.target.closest('.helpmenu,.helpfab'))menu.hidden=true});
}
function sync(){
  if(!fab)return;var on=typeof view!=='undefined'&&(view==='app'||view==='dash');fab.hidden=!on;if(!on)menu.hidden=true;
  clearTimeout(idleT);
  if(typeof view!=='undefined'&&view==='app'&&!nudged&&seen()&&!running)idleT=setTimeout(function(){if(view==='app'&&!running){nudged=true;bubble.hidden=false;setTimeout(hideBubble,12000)}},60000);
}
function init(){
  buildHelp();
  var g=go;go=function(v,a){g(v,a);sync();if(v==='app'&&!seen()&&!running)setTimeout(function(){if(view==='app'&&!seen()&&!running)start()},1200)};
  ['pointerdown','keydown'].forEach(function(n){document.addEventListener(n,function(){if(!nudged)sync()},{passive:true})});
  sync();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
window.MorrowTour={start:start,guide:guide};
})();
