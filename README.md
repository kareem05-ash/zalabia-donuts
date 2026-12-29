# Zalabia & Donuts — digital menu
Static HTML, CSS and Vanilla JavaScript. No build step, no dependencies.

## Run locally
    python -m http.server 8000 -d public
Open http://localhost:8000 (opening index.html as a file will not work).

## Cloudflare Pages
Build command: none. Build output directory: `public`.

## Product photos
All 51 products have a temporary image. Overwrite each one with your photo under the same name; see `docs/product-images.md`.

## Status
Phase 2 done: layout, Arabic/English, hours, links, sample cards. Admin is a placeholder.
Decisions: `docs/decisions.md`. Font: Cairo (SIL OFL, licence in `public/assets/fonts`).
