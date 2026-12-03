// Renders the "pairing" opener the Field Notes template asks for: the etched card beside a real
// screenshot from the build session, on the same paper.
//   node docs/field-note/card/render-pair.mjs <screenshot.png> "<caption>" <out.png>
// PHOTO_ONLY=1 drops the card and centres the screenshot on the paper.
import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { writeFileSync, unlinkSync } from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const [photoArg, caption = '', outArg = 'pair.png'] = process.argv.slice(2);
if (!photoArg) { console.error('usage: render-pair.mjs <screenshot.png> "<caption>" <out.png>'); process.exit(1); }
const W = 2400, H = 1200;
const photoOnly = process.env.PHOTO_ONLY === '1';
const card = pathToFileURL(path.join(here, 'card.png')).href;
const photo = pathToFileURL(path.resolve(photoArg)).href;
const out = path.resolve(outArg);

const html = `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Special+Elite&display=block" rel="stylesheet">
<style>
  html, body { margin: 0; background: #efe6d2; }
  body { width: ${W}px; height: ${H}px; overflow: hidden; position: relative; }
  .layer { position: absolute; inset: 0; width: ${W}px; height: ${H}px; pointer-events: none; }
  .card { position: absolute; left: 120px; top: 200px; width: 1120px; transform: rotate(-1.2deg);
          box-shadow: 0 18px 40px rgba(60,40,10,0.22), 0 2px 6px rgba(60,40,10,0.18); }
  .card img { display: block; width: 100%; }
  .photo { position: absolute; left: ${photoOnly ? 300 : 1300}px; top: ${photoOnly ? 60 : 170}px; width: ${photoOnly ? 1760 : 980}px; padding: 22px 22px 86px; background: #fbf7ee;
           transform: rotate(${photoOnly ? 0.8 : 1.6}deg); box-shadow: 0 18px 40px rgba(60,40,10,0.24), 0 2px 6px rgba(60,40,10,0.18); }
  .photo img { display: block; width: 100%; }
  .photo .cap { position: absolute; left: 26px; bottom: 26px; margin: 0;
    font-family: "Special Elite", "Courier New", Courier, monospace; font-size: 24px; letter-spacing: 0.4px; color: #2a2520; }
  .tape { position: absolute; width: 150px; height: 40px; background: rgba(236,222,180,0.72); transform: rotate(-4deg);
          box-shadow: 0 1px 2px rgba(0,0,0,0.08); }
  .vignette { background: radial-gradient(ellipse 78% 72% at 50% 46%, rgba(0,0,0,0) 55%, rgba(84,62,30,0.11) 100%); mix-blend-mode: multiply; }
</style></head><body>
<svg class="layer" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="mottle" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.0032 0.0040" numOctaves="3" seed="4" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.62  0 0 0 0 0.50  0 0 0 0 0.28  1.4 0 0 0 -0.52"/>
    </filter>
    <filter id="grain" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="9" result="g"/>
      <feColorMatrix in="g" type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.28  0 0 0 0 0.16  0 0 0 0.9 -0.35"/>
    </filter>
  </defs>
  <rect width="${W}" height="${H}" fill="#efe6d2"/>
  <rect width="${W}" height="${H}" filter="url(#mottle)" opacity="0.45"/>
  <rect width="${W}" height="${H}" filter="url(#grain)" opacity="0.22"/>
</svg>
${photoOnly ? '' : `<div class="card"><img src="${card}"></div>`}
<div class="photo"><img src="${photo}"><p class="cap">${caption.replace(/</g, '&lt;')}</p></div>
${photoOnly ? `<div class="tape" style="left: 1120px; top: 40px;"></div>` : `<div class="tape" style="left: 1690px; top: 150px;"></div>\n<div class="tape" style="left: 300px; top: 180px; transform: rotate(3deg);"></div>`}
<div class="layer vignette"></div>
</body></html>`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', `--window-size=${W},${H}`] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  const tmp = path.join(here, '.pair.tmp.html');
  writeFileSync(tmp, html);
  await page.goto(pathToFileURL(tmp).href, { waitUntil: 'networkidle0' });
  await page.evaluate(async () => { try { await document.fonts.load('24px "Special Elite"'); } catch {} await document.fonts.ready; });
  await new Promise((r) => setTimeout(r, 400));
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width: W, height: H } });
  console.log(`${out}: ${W}x${H}`);
} finally { await browser.close(); try { unlinkSync(path.join(here, '.pair.tmp.html')); } catch {} }
