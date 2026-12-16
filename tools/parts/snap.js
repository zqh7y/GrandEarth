// The tuning parts' pictures, rendered from their own 3D models (src/59-parts.js, shown by the garage's showroom in
// src/65-room.js): one PNG each, with a clear background. With them the stock engine and tyres and the rotary coupe you
// start in. Then make.py turns the folder into src/57-partpic.js.
//   node tools/parts/snap.js <out folder>        (needs Playwright; builds nothing, reads index.html as built)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2];
if (!OUT) { console.error('usage: node tools/parts/snap.js <out folder>'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const IDS = ['eng_i6', 'eng_v6', 'eng_flat6', 'eng_v8', 'eng_v10', 'eng_v12', 'eng_w16', 'tb_single', 'tb_scroll', 'tb_charger', 'tb_twin', 'tb_quad',
  'ty_sport', 'ty_semi', 'ty_hard', 'ty_medium', 'ty_soft', 'n2_small', 'n2_big', 'n2_twin', 'n2_port', 'stock_engine', 'stock_tyres', 'rotary'];
const PX = 384;   // rendered this big, then made small by make.py
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto('file://' + path.resolve(__dirname, '../../index.html') + '#debug&morph=0');
  await page.waitForFunction(() => window.pebble && window.pebble.view && window.pebble.view.showroom && !document.getElementById('stage').classList.contains('is-booting'), null, { timeout: 120000 });
  for (const id of IDS) {
    const url = await page.evaluate(([id, px]) => window.pebble.view.showroom.snap(id, px), [id, PX]);
    if (!url) { console.log('no model for', id); continue; }
    fs.writeFileSync(path.join(OUT, id + '.png'), Buffer.from(url.split(',')[1], 'base64'));
  }
  console.log(IDS.length, 'pictures in', OUT);
  await browser.close();
})();
