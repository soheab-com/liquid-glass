// The whole page is the app. The navbar is its navigation, sheets come up over it, and its photos are a Flickroll. Photos
// that are kept go through all three: flicked from the pile, counted on the tab, and marked in the grid.
import { mountLiquidGlassNavbar } from '@soheab-com/liquid-glass-navbar';
import { createSprings, icons, matchesQuery, mountGrid, openViewer, readQuery, reducedMotion, tick, toss } from '@soheab-com/flickroll';

const $ = (selector, from = document) => from.querySelector(selector);
const all = (selector, from = document) => [...from.querySelectorAll(selector)];
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const el = (html) => {
  const template = document.createElement('template');
  template.innerHTML = html.trim();
  return template.content.firstElementChild;
};
document.documentElement.classList.add('live');
const coarse = matchMedia('(pointer: coarse)').matches;
function optionForm(id) {
  const form = $('#options-form').content.firstElementChild.cloneNode(true);
  $('.settings-fields', form).append($(`#${id}-options`).content.cloneNode(true));
  return form;
}
const preferences = Object.fromEntries(['navbar', 'sheet', 'flickroll'].map((id) => [id, Object.fromEntries(new FormData(optionForm(id)))]));

const sized = (id, wide) => `photos/${id}-${wide}.webp`;
const heart = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7.200a4.300 4.300 0 0 1 7.500 2.600C19.500 15.400 12 20 12 20z"/></svg>';
const kept = new Set();
const badge = (id) => () => (kept.has(id) ? el(heart) : null);
const photos = PHOTOS.map((photo) => {
  const reach = Math.max(1, photo.width / photo.height);
  return {
    ...photo,
    alt: photo.title,
    src: sized(photo.id, coarse ? 'large' : 'full'),
    thumb: sized(photo.id, WIDTHS[0]),
    srcset: WIDTHS.map((wide) => `${sized(photo.id, wide)} ${Math.round(wide * reach)}w`).join(', '),
    badge: badge(photo.id),
  };
});
const find = (id) => photos.find((photo) => photo.id === id);

// The bar of the page -------------------------------------------------------------------------------------------------
const nav = $('#bar');
nav.hidden = false;
const tabs = Object.fromEntries(all('a', nav).map((tab) => [tab.hash.slice(1), tab]));
// On a phone on its side, the bottom is where the words are.
const sideways = matchMedia('(orientation: landscape) and (max-height: 520px)');
const home = () => {
  const { position } = preferences.navbar;
  return position === 'auto' ? (sideways.matches ? 'right' : 'bottom') : position;
};
const navbarGlass = () => ({ style: preferences.navbar.style, ...(coarse && { reflection: 0 }) });
// Enough of its own colour to read the names over any photo.
const navbarBackground = 'light-dark(rgb(248 250 254 / .82), rgb(34 35 39 / .75))';
const bar = mountLiquidGlassNavbar(nav, {
  position: home(),
  doubleTap: false,
  magnify: !coarse,
  animations: true,
  // Safari would bend a copy of the page, which can't keep up with a pinch. It frosts the real one instead.
  refractionSources: false,
  background: navbarBackground,
  // Reading colours for its reflections takes an old phone a quarter of a second.
  quality: coarse ? 'reduced' : 'auto',
  glass: navbarGlass(),
  onAction: (item) => act(item.dataset.act, item),
});

sideways.addEventListener('change', () => bar.setPosition(home()));

let at = 'start';
let going = 0;
const sections = all('main > section');
const watch = new IntersectionObserver(
  (entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting || target.id === at) continue;
      quit();
      at = target.id;
      nav.dataset.at = at;
      // On the way to a tab that was pressed, the highlight is already there.
      if (Date.now() > going && !bar.contextActive) bar.select(tabs[at]);
    }
  },
  { rootMargin: '-45% 0px -55% 0px' },
);
for (const section of sections) watch.observe(section);
nav.addEventListener('click', (event) => {
  if (event.target.closest('a')) going = Date.now() + 1200;
});

// Keeping photos ------------------------------------------------------------------------------------------------------
function count() {
  if (!bar.contextActive) bar.setBadge(tabs.flickroll, kept.size ? { count: kept.size, label: `${kept.size} kept` } : null);
}
function keep(id, on = !kept.has(id)) {
  kept[on ? 'add' : 'delete'](id);
  grid?.redraw([id]);
  count();
}

