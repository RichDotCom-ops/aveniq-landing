"use strict";
/* ---------- voice ---------- */
var recog=null,recording=false,micBaseText='',micFinalTail='',micBusy=false;
function micSupported(){return !!(window.SpeechRecognition||window.webkitSpeechRecognition)}
function micUi(){
  var on=recording,mic=$('#mic'),stop=$('#micstop');
  mic.classList.toggle('rec',on);mic.setAttribute('aria-pressed',on?'true':'false');
  mic.setAttribute('title',on?'Recording…':'Start voice input');mic.setAttribute('aria-label',on?'Recording in progress':'Start voice input');
  stop.hidden=!on;mic.hidden=on;$('#mic-status').textContent=on?'Listening… tap Stop to finish':'';
}
function stopRecording(){if(H.dictateStop)H.dictateStop();micBusy=false;if(recog){try{recog.stop()}catch(e){}}if(recording){recording=false;micUi();if(micFinalTail.trim())toast('Recording stopped')}}
function startRecording(){
  if(!micSupported()){if(H.dictate)H.dictate();else toast('Voice input is not available here.');return}
  if(recording)return;
  var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  recog=new SR();recog.continuous=true;recog.interimResults=true;recog.lang=navigator.language||'en-US';recog.maxAlternatives=1;
  micBaseText=$('#notes').value;micFinalTail='';micBusy=true;
  recog.onstart=function(){micBusy=false;recording=true;micUi();toast('Recording… tap Stop when done')};
  recog.onresult=function(e){var finalTxt='',interim='';for(var i=e.resultIndex;i<e.results.length;i++){var res=e.results[i];if(res.isFinal)finalTxt+=res[0].transcript;else interim+=res[0].transcript}if(finalTxt)micFinalTail+=finalTxt;var el=$('#notes');el.value=(micBaseText?(micBaseText.replace(/\s+$/,'')+'\n'):'')+micFinalTail+interim;el.scrollTop=el.scrollHeight;changed()};
  recog.onerror=function(ev){if(ev.error==='aborted')return;if(ev.error==='not-allowed'||ev.error==='service-not-allowed')toast('Microphone permission denied. Enable it in your browser settings.');else if(ev.error!=='no-speech')toast('Mic error: '+ev.error);recording=false;micBusy=false;micUi()};
  recog.onend=function(){micBusy=false;if(recording){try{recog.start()}catch(e){recording=false;micUi()}}else micUi()};
  try{recog.start()}catch(e){toast('Could not start mic. Try again.');recording=false;micBusy=false;micUi()}
}
$('#mic').onclick=function(){if(recording){toast('Recording already. Tap Stop to finish.');return}startRecording()};
$('#micstop').onclick=function(){stopRecording()};
window.addEventListener('beforeunload',stopRecording);
