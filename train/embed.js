// Writes a weights file into the page's AI_NET (30-base.js), each rounded to 4 decimals, wrapped at 120 columns.
const fs = require('fs');
const w = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
if (!Array.isArray(w) || w.length !== 811 || !w.every(Number.isFinite)) throw new Error('weights: want 811 finite numbers, got ' + (w && w.length));
const file = process.argv[3] || __dirname + '/../src/30-base.js';
let s = fs.readFileSync(file, 'utf8');
const nums = w.map((x) => { const r = +x.toFixed(4); return (r === 0 ? 0 : r).toString().replace(/^(-?)0\./, '$1.'); });
const lines = []; let line = '';
for (const n of nums) { if (line.length + n.length + 1 > 116) { lines.push(line); line = ''; } line += (line ? ',' : '') + n; }
lines.push(line);
const text = 'const AI_NET = [\n  ' + lines.join(',\n  ') + '\n];';
const re = /const AI_NET = \[[\s\S]*?\];/;
if (!re.test(s)) throw new Error('no AI_NET in ' + file);
s = s.replace(re, text);
fs.writeFileSync(file, s);
console.log('embedded', w.length, 'weights,', text.length, 'chars');