// The pile on the first screen: flick one and it flies into the bar.
const pile = $('.pile');
const waiting = photos.filter(({ id }) => !$(`[data-id="${id}"]`, pile)).map(({ id }) => id);
function lay(print) {
  let held = null;
  let moved = false;
  const spring = createSprings({ x: 0, y: 0, turn: 0 }, ({ x, y, turn }) => {
    print.style.translate = `${x}px ${y}px`;
    print.style.rotate = `${turn}deg`;
  }, { response: 0.4, dampingRatio: 0.62 }, ['turn']);
  print.addEventListener('animationend', () => print.classList.add('settled'));
  print.addEventListener('pointerdown', (event) => {
    if (event.button || print !== pile.lastElementChild) return;
    moved = false;
    const { x, y } = spring.now;
    spring.stop();
    print.classList.add('settled');
    held = { id: event.pointerId, x: event.clientX - x, y: event.clientY - y, last: event.clientX, t: event.timeStamp, speed: 0 };
  });
  print.addEventListener('pointermove', (event) => {
    if (event.pointerId !== held?.id) return;
    const x = event.clientX - held.x;
    if (!moved && Math.abs(x) < 7) return;
    if (!moved) {
      moved = true;
      print.setPointerCapture(event.pointerId);
      print.classList.add('held');
    }
    const time = Math.max(1, event.timeStamp - held.t);
    held.speed = held.speed * 0.5 + ((event.clientX - held.last) / time) * 500;
    Object.assign(held, { last: event.clientX, t: event.timeStamp });
    spring.set({ x, y: event.clientY - held.y, turn: x / 16 });
  });
  const drop = (event) => {
    if (event.pointerId !== held?.id) return;
    const { speed } = held;
    held = null;
    print.classList.remove('held');
    if (!moved) return;
    const { x } = spring.now;
    if (event.type === 'pointerup' && (Math.abs(x) > print.offsetWidth * 0.36 || Math.abs(speed) > 420)) fly(print);
    else spring.to({ x: 0, y: 0, turn: 0 }, { x: speed });
  };
  print.addEventListener('pointerup', drop);
  print.addEventListener('pointercancel', drop);
  print.addEventListener('click', () => {
    if (!moved) view(photos.findIndex(({ id }) => id === print.dataset.id));
    moved = false;
  });
  print.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      fly(print, true);
    }
  });
}
async function fly(print, focus = false) {
  const { id } = print.dataset;
  const from = print.getBoundingClientRect();
  const next = waiting.shift();
  waiting.push(id);
  const under = el(`<button type="button" class="settled"><img alt="" draggable="false"></button>`);
  const photo = find(next);
  under.dataset.id = next;
  under.style.setProperty('--ratio', photo.width / photo.height);
  Object.assign(under.firstChild, { src: sized(next, 400), alt: photo.title });
  pile.prepend(under);
  lay(under);
  print.replaceWith();
  if (focus) pile.lastElementChild.focus({ preventScroll: true });
  tick();
  print.removeAttribute('style');
  print.style.background = `center / cover url(${sized(id, 400)})`;
  print.replaceChildren();
  await toss([{ element: print, from }], tabs.flickroll);
  keep(id, true);
}
all('button', pile).forEach(lay);
pile.setAttribute('role', 'group');
pile.setAttribute('aria-label', 'A pile of photos. Open one with Enter, or keep it with an arrow key');

