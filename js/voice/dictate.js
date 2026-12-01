// Voice typing for the notes box on browsers without built-in speech recognition (Firefox, etc.).
import {canRecord,startRecorder,errMsg,fmt} from './recorder.js';
import {transcribe} from './stt.js';
export function initDictate(AQ){
  let rec=null;
  const status=t=>{AQ.$('#mic-status').textContent=t};
  async function start(){
    if(rec)return;
    if(!canRecord()){AQ.toast('Voice input is not supported on this browser.');return}
    try{rec=await startRecorder(120,s=>status('Recording '+fmt(s)+' · tap Stop'),()=>finish())}
    catch(e){AQ.toast(errMsg(e));return}
    AQ.setRecording(true);
  }
  async function finish(){
    if(!rec)return;
    const r=rec;rec=null;AQ.setRecording(false);
    const out=await r.stop();
    if(out.blob.size<1500){AQ.toast('Did not catch anything. Try again.');return}
    status('Transcribing…');
    try{
      const text=(await transcribe(AQ,out.blob)).trim();
      status('');
      if(!text){AQ.toast('No speech found.');return}
      const ta=AQ.$('#notes');
      ta.value=(ta.value?ta.value.replace(/\s+$/,'')+'\n':'')+text;
      ta.scrollTop=ta.scrollHeight;AQ.changed();
    }catch{status('');AQ.toast('Could not transcribe. Try again.')}
  }
  AQ.hooks.dictate=start;
  AQ.hooks.dictateStop=()=>{if(rec)finish()};
}
