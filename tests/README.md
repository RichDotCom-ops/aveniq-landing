Run before every push:
  node tests/units.mjs
  python3 -m http.server 8099 &  then  NODE_PATH=$(npm root -g) node tests/smoke.js
- `tests/call-relay.js`: blocks the direct connection and checks call audio still flows through the live room.
- `tests/xss.js`: a fake attacker in a live room sends booby-trapped names, chat, comments, AI plan items; checks nothing runs.
- `tests/panel.js`: meeting panel collapse, resize, and section switching keep the call connected.
- `tests/share.js`: roles, invite links, remove access, reset links, spoofed "host ended" ignored, call button visible.
