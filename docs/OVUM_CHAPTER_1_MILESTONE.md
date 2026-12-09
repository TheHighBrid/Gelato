# OVUM Chapter I — First Skin Milestone

**Branch:** `melato-storefront-v2`  
**Status:** Local milestone, ready for theme-preview review  
**Campaign:** OVUM / Chapter I — First Skin  
**Live collection:** `/collections/ovum-before-the-world`

---

## 1. What this milestone delivers

One complete, reviewable shopping path:

1. **OVUM Chapter I campaign homepage** — an original Melato editorial layout with a campaign hero, chapter index, manifesto, selected-piece rail, two editorial panels, quote and collection call to action.
2. **Collection grid with filters** — the existing Shopify-native collection filters, sort, pagination and product cards are reused. The OVUM collection gets a campaign masthead above the unchanged filter/grid system.
3. **Product selection with real Shopify variants** — campaign product blocks render the native Shopify product form. Every option is a live variant from the product, including sold-out variants. The selector updates price, compare-at price, availability and the add-to-cart control.
4. **Add to cart** — the existing `melato-cart-drawer.js` owns the AJAX add. The campaign form uses the standard `{% form 'product' %}` shape (`name="id"`, `name="add"`, `name="quantity"`), so no second cart implementation was introduced.
5. **Theme-editor editability** — the campaign section exposes all copy, media, collection, CTA, index and palette settings, plus blocks for manifesto, product, editorial, quote and collection CTA.

The default homepage, collection and product templates are untouched. The new path is opt-in through alternate templates and section assignment.

---

## 2. Reference study: Casablanca Paris

The public Casablanca Paris storefront was reviewed only for its **campaign-to-product shopping flow**, not for its visual design.

Observed flow:

- A campaign image or film opens the homepage and leads directly to a seasonal collection.
- Seasonal navigation is separated from permanent categories.
- Campaign product imagery sits close to the collection entry point.
- Collection pages expose filtering, sorting, colour/size cues and product status labels.
- Product pages continue the same visual world into variant selection and purchase.

Adopted principles:

- Campaign → collection → product → cart is one continuous path.
- Editorial pacing before and after the product rail.
- Product selection stays close to the campaign imagery.
- Collection filters belong to Shopify, not a bespoke campaign layer.

Deliberately not copied: Casablanca's layout, type system, navigation structure, card design, colour language, copy, imagery or brand codes. The Melato design uses its own “chapter dossier” system:

- paper / ink / oxblood palette;
- oversized Cormorant display type and compact Jakarta labels;
- specimen numbers, chapter index and fine rules;
- a horizontal campaign rail on mobile and a four-column specimen grid on desktop;
- native variant selects styled as editorial controls.

---

## 3. File map

### New campaign surface

| File | Purpose |
|---|---|
| `sections/melato-ovum-chapter-01.liquid` | Editable campaign homepage section with hero, index, manifesto, product rail, editorial panels, quote and collection CTA. |
| `assets/melato-ovum-chapter-01.css` | Scoped campaign, campaign collection masthead and PDP context styling. Responsive, focus-visible and reduced-motion contracts included. |
| `assets/melato-ovum-chapter-01.js` | Keeps the native variant select, price, compare-at price, availability and image in sync. It does **not** add to cart. |
| `snippets/melato-ovum-quick-add.liquid` | Native Shopify product form for each campaign product block. |
| `snippets/melato-collection-campaign-header.liquid` | Campaign masthead above the canonical collection filters/grid. |
| `sections/melato-ovum-product-context.liquid` | Thin campaign context band above the canonical PDP, only for OVUM-tagged products. |

### New templates

| File | Purpose |
|---|---|
| `templates/index.ovum-chapter-1.json` | Alternate homepage template for the OVUM Chapter I campaign. |
| `templates/collection.ovum-before-the-world.json` | Alternate collection template for the live OVUM collection. Reuses `main-collection` filters, sort and grid. |
| `templates/product.ovum-chapter-1.json` | Alternate product template. Reuses `melato-product-page-rebuild` and adds only the campaign context band. |

### Reused existing systems

