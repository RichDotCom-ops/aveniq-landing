// Fast checks with no browser: node tests/units.mjs
import {detect} from '../js/live/nudge.js';
import {ASK_RE} from '../js/live/assistant.js';
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.log('FAIL',m)}};
const d=(t)=>detect(t,'Hassen');
ok(d("I'll send the deck by Friday")?.owner==='Hassen'&&d("I'll send the deck by Friday").due==='Friday','commitment');
ok(d('Sam, can you review the budget?')?.owner==='Sam','assign');
ok(d('we decided to launch on Dec 12')?.kind==='decision','decision');
ok(d("we're blocked on the logo")?.kind==='blocker','blocker');
ok(d('remind me tomorrow to call mom')?.kind==='remind','remind');
ok(d('lol ok sounds good')===null,'smalltalk ignored');
ok(d('I will be late')===null,'be-late ignored');
for(const t of ['@morrow hi','@marrow hi','hey morrow what is left','morrow, summarize'])ok(ASK_RE.test(t),'ask '+t);
for(const t of ['I love tomorrow','morrowind is fun','see you tomorrow'])ok(!ASK_RE.test(t),'no ask '+t);
console.log(fail?fail+' failed':'units ok');process.exit(fail?1:0);
