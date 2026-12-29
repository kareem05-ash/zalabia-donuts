# Zalabia & Donuts — digital menu
Static HTML, CSS and Vanilla JavaScript. No build step, no dependencies.

## Run locally
    python3 -m http.server 8000 -d public
Open http://localhost:8000 (opening index.html as a file will not work).

## Cloudflare Pages
Build command: none. Build output directory: `public`.

## Product photos
All 51 products have a temporary image. Overwrite each one with your photo under the same name; see `docs/product-images.md`.

## Status
Phase 4 done: full menu, cart and WhatsApp ordering (pickup or delivery). Admin is a placeholder.
Menu data is in `public/assets/data/menu.json` until Google Sheets (Phase 5). Set `"available": false` there to preview an unavailable product.
Decisions: `docs/decisions.md`. Font: Cairo (SIL OFL, licence in `public/assets/fonts`).