// Photos --------------------------------------------------------------------------------------------------------------
const clip = (id, title, width, height, extra) => ({ id, title, alt: title, by: 'Blender Foundation', width, height, src: `clips/${id}.webp`, thumb: `clips/${id}.webp`, frames: { src: `clips/${id}-f.webp` }, badge: badge(id), ...extra });
const clips = [
  clip('v-bunny', 'Big Buck Bunny', 1280, 720, { video: 'clips/v-bunny.mp4', preview: 'clips/v-bunny-p.mp4', duration: '0:10' }),
  clip('v-sintel', 'Sintel', 1280, 720, { video: 'clips/v-sintel.mp4', preview: 'clips/v-sintel-p.mp4', duration: '0:10' }),
  clip('g-hop', 'A rabbit hopping', 400, 225, { gif: 'clips/g-hop.gif', duration: 'GIF' }),
];
/** Text and code as tiles too. What reads them only comes when it's asked for. */
async function papers() {
  const { filePreview, textFile } = await import('@soheab-com/flickroll/files');
  return Promise.all(
    ['swipe.js', 'notes.md', 'views.csv'].map(async (name) => {
      const url = `files/${name}`;
      const start = await (await fetch(url)).text();
      return { id: name, title: name, alt: name, width: 3, height: 4, src: '', render: () => filePreview(name, start), document: textFile({ url, name }), badge: badge(name) };
    }),
  );
}

const field = $('.ask input');
const filters = [
  {
    id: 'album',
    label: 'Album',
    options: [
      { id: 'coast', label: 'Coast', words: ['sea', 'beach', 'water'], test: (photo) => photo.album === 'coast' },
      { id: 'autumn', label: 'Autumn', words: ['fall'], test: (photo) => photo.album === 'autumn' },
      { id: 'night', label: 'Night', words: ['dark', 'evening'], test: (photo) => photo.album === 'night' },
    ],
  },
];
const gone = new Set();
let extra = [];
function listed() {
  const query = readQuery(field.value, filters);
  const chosen = query.state.album ?? [];
  return [...extra, ...photos].filter((item) => !gone.has(item.id) && (!chosen.length || chosen.includes(item.album)) && matchesQuery(item, query, { text: ({ title, by }) => `${title} ${by}` }));
}
let look = preferences.flickroll.look;
function photoStyle() {
  const { gap } = preferences.flickroll;
  return { look, gap: gap === 'auto' ? (look === 'glass' ? 2 : 4) : Number(gap) };
}
const host = $('.photos');
let grid = null;
$('noscript', host).remove();
function mountPhotos() {
  if (grid) return;
  grid = mountGrid(host, {
    items: listed(),
    label: 'Photos',
    ...photoStyle(),
    shape: preferences.flickroll.shape,
    selectable: true,
    steps: { square: (width) => (width < 560 ? [2, 3, 5, 7] : width < 1000 ? [3, 5, 7, 9] : [4, 6, 8, 12]) },
    menu: (items) => [
      {
        many: true,
        choices: [
          { label: items.every(({ id }) => kept.has(id)) ? 'Let go' : 'Keep', icon: icons.heart, closes: true, pick: () => { const on = !items.every(({ id }) => kept.has(id)); for (const { id } of items) keep(id, on); } },
          ...(items.length === 1 ? [{ label: 'Details', icon: icons.info, closes: true, pick: () => details(items[0]) }] : []),
          { label: 'Pick more', icon: icons.check, closes: true, pick: () => grid.setSelected(items.map(({ id }) => id)) },
        ],
      },
    ],
    onOpen: (index) => view(index, grid.items),
    onSelect: ({ selecting, items }) => (selecting ? turn(items.length) : back()),
  });
}
// Once it's nearly there.
new IntersectionObserver(([{ isIntersecting }], self) => {
  if (!isIntersecting) return;
  mountPhotos();
  self.disconnect();
}, { rootMargin: '70% 0px' }).observe(host);

/** A photo on the whole screen. It grows out of the grid when it's there. */
function view(index, items = photos) {
  mountPhotos();
  const wanted = items[index].id;
  if (!grid.items.some(({ id }) => id === wanted)) {
    field.value = '';
    gone.delete(wanted);
    grid.setItems(listed());
  }
  openViewer(grid, {
    index: grid.items.findIndex(({ id }) => id === wanted),
    look,
    title: (item) => ({ title: item.title }),
    actions: [
      { id: 'keep', label: 'Keep', icon: icons.heart, key: 'f', on: ({ id }) => kept.has(id), run: ({ id }) => keep(id) },
      { id: 'details', label: 'Details', icon: icons.info, run: (item) => details(item) },
      { id: 'bin', label: 'Bin', icon: icons.bin, key: 'Delete', run: (item, viewer) => viewer.remove(() => { gone.add(item.id); grid.setItems(listed()); }) },
    ],
  });
}

