import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
/** Give it time. A headless WebKit only moves when it's asked for a picture. */
async function settle(page, ms = 1300) {
  if (test.info().project.name !== 'webkit') return page.waitForTimeout(ms);
  for (let i = 0; i < ms / 100; i++) {
    await page.screenshot();
    await page.waitForTimeout(60);
  }
}
async function go(page, id) {
  await page.evaluate((to) => (to === 'end' ? scrollTo({ top: 1e6, behavior: 'instant' }) : document.getElementById(to).scrollIntoView({ behavior: 'instant' })), id);
  await settle(page);
}
const press = async (page, of, trick, ms = 1800) => {
  await page.locator(`[data-of=${of}] [data-trick=${trick}]`).evaluate((button) => button.click());
  await settle(page, ms);
};
const errors = new WeakMap();
test.beforeEach(async ({ page }) => {
  const found = [];
  errors.set(page, found);
  page.on('pageerror', (error) => found.push(error.message));
  page.on('console', (message) => /Content.Security.Policy/i.test(message.text()) && found.push(message.text()));
  page.on('response', (response) => response.status() >= 400 && found.push(response.url()));
  page.on('request', (request) => /^https?:/.test(request.url()) && new URL(request.url()).hostname !== '127.0.0.1' && found.push(request.url()));
  if (test.info().title.includes('without a script')) return;
  await page.goto('');
  await settle(page, 1800);
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));

test('the bar follows the page, and takes you there', async ({ page }) => {
  for (const id of ['navbar', 'sheet', 'flickroll', 'start']) {
    await go(page, id);
    await expect(page.locator('#bar [aria-current=page]')).toHaveAttribute('href', `#${id}`);
  }
  await page.getByRole('link', { name: 'Sheet', exact: true }).click();
  await settle(page, 2200);
  await expect(page.getByRole('heading', { name: 'Liquid Glass Sheet' })).toBeInViewport();
  await expect(page.locator('#bar [aria-current=page]')).toHaveAttribute('href', '#sheet');
});

test('a photo that is kept is counted on the tab and marked in the grid', async ({ page }) => {
  await page.locator('.pile button').last().focus();
  await page.keyboard.press('ArrowRight');
  await settle(page);
  await expect(page.locator('#bar [href="#flickroll"] .lg-navbar__badge')).toHaveText('1');
  await expect(page.locator('.pile button').last()).toBeFocused();
  await expect(page.locator('.pile button')).toHaveCount(5);
  await go(page, 'flickroll');
  await expect(page.locator('.flk-tile .flk-badge')).toHaveCount(1);
});

test('every trick on the navbar happens and is put back', async ({ page }) => {
  await go(page, 'navbar');
  const bar = page.locator('#bar');
  await press(page, 'navbar', 'count', 2000);
  await expect(bar.locator('.lg-navbar__badge')).toHaveCount(3);
  await press(page, 'navbar', 'fold');
  await expect(bar.getByRole('button', { name: /More/ })).toBeVisible();
  await expect(bar.locator('.lg-navbar__badge:visible')).toHaveCount(0);
  await press(page, 'navbar', 'shrink');
  await expect(bar.locator('[data-navbar-label]').first()).not.toBeInViewport();
  await press(page, 'navbar', 'turn');
  await expect(bar.getByRole('button', { name: 'Share' })).toBeVisible();
  await bar.getByRole('button', { name: 'Done' }).click();
  await settle(page);
  await expect(bar.getByRole('link')).toHaveCount(4);
  await expect(page.locator('[aria-pressed=true]')).toHaveCount(0);
  await press(page, 'navbar', 'move', 700);
  await expect(bar).not.toHaveAttribute('data-lg-navbar-position', 'bottom');
  await settle(page, 5000);
  await expect(bar).toHaveAttribute('data-lg-navbar-position', 'bottom');
});

