# Milestone 3 — Collection Merchandising and Product Presentation

Branch: `melato-storefront-v2`
Base: `2923467` (Milestones 1 and 2 committed)
Scope: make the OVUM collection grid comparable at a glance, give the product page a real image
sequence and a single buying hierarchy, and connect the campaign editorial to verified Shopify
products. Publishing stays out of this run.

---

## 1. Reference study — Casablanca Paris

Public collection and product pages were read at desktop and mobile widths. What the pattern does,
and what Melato keeps or rejects:

| Observation | Casablanca | Melato decision |
| --- | --- | --- |
| Collection media | 4:5 portrait crops, product fills the frame, no chrome | Keep; the existing Gelato cards already use `portrait` and image-only media |
| Collection card copy | Brand/name, then price. Almost nothing else | Keep name + price, add one availability line so a row can be scanned |
| Colour on the grid | Swatch row per card, colour changes the image | Keep the existing swatch row; hover second image is already enabled |
| PDP gallery | Full-bleed main image, thumbnail strip, view bullets, zoom | Keep main + thumbnail strip and named views; **no zoom/lightbox** (see §4) |
| PDP information order | Price under title, size grid, size guide, add to cart | Already the Bible order; unchanged apart from an availability line beside price |
| Cross-sell | "Complete the look" carousel reusing the collection card | Keep the existing Complete the Set grid |

Casablanca renders its collection grid client-side; the Shopify collection response contains no
`product-card` markup. Melato keeps server-rendered cards (`render 'product-card'`), so filters,
sorting, pagination and Back to results all keep working without a client-side catalogue.

---

## 2. Collection grid

`snippets/product-card.liquid` + `assets/melato-core.css`

- Every card now carries `data-product-availability` (`in` / `low` / `out`) and one visible line in
  the information column, under the price:
  - `In stock` (`products.in_stock`)
  - `Last pieces` (`products.last_pieces`) — only when Shopify reports tracked inventory of four
    units or fewer across the product's variants
  - `Sold Out` (`products.sold_out`) — the existing badge stays as well
- "Last pieces" is never guessed. The snippet requires `inventory_management == 'shopify'` and
  `inventory_policy != 'continue'` on every variant; a product with any untracked or
  continue-selling variant stays in the neutral `in` state with no low-stock claim.
- Comparability:
  - the title link clamps to two lines while the heading reserves that height, so price and
    availability sit on the same baseline across the row;
  - `.melato-collection .product-card` stretches to the grid row height;
  - the availability dot/label inherits the card palette, so it also reads correctly in
    `featured-collection`, `home-conversion` and `main-cart`.
- Filters, sorting, pagination and the campaign Back to results link are untouched.

Grid rules live in `assets/melato-core.css` (already loaded globally, and already the home of the
palette-v3 `.product-card` overrides) rather than in `sections/main-collection.liquid`, so cards keep
their behaviour on every surface that renders them.

---

## 3. Product page gallery and buying hierarchy

`sections/melato-product-page-rebuild.liquid`, `sections/melato-variant-media-sync.liquid`,
`snippets/melato-media-view-label.liquid` (new)

### Image sequence

The gallery now presents the product's own media in its own order, with a named view for each
position:

```text
figure.pdp-main-media[data-pdp-stage]
  img.pdp-main-image
  figcaption.pdp-stage-meta
    span[data-pdp-view-tag]   Front / Back / Detail / Side / Inside / On model
    span[data-pdp-view-count] 1 / 5
div.pdp-thumbs[role=group]
  button[data-pdp-thumb][data-media-view][data-media-label][aria-pressed]
    span.pdp-thumb__frame > img
    span.pdp-thumb__label
```

- Thumbnails keep `product.media` order. Nothing is re-sorted, so the variant media sync still scopes
  correctly.
- `snippets/melato-media-view-label.liquid` returns `<key>|<localized label>` and resolves a view in
  this order: alt segment → filename → position. The alt segment is taken from the Bible format
  `[Product Name] - [View Type] - [Colorway]` (segment 2) or the variant-media format
  `[Product Name], [Color], [View Type]` (segment 3), so the product name can never be mistaken for
  a view. `inside` is checked before `side` and `look`.
- Positional fallback follows the Bible approved photo-style order: 1 Front, 2 Back, 3 Detail,
  4 Side, 5 Inside, 6 On model. Positions past six stay unlabelled rather than claiming a view the
  image may not show.
- Short galleries degrade: one image renders the main figure and counter `1 / 1` with no strip;
  three or four images render three or four labelled thumbnails. Products with video media use the
  video preview image.
- Alt text is not rewritten when the product already has it. A Bible-format alt
  (`Title - View - Colorway`) is only derived when `media.alt` is blank, using the real product title,
  the resolved view label and the selected Colour option value.
- Desktop shows five thumbnails per row, mobile three, with the view name under each frame.
- `assets/melato-pdp-layout-2026.css` and the ID-scoped section CSS carry the layout. The disabled
  `melato-pdp-polish.js` runtime is still not loaded, so the unused `.melato-pdp-zoom` rules remain
  dormant and no zoom was added.