// While photos are picked, the bar is about them ------------------------------------------------------------------------
const icon = (svg) => svg.replace('<svg ', '<svg data-navbar-icon ');
const deed = (id, label, svg) => el(`<button type="button" data-navbar-action data-act="${id}">${icon(svg)}<span data-navbar-label>${label}</span></button>`);
function turn(many) {
  const label = many === 1 ? '1 photo' : `${many} photos`;
  if (bar.contextActive) return nav.setAttribute('aria-label', `What to do with ${label}`);
  bar.showContextActions([deed('keep', 'Keep', icons.heart), deed('bin', 'Bin', icons.bin), deed('done', 'Done', icons.check)], { label: `What to do with ${label}` });
}
function back() {
  if (!bar.contextActive) return;
  bar.hideContextActions();
  nav.setAttribute('aria-label', 'Main');
  bar.select(tabs[at]);
  count();
}
async function act(id, button) {
  const ids = grid?.selected.map((photo) => photo.id) ?? [];
  if (id === 'keep') for (const one of ids) keep(one, true);
  if (id === 'bin' && ids.length) {
    await grid.toss(ids, button);
    for (const one of ids) gone.add(one);
    grid.setItems(listed());
    say('flickroll', `${ids.length === 1 ? 'One' : ids.length} in the bin. Press Pick again and ${ids.length === 1 ? 'it’s' : 'they’re'} back.`);
  }
  if (grid?.selecting) grid.select(false);
  else quit();
}

// Sheets ----------------------------------------------------------------------------------------------------------------
let library = null;
const load = () => (library ??= import('@soheab-com/liquid-glass-sheet'));
const open = new Set();
const holding = new WeakSet();
const hold = () => { document.documentElement.style.overflow = [...open].some((made) => holding.has(made)) ? 'hidden' : ''; };
function sheetSettings(overrides = {}) {
  const { theme, rim, transparency, blur, stops, flick } = preferences.sheet;
  return {
    stops,
    flick,
    ...overrides,
    glass: { adapt: false, theme, rim: rim === 'show', transparency: Number(transparency), blur: Number(blur), ...overrides.glass },
  };
}
async function sheet(label, content, options = {}) {
  const { mountLiquidGlassSheet } = await load();
  const made = mountLiquidGlassSheet({
    label,
    content,
    detents: ['fit'],
    wide: { from: false },
    // Holding the page still this way keeps what moves along with scrolling where it is.
    lockScroll: false,
    ...sheetSettings(options),
    onClose: () => {
      open.delete(made);
      hold();
      setTimeout(() => made.destroy());
      options.onClose?.();
    },
  });
  if (options.modal !== false) holding.add(made);
  open.add(made);
  hold();
  return made;
}
function about(title, text, buttons = []) {
  const box = el('<div class="about"><div><h3></h3><p></p></div><div class="do"></div></div>');
  $('h3', box).textContent = title;
  $('p', box).textContent = text;
  $('.do', box).append(...buttons);
  if (!buttons.length) $('.do', box).remove();
  return box;
}
function press(label, run, main = false) {
  const button = el(`<button type="button"${main ? ' class="main"' : ''}></button>`);
  button.textContent = label;
  button.onclick = () => run(button);
  return button;
}
function facts(photo) {
  const like = press(kept.has(photo.id) ? 'Kept' : 'Keep', () => {
    keep(photo.id);
    like.textContent = kept.has(photo.id) ? 'Kept' : 'Keep';
    like.setAttribute('aria-pressed', String(kept.has(photo.id)));
  });
  like.setAttribute('aria-pressed', String(kept.has(photo.id)));
  const from = photo.url ? [Object.assign(el('<a>See it on Unsplash</a>'), { href: photo.url })] : [];
  const text = photo.document ? 'A text file, read by Flickroll' : `${photo.video || photo.gif ? 'Clip' : 'Photo'} by ${photo.by}, ${photo.width} by ${photo.height}`;
  return about(photo.title, text, [like, ...from]);
}
const details = (photo) => sheet('Details', facts(photo), { float: true });

