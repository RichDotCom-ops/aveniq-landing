// Phone typing: when a text box has focus, hide the extras (bottom tabs, help button) and follow the keyboard height.
(function(){
  var b=document.body,vv=window.visualViewport;
  function set(){if(vv)document.documentElement.style.setProperty('--vvh',vv.height+'px')}
  if(vv){vv.addEventListener('resize',set);vv.addEventListener('scroll',set);set()}
  function typing(e){var t=e.target;return t&&(t.tagName==='TEXTAREA'||(t.tagName==='INPUT'&&/text|search|^$/.test(t.type||''))||t.isContentEditable)}
  document.addEventListener('focusin',function(e){if(typing(e)&&matchMedia('(max-width:700px)').matches)b.classList.add('kb')});
  document.addEventListener('focusout',function(){setTimeout(function(){if(!typing({target:document.activeElement}))b.classList.remove('kb')},120)});
})();
