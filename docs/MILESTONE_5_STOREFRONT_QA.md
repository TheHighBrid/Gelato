# Milestone 5 — Storefront QA and Release Candidate

Branch: `melato-storefront-v2`
Base: `5677500` (Milestones 1–4 committed)
Scope: verify the complete shopping journey — campaign → collection → filter and sort → product →
variant → bag → Shopify checkout — at 390px and 1440px in English and French, fix only the regressions
that pass proves, and record exactly which checks ran locally and which still need Shopify. The theme
and its preview stay unpublished.

---

## 1. What could be verified locally, and how

There is no authenticated Shopify preview, no Shopify CLI and no store credentials in this
environment, so the journey was verified against the real theme source with a throwaway local harness:

- **Renderer** — LiquidJS renders the committed sections and snippets for ten pages
  (`campaign`, `collection`, `pdp`, `cart`, `pdp-one-size`, each in EN and FR) with the real
  `theme.css`, `melato-collection-navigation.css`, `melato-core.css`, `premium-enhancements.css`,
  `melato-visibility-fixes-202611.css`, plus `theme.js`, `melato-core.js`, `premium-enhancements.js`
  and `melato-collection-filters.js`. The cart drawer is rendered inside `.melato-utility-layer`
  exactly like `layout/theme.liquid` does, so drawer geometry is measured in the real stacking context.
- **Browser** — headless Chrome (158) driven over CDP with `Emulation.setDeviceMetricsOverride`.
  A `--window-size` flag cannot go below 500px on macOS, so real 390px measurement requires the CDP
  override.
- **Fixtures** — Public F1 Leather Jacket (S/M/L, M selected, L sold out) and Ovum Cap
  (`One Size`, available) stand in for real products; media are generated placeholders with the
  catalogued alt text. Prices and images therefore read as harness data, not shop data.
- **Artifacts** — full-page screenshots and a JSON report per page/viewport were produced for the pass
  and are intentionally **not** committed.

Nothing in this milestone depends on network calls: Shopify AJAX endpoints (`/cart/add.js`,
`/cart/change.js`, `?section_id=` re-renders) are stubbed, so add/quantity/remove paths are proven at
the component and unit level only. See §5.

---

## 2. Journey checks

| Journey step | EN | FR | Evidence |
| --- | --- | --- | --- |
| OVUM campaign → collection | Pass | Pass | Campaign renders the chapter hero, four pieces and the collection CTA; links resolve to the OVUM collection |
| Collection: filter drawer, active pills, sort | Pass | Pass | Drawer opens with 3 filter groups, 1 checked value, 1 active pill and 4 cards; 6 sort options render (`manual` → `title-ascending`); focus is trapped on open, Escape closes and returns focus |
| Collection → product | Pass | Pass | Cards link to product URLs; breadcrumb trail and Back to results render |
| Product: gallery and thumbnails | Pass | Pass | 5 thumbs on the jacket, 2 on the cap; thumb click swaps the main image, alt text, `1 / 5` counter and `aria-pressed`; view tag reads `Back` / `Dos` |
| Product: variant selection | Pass | Pass | Options read `Size`/`Color` and `Taille`/`Couleur`; the selected variant id, price and availability follow the input; one-size renders `One Size` / `Taille unique` |
| Product: sold-out variant | Pass | Pass | Sold-out L disables the add button and the sticky bar and switches the label to `Out of stock` / `Rupture de stock`, availability `out` |
| Product → bag | Pass | Pass | Add to bag posts the product form, opens the bag, and the line shows `Size M · Color Blackmail` / `Taille M · Couleur Blackmail`, quantity 1 |
| Bag: quantity, remove, totals | Pass | Pass | Steppers and remove buttons render at 44px; subtotal and labels are localised; footer copy keeps complimentary delivery + taxes at checkout |
| Bag → Shopify checkout | Pass (handoff) | Pass (handoff) | The bag's primary action is a `method="post"` form with `name="checkout"` posting to `/cart` (`/fr/cart`); the pass stops before any payment step |
| One-size accessory journey | Pass | Pass | Ovum Cap adds as `One size` / `Taille unique` with no empty size label |

