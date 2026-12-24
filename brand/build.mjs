// Draws the icon and the banner into site: `npm run build:brand`. Add `-- --fast` for a rough version.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';

const fast = process.argv.includes('--fast');
const out = fast ? 'scratch' : 'site';
const inline = (path, type) => `data:${type};base64,${readFileSync(path).toString('base64')}`;
const photo = (name) => inline(`site/photos/${name}.webp`, 'image/webp');

// The small icon is flat: the sheet, the bar across it, and the end of the roll. A colour for each.
writeFileSync(
  `${out}/icon.svg`,
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><clipPath id="c"><rect width="512" height="512" rx="116"/></clipPath><g clip-path="url(#c)"><rect width="512" height="512" fill="#e4532f"/><path d="M0 176h512v336H0z" fill="#2a6fd6"/><path d="M0 344h512v168H0z" fill="#1f6f72"/><rect x="70" y="112" width="372" height="128" rx="64" fill="#fff3ec"/><circle cx="256" cy="176" r="92" fill="#7a1512"/><path d="M256 226s-54-33-54-73a29 29 0 0 1 54-18 29 29 0 0 1 54 18c0 40-54 73-54 73z" fill="#fff3ec"/><rect x="176" y="296" width="160" height="26" rx="13" fill="#eef5ff"/><path d="M0 376h512v104H0z" fill="#fbf7ef"/><path d="M-60 394h148v68H-60zM106 394h148v68H106zM272 394h148v68H272zM438 394h148v68H438z" fill="#1a5a5f"/></g></svg>\n`,
);

const { outputFiles } = await build({ entryPoints: ['brand/scene.js'], bundle: true, format: 'iife', write: false });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const base = '*{margin:0;box-sizing:border-box}html,body{width:100%;height:100%;overflow:hidden}body{position:relative;isolation:isolate;';
// The grounds of the three banners. `edges` is where one stops and the next begins, as part of the height.
const grounds = [
  ['#ffa566', '#e4532f', '#a82420', '#7a1719'],
  ['#79b8f8', '#2d73da', '#0e3885', '#08225a'],
  ['#2f8486', '#1a5a5f', '#0f3b3f', '#0d3337'],
];
const bands = (...edges) => grounds.map((colors, i) => [edges[i] ?? 1, colors]);
async function shoot(width, height, scene, html, path, options = {}) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(0);
  page.on('pageerror', (error) => console.error(error.message));
  await page.setContent(html);
  await page.addScriptTag({ content: outputFiles[0].text });
  const scale = fast ? 1 : 2;
  await page.evaluate(
    async (settings) => {
      const canvas = await window.draw(settings);
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:-1';
      document.body.append(canvas);
      await document.fonts.ready;
    },
    { width: width * scale, height: height * scale, passes: fast ? 4 : 32, ...scene },
  );
  await page.screenshot({ path, ...options });
  await page.close();
}
const prints = ['coast-01', 'autumn-07', 'autumn-11', 'coast-08', 'coast-02', 'autumn-01'].map(photo);
await shoot(
  512,
  512,
  {
    photo: photo('cliffs'),
    turn: [-0.18, 0.26, 0.05],
    view: [0, 0, 9],
    look: [0, 0, 0],
    fov: 24.5,
    bands: bands(0.4, 0.72),
    card: { w: 2.3, h: 2.9, r: 0.46, x: 0, y: 0.42, bite: [0.4, 0.02, 0.37, 0.7] },
    rise: 0.5,
    bar: { tabs: ['home', 'heart', 'person'], size: 0.86, step: 0.84, at: [0, 0.62], on: 1 },
    roll: { photos: prints, size: 0.78, at: [-1.1, -1.78, 1.5], turn: [0.24, 0, 0.02], first: 0.62, strip: { aspect: 1.2, length: 5, swing: 0.16, pace: 2, phase: 0.2, lean: 0.06 } },
  },
  `<style>${base}}</style>`,
  `${out}/icon-512.png`,
);
const small = await browser.newPage({ viewport: { width: 180, height: 180 } });
await small.setContent(`<style>${base}}img{width:100%;display:block}</style><img src="${inline(`${out}/icon-512.png`, 'image/png')}">`);
await small.screenshot({ path: `${out}/icon-180.png` });
await small.close();
await shoot(
  1200,
  630,
  {
    photo: photo('cliffs'),
    turn: [-0.14, -0.3, 0.03],
    view: [0, 0, 10],
    look: [0, 0, 0],
    fov: 27,
    bands: bands(1 / 3, 2 / 3),
    card: { w: 3.1, h: 2.95, r: 0.36, x: 2.15, y: 0.7, bite: [0.3, 0.02, 0.47, 0.67] },
    rise: 0.46,
    bar: { tabs: ['home', 'calendar', 'heart', 'person'], size: 0.72, step: 0.76, at: [1.9, 1.12], on: 2 },
    roll: { photos: prints, size: 0.98, at: [0.2, -2.0, 1.5], turn: [0.2, 0, 0.02], first: 0.75, strip: { aspect: 1.45, length: 8, swing: 0.2, pace: 1.6, phase: 0.2, lean: 0.02 } },
  },
  `<style>
@font-face{font-family:Funnel;src:url(${inline('site/fonts/funnel-display.woff2', 'font/woff2')});font-weight:300 800}
${base}color:#fff;padding:0 0 0 66px}
h1{font:700 146px/210px Funnel;letter-spacing:-.045em;margin-top:-8px}
</style><h1>Slide,<br>pull,<br>flick.</h1>`,
  `${out}/social.jpg`,
  { type: 'jpeg', quality: 90 },
);
await browser.close();
