// Phone typing: when a text box has focus, hide the extras (bottom tabs, help button) and follow the keyboard height.
(function(){
  var b=document.body,vv=window.visualViewport;
  function set(){if(!vv)return;var r=document.documentElement.style;r.setProperty('--vvh',vv.height+'px');r.setProperty('--vvt',vv.offsetTop+'px');var l=document.querySelector('#chat:not([hidden]) .chat-l:not([hidden])');if(l)l.scrollTop=l.scrollHeight}
  if(vv){vv.addEventListener('resize',set);vv.addEventListener('scroll',set);set()}
  function typing(e){var t=e.target;return t&&(t.tagName==='TEXTAREA'||(t.tagName==='INPUT'&&/text|search|^$/.test(t.type||''))||t.isContentEditable)}
  document.addEventListener('focusin',function(e){if(typing(e)&&matchMedia('(max-width:700px)').matches)b.classList.add('kb')});
  document.addEventListener('focusout',function(){setTimeout(function(){if(!typing({target:document.activeElement}))b.classList.remove('kb')},120)});
})();
