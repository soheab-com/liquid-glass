// Builds soheab.com/liquid-glass as plain files that work at any address. The server serves dist as it is, so building
// there puts it live. Give another folder to try it first: `node scripts/build.mjs scratch/site`.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import { albums, first } from '../site/photos.mjs';

const out = process.argv[2] ?? 'dist';
rmSync(out, { recursive: true, force: true });
for (const folder of ['photos', 'fonts']) mkdirSync(`${out}/${folder}`, { recursive: true });
mkdirSync('scratch/photos', { recursive: true });

// Photos: one for each size they're shown at. Made once, then kept in scratch.
const WIDTHS = [260, 400, 580, 800];
const photos = {};
for (const [album, list] of Object.entries(albums))
  for (const [id, title, by, url] of list) {
    const file = `site/photos/${id}.webp`;
    const { width, height } = await sharp(file).metadata();
    const { dominant } = await sharp(file).stats();
    const color = `#${[dominant.r, dominant.g, dominant.b].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
    for (const wide of WIDTHS) {
      const made = `scratch/photos/${id}-${wide}.webp`;
      // By the short side, because the grid cuts squares.
      const size = width > height ? { height: wide } : { width: wide };
      if (!existsSync(made)) await sharp(file).resize({ ...size, withoutEnlargement: true }).webp({ quality: 74, effort: 6 }).toFile(made);
      cpSync(made, `${out}/photos/${id}-${wide}.webp`);
    }
    // For the whole screen: on a phone, and on a computer.
    for (const [name, wide, quality] of [['large', 1400, 70], ['full', 2000, 74]]) {
      const made = `scratch/photos/${id}-${name}-${quality}.webp`;
      if (!existsSync(made)) await sharp(file).resize({ width: wide, withoutEnlargement: true }).webp({ quality, effort: 6 }).toFile(made);
      cpSync(made, `${out}/photos/${id}-${name}.webp`);
    }
    photos[id] = { id, title, by, ...(url && { url }), album, width, height, color };
  }
const order = [...first, ...Object.keys(photos).filter((id) => !first.includes(id))];

// Fonts: Flickroll's lettering is only used for its name.
const anybody = await subsetFont(readFileSync('site/fonts/anybody.woff2'), 'Flickroll', {
  targetFormat: 'woff2',
  variationAxes: { wght: 800, wdth: 126 },
});
writeFileSync(`${out}/fonts/anybody.woff2`, anybody);
cpSync('site/fonts/funnel-display.woff2', `${out}/fonts/funnel-display.woff2`);

const shared = { bundle: true, minify: true, target: ['es2022', 'safari17.4'], outdir: out, external: ['fonts/*', 'photos/*'] };
const { metafile } = await build({
  ...shared,
  entryPoints: { app: 'site/app.js' },
  splitting: true,
  format: 'esm',
  chunkNames: 'chunk-[hash]',
  metafile: true,
  define: { PHOTOS: JSON.stringify(order.map((id) => photos[id])), ALBUMS: JSON.stringify(Object.fromEntries(Object.entries(albums).map(([name, list]) => [name, list.map(([id]) => id)]))), WIDTHS: JSON.stringify(WIDTHS) },
});
await build({ ...shared, entryPoints: { app: 'site/app.css' } });

const esc = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** The width a square cut of a photo needs, as part of the width of its square. */
const reach = ({ width, height }) => Math.max(1, width / height);
const natural = (photo, wide) => Math.round(wide * reach(photo));
// The grid as it is before the script runs, and for people without one.
const still = order.slice(0, 15).map((id, i) => {
  const photo = photos[id];
  const srcset = WIDTHS.map((wide) => `photos/${id}-${wide}.webp ${natural(photo, wide)}w`).join(', ');
  const sizes = `(min-width: 900px) ${Math.round(17 * reach(photo))}vw, ${Math.floor(31 * reach(photo))}vw`;
  return `<img src="photos/${id}-${WIDTHS[0]}.webp" srcset="${srcset}" sizes="${sizes}" alt="${esc(photo.title)}" style="background:${photo.color}"${' loading="lazy"'} decoding="async">`;
});
// The prints on the first screen. The last one lies on top.
const pile = ['night-02', 'autumn-01', 'fjord', 'autumn-11', 'coast-01'].map((id) => photos[id]);
const people = [...new Set(order.map((id) => photos[id].by))].sort((a, b) => a.localeCompare(b));
const preloads = Object.entries(metafile.outputs)
  .find(([path]) => path === `${out}/app.js`)[1]
  .imports.filter(({ kind }) => kind === 'import-statement')
  .map(({ path }) => `<link rel="modulepreload" href="${path.slice(out.length + 1)}">`);
const html = readFileSync('site/index.html', 'utf8')
  .replace('{{STILL}}', still.join('\n'))
  .replace('{{PILE}}', pile.map(({ id, title, width, height }, i) => `<button type="button" data-id="${id}" style="--ratio:${width / height}"><img src="photos/${id}-400.webp" srcset="${[400, 580, 800].map((wide) => `photos/${id}-${wide}.webp ${natural(photos[id], wide)}w`).join(', ')}" sizes="(min-width: 900px) 36vw, 74vw" alt="${esc(title)}" draggable="false" fetchpriority="${i === pile.length - 1 ? 'high' : 'low'}"></button>`).join('\n'))
  .replace('{{PEOPLE}}', esc(new Intl.ListFormat('en-GB').format(people)))
  .replace('</head>', () => `${preloads.join('\n')}\n</head>`);
writeFileSync(`${out}/index.html`, html);
for (const name of ['icon.svg', 'icon-180.png', 'social.jpg'])
  if (existsSync(`site/${name}`)) cpSync(`site/${name}`, `${out}/${name}`);
for (const folder of ['icons', 'things', 'clips', 'files']) cpSync(`site/${folder}`, `${out}/${folder}`, { recursive: true });
