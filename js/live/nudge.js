// Morrow quietly reads the chat and spots things worth keeping: promises, tasks, decisions, blockers, reminders.
// It never calls the AI for this (free and instant). It offers a one-tap card; people can switch on "Auto-add".
const DAYS='today|tonight|tomorrow|tmrw|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun|eod|end of (?:the )?(?:day|week)|next week|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \\d{1,2}';
const DUE=new RegExp('\\b(?:by|before|until|on)\\s+('+DAYS+')\\b','i');
const DUE2=/\b(tomorrow|tonight|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const clean=(s,keep)=>cap(String(s).replace(keep?/$^/:DUE,'').replace(keep?/$^/:/\b(tomorrow|tonight)\b/i,'').replace(/\b(please|pls|plz|today|tonight|tomorrow)\b\s*$/i,'').replace(/[\s,.;:!?-]+$/,'').trim());
const SKIP=/^(be|think|see|try|say|get back|check in|let you know|let us know|do that|do it|go|call it|help)\b/i;
export function detect(text,from){
  const t=String(text||'').trim();
  if(t.length<12||t.length>300||/^\s*\/|https?:\/\/\S+$/.test(t))return null;
  let m;
  const due=(t.match(DUE)||[])[1]||(t.match(DUE2)||[])[1]||'';
  if(/\bremind (me|us|@?\p{L}+)\b/iu.test(t)&&/\b(tomorrow|tonight|today|at \d|in \d|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next week|morning|evening)\b/i.test(t))return {kind:'remind',text:t,label:'Set a reminder: '+t.slice(0,90)};
  if((m=t.match(/\b(?:we decided(?: to| on)?|we'?re going with|let'?s go with|we agreed(?: to| on)?|decision:|final answer:)\s*(.{4,120})/i)))return {kind:'decision',text:clean(m[1],1),label:'Decision'};
  if((m=t.match(/\b(?:blocked (?:on|by)|waiting (?:on|for)|stuck (?:on|with)|can'?t (?:move|start|continue) until)\s*(.{3,100})/i)))return {kind:'blocker',text:clean(t.replace(/^.*?(blocked|waiting|stuck|can'?t)/i,'$1')),label:'Blocker'};
  if((m=t.match(/^@?(\p{L}[\p{L}\p{N}_-]{1,20}),?\s+(?:can|could|will|would) you(?: please)?\s+(.{6,110}?)[?.!]*$/iu)))return {kind:'action',owner:m[1],text:clean(m[2]),due,label:'Task for '+m[1]};
  if((m=t.match(/^@(\p{L}[\p{L}\p{N}_-]{1,20})\s+(?:please\s+)?(.{8,110}?)[.!]*$/u))&&/^(please\s+)?[a-z]+/i.test(m[2])&&!/\?$/.test(t)&&/^(send|make|write|review|check|fix|update|add|create|finish|prepare|book|call|email|share|post|upload|build|design|draft|submit|order|schedule|set up|look|handle|take|get|finalize|confirm|test|read|plan)\b/i.test(m[2]))return {kind:'action',owner:m[1],text:clean(m[2]),due,label:'Task for '+m[1]};
  if((m=t.match(/\b(?:i'?ll|i will|i'?m going to|i can|i got|i'?ve got|let me|i'?ll take)\s+(.{6,100}?)(?:[.!?]|$)/i))&&!SKIP.test(m[1])&&/^[a-z]+/i.test(m[1]))return {kind:'action',owner:from,text:clean(m[1]),due,label:'Task for you'};
  if((m=t.match(/\b(?:we (?:need|have) to|we should|someone (?:needs|has) to|don'?t forget to|todo:?|to-do:?|need to remember to)\s*(.{6,100}?)(?:[.!?]|$)/i))&&!SKIP.test(m[1]))return {kind:'action',owner:'',text:clean(m[1]),due,label:'Task'};
  return null;
}
