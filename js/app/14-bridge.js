"use strict";
/* ---------- bridge for js/live/* (kept small on purpose) ---------- */
window.AQ={hooks:H,toStr:toStr,esc:esc,ic:ic,toast:toast,rid:rid,colorFor:colorFor,$:$,
 state:function(){return{me:me,view:view,cur:cur,objs:objs,dr:dr,vx:vx,vy:vy,vs:vscale,dpr:dpr}},
 setObjs:function(a){objs=a;cur.objs=a},
 setPlan:function(p){cur.plan=sanitizePlan(p);rp()},
 setStatus:setStatus,toWorld:toWorld,draw:draw,sched:sched,save:save,persist:persist,go:go,
 newCanvas:function(){cur=blank();fill()},
 cfg:{stt:SB_URL+'/functions/v1/aveniq-stt',key:SB_KEY},setRecording:function(on){recording=on;micUi()},changed:changed,
 rt:function(){return sbA},sb:function(){return sb},
 setPresence:function(list,myId){var n=presenceList&&presenceList.length||0;presenceList=list;myPresenceId=myId;renderPresence();if(list&&list.length>n&&n>0&&window.AQ.sound)window.AQ.sound('join')}};
