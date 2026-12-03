"use strict";
/* ---------- feedback: report a bug or share an idea (saved to Supabase, no email needed) ---------- */
(function(){
  var box;
  function build(){
    if(box)return;
    box=document.createElement('div');box.className='mdl-back';box.hidden=true;
    box.innerHTML='<div class="mdl fbm" role="dialog" aria-modal="true" aria-label="Send feedback"><div class="mdl-h"><h3>Send feedback</h3><button class="ib" id="fb-x" aria-label="Close">&times;</button></div><div class="mdl-b">'
     +'<p class="fbp">Morrow is in beta. Tell us what broke or what you wish it did.</p>'
     +'<div class="fbk" role="radiogroup" aria-label="Type"><button type="button" class="on" data-k="bug">Bug</button><button type="button" data-k="idea">Idea</button><button type="button" data-k="other">Other</button></div>'
     +'<textarea class="in" id="fb-m" rows="5" maxlength="2000" placeholder="What happened? What did you expect?"></textarea>'
     +'<input class="in" id="fb-e" type="email" maxlength="160" placeholder="Your email (optional, only if you want a reply)" autocomplete="email">'
     +'<p class="fbn">We also send the page you are on and your browser name. Nothing from your canvases.</p>'
     +'<div class="acts"><button class="btn" id="fb-s">Send</button><span id="fb-r" class="fbr" aria-live="polite"></span></div></div></div>';
    document.body.appendChild(box);
    var kind='bug';
    box.addEventListener('click',function(e){
      if(e.target===box||e.target.id==='fb-x')close();
      var k=e.target.closest('[data-k]');if(k){kind=k.dataset.k;[].forEach.call(box.querySelectorAll('[data-k]'),function(b){b.classList.toggle('on',b===k)})}
    });
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!box.hidden)close()});
    box.querySelector('#fb-s').onclick=function(){
      var m=box.querySelector('#fb-m').value.trim(),r=box.querySelector('#fb-r'),b=this;
      if(m.length<4){r.textContent='Write a few words first.';return}
      if(!sb){r.textContent='Cannot send right now.';return}
      b.disabled=true;r.textContent='Sending…';
      var em=box.querySelector('#fb-e').value.trim()||(me&&me.email)||'';
      sb.rpc('morrow_feedback_submit',{p_kind:kind,p_message:m,p_page:(view||'')+' '+location.pathname,p_email:em,p_ua:navigator.userAgent.slice(0,200)}).then(function(x){
        b.disabled=false;
        if(x.error){r.textContent='Could not send. Try again in a minute.';return}
        box.querySelector('#fb-m').value='';r.textContent='';close();toast('Thanks! Your feedback was sent.')
      },function(){b.disabled=false;r.textContent='Could not send. Check your connection.'});
    };
  }
  function open(){build();box.hidden=false;setTimeout(function(){box.querySelector('#fb-m').focus()},30)}
  function close(){if(box)box.hidden=true}
  H.feedback=open;window.MorrowFeedback=open;
  document.addEventListener('click',function(e){var t=e.target.closest('[data-feedback]');if(t){e.preventDefault();open()}});
})();
