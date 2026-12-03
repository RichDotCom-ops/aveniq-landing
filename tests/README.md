Run before every push:
  node tests/units.mjs
  python3 -m http.server 8099 &  then  NODE_PATH=$(npm root -g) node tests/smoke.js
