Run before every push:
  node tests/units.mjs
  python3 -m http.server 8099 &  then  NODE_PATH=$(npm root -g) node tests/smoke.js
- `tests/call-relay.js`: blocks the direct connection and checks call audio still flows through the live room.
