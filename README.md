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
Phase 6: the menu comes from Google Sheets through Apps Script, with an admin dashboard at `/admin/` (see `docs/admin.md`; live security test pending). **Set `MENU_API` in `public/assets/js/shared/config.js` before pushing, or the site shows a load error.** Setup: `docs/google-sheets.md`.
Decisions: `docs/decisions.md`. Font: Cairo (SIL OFL, licence in `public/assets/fonts`).
