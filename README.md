![A glass tab bar, a glass sheet and a roll of printed photos, on red, blue and teal](site/social.jpg)

# Slide, pull, flick

The front page of [Liquid Glass Navbar](https://github.com/soheab-com/liquid-glass-navbar), [Liquid Glass Sheet](https://github.com/soheab-com/liquid-glass-sheet) and [Flickroll](https://github.com/soheab-com/flickroll), at [soheab.com/liquid-glass](https://soheab.com/liquid-glass/).

The whole page is made with the three. Its navigation is the navbar, sheets come up over it, and its photos are a Flickroll. A photo you flick from the pile on the first screen flies into the navbar, is counted there, and has a heart in the photos further down. The big buttons do something to the real thing.

```sh
npm install
npm run build                     # writes dist, which the server serves as it is: this puts it live
node scripts/build.mjs scratch/x  # writes somewhere else, to try it first
node scripts/serve.mjs 4180       # serves dist at http://127.0.0.1:4180/liquid-glass/
npm test                          # Chromium, Firefox and WebKit. SITE=scratch/x tests another folder
npm run perf                      # as a phone with a processor that is 4 times slower
npm run build:brand               # draws the icon, the banner and the three objects again, in about 8 minutes
```

## Code map

| File | What it does |
| --- | --- |
| `site/index.html` | All the words, links and buttons. Another project goes in the list under "Other things I made" |
| `site/app.css` | The colours of the three, the layout, what moves along with scrolling |
| `site/app.js` | The navbar, the pile, the photos and the sheets, and what each big button does (`tricks`) |
| `site/photos.mjs` | The photos, their albums and their photographers |
| `scripts/build.mjs` | Bundles it and makes the photos in the sizes they're shown at |
| `scripts/serve.mjs` | Serves it for the tests, with the same content security policy as the real server |
| `brand/scene.js` | The three.js scene of the icon, the banner (`build.mjs`) and the objects on the page (`things.mjs`) |

The libraries are pinned in `package.json`, the navbar to a release and the other two to a commit, so an update never changes this page by itself. To update one, change its version there, run `npm install` and `npm test`.

The photos come from Unsplash, the clips from Big Buck Bunny and Sintel, © Blender Foundation, CC BY 3.0, shortened. Funnel Display and Anybody are under the OFL. The code is under the [MPL-2.0](LICENSE).
