// Draws the three objects on their own, see-through, for the page itself: `node brand/things.mjs`.
// Each is drawn on black and on white. What differs between the two is how much of it you can see through.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import sharp from 'sharp';

const fast = process.argv.includes('--fast');
const photo = (name) => `data:image/webp;base64,${readFileSync(`site/photos/${name}.webp`).toString('base64')}`;
const { outputFiles } = await build({ entryPoints: ['brand/scene.js'], bundle: true, format: 'iife', write: false });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const flat = (color) => [[1, [color, color, color, color]]];
const things = {
  bar: {
    width: 1100, height: 520, turn: [-0.2, 0.42, 0.07], view: [0, 0, 10], look: [0, 0, 0], fov: 18,
    bar: { tabs: ['home', 'calendar', 'heart', 'person'], size: 1.35, step: 1.25, at: [0, 0], on: 2, depth: 0 },
  },
  sheet: {
    width: 900, height: 900, turn: [-0.24, -0.42, 0.06], view: [0, 0, 10], look: [0, 0, 0], fov: 25,
    photo: photo('fjord'), card: { w: 2.6, h: 3.3, r: 0.44, x: 0, y: 0.1, bite: [0.3, 0.02, 0.52, 0.96] }, rise: 0.52,
  },
  roll: {
    width: 1500, height: 560, turn: [0, 0, 0], view: [2.2, 2.6, 7.6], look: [2.15, 0.5, 0], fov: 18,
    roll: { photos: ['coast-01', 'autumn-07', 'autumn-11', 'coast-08', 'coast-02', 'autumn-01'].map(photo), size: 1, at: [0, 0, 0], turn: [0, 0, 0], first: 0.75, strip: { aspect: 1.3, length: 9, swing: 0.3, pace: 1.55, phase: 0.2, lean: 0.05 } },
  },
};
for (const [name, scene] of Object.entries(things)) {
  const shots = [];
  for (const color of ['#000000', '#ffffff']) {
    const page = await browser.newPage();
    page.setDefaultTimeout(0);
    page.on('pageerror', (error) => console.error(error.message));
    await page.setContent('');
    await page.addScriptTag({ content: outputFiles[0].text });
    const url = await page.evaluate(async (settings) => (await window.draw(settings)).toDataURL('image/png'), { ...scene, bands: flat(color), alone: true, passes: fast ? 4 : 32 });
    shots.push(await sharp(Buffer.from(url.split(',')[1], 'base64')).removeAlpha().raw().toBuffer());
    await page.close();
  }
  const [dark, light] = shots;
  const { width, height } = scene;
  const out = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const through = (light[i * 3] - dark[i * 3] + light[i * 3 + 1] - dark[i * 3 + 1] + light[i * 3 + 2] - dark[i * 3 + 2]) / 765;
    const alpha = Math.max(0, Math.min(1, 1 - through));
    for (let c = 0; c < 3; c++) out[i * 4 + c] = alpha > 0.004 ? Math.min(255, dark[i * 3 + c] / alpha) : 0;
    out[i * 4 + 3] = Math.round(alpha * 255);
  }
  await sharp(out, { raw: { width, height, channels: 4 } }).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 6 }).webp({ quality: 84, alphaQuality: 90, effort: 6 }).toFile(`${fast ? 'scratch' : 'site/things'}/${name}.webp`);
}
await browser.close();