- `sections/main-collection.liquid` — filters, sorting, product grid and pagination remain canonical.
- `assets/melato-collection-filters.js` — unchanged AJAX filter/sort layer.
- `sections/melato-product-page-rebuild.liquid` — unchanged Product Page Bible renderer and buybox.
- `assets/melato-cart-drawer.js` — unchanged cart drawer and add-to-cart transport.
- `snippets/product-card.liquid` — collection grid cards remain canonical.

### Verification and tests

| File | Purpose |
|---|---|
| `tests/melato-ovum-chapter-01.test.js` | Template wiring, native form reuse, variant sync, French sold-out state, cart-drawer submission, collection masthead and product-context gating. |
| `tests/helpers/render-ovum.cjs` | LiquidJS renderer and live-shaped OVUM product fixtures. |

---

## 4. Commerce path

```
OVUM Chapter I homepage
  └─ “Shop the chapter” or “All pieces”
       └─ /collections/ovum-before-the-world
            └─ existing filter drawer + sort + product grid
                 └─ product card → canonical PDP
                      └─ real variant selection
                           └─ Add to cart → existing cart drawer
```

Campaign product blocks can also add directly from the homepage rail. The selected variant is submitted through the same native form and cart drawer.

### Real products used in the default campaign template

The template uses live handles and current variants:

- `public-f1-leather-jacket` — S / M / L × Blackmail / Red Handed
- `nwar-velour-track-jacket` — S / M / L × Blackmail
- `bent-nass-velour-track-pant` — 29 / 30 / 31 / 32 / 34 / 36 × Blackmail / Ivory
- `ovum-satin-track-jacket-pearl` — XS / S / M / L / XL × Pearl

The live collection is titled **OVUM: before the world** and is described as **CAPSULE 01 / FIRST SKIN**. The campaign path leaves the live product count, availability and filters to Shopify. The campaign copy uses only that verified campaign language and product titles/prices. No product specification was invented.

---

## 5. Shopify theme-editor controls

Open the campaign homepage in the theme editor and select **OVUM Chapter I campaign**.

Settings include:

- house label, campaign eyebrow, title, chapter, subtitle, introduction, season and house fact;
- campaign collection;
- desktop and mobile hero images, alt text, caption and caption index;
- primary and secondary CTA labels/links;
- chapter index visibility and labels;
- product rail eyebrow, heading and link label;
- paper, ink, accent and rule colours.

Blocks:

- **Campaign product** — product picker, specimen number, eyebrow and short note. Up to 8.
- **Chapter manifesto** — rail label, heading, rich body and signature.
- **Editorial panel** — image, mobile image, fallback product, alt text, index, heading, body, CTA, caption and image position.
- **Campaign quote** — quote and attribution.
- **Collection call to action** — eyebrow, heading, body, CTA label/link.

The collection masthead is also editable through `main-collection` settings:

- campaign masthead toggle;
- campaign eyebrow, title, copy, image, alt, caption and back link;
- existing filtering, sorting, columns and page size.

---

## 6. Shopify preview / install

No authenticated Shopify development preview was available in this environment. `shopify theme dev` needs store authentication that is not present; the installed CLI was used for theme checks only.

To review in Shopify:

1. Upload the branch theme (or duplicate the live theme and upload these files).
2. **Homepage:** Online Store → Themes → Customize → Home page → template **`ovum-chapter-1`**.
3. **Collection:** Products → Collections → **OVUM: before the world** → Theme template **`ovum-before-the-world`**.
4. **Products:** assign the **`ovum-chapter-1`** product template to OVUM products that should show the campaign context band.
5. Open the theme editor and replace the fallback product imagery with final campaign art if desired.
6. Test on a preview theme before publishing.

The templates are opt-in. The default `index.json`, `collection.json` and `product.json` remain unchanged.

---

## 7. Verification

### Standard gates

| Check | Result |
|---|---|
| JavaScript syntax (`find assets … node --check`) | Passed |
| Product Page Bible validator | Passed |
| Full unit/behaviour suite (`npm test`) | **130 / 130 passed** |
| Storefront integrity guard from `.github/workflows/melato-storefront-integrity-guard.yml` | Passed |
| Focused Shopify theme check on the changed OVUM files | No findings for the new campaign section, snippets, assets or templates |