// What the big buttons do ---------------------------------------------------------------------------------------------------
const groups = Object.fromEntries(all('.tricks').map((group) => [group.dataset.of, group]));
const lines = Object.fromEntries(all('.tricks').map((group) => [group.dataset.of, group.nextElementSibling]));
const say = (of, text) => { lines[of].textContent = text; };
let doing = null;
let undo = null;
let turnNumber = 0;
/** Put everything back as it was. */
function quit() {
  turnNumber++;
  doing?.setAttribute('aria-pressed', 'false');
  if (doing) say(doing.parentElement.dataset.of, '');
  doing = null;
  const last = undo;
  undo = null;
  last?.();
}
for (const [of, group] of Object.entries(groups))
  group.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const again = button === doing;
    tick();
    // A sheet closes by itself, so pressing its button again opens it again.
    if (again && of !== 'sheet') return quit();
    quit();
    doing = button;
    button.setAttribute('aria-pressed', 'true');
    group.scrollTo({ left: button.offsetLeft - (group.clientWidth - button.offsetWidth) / 2, behavior: reducedMotion() ? 'auto' : 'smooth' });
    say(of, button.dataset.says);
    if (of === 'flickroll') toPhotos();
    const mine = turnNumber;
    undo = tricks[of][button.dataset.trick](() => mine === turnNumber) ?? null;
  });

// Options belong to the page. A trick temporarily changes what's shown and gives these settings back.
for (const button of all('[data-options]'))
  button.addEventListener('click', async () => {
    quit();
    const mine = turnNumber;
    await load();
    if (mine !== turnNumber) return;

    const id = button.dataset.options;
    const label = button.getAttribute('aria-label');
    const form = optionForm(id);
    for (const [name, value] of Object.entries(preferences[id])) form.elements.namedItem(name).value = value;
    button.focus({ preventScroll: true });
    undo = closeAll;
    const made = sheet(label, form, {
      bar: { title: label }, detents: ['fit', 'large'], wide: {}, stepBack: false,
      onClose: () => { if (mine === turnNumber) quit(); },
    });
    const update = () => {
      preferences[id] = Object.fromEntries(new FormData(form));
      if (id === 'navbar') {
        bar.setPosition(home());
        bar.setLabels(preferences.navbar.labels === 'show');
        bar.setBackground(preferences.navbar.style === 'regular' ? navbarBackground : undefined);
        bar.setGlass(navbarGlass());
      } else if (id === 'sheet') {
        made.then((s) => s.setOptions(sheetSettings()));
      } else {
        look = preferences.flickroll.look;
        mountPhotos();
        grid.setLook(photoStyle());
        grid.setShape(preferences.flickroll.shape);
      }
    };
    form.addEventListener('input', update);
    $('[data-reset]', form).addEventListener('click', () => {
      form.reset();
      update();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      made.then((s) => s.close());
    });
  });

