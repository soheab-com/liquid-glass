// Measures the built page as a phone with a processor that is 4 times slower: `npm run perf`.
// There's no graphics card here, so frames that need a lot of drawing look worse than on a phone. The script times count.
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const slower = Number(process.argv[2] ?? 4);
const server = spawn('node', ['scripts/serve.mjs', '4185', process.env.SITE ?? 'dist']);
await new Promise((done) => setTimeout(done, 500));
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await context.newPage();
const client = await context.newCDPSession(page);
await client.send('Emulation.setCPUThrottlingRate', { rate: slower });
await client.send('Network.enable');
let bytes = 0;
client.on('Network.loadingFinished', ({ encodedDataLength }) => { bytes += encodedDataLength; });
await page.addInitScript(() => {
  window.seen = { long: [], shift: 0, lcp: 0 };
  new PerformanceObserver((list) => { for (const e of list.getEntries()) seen.long.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver((list) => { for (const e of list.getEntries()) if (!e.hadRecentInput) seen.shift += e.value; }).observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver((list) => { seen.lcp = Math.round(list.getEntries().at(-1).startTime); }).observe({ type: 'largest-contentful-paint', buffered: true });
});
await page.goto('http://127.0.0.1:4185/liquid-glass/', { waitUntil: 'load' });
await page.waitForTimeout(2500);
const load = await page.evaluate(() => ({ fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime), lcp: seen.lcp, shift: Number(seen.shift.toFixed(4)), longTasks: seen.long }));
console.log('Loading', { ...load, blocking: load.longTasks.reduce((sum, t) => sum + Math.max(0, t - 50), 0), kB: Math.round(bytes / 1000) });

const names = ['ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration', 'TaskDuration'];
await client.send('Performance.enable');
const metrics = async () => Object.fromEntries((await client.send('Performance.getMetrics')).metrics.filter(({ name }) => names.includes(name)).map(({ name, value }) => [name, value]));
async function measure(what, act) {
  const before = await metrics();
  await page.evaluate(() => {
    seen.long = []; seen.frames = []; seen.on = true;
    let last = performance.now();
    const frame = (now) => { seen.frames.push(now - last); last = now; if (seen.on) requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
  });
  await act();
  const { frames, long } = await page.evaluate(() => { seen.on = false; return seen; });
  const after = await metrics();
  frames.sort((a, b) => a - b);
  const at = (part) => Math.round(frames[Math.floor(frames.length * part)] * 10) / 10;
  const each = (name) => Math.round(((after[name] - before[name]) * 10000) / frames.length) / 10;
  console.log(what, { frames: frames.length, median: at(0.5), p95: at(0.95), scriptPerFrame: each('ScriptDuration'), stylePerFrame: each('RecalcStyleDuration'), layoutPerFrame: each('LayoutDuration'), longTasks: long });
}
const touch = (type, points) => client.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
async function swipe() {
  await touch('touchStart', [[195, 560]]);
  for (let i = 1; i <= 16; i++) { await touch('touchMove', [[195, 560 - i * 24]]); await page.waitForTimeout(12); }
  await touch('touchEnd', []);
  await page.waitForTimeout(250);
}
const go = async (id) => {
  await page.evaluate((id) => document.getElementById(id).scrollIntoView({ behavior: 'instant' }), id);
  await page.waitForTimeout(2500);
};
const press = (of, trick) => page.evaluate(([of, trick]) => document.querySelector(`[data-of=${of}] [data-trick=${trick}]`).click(), [of, trick]);
await measure('Flicking a print', async () => {
  await touch('touchStart', [[150, 440]]);
  for (let i = 1; i <= 12; i++) { await touch('touchMove', [[150 + i * 16, 440 - i]]); await page.waitForTimeout(14); }
  await touch('touchEnd', []);
  await page.waitForTimeout(1200);
});
await measure('Scrolling the whole page', async () => { for (let i = 0; i < 9; i++) await swipe(); });
console.log('It got to', await page.evaluate(() => [Math.round(scrollY), document.querySelector('#bar').dataset.at]));
await go('navbar');
await measure('Folding the bar', async () => { await press('navbar', 'fold'); await page.waitForTimeout(1800); });
await measure('Sliding the bar', async () => {
  await touch('touchStart', [[95, 620]]);
  for (let i = 0; i < 60; i++) { await touch('touchMove', [[95 + 100 * Math.abs(Math.sin(i / 10)), 620]]); await page.waitForTimeout(16); }
  await touch('touchEnd', []);
  await page.waitForTimeout(500);
});
await go('sheet');
await measure('Leaning the page back', async () => { await press('sheet', 'lean'); await page.waitForTimeout(1500); });
await page.keyboard.press('Escape');
await page.waitForTimeout(1200);
await press('sheet', 'pull');
await page.waitForTimeout(1600);
await measure('Pulling the sheet', async () => {
  const { y } = await page.locator('.lg-sheet').boundingBox();
  await touch('touchStart', [[195, y + 12]]);
  for (let i = 0; i < 60; i++) { await touch('touchMove', [[195, y + 12 - 200 * Math.abs(Math.sin(i / 12))]]); await page.waitForTimeout(16); }
  await touch('touchEnd', []);
  await page.waitForTimeout(500);
});
await go('flickroll');
await measure('Pinching the photos', async () => {
  await touch('touchStart', [[170, 520], [220, 520]]);
  for (let i = 0; i < 60; i++) { const d = 25 + 70 * Math.abs(Math.sin(i / 14)); await touch('touchMove', [[195 - d, 520], [195 + d, 520]]); await page.waitForTimeout(16); }
  await touch('touchEnd', []);
  await page.waitForTimeout(500);
});
console.log('Glass layers near the screen', await page.evaluate(() => [...document.querySelectorAll('*')].flatMap((e) => [null, '::before', '::after'].map((p) => getComputedStyle(e, p))).filter((s) => s.backdropFilter && s.backdropFilter !== 'none' && s.visibility !== 'hidden').length));
await browser.close();
server.kill();