Interactions that break this journey most easily were probed directly:

- **Header** — mobile menu opens with focus inside, stays trapped across five Tabs, Escape closes and
  returns focus to the menu button; the search drawer focuses its input on open, closes on Escape,
  returns focus, and submits `GET /search` / `/fr/search` with `q=`.
- **Back to results with filters retained** — the product page back link resolves to the product's
  collection; the collection page writes the filtered URL (`…?filter.p.m.custom.color=Blackmail&…`)
  to `sessionStorage` under `mlto_filters_<path>`, so returning to the collection restores the
  selection instead of resetting it.
- **Bag keyboard behaviour** — focus moves into the drawer (close button), stays trapped across six
  Tabs, Escape closes it and returns focus to the opener.
- **Console and layout health** — zero console errors or exceptions, zero horizontal overflow at both
  widths, no broken images, no duplicate ids across all ten pages.

---

## 3. Defects found and fixed

### 3.1 Header bag pill overflowed its own pill and, in French, the viewport

- **Symptom** — at 390px the header bag link measured 42×42 while its label and count badge rendered
  outside that box (`[372..392]` on a 390px viewport). French copy pushed the count 2px past the
  viewport edge, so every FR page scrolled horizontally by 2px. English stayed in the viewport but
  still showed the label spilling out of the circle.
- **Root cause** — two faults stacked. `assets/melato-core.css` shipped a legacy visibility fix
  `a[href="/cart"], a[href*="/cart"] { width: 42px !important; height: 42px !important }` intended for
  Dawn's icon links. It also matched the Melato header pill, pinning it to an icon box at every width.
  On mobile the right header column (111px) additionally cannot fit a search pill plus a labelled bag
  pill, so the pill needs a compact mobile form.
