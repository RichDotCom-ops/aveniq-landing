// Small notification sounds made with Web Audio (no files). Mute from Tools > Sound effects.
const AQ=window.AQ;
let ctx=null;
const on=()=>{try{return localStorage.getItem('aq_sound')!=='off'}catch(e){return true}};
const TONES={
  msg:[[880,.0,.09],[1175,.09,.12]],
  join:[[523,0,.1],[659,.1,.1],[784,.2,.16]],
  leave:[[659,0,.1],[494,.1,.16]],
  call:[[698,0,.14],[880,.2,.14],[698,.4,.14],[880,.6,.14]],
  mention:[[988,0,.08],[1319,.08,.1],[988,.2,.08],[1319,.28,.14]],
  done:[[784,0,.08],[1047,.08,.18]]
};
function play(name){
  if(!on())return;const seq=TONES[name];if(!seq)return;
  try{
    ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();
    if(ctx.state==='suspended')ctx.resume();
    const t0=ctx.currentTime;
    seq.forEach(([f,at,d])=>{
      const o=ctx.createOscillator(),g=ctx.createGain();
      o.type='sine';o.frequency.value=f;
      g.gain.setValueAtTime(0,t0+at);g.gain.linearRampToValueAtTime(.16,t0+at+.015);g.gain.exponentialRampToValueAtTime(.0001,t0+at+d+.08);
      o.connect(g);g.connect(ctx.destination);o.start(t0+at);o.stop(t0+at+d+.1);
    });
  }catch(e){}
}
if(AQ){
  AQ.sound=play;
  AQ.hooks=AQ.hooks||{};
  AQ.hooks.soundToggle=()=>{const now=!on();try{localStorage.setItem('aq_sound',now?'on':'off')}catch(e){}AQ.toast(now?'Sound effects on':'Sound effects off');if(now)play('done')};
  AQ.hooks.soundOn=on;
}
