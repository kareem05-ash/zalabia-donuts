# Admin dashboard (/admin/)

## Status
Passed offline against fake Google services. **The live proof of concept below has not been run. Do not treat the dashboard as production-ready until it passes.**

## Step 1: live proof of concept (test copy, not the real sheet)
1. In Google Sheets: File > Make a copy. Open the copy's Extensions > Apps Script.
2. Make sure `Code.gs` and `Setup.gs` are present, and add a file `Admin.gs` with the contents of `apps-script/Admin.gs`.
3. Project Settings > Script Properties: set `SPREADSHEET_ID` to the **copy's** ID (from its URL), `ADMIN_USERNAME`, and `ADMIN_PASSWORD` (random, 16+ characters, kept in a password manager).
4. In the editor run `setupAdmin` once and authorize. It stores a salted hash and deletes `ADMIN_PASSWORD`. Refresh Script Properties to confirm it is gone.
5. Deploy > New deployment > Web app: Execute as **Me**, access **Anyone**. Copy the `/exec` URL.
6. On your computer (Node 18+), from the project root (macOS/Linux shell; avoid saving the password in shell history):
   `API='<test url>' ADMIN_USER='<user>' ADMIN_PASS='<password>' node tests/admin.test.mjs`
   Every line must say PASS. Then check the copy's Products tab.
7. Expiry: sign in to the dashboard (step 8), run `expireSessionNow` in the editor, press Reload. It must ask you to sign in.
8. Browser check: on a separate Git branch set `MENU_API` to the test URL, push, and open `/admin/` on the Cloudflare preview. Save a change and confirm it on the preview's public menu. Never merge that URL into the main branch.

## Step 2: production (only after step 1 passes)
1. In the real sheet's Apps Script add `Admin.gs`, set `ADMIN_USERNAME` and `ADMIN_PASSWORD`, run `setupAdmin`. Use a different password from the test.
2. Deploy > Manage deployments > Edit > Version: New version. This keeps the current URL.
3. Back up, push the project to GitHub, open `/admin/`.

To change the password or username: set both properties again and run `setupAdmin`. It also ends any open session.

## Security design
- Every `list`, `update` and `logout` is checked on the server. The public `GET ?action=menu` is unchanged and read-only.
- Password: salted HMAC-SHA-256, 1000 rounds, with a server-side secret. Login waits grow from 1 to 15 minutes after 5 failures.
- Session: one at a time, random token stored only as a hash, 30 minutes idle, 8 hours maximum, kept in `sessionStorage`.
- Replay: each write needs a higher sequence number; an identical retry returns the first reply without writing. The menu version blocks stale screens.
- Input: whole prices 1–10000 (0 is refused because the public menu rejects it), names 1–60 characters, no leading formula characters.

## Limits of Apps Script
No HttpOnly cookies and no per-IP limits. The login wait is shared, so an attacker can lock you out for up to 15 minutes at a time, and a flood of requests can exhaust the quota for menu and admin alike. A write is validated before it starts but is not transactional: if Google fails midway, reload and check that product. Protect the Google account with two-step verification.