### Buying hierarchy

Unchanged Bible order — gallery → name → price → options → add to cart → shipping microcopy → story
→ technical → Complete the Set → recommendations — with one addition: a `pdp-availability` line
directly under the price row.

| State | EN | FR |
| --- | --- | --- |
| Available | `In stock` | `En stock` |
| 1–4 tracked units | `Only N left` | `Plus que N en stock` |
| Variant sold out, other sizes available | `Sold out in this size` | `Épuisé dans cette taille` |
| Product sold out | `Sold out` | `Épuisé` |

The line renders server-side from `current_variant`, then updates in place. The inline script gained
`window.MelatoPDPGalleryView` (view tag, counter, `aria-pressed`, main image) and
`availabilityInfo` / `updateAvailability` (called from `updateVariant` and the out-of-stock path), so
thumb clicks, colour changes and size changes keep the label, counter and stock line in sync. The
existing `data-pdp-thumb`, `data-media-src`, `data-media-alt`, `.pdp-main-image`, `{% form 'product' %}`,
`data-variant-id`, `data-pdp-atc` and `[data-pdp-back-to-results]` contracts are preserved for the
variant sync and cart drawer.

The variant media sync rebuilds the strip for colour-scoped products, so its template now emits the
same `data-media-label` / `pdp-thumb__label` markup and calls `MelatoPDPGalleryView` when it exists.

---

## 4. Editorial → shopping

`sections/melato-ovum-chapter-01.liquid`, `assets/melato-ovum-chapter-01.css`,
`templates/index.ovum-chapter-1.json`

- The two editorial panels already pointed their `product` setting at real OVUM pieces. They now
  name what they shop: a `ovum-editorial__piece` row with the product title, its price and a
  `Sold Out` state when unavailable, immediately above the CTA.
- CTA labels are specific instead of generic ("Shop the Public F1 jacket", "Shop the Bent Nass pant").
- Linked handles are the verified OVUM products:
  `public-f1-leather-jacket`, `nwar-velour-track-jacket`, `bent-nass-velour-track-pant`,
  `ovum-satin-track-jacket-pearl`, with the collection CTA resolving to
  `/collections/ovum-before-the-world`.
- No new section, block type or setting was introduced; the existing product picker and CTA fields
  are reused.
- The Living Lookbook was reviewed and left unchanged. Its stocked frames belong to other
  collections and no verified OVUM lookbook frame exists, so attaching OVUM products there would
  invent an association the evidence does not support.

---

## 5. Files changed

```text
assets/melato-core.css                          availability line + comparable grid rhythm
assets/melato-ovum-chapter-01.css               editorial piece row
locales/en.default.json                         products.last_pieces, products.in_stock
locales/fr.json                                 products.last_pieces, products.in_stock
sections/melato-ovum-chapter-01.liquid          named piece + price above the editorial CTA
sections/melato-product-page-rebuild.liquid     labelled gallery, stage meta, availability, JS
sections/melato-variant-media-sync.liquid       labelled colour-scoped thumbnails
snippets/product-card.liquid                    availability state + visible line
snippets/melato-media-view-label.liquid         new view-label resolver
templates/index.ovum-chapter-1.json             specific editorial CTA labels
tests/melato-milestone-3-collection-product.test.js   new
docs/MILESTONE_3_COLLECTION_PRODUCT.md          this document
```

`layout/theme.liquid` and `docs/MELATO_THEME_RECONCILIATION.json` are deliberately untouched. The
manifest records 2026-10-23 evidence and its Git blob is pinned by
`tests/theme-reconciliation.test.js`; the reconciliation guard notes that current files may legitimately
differ after later reviewed syncs, which is the same precedent Milestone 2 followed.

---

## 6. Verification

### Ran locally (all passing)

```text
npm test                                        156 / 156
node scripts/validate-melato-product-page-bible.mjs
find assets -maxdepth 1 -name '*.js' | xargs node --check
python3 <integrity guard contract block>          Melato storefront integrity guard passed.
```

Beyond the unit assertions, the PDP section and the product card were rendered through LiquidJS with
fixtures for:

- gallery lengths 1, 3, 4 and 5 (single image produces no strip and `1 / 1`);
- blank media alt (Bible-format fallback with the real title, view and Colour option);
- mixed media types (video falls back to its preview image);
- availability `in`, `low`, `out`, `out-of-this-size` and untracked inventory, in EN and FR;
- the collection card's price/aria contract used by `conversion-seo-fixes-20260827`.

### Not verified — requires a Shopify preview

No authenticated Shopify preview or theme ID was available in this environment, so none of the
following was checked against Shopify:

- desktop and mobile rendering of the OVUM grid and the PDP gallery in a browser;
- one multi-size item (`public-f1-leather-jacket`, S/M/L × Blackmail / Red Handed) in the real theme;
- one one-size accessory in the real theme;
- live variant switching, colour-scoped media, size-guide drawer, sticky add to cart, cart drawer
  submit and FR routes at runtime.

These are the first checks to run when a preview is connected.