test('every sheet comes, and Escape puts it away', async ({ page }) => {
  await go(page, 'sheet');
  for (const [trick, name] of [['pull', 'Pull'], ['swipe', 'Swipe'], ['side', 'Move'], ['lean', 'Lean'], ['clear', 'Clear']]) {
    await press(page, 'sheet', trick, 2400);
    const sheet = page.getByRole('dialog', { name, exact: true });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button').first().focus();
    await page.keyboard.press('Escape');
    await settle(page);
    await expect(page.locator('.lg-sheet')).toHaveCount(0);
    await expect(page.locator('[aria-pressed=true]')).toHaveCount(0);
  }
  await press(page, 'sheet', 'stack', 2200);
  await expect(page.locator('.lg-sheet')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await settle(page);
  await expect(page.locator('.lg-sheet')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await settle(page);
  await expect(page.locator('.lg-sheet')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
  await expect(page.locator('#bar [aria-current=page]')).toHaveAttribute('href', '#sheet');
});

test('picked photos turn the bar into what you can do with them', async ({ page }) => {
  await go(page, 'flickroll');
  await press(page, 'flickroll', 'pick', 2200);
  await expect(page.locator('.flk-tile[aria-pressed=true]')).toHaveCount(7);
  const before = await page.locator('.flk-tile').count();
  await page.locator('#bar').getByRole('button', { name: 'Bin' }).click();
  await settle(page, 2200);
  await expect(page.locator('#bar').getByRole('link')).toHaveCount(4);
  expect(before).toBeGreaterThan(7);
  await expect(page.locator('.flk-selecting')).toHaveCount(0);
});

test('asking filters the photos', async ({ page }) => {
  await go(page, 'flickroll');
  await press(page, 'flickroll', 'ask', 600);
  const field = page.getByRole('searchbox');
  await field.fill('dachshunds');
  await settle(page);
  await expect(page.locator('.flk-tile')).toHaveCount(1);
  await expect(page.locator('.stick .says')).toContainText('One photo');
  await field.fill('zebra');
  await settle(page);
  await expect(page.locator('.stick .says')).toContainText('Nothing for');
});

test('a video and a text file open', async ({ page }) => {
  await go(page, 'flickroll');
  await press(page, 'flickroll', 'more', 2400);
  await page.getByRole('button', { name: /swipe\.js/ }).click();
  await settle(page, 1800);
  await expect(page.locator('.flk-viewer')).toContainText('rubberBand');
  await page.keyboard.press('Escape');
  await settle(page);
  await page.getByRole('button', { name: /Big Buck Bunny/ }).click();
  await settle(page);
  await expect(page.locator('.flk-viewer video').first()).toBeAttached();
});

test('the other tricks with photos', async ({ page }) => {
  await go(page, 'flickroll');
  await press(page, 'flickroll', 'more', 2400);
  await expect(page.getByRole('button', { name: /swipe\.js/ })).toBeVisible();
  await press(page, 'flickroll', 'dress');
  await expect(page.locator('.flk-grid')).toHaveAttribute('data-look', 'material');
  await press(page, 'flickroll', 'shape');
  await expect(page.locator('.flk-grid')).toHaveAttribute('data-look', 'glass');
});

test('the keyboard opens a photo, its details, and goes back one thing at a time', async ({ page }) => {
  await page.locator('.pile button').last().focus();
  await page.keyboard.press('Enter');
  await settle(page);
  const viewer = page.getByRole('dialog', { name: 'Viewer' });
  await expect(viewer).toBeVisible();
  await viewer.getByRole('button', { name: 'Details' }).click();
  await settle(page);
  const details = page.getByRole('dialog', { name: 'Details' });
  await expect(details).toContainText('Photo by Anton Sulsky');
  await page.keyboard.press('Escape');
  await settle(page);
  await expect(details).toHaveCount(0);
  await expect(viewer).toBeVisible();
  await page.keyboard.press('Escape');
  await settle(page);
  await expect(viewer).toHaveCount(0);
});

test('options carry through tricks, stacked sheets and the photo viewer', async ({ page }) => {
  test.setTimeout(180000);
  const openOptions = async (id, name) => {
    await go(page, id);
    await page.getByRole('button', { name }).click();
    await settle(page);
    return page.getByRole('dialog', { name });
  };
  const done = async (dialog) => {
    await dialog.getByRole('button', { name: 'Done' }).click();
    await settle(page);
    await expect(dialog).toHaveCount(0);
  };

  const navbar = await openOptions('navbar', 'Navbar options');
  await navbar.getByLabel('Position').selectOption('top');
  await navbar.locator('select[name=style]').selectOption('tinted');
  await done(navbar);
  await expect(page.locator('#bar')).toHaveAttribute('data-lg-navbar-position', 'top');
  await expect(page.locator('#bar')).toHaveClass(/lg-navbar--glass-tinted/);
  await expect(page.locator('#bar a')).toHaveCount(4);

  const sheet = await openOptions('sheet', 'Sheet options');
  await sheet.getByLabel('Theme').selectOption('dark');
  await sheet.getByLabel('Lit rim').selectOption('hide');
  await sheet.getByRole('slider', { name: 'Transparency (%)' }).press('ArrowRight');
  await expect(sheet).toHaveCSS('color-scheme', 'dark');
  await expect(sheet).toHaveCSS('--lg-sheet-transparency', '15');
  await done(sheet);
  await press(page, 'sheet', 'stack', 2200);
  const stack = page.locator('.lg-sheet');
  await expect(stack).toHaveCount(2);
  for (const card of await stack.all()) {
    await expect(card).toHaveCSS('color-scheme', 'dark');
    await expect(card).toHaveCSS('--lg-sheet-transparency', '15');
    await expect(card).toHaveClass(/lg-sheet--no-rim/);
  }
  for (const count of [1, 0]) {
    await page.keyboard.press('Escape');
    await settle(page);
    await expect(stack).toHaveCount(count);
  }

  const flickroll = await openOptions('flickroll', 'Flickroll options');
  await flickroll.locator('select[name=look]').selectOption('material');
  await flickroll.getByLabel('Photo crop').selectOption('whole');
  await flickroll.getByLabel('Spacing').selectOption('8');
  await done(flickroll);
  const grid = page.locator('.flk-grid');
  await expect(grid).toHaveAttribute('data-look', 'material');
  await press(page, 'flickroll', 'dress');
  await expect(grid).toHaveAttribute('data-look', 'glass');
  await press(page, 'flickroll', 'dress');
  await expect(grid).toHaveAttribute('data-look', 'material');
  await page.locator('.flk-tile').first().click();
  await settle(page);
  const viewer = page.getByRole('dialog', { name: 'Viewer' });
  await expect(viewer).toHaveAttribute('data-look', 'material');
  await viewer.getByRole('button', { name: 'Details' }).click();
  await settle(page);
  const details = page.getByRole('dialog', { name: 'Details' });
  await expect(details).toHaveCSS('color-scheme', 'dark');
  await expect(details).toHaveClass(/lg-sheet--no-rim/);
  await page.keyboard.press('Escape');
  await settle(page);
  await page.keyboard.press('Escape');
  await settle(page);

  await page.reload();
  await expect(page.locator('#bar')).toHaveAttribute('data-lg-navbar-position', 'top');
  await expect(page.locator('#bar')).toHaveClass(/lg-navbar--glass-tinted/);
  await openOptions('sheet', 'Sheet options');
  await expect(sheet).toHaveCSS('color-scheme', 'dark');
  await expect(sheet).toHaveCSS('--lg-sheet-transparency', '15');
  await done(sheet);

  await openOptions('flickroll', 'Flickroll options');
  await expect(flickroll.locator('select[name=look]')).toHaveValue('material');
  await expect(flickroll.getByLabel('Spacing')).toHaveValue('8');
  await flickroll.getByRole('button', { name: 'Reset' }).click();
  await expect(flickroll.getByLabel('Spacing')).toHaveValue('auto');
  await done(flickroll);
  await expect(grid).toHaveAttribute('data-look', 'glass');
  await page.reload();
  await go(page, 'flickroll');
  await expect(grid).toHaveAttribute('data-look', 'glass');
  await expect(page.locator('#bar')).toHaveAttribute('data-lg-navbar-position', 'top');
});

test('expanded options configure the navbar lens, Swipe previews and the viewer', async ({ page }) => {
  test.setTimeout(180000);
  const openOptions = async (id, name) => {
    await go(page, id);
    await page.getByRole('button', { name }).click();
    await settle(page);
    return page.getByRole('dialog', { name });
  };
  const done = async (dialog) => {
    await dialog.getByRole('button', { name: 'Done' }).click();
    await settle(page);
    await expect(dialog).toHaveCount(0);
  };

  const navbar = await openOptions('navbar', 'Navbar options');
  await navbar.getByText('Glass and selection highlight', { exact: true }).click();
  await navbar.getByLabel('Highlight style').selectOption('outline');
  await navbar.getByText('Layout and motion', { exact: true }).click();
  await navbar.getByLabel('Extra tabs').selectOption('menu');
  await done(navbar);
  await expect(page.locator('#bar [data-navbar-lens]')).toHaveAttribute('data-navbar-lens', 'outline');
  const more = page.locator('#bar').getByRole('button', { name: 'More', exact: true });
  await expect(more).toBeVisible();
  await more.click();
  await settle(page);
  await page.locator('#bar').getByRole('link', { name: 'Flickroll', exact: true }).click();
  await expect(page.locator('#bar')).toHaveAttribute('data-at', 'flickroll');

  const sheet = await openOptions('sheet', 'Sheet options');
  await sheet.getByText('Pull, Swipe and Lean', { exact: true }).click();
  await sheet.getByLabel('Swipe previews on phones').selectOption('title');
  await sheet.getByLabel('Swipe hint').selectOption('off');
  await done(sheet);
  await press(page, 'sheet', 'swipe');
  const peek = page.locator('.lg-sheet-peek--next');
  await expect(peek).toHaveAttribute('aria-label', 'Pale cliffs and a turquoise sea');
  await expect(peek.locator('img')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await settle(page);
  await expect(page.getByRole('dialog', { name: 'Swipe', exact: true })).toHaveCount(0);

  const flickroll = await openOptions('flickroll', 'Flickroll options');
  await flickroll.getByText('Photo grid', { exact: true }).click();
  const tile = page.locator('.flk-tile').first();
  const before = (await tile.boundingBox()).width;
  await flickroll.getByLabel('Grid density').selectOption('dense');
  await expect.poll(async () => (await tile.boundingBox()).width).toBeLessThan(before);
  await flickroll.getByText('Photo viewer', { exact: true }).click();
  await flickroll.getByLabel('Viewer heading').selectOption('both');
  await flickroll.getByLabel('Viewer actions').selectOption('spread');
  await done(flickroll);
  await tile.click();
  await settle(page);
  const viewer = page.getByRole('dialog', { name: 'Viewer' });
  await expect(viewer.locator('.flk-title small')).toHaveText(/^1 of \d+$/);
  await expect(viewer.locator('.flk-start').getByRole('button', { name: 'Keep' })).toBeVisible();
  await expect(viewer.locator('.flk-end').getByRole('button', { name: 'Bin' })).toBeVisible();
});

for (const [width, height] of [[320, 568], [375, 553], [390, 664], [844, 390], [667, 331], [768, 1024], [1024, 768], [1440, 900], [2200, 1200]])
  test(`everything fits at ${width} by ${height}`, async ({ page }) => {
    test.setTimeout(180000);
    await page.setViewportSize({ width, height });
    await settle(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    // Every word and button is inside the page, and nothing lies over the words.
    const out = await page.evaluate(() => [...document.querySelectorAll('.words *, .stick .tricks, .end a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1); }).map((e) => e.outerHTML.slice(0, 80)));
    expect(out).toEqual([]);
    for (const id of ['start', 'navbar', 'sheet']) {
      await go(page, id);
      const [words, next] = await page.evaluate((id) => {
        const section = document.getElementById(id);
        return [section.querySelector('.words').getBoundingClientRect(), section.querySelector('.pile, .view').getBoundingClientRect()].map((r) => r.toJSON());
      }, id);
      expect(next.top >= words.bottom - 1 || next.left >= words.width * 0.85, id).toBe(true);
    }
  });

for (const colorScheme of ['light', 'dark'])
  test(`no accessibility faults in ${colorScheme}`, async ({ page }) => {
    test.setTimeout(180000);
    await page.emulateMedia({ colorScheme });
    await page.evaluate(axe);
    const check = async (where) => {
      const { violations } = await page.evaluate(() => window.axe.run());
      expect(violations.map((v) => `${where} ${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
    };
    for (const id of ['start', 'navbar', 'sheet', 'flickroll', 'end']) {
      await go(page, id);
      await check(id);
    }
    await go(page, 'sheet');
    await press(page, 'sheet', 'pull', 2000);
    await check('pull');
  });

test('Reduce Motion skips the movement', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await settle(page, 600);
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
  await page.locator('.pile button').last().focus();
  await page.keyboard.press('ArrowRight');
  await settle(page, 400);
  await expect(page.locator('#bar [href="#flickroll"] .lg-navbar__badge')).toHaveText('1');
});

test.describe('without a script', () => {
  test.use({ javaScriptEnabled: false });
  test('without a script the words, links and photos are there', async ({ page }) => {
    await page.goto('');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    for (const name of ['Liquid Glass Navbar', 'Liquid Glass Sheet', 'Flickroll']) {
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
      await expect(page.getByRole('navigation', { name, exact: true }).getByRole('link')).toHaveCount(4);
    }
    await expect(page.locator('.still img').first()).toBeVisible();
    await expect(page.locator('.tricks').first()).toBeHidden();
    await expect(page.locator('.options-open').first()).toBeHidden();
    await expect(page.locator('#bar')).toBeHidden();
  });
});
