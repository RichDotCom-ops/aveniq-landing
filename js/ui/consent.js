// Cookie and local-storage choice. "Essential only" stops optional preferences and history from being saved on this device.
(function(){
  var KEY='aq_consent',OPT=/^(aq_page|aq_view|aq_sound|aq_hist_|aq_auto)/;
  function get(){try{return localStorage.getItem(KEY)}catch(e){return null}}
  function set(v){try{localStorage.setItem(KEY,v)}catch(e){}}
  function purge(){try{Object.keys(localStorage).forEach(function(k){if(OPT.test(k))localStorage.removeItem(k)})}catch(e){}}
  // block optional writes when the choice is "essential"
  try{
    var orig=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){if(this===window.localStorage&&OPT.test(String(k))&&get()==='essential')return;return orig.call(this,k,v)};
  }catch(e){}
  if(get()==='essential')purge();
  var box=null;
  function close(){if(box){box.remove();box=null}}
  function choose(v){set(v);if(v==='essential')purge();close()}
  function show(){
    if(box)return;
    box=document.createElement('div');box.className='ckb';box.setAttribute('role','dialog');box.setAttribute('aria-label','Cookie settings');
    var h=document.createElement('h2');h.textContent='Cookies and local storage';
    var p=document.createElement('p');
    p.appendChild(document.createTextNode('Marrow saves a few things in your browser. Essential ones keep you signed in and keep your work safe. Optional ones remember your font, view, sound setting and version history. We use no ads or tracking. '));
    var a=document.createElement('a');a.href='privacy.html';a.textContent='Read the privacy policy';p.appendChild(a);p.appendChild(document.createTextNode('.'));
    var r=document.createElement('div');r.className='r';
    var e=document.createElement('button');e.type='button';e.textContent='Essential only';e.onclick=function(){choose('essential')};
    var y=document.createElement('button');y.type='button';y.className='p';y.textContent='Allow all';y.onclick=function(){choose('all')};
    r.appendChild(e);r.appendChild(y);box.appendChild(h);box.appendChild(p);box.appendChild(r);document.body.appendChild(box);
  }
  function init(){
    if(!get())show();
    document.addEventListener('click',function(ev){var t=ev.target&&ev.target.closest&&ev.target.closest('[data-cookies]');if(t){ev.preventDefault();show()}});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
