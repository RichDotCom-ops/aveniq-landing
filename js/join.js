// Invite links (join.html?live=...) show a "Join my meeting" preview when shared, then open the app in the same room.
(function(){var q=location.search||'',d=location.pathname.replace(/[^/]*$/,''),u=d+q+location.hash;
if(/[?&]live=[A-Za-z0-9]{16,32}(&|$)/.test(q))location.replace(u);
document.addEventListener('DOMContentLoaded',function(){var a=document.getElementById('go');if(a)a.href=u})})();
