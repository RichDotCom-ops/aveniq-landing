"use strict";
/* ---------- presence ---------- */
var presenceChannel=null,presenceList=[],myPresenceId=null;
var AV_COLORS=['#16803c','#2563eb','#d9480f','#7c3aed','#0891b2','#be185d','#b45309','#0f766e','#4338ca','#9d174d'];
function hashStr(s){var h=0;s=toStr(s);for(var i=0;i<s.length;i++){h=(h<<5)-h+s.charCodeAt(i);h|=0}return Math.abs(h)}
function colorFor(id){return AV_COLORS[hashStr(id)%AV_COLORS.length]}
function initials(name){var s=toStr(name).trim().replace(/^@/,'');if(!s)return'?';var parts=s.split(/[\s._-]+/).filter(Boolean);if(parts.length>=2)return(parts[0][0]+parts[1][0]).toUpperCase();return s.slice(0,2).toUpperCase()}
function avatarEl(user,isMe){var el=document.createElement('div');el.className='av'+(isMe?' me':'');el.style.background=/^#[0-9a-fA-F]{6}$/.test(toStr(user.color))?user.color:colorFor(user.id||user.name);el.innerHTML='<span>'+esc(initials(user.name))+'</span><span class="dot"></span><span class="tip">'+esc(user.name||'Guest')+(isMe?' (you)':'')+'</span>';return el}
function renderPresence(){
  var box=$('#presence');if(!box)return;if(view!=='app'){box.innerHTML='';return}
  box.innerHTML='';var people=presenceList.filter(function(p){return p&&p.id});
  if(!people.length){box.innerHTML='<div class="alone"><span class="pulse"></span>Just you</div>';return}
  var stack=document.createElement('div');stack.className='stack';
  people.slice(0,4).forEach(function(u){stack.appendChild(avatarEl(u,u.id===myPresenceId))});
  if(people.length>4){var more=document.createElement('div');more.className='av more';more.textContent='+'+(people.length-4);more.title=people.slice(4).map(function(u){return toStr(u.name)}).join(', ');stack.appendChild(more)}
  var count=document.createElement('div');count.className='alone';count.innerHTML='<span class="pulse"></span>'+people.length+' viewing';
  box.appendChild(count);box.appendChild(stack);
}
function presenceInit(){renderPresence()} /* presence now lives only inside a private live session (js/live) */
function presenceStop(){try{if(presenceChannel){presenceChannel.unsubscribe();presenceChannel=null}}catch(e){}presenceList=[];renderPresence()}

function toast(m,act,fn){var t=document.createElement('div');t.className='toast';var s=document.createElement('span');s.textContent=toStr(m);t.appendChild(s);var ms=2600;if(act&&fn){var b=document.createElement('button');b.className='toast-act';b.type='button';b.textContent=act;b.onclick=function(){t.remove();fn()};t.appendChild(b);ms=6000;t.classList.add('has-act')}document.body.appendChild(t);setTimeout(function(){t.remove()},ms)}
function theme(t){var r=document.documentElement;if(t==='light'||t==='dark')r.setAttribute('data-theme',t);else r.removeAttribute('data-theme');setTimeout(function(){if(typeof draw==="function")draw()},0)}
theme(g('aq_theme','system'));

function setUser(u){me=u?{id:u.id,email:u.email||'',name:toStr((u.user_metadata&&u.user_metadata.name)||(u.email||'').split('@')[0])||'User'}:null;nav();if(presenceChannel){try{presenceChannel.track({id:me?me.id:'guest',name:me?me.name:'Guest',color:colorFor(me?me.id:'guest'),ts:Date.now()})}catch(e){}}}
function nav(){var h;if(!me)h=(view==='landing'?'':'')+'<a data-go="auth" data-arg="login">Log in</a><a class="btn sm" data-go="auth" data-arg="signup">Sign up</a>';else h='<a data-go="dash">Dashboard</a><a data-go="set">Settings</a><a class="btn sm" data-go="app" data-arg="draft">Canvas</a>';$('#nav').innerHTML=h}
