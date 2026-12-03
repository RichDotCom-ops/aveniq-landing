// Landing orb: tilts gently toward the pointer, and can be dragged to spin faster.
(function(){
  var o=document.getElementById('orb3d');if(!o||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  var art=o.parentNode,tilt=o.querySelector('.tilt');
  art.addEventListener('pointermove',function(e){
    var r=art.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;
    tilt.style.setProperty('--tx',(-y*16).toFixed(1)+'deg');tilt.style.setProperty('--ty',(x*22).toFixed(1)+'deg');
  });
  art.addEventListener('pointerleave',function(){tilt.style.setProperty('--tx','0deg');tilt.style.setProperty('--ty','0deg')});
})();
