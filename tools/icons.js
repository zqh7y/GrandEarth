// The app's icons, drawn as SVG and rendered to PNG: a tiny planet (sea, land, sand) with its road and a red car, on
// white. `maskable` keeps the planet inside the middle 80%, for launchers that crop the icon to their own shape.
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const svg = (k) => {
  const c = 256, r = 150 * k;   // the planet's centre and radius in a 512 square
  const s = (x) => (c + (x - c) * k).toFixed(1);   // scale a 512-square coordinate about the centre
  const P = (d) => d.replace(/(-?\d+\.?\d*),(-?\d+\.?\d*)/g, (_, x, y) => s(+x) + ',' + s(+y));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="sea" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#6fc3f5"/><stop offset="0.6" stop-color="#3d97e2"/><stop offset="1" stop-color="#2b7fd6"/></radialGradient>
    <radialGradient id="shade" cx="38%" cy="32%" r="80%"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#0b2a4a" stop-opacity="0.32"/></radialGradient>
    <clipPath id="ball"><circle cx="${c}" cy="${c}" r="${r}"/></clipPath>
  </defs>
  <rect width="512" height="512" fill="#ffffff"/>
  <circle cx="${c}" cy="${c + 14 * k}" r="${r * 1.02}" fill="#0b2a4a" opacity="0.08"/>
  <circle cx="${c}" cy="${c}" r="${r}" fill="url(#sea)"/>
  <g clip-path="url(#ball)">
    <path d="${P('M 120,190 C 150,120 250,96 318,118 C 382,138 410,200 396,256 C 384,306 330,330 286,350 C 236,372 168,372 136,330 C 108,292 100,236 120,190 Z')}" fill="#f3dfa2"/>
    <path d="${P('M 134,196 C 160,136 250,114 314,134 C 372,152 394,206 382,252 C 370,298 322,318 282,336 C 236,356 176,354 148,320 C 122,288 116,236 134,196 Z')}" fill="#86d35f"/>
    <path d="${P('M 300,150 C 340,160 368,196 362,232 C 336,222 304,196 300,150 Z')}" fill="#6fc24d"/>
    <path d="${P('M 150,300 C 176,316 214,326 248,322 C 230,342 180,346 150,300 Z')}" fill="#6fc24d"/>
    <path d="${P('M 330,380 C 360,368 392,374 400,392 C 380,410 344,404 330,380 Z')}" fill="#86d35f"/>
  </g>
  <ellipse cx="${c}" cy="${s(236)}" rx="${(96 * k).toFixed(1)}" ry="${(64 * k).toFixed(1)}" fill="none" stroke="#1d1f24" stroke-width="${(22 * k).toFixed(1)}" transform="rotate(-14 ${c} ${s(236)})"/>
  <ellipse cx="${c}" cy="${s(236)}" rx="${(96 * k).toFixed(1)}" ry="${(64 * k).toFixed(1)}" fill="none" stroke="#ffffff" stroke-width="${(3 * k).toFixed(1)}" stroke-dasharray="${(10 * k).toFixed(1)} ${(10 * k).toFixed(1)}" transform="rotate(-14 ${c} ${s(236)})"/>
  <g transform="translate(${s(338)} ${s(206)}) rotate(68) scale(${k})"><rect x="-13" y="-8" width="26" height="16" rx="4" fill="#ff4a2e"/><rect x="2" y="-6" width="7" height="12" rx="2" fill="#1d1f24" opacity="0.55"/></g>
  <circle cx="${c}" cy="${c}" r="${r}" fill="url(#shade)"/>
</svg>`;
};
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
  for (const [name, k, size] of [['icon-512', 1.18, 512], ['icon-192', 1.18, 192], ['maskable-512', 0.92, 512], ['apple-180', 1.08, 180]]) {
    fs.writeFileSync(`${OUT}/${name}.svg`, svg(k));
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><body style="margin:0"><img src="data:image/svg+xml;base64,${Buffer.from(svg(k)).toString('base64')}" style="width:${size}px;height:${size}px;display:block"></body></html>`);
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${OUT}/${name}.png` });
    fs.unlinkSync(`${OUT}/${name}.svg`);
  }
  await browser.close();
  console.log('icons in', OUT);
})();
