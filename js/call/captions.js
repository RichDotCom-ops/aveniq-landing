// Live captions: the browser turns your own voice into text. Each person captions themselves,
// and the words are shared with the call (so everyone sees captions, even without a microphone API).
export function captionsSupported(){return !!(window.SpeechRecognition||window.webkitSpeechRecognition)}
export function createCaptions({onText,onError}){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  let rec=null,want=false,fails=0;
  function build(){
    const r=new SR();r.continuous=true;r.interimResults=true;r.maxAlternatives=1;r.lang=navigator.language||'en-US';
    r.onresult=e=>{
      for(let i=e.resultIndex;i<e.results.length;i++){
        const res=e.results[i],t=String(res[0]&&res[0].transcript||'').trim();
        if(t)onText(t,!!res.isFinal);
      }
      fails=0;
    };
    r.onerror=e=>{
      const code=e&&e.error;
      if(code==='not-allowed'||code==='service-not-allowed'){want=false;onError('blocked')}
      else if(code==='network'){fails++;if(fails>=3){want=false;onError('network')}}
      // 'no-speech' and 'aborted' are normal: it restarts below
    };
    r.onend=()=>{if(want)setTimeout(()=>{if(want)start()},fails?1200:150)};
    return r;
  }
  function start(){
    if(!SR)return false;
    want=true;
    try{rec=build();rec.start()}catch(e){/* already running */}
    return true;
  }
  function stop(){want=false;try{rec&&rec.abort()}catch(e){}rec=null}
  return {start,stop,on:()=>want};
}
