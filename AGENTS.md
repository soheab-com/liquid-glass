# Slide, pull, flick

Use the [code map](README.md#code-map) to find things.

## Behaviour to preserve

- The three libraries are used as they are published. Fix a fault in a library there, not here.
- A swipe up or down scrolls the page from anywhere, also from the pile and the photos. Only a sheet and the bar take it.
- Whatever a button in `tricks` does, the function it returns puts back. Only one is on at a time.
- The bar of the page stays its navigation, whatever has been done to it.
- The words and links are in `site/index.html` and work without a script.
- One glass bar, and nothing loads before it's near.
- Nothing comes from another site. The content security policy is in `scripts/serve.mjs` and in the Caddy file.
- `dist` is what the server serves. Build somewhere else to try things.

## Verify

`npm run build`, `npm test`, `npm run perf`. Look at it on a phone and a wide screen, in light and dark.

## Commits

One change per commit, a one-line message, no attribution trailers.
