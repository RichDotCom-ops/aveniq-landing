"use strict";
var _go2=go;go=function(v,a){_go2(v,a);if(v==='set'&&me){var av=$('#s-av');if(av)av.textContent=(me.name||'M').charAt(0).toUpperCase();var n=0;try{n=dcache().length}catch(e){}$('#s-count').textContent=n?'You have '+n+' saved canvas'+(n===1?'':'es')+' in your account.':'Your canvases are stored in your account.'}};

var _setUser=setUser;setUser=function(u){_setUser(u);$$('.lg-out').forEach(function(e){e.hidden=!!me});$$('.lg-in').forEach(function(e){e.hidden=!me})};
