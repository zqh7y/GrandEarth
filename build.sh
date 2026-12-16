#!/bin/sh
# Joins the source parts in src/ into the one self-contained page, index.html (three.js and the fonts included, from
# src/vendor), and checks its script parses. Then makes the installable app in app/: the same page with its manifest,
# icons and offline worker linked in.
set -e
cd "$(dirname "$0")"
cat src/00-head.html src/vendor/fonts.css src/10-style.css src/20-body.html src/vendor/three.min.js src/27-app.html src/30-base.js src/40-gen.js src/50-state.js src/52-dice.js src/53-garage.js src/55-ideas.js src/56-hztex.js src/57-partpic.js src/58-cars.js src/59-parts.js src/60-kit.js src/65-room.js src/70-view.js src/80-wire.js src/90-race.js > index.html
node -e "
const s = require('fs').readFileSync('index.html', 'utf8');
new Function(s.slice(s.lastIndexOf('<script>') + 8, s.lastIndexOf('</script>')));
" && echo "built index.html ($(wc -l < index.html) lines), script parses"
node -e "
const fs = require('fs');
let s = fs.readFileSync('index.html', 'utf8');
s = s.replace('<title>Grand Earth</title>', '<title>Grand Earth</title>\\n' + fs.readFileSync('app/head.html', 'utf8').trim());
const i = s.lastIndexOf('</body>');
fs.writeFileSync('app/index.html', s.slice(0, i) + fs.readFileSync('app/tail.html', 'utf8').trim() + '\\n' + s.slice(i));
" && echo "built app/index.html (installable)"