- **Fix** — the legacy rule is now scoped to `.header` (Dawn's own header), and the header section
  gives the pill a fixed 42px mobile circle with the localised label visually hidden and the count
  badge inside it. The link keeps its localised `aria-label` (`Cart with N items` /
  `Panier avec N articles`), so the accessible name is unchanged.
- **Files** — `assets/melato-core.css`, `sections/melato-header.liquid`.
- **Verified** — desktop pill now measures 92px (EN) / 112px (FR) with the count inside; mobile pill is
  42×42 with the count inside; `scrollWidth === innerWidth` on all ten pages at both widths.

### 3.2 Bag "View cart" link collapsed to a 42×42 box

- **Symptom** — the secondary action at the bottom of the bag rendered as a 42×42 square with
  `View cart` / `Voir le panier` spilling out of it, on every page (the drawer is global).
- **Root cause** — the same unscoped `a[href*="/cart"]` rule as §3.1: `.cart-drawer__view-cart` points
  at `routes.cart_url`.
- **Fix** — resolved by the scoping change in §3.1; no drawer markup change was needed.
- **Verified** — the link now measures 391×42 inside a 440px drawer and 311×42 at 390px, and reads as a
  full-width outlined secondary button.

### 3.3 Bag quantity field was a 38×14 tap target

- **Symptom** — the number input inside the 44px quantity stepper measured 38×14 on desktop and 28×14
  at 390px.
- **Fix** — the input is now 44px tall, matching its `−` / `+` buttons.
- **Files** — `snippets/cart-drawer.liquid`.

No other change was needed: gallery/variant sync, sold-out handling, filter retention, focus trapping,
localised bag labels, empty-footer hiding and the checkout handoff all passed as built.

### Harness findings that were not storefront defects

- A `?variant=…&section_id=pdp` re-render logs `ERR_FILE_NOT_FOUND` because the local harness serves
  files, not Shopify's section renderer. On Shopify this request is server-side.
- `strong.purchase-summary__title` ellipsis in the sticky bar is the intended mobile truncation from
  Milestone 3.
- Placeholder media, hollow `#` links and formatted prices (`$3600.00 CAD` from the harness money stub
  versus the runtime's `$3,600.00 CAD`) are fixture artifacts.

---

## 4. Checks that ran locally

All commands run from the repository root on the commit that carries this note.

| Check | Result |
| --- | --- |
| `npm test` | 177 passing (172 baseline + 5 new Milestone 5 tests), 0 failing |
| `node scripts/validate-melato-product-page-bible.mjs` | Pass |
| `node --check` on every `assets/*.js` | Pass |
| Integrity-guard workflow block (`.github/workflows/melato-storefront-integrity-guard.yml`) replicated with `python3` | Pass — PDP strings/CSS contracts, single `melato-product-page-rebuild`, no `payment_button`/`additional_checkout_buttons` in the PDP section, one `melato-audit-nav-collections.js` in the layout, no `new MutationObserver` in announcement/footer, valid JSON in `config/`, `locales/`, `templates/` |
| Browser pass — 10 pages × 390px and 1440px | Zero console errors, zero horizontal overflow, zero broken images, zero duplicate ids |

Pre-existing observations, unchanged by this milestone:

- `snippets/product-card.liquid` keeps brand status words (`SOLD OUT`, `NEW IN`, `EXCLUSIVE`,
  `LIMITED`) in English on the French storefront; the localised availability line beneath the price
  (`Épuisé`, `En stock`, `Dernières pièces`) carries the French. This is the documented
  "one status system" from Milestone 3, not a Milestone 5 regression.
- `label.visually-hidden` "Sort by" and the 13×13 variant radios were flagged by the sweep only because
  they sit inside larger labelled controls.

---

## 5. Checks that need Shopify (pending)

These cannot be cleared without an authenticated preview or theme access:

1. **Real 390px/1440px rendering on Shopify** — the local pass renders committed Liquid, but Shopify's
   section renderer, app scripts and CDN media are not in the loop.
2. **Real catalogue data** — Public F1 Leather Jacket and the one-size accessory with live prices,
   inventory, media and metafields; the local pass uses fixtures.
3. **Live add/quantity/remove** — `/cart/add.js`, `/cart/change.js`, `/cart/update.js` responses,
   inventory rejection messages and the `/cart` HTML refresh.
4. **Live checkout handoff** — `/cart` → Shopify checkout, including locale-prefixed checkout URLs.
   The pass must still stop before payment.
5. **Predictive search results** — the drawer submits correctly but no real search endpoint is called.
6. **Variant section re-render** — `?variant=…&section_id=…` updates the PDP gallery, price and sold-out
   state on the server.
7. **Discount codes, shipping rates and tax lines** — only observable inside Shopify checkout.

---

## 6. Reproduction

1. `npm test`
2. `node scripts/validate-melato-product-page-bible.mjs`
3. Replicate the integrity-guard block:
   `sed -n '/python3 - <<.PY./,/^ *PY$/p' .github/workflows/melato-storefront-integrity-guard.yml`
   and run the extracted script.
4. For the visual pass, re-render the sections with `theme.liquid`'s stylesheet/script order and the
   `.melato-utility-layer` wrapper, then drive Chrome over CDP at
   `Emulation.setDeviceMetricsOverride({width:390,height:844,mobile:true})` and
   `{width:1440,height:900,mobile:false}`; capture full-page screenshots and measure
   `documentElement.scrollWidth` against `innerWidth`.
5. On the header, confirm `document.querySelector('.mxh__bag-count').getBoundingClientRect().right`
   stays within the bag link's rect at both widths and with `request.locale.iso_code == 'fr'`.

---

## 7. Release blockers

- No authenticated Shopify preview: items 1–7 in §5 are unverified and must be cleared before
  publishing.
- The theme remains unpublished; publishing, theme-ID assignment and the preview URL are owner actions.
- `.DS_Store` stays untracked/unstaged as before.