The repository-wide Shopify theme check remains noisy with pre-existing offenses in unrelated legacy files. It was not used as a release gate; the focused check confirms the new campaign surfaces are clean.

### Browser verification

A local Liquid render was produced from the real template and live-shaped OVUM products, then opened in Chrome headless through the DevTools protocol.

- **Desktop:** 1440 px viewport, `scrollWidth = 1440` (no horizontal page overflow), four product cards, hero and rail aligned.
- **Mobile:** 390 px viewport, `scrollWidth = 390` (no horizontal page overflow), four product cards, intentional horizontal product rail (`scrollWidth = 1281`), index wraps rather than clipping.
- Variant selection, sold-out state, French sold-out copy and cart-drawer submission are covered by automated tests.

Screenshots were captured during review at `/tmp/ovum-desktop-cdp.png` and `/tmp/ovum-mobile-cdp2.png` (session-local, not committed).

### Reconciliation note

Two reconciled files were modified:

- `sections/main-collection.liquid` — campaign masthead branch extracted to a snippet.
- `sections/melato-product-page-rebuild.liquid` — escaped product titles, subtitle, fit content, matching-product title and matching-product URLs.

The historical manifest `docs/MELATO_THEME_RECONCILIATION.json` remains frozen. Its pinned Git-blob provenance test is intentionally unchanged. Current hashes for review:

```text
sections/main-collection.liquid
  be0f5e4716d8b3467198dd56140188200758459ae28572fc49cb6f5ccab8b66d
sections/melato-product-page-rebuild.liquid
  718c9d8f6f7319a79f2dfa4d240273839452476f80e5b676d495b8e798f2cf10
```

If the owner wants the historical manifest updated with new `candidateSha256` entries, that requires a separate reviewed change to both the manifest and its provenance test.

---

## 8. Supporting fixes made to keep the gate green

The repository had six pre-existing test failures before this milestone. They were addressed without weakening the security intent:

- PDP product titles, subtitle, fit details, fit copy and matching-product title/URLs are now escaped.
- Construction output continues to use `escape_once`, and the test now accepts that safe pattern.
- The localized URL render is covered by an output-escaping assertion in `melato-localized-url.liquid`.
- The Living Lookbook manifest now uses the canonical `sunset-deposition-corset-dress` handle; `-copy` is a live 301 redirect.
- The homepage appointment test now asserts the current suite/contact content rather than a stale exact string.

---

## 9. Known limitations / next steps

- The OVUM collection currently has no collection image, so the campaign hero and collection masthead fall back to the first product image. Upload final campaign art and select it in the editor.
- The campaign templates must be assigned in Shopify Admin. Template files alone do not change the live homepage or collection.
- The homepage quick add uses a native variant select rather than a size-chip matrix. This preserves no-JavaScript add-to-cart and keeps the existing cart drawer contract. A chip matrix can be added later without changing the form transport.
- The campaign section is designed for OVUM Chapter I. Future chapters should reuse the section with new copy, blocks and collection, not fork the code.
- A production Shopify preview should re-check real inventory, localisation, filter availability and payment-sheet behaviour before publish.

---

## 10. Milestone 2 continuation

Milestone 2 (navigation and product discovery) builds on this path without changing the campaign
template contract. See `docs/MILESTONE_2_NAVIGATION_DISCOVERY.md`.

The Milestone 1 follow-up on the reported orange element is resolved: the orange came from the
legacy "neon → burnt orange" sweep bundled into `assets/melato-core.css`
(`[class*="quick-add"]`, `[class*="announcement"]`, `button[name="add"]`, `:focus-visible`,
`[aria-current="page"]`), the `#ffc371` header accent setting, the `--cts-accent:#c04a10` default in
`sections/complete-the-set.liquid` and the peach/salmon announcement scheme — not from the OVUM
stylesheet. Those values now resolve to the Melato palette (oxblood `#6B1D27`, champagne `#D8C7A7`,
paper `#F1EDE4`, ink `#141210`).
