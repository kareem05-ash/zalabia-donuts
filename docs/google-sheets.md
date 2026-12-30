# Google Sheets setup

## Set up (once)
1. Create a blank Google Sheet. Open Extensions > Apps Script.
2. Replace `Code.gs` with `apps-script/Code.gs`, and add a script file `Setup` with `apps-script/Setup.gs`. (Project Settings can show `appsscript.json` if you want to copy that too.)
3. Select `setupSheet`, Run, and authorize. It creates and fills the tabs and saves the spreadsheet ID in Script Properties (`SPREADSHEET_ID`). For another sheet, edit that property.
4. Deploy > New deployment > Web app. Execute as **Me**, access **Anyone**. Copy the `/exec` URL.
5. Test: open `<URL>?action=menu` in a private window. Expect `"ok":true`, 51 products, `"issues":[]`.
6. Put the URL in `public/assets/js/shared/config.js` as `MENU_API`, then push.

Later code changes: Deploy > Manage deployments > Edit > New version (keeps the URL). If the URL changes, update `MENU_API`.

## Tabs
| Tab | Columns | Purpose |
|---|---|---|
| Categories | category_id, name_ar, name_en, option_label_ar, option_label_en, sort_order | The five sections |
| Products | product_id, category_id, name_ar, name_en, available, sort_order, updated_at | One row per product. Never change product_id (it also names the photo). updated_at is for Phase 6 |
| Prices | price_id, product_id, option_code, price_egp | One row per price |
| Options | option_code, label_ar, label_en | Sizes, piece counts, types |
| Config | key, value | schema_version, menu_version |

## Updating data (until Phase 6)
Edit the sheet: `price_egp` as a whole number 1–10000, `available` as TRUE or FALSE, or the names. Visitors see it after the 60-second server cache and their next refresh (up to about 6 minutes). Run `checkMenu` to publish to the server cache at once and list bad rows.

## Response
    {"ok":true,"data":{"menuVersion":1,"generatedAt":"2026-12-30T10:00:00.000Z",
     "categories":[{"id":"waffle","name":{"ar":"وافل","en":"Waffle"},"optionLabel":null}],
     "options":{"FIXED":{"ar":"","en":""}},
     "products":[{"id":"waf-oreo","categoryId":"waffle","type":"fixed","name":{"ar":"أوريو","en":"Oreo"},"available":true,"prices":[{"option":"FIXED","price":50}]}],
     "issues":[]}}
    {"ok":false,"error":{"code":"SERVER_ERROR","message":"The menu could not be read."}}
(Shortened.) Error codes: `BAD_REQUEST`, `SERVER_ERROR` (details in Apps Script > Executions).

## Invalid data
A bad product (missing or duplicate ID, missing name, unknown category, bad availability, wrong or invalid prices) is left out and listed in `issues` with its row. A broken Categories or Options tab, or no valid product, fails the whole request. The browser repeats these checks. A response with skipped records is shown but not saved over the last complete copy.

## Caching
The browser shows the saved copy (`zd.menu.v1`) while fetching, refreshes every 5 minutes while visible, on return to the tab, and on opening the cart if older than a minute. On failure it shows the saved menu with a dated warning; ordering stays allowed. With no saved copy it shows an error and Retry. There are no built-in prices.

## Limits and Phase 6
The API is public: anyone with the URL can read the menu, and the URL is visible in the site code. Keep the spreadsheet unshared. Apps Script has quotas and cold starts. There is no write API, login or dashboard yet. The security proof of concept approved for the start of Phase 5 was not done; it must pass before Phase 6 is built.
