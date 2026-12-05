// Landing walkthrough video: plays muted on loop; the button restarts it with sound.
(function(){var v=document.getElementById('demo-vid'),b=document.getElementById('demo-sound');if(!v||!b)return;
  b.addEventListener('click',function(){v.muted=false;v.currentTime=0;v.loop=false;v.play();b.hidden=true;if(window.mtrack)mtrack('video_play')});
  v.addEventListener('ended',function(){v.muted=true;v.loop=true;v.play();b.hidden=false})})();
