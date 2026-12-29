# Approved decisions (Phase 1 report, section 13)
1. Blueberry Zalabia M stays 60 EGP.
2. Arabic categories: زلابيا، وافل، ميني بان كيك، ركن القهوة، دونتس. Types: كلاسيك، محشي. Flavors: أوريو، فيريرو روشيه، رافاييلو; others reuse the Zalabia names.
3. Security proof of concept runs at the start of Phase 5.
4. Admin security: Apps Script only, subject to that proof of concept.
5. Cloudflare Pages.
6. Availability is per product.
7. Order: optional name and notes; pickup or delivery.
8. Ordering is allowed when closed or on cached data, with a warning.
9. Only names, prices and availability are editable.
10. Digits 0–9 and ج.م in Arabic.

## Delivery (added after Phase 1; to build in Phase 4)
- Customer picks pickup or delivery.
- Delivery: customer types the address, or chooses to share the location in the WhatsApp chat. The site never reads device location.
- Staff set the fee after receiving the location. The message shows the items total and says the delivery fee is not included.

## Brand
Colors: magenta #D51B70, black, yellow, turquoise. The red cast in the logo photos is not the brand color. The logo is cut from a photo; replace `public/assets/brand/` files when the original artwork is available.

## Phase 4
- The cart stores product ID, option and quantity only. Name, address and notes are never stored.
- Message uses the approved Arabic type names (كلاسيك، محشي). Delivery orders state that the fee is not included.
- Order links above 16,000 characters are not opened; the customer can copy the message.

## Design and delivery update (replaces the earlier location rule)
- Softer palette based on the brand magenta; list-style cards.
- Choosing delivery asks the browser for the location; the message carries a Google Maps link. A typed address works instead or as well. Location is never stored.
- The WhatsApp message is laid out as an order invoice.

## Latest requests
- Name is required at checkout.
- Cards show a counter once an item is in the cart.
- TikTok links to tiktok.com until the shop page is supplied. Icons from Simple Icons (CC0).
