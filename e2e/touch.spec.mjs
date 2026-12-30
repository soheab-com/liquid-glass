// Real touch input, which only Chromium lets a test send.
import { expect, test } from '@playwright/test';

test.skip(({ browserName }) => browserName !== 'chromium');
test.use({ isMobile: true });
async function hand(page) {
  const client = await page.context().newCDPSession(page);
  const send = (type, points) => client.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  return {
    send,
    async drag(from, to, steps = 14, wait = 14) {
      await send('touchStart', [from]);
      for (let i = 1; i <= steps; i++) {
        await send('touchMove', [[from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]]);
        await page.waitForTimeout(wait);
      }
      await send('touchEnd', []);
      await page.waitForTimeout(900);
    },
  };
}
const go = async (page, id) => {
  await page.evaluate((id) => document.getElementById(id).scrollIntoView({ behavior: 'instant' }), id);
  await page.waitForTimeout(1300);
};
const top = (page) => page.evaluate(() => Math.round(scrollY));
test.beforeEach(async ({ page }) => {
  await page.goto('');
  await page.waitForTimeout(1900);
});

test('a swipe up scrolls the page from anywhere: the pile, the words, the photos', async ({ page }) => {
  const { drag } = await hand(page);
  for (const [id, y] of [['start', 440], ['start', 120], ['navbar', 300], ['sheet', 300], ['flickroll', 560], ['flickroll', 480]]) {
    await go(page, id);
    const before = await top(page);
    await drag([200, y], [200, y - 110]);
    expect((await top(page)) - before, `${id} at ${y}`).toBeGreaterThan(70);
  }
});

test('a print that is flicked is kept, and one that is let go comes back', async ({ page }) => {
  const { drag } = await hand(page);
  const first = await page.locator('.pile button').last().getAttribute('data-id');
  await drag([195, 440], [240, 445], 12, 40);
  await expect(page.locator('.pile button').last()).toHaveAttribute('data-id', first);
  await drag([150, 440], [350, 430], 8);
  await expect(page.locator('.pile button').last()).not.toHaveAttribute('data-id', first);
  await expect(page.locator('#bar [href="#flickroll"] .lg-navbar__badge')).toHaveText('1');
  expect(await top(page)).toBe(0);
});

test('sliding across the bar goes to that part', async ({ page }) => {
  const { drag } = await hand(page);
  const middle = async (id) => {
    const box = await page.locator(`#bar [href="#${id}"]`).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  await drag(await middle('start'), await middle('sheet'), 24);
  await page.waitForTimeout(1200);
  await expect(page.getByRole('heading', { name: 'Liquid Glass Sheet' })).toBeInViewport();
});

test('a pinch zooms the photos, not the page', async ({ page }) => {
  const { send } = await hand(page);
  await go(page, 'flickroll');
  const tile = page.locator('.flk-tile').first();
  const wide = await tile.evaluate((tile) => tile.offsetWidth);
  await send('touchStart', [[170, 500], [220, 500]]);
  for (let i = 1; i <= 16; i++) {
    await send('touchMove', [[170 - i * 5, 500], [220 + i * 5, 500]]);
    await page.waitForTimeout(16);
  }
  await send('touchEnd', []);
  await page.waitForTimeout(900);
  expect(await tile.evaluate((tile) => tile.offsetWidth)).toBeGreaterThan(wide);
  expect(await page.evaluate(() => visualViewport.scale)).toBe(1);
});

test('the sheet comes up with the finger and stays', async ({ page }) => {
  const { drag } = await hand(page);
  await go(page, 'sheet');
  await page.locator('[data-trick=pull]').tap();
  await page.waitForTimeout(1500);
  const sheet = page.locator('.lg-sheet');
  const low = (await sheet.boundingBox()).y;
  const before = await top(page);
  await drag([195, low + 14], [195, low - 90], 30, 30);
  expect((await sheet.boundingBox()).y).toBeLessThan(low - 60);
  expect(await top(page)).toBe(before);
});

test('the next photo is ready before swiping the sheet', async ({ page }) => {
  const { drag } = await hand(page);
  await go(page, 'sheet');
  await page.locator('[data-trick=swipe]').tap();
  const sheet = page.getByRole('dialog', { name: 'Swipe', exact: true });
  const next = page.locator('.lg-sheet-peek--next');
  await expect(next.locator('h3')).toHaveText('Pale cliffs and a turquoise sea');
  await expect(next).toHaveCSS('color', await sheet.evaluate((element) => getComputedStyle(element).color));
  await next.locator('img').evaluate((image) => image.decode());

  const { x, y, width, height } = await sheet.boundingBox();
  await drag([x + width * 0.8, y + height * 0.25], [x + width * 0.2, y + height * 0.25]);
  await expect(sheet.getByRole('heading')).toHaveText('Pale cliffs and a turquoise sea');
  await expect(next.locator('h3')).toHaveText('A waterfall between green slopes');
});

test('holding a photo offers what to do with it', async ({ page }) => {
  const { send } = await hand(page);
  await go(page, 'flickroll');
  const box = await page.locator('.flk-tile').nth(1).boundingBox();
  await send('touchStart', [[box.x + 40, box.y + 40]]);
  await page.waitForTimeout(800);
  await send('touchEnd', []);
  await page.waitForTimeout(500);
  await expect(page.locator('.flk-menu')).toContainText('Keep');
});