const next = (id) => $(`[data-trick="${id}"]`, groups.sheet).click();
const steps = ['coast-01', 'fjord', 'cliffs', 'waterfall', 'camp', 'coast-04'];
const tricks = {
  navbar: {
    slide(on) {
      (async () => {
        for (const id of ['flickroll', 'start', 'sheet', 'navbar']) {
          if (!on()) return;
          bar.select(tabs[id]);
          await wait(420);
        }
      })();
      return () => bar.select(tabs[at]);
    },
    count(on) {
      bar.setBadge(tabs.start, { dot: true, label: 'Something new' });
      bar.setBadge(tabs.sheet, { status: 'warning', label: 'Needs a look' });
      (async () => {
        for (let n = 1; n <= 12 && on(); n++) {
          bar.setBadge(tabs.flickroll, { count: n });
          await wait(90);
        }
      })();
      return () => {
        for (const id of ['start', 'sheet']) bar.setBadge(tabs[id], null);
        count();
      };
    },
    fold(on) {
      bar.setOverflow({ maxVisible: 2, style: 'expand', surface: 'individual' });
      setTimeout(() => on() && bar.openOverflow({ focus: false }), 500);
      return () => {
        bar.closeOverflow();
        bar.setOverflow(false);
      };
    },
    move(on) {
      (async () => {
        for (const side of ['left', 'top', sideways.matches ? 'bottom' : 'right']) {
          if (!on()) return;
          bar.setPosition(side);
          await wait(1100);
        }
        // Home again.
        if (on()) quit();
      })();
      return () => bar.setPosition(home());
    },
    shrink() {
      bar.setCompact(true);
      return () => bar.setCompact(false);
    },
    turn() {
      bar.showContextActions([deed('share', 'Share', icons.float), deed('keep', 'Keep', icons.heart), deed('bin', 'Bin', icons.bin), deed('done', 'Done', icons.check)], { label: 'Actions' });
      return back;
    },
  },
  sheet: {
    pull(on) {
      const made = sheet('Pull', about('Pull me up', 'Let go anywhere and I stay there. Flick me and I go all the way. Grab me while I’m moving, I don’t mind.', [press('All the way', () => made.then((s) => s.expand()), true), press('Next: Swipe', () => next('swipe'))]), {
        detents: [250, 'medium', 'large'], modal: false, float: true,
      });
      return shut(made, on);
    },
    swipe(on) {
      let now = 1;
      const show = (id) => {
        const photo = find(id);
        const box = facts(photo);
        const image = el('<img class="big" alt="">');
        Object.assign(image, { src: sized(photo.id, 800), alt: photo.title });
        image.style.backgroundColor = photo.color;
        box.prepend(image);
        return box;
      };
      let content = show(steps[now]);
      const made = sheet('Swipe', () => content, {
        detents: ['fit'],
        wide: {},
        peeks: {
          preview: show,
          source: {
            neighbour: (side) => steps[now + side],
            head: (id) => Object.assign(el('<span></span>'), { textContent: find(id).title }),
            current: () => steps[now],
            go: (id) => {
              now = steps.indexOf(id);
              content = show(id);
              made.then((s) => s.update());
            },
          },
          nudge: { times: 99, key: 'family' },
        },
      });
      return shut(made, on);
    },
    side(on) {
      const go = (place) => made.then((s) => s.moveTo(place));
      const made = sheet('Move', about('Anywhere you like', 'Drag me by the grabber, or press a place.', [press('Left', () => go('left')), press('Middle', () => go('center')), press('Right', () => go('right')), press('Back down', () => go('bottom'))]), {
        detents: [250, 'large'], modal: false, movable: true, size: '340px',
      });
      made.then(async (s) => {
        await wait(700);
        if (on() && s.isOpen) s.moveTo('right');
      });
      return shut(made, on);
    },
    stack(on) {
      let height = 0;
      const names = ['One', 'Two', 'Three', 'Four', 'That’ll do'];
      const more = () => {
        const n = height++;
        const last = n === names.length - 1;
        const made = sheet(names[n], about(names[n], last ? 'Pull each one down, or press Escape. They go back one at a time.' : 'The ones underneath step back.', [press(last ? 'Close them all' : 'One more', () => (last ? quit() : more()), true)]), {
          detents: [320 - n * 14, 'large'], onClose: () => { height = Math.min(height, n); if (!n && on()) quit(); },
        });
        return made;
      };
      more().then(async () => {
        await wait(650);
        if (on() && height === 1) more();
      });
      return closeAll;
    },
    lean(on) {
      const made = sheet('Lean', about('Mind the page', 'It falls back while I come forward. Pull me down slowly and watch it stand up again.', [press('Next: Clear', () => next('clear'), true)]), {
        detents: [240, 'large'], initial: 1, stepBack: { start: 'open', scale: 0.12, offset: 24, radius: 34, tilt: 9 }, backdrop: { dim: 0.1 },
      });
      return shut(made, on);
    },
    clear(on) {
      const { transparency, blur } = preferences.sheet;
      const start = Number(transparency);
      const slider = el('<input type="range" min="0" max="60" aria-label="How clear the glass is">');
      slider.value = start;
      const box = about('See through me', 'The text turns dark or light by itself, and the glass keeps what it needs to stay readable.', [press('Next: Pull', () => next('pull'), true)]);
      $('.do', box).before(slider);
      const glass = { adapt: true, refraction: !coarse };
      const made = sheet('Clear', box, { detents: [310, 'large'], modal: false, float: true, glass });
      const set = (value) => made.then((s) => s.setOptions(sheetSettings({
        glass: { ...glass, transparency: value, blur: Math.max(0, Number(blur) - (value - start) * 0.2) },
      })));
      let touched = false;
      slider.oninput = () => { touched = true; set(Number(slider.value)); };
      (async () => {
        await wait(800);
        for (let value = start; value <= 46 && on() && !touched && !reducedMotion(); value += 2) {
          slider.value = value;
          set(value);
          await wait(32);
        }
      })();
      return shut(made, on);
    },
  },
  flickroll: {
    zoom(on) {
      (async () => {
        await wait(700);
        for (const way of [1, 1, -1, -1, -1]) {
          if (!on()) return;
          grid.zoom(way);
          await wait(750);
        }
      })();
      return async () => {
        const mine = turnNumber;
        for (let i = 0; i < 4 && grid.step !== 1 && mine === turnNumber; i++) {
          grid.zoom(grid.step < 1 ? 1 : -1);
          await wait(450);
        }
      };
    },
    pick(on) {
      if (gone.size) {
        gone.clear();
        grid.setItems(listed());
      }
      (async () => {
        const some = grid.items.slice(1, 8).map(({ id }) => id);
        for (let n = 1; n <= some.length && on(); n++) {
          grid.setSelected(some.slice(0, n));
          await wait(110);
        }
      })();
      return () => { if (grid.selecting) grid.select(false); };
    },
    shape() {
      const { shape } = preferences.flickroll;
      grid.setShape(shape === 'square' ? 'whole' : 'square');
      return () => grid.setShape(shape);
    },
    ask(on) {
      field.parentElement.hidden = false;
      (async () => {
        await wait(300);
        for (const letters of ['at night', 'sunset']) {
          for (let n = 1; n <= letters.length; n++) {
            if (!on() || document.activeElement === field) return;
            field.value = letters.slice(0, n);
            await wait(65);
          }
          search();
          await wait(1500);
        }
      })();
      return () => {
        field.parentElement.hidden = true;
        field.value = '';
        search();
      };
    },
    dress() {
      look = preferences.flickroll.look === 'glass' ? 'material' : 'glass';
      grid.setLook(photoStyle());
      return () => {
        look = preferences.flickroll.look;
        grid.setLook(photoStyle());
      };
    },
    more(on) {
      papers().then((files) => {
        if (!on()) return;
        extra = [clips[0], files[0], clips[2], files[1], clips[1], files[2]];
        grid.setItems(listed());
      });
      return () => {
        extra = [];
        grid.setItems(listed());
      };
    },
  },
};
function shut(made, on) {
  made.then((s) => s.element.addEventListener('lg-sheet:close', () => on() && quit(), { once: true }));
  return closeAll;
}
function closeAll() {
  for (const made of [...open].reverse()) made.close();
}
function search() {
  const items = listed();
  if (items.length === grid.items.length && items.every((item, i) => item === grid.items[i])) return;
  grid.setItems(items);
  if (field.value) say('flickroll', items.length ? `${items.length === 1 ? 'One photo' : `${items.length} photos`} for “${field.value}”.` : `Nothing for “${field.value}”.`);
}
field.addEventListener('input', search);
/** Have the photos in sight, right under the buttons. */
function toPhotos() {
  mountPhotos();
  const top = host.getBoundingClientRect().top + scrollY - $('.stick').offsetHeight - 10;
  if (Math.abs(scrollY - top) > innerHeight * 0.35) scrollTo({ top, behavior: reducedMotion() ? 'auto' : 'smooth' });
}

// The photos behind the bar and the sheet, at the size they're shown. ------------------------------------------------------
const views = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    views.unobserve(target);
    const photo = find(target.dataset.view);
    const image = el('<img alt="" decoding="async">');
    const wide = Math.ceil(Math.max(target.clientWidth, (target.clientHeight * 1.24 * photo.width) / photo.height));
    Object.assign(image, { srcset: `${sized(photo.id, 'large')} 1400w${innerWidth < 900 ? '' : `, ${sized(photo.id, 'full')} ${photo.width}w`}`, sizes: `${wide}px`, src: sized(photo.id, 'large') });
    target.append(image);
  }
}, { rootMargin: '60% 0px' });

// The sheet is a script of its own. It comes once the page has nothing else to do.
const idle = window.requestIdleCallback ?? ((run) => setTimeout(run, 600));
function later() {
  for (const view of all('.view')) views.observe(view);
  idle(load);
}
if (document.readyState === 'complete') later();
else addEventListener('load', later);
