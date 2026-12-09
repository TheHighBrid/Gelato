# Milestone 2 — Navigation and Product Discovery

Branch: `melato-storefront-v2`
Scope: make the OVUM Chapter I campaign, the shop categories and the Living Lookbook reachable
from the existing header and mobile menu, make search easy to reach and correct, keep the
campaign → collection → product → cart path intact, and close the Milestone 1 orange-palette
follow-up.

---

## 1. Discovery model

The storefront keeps Shopify menus as the source of truth for primary navigation and adds a
code-owned "Discover" rail so the campaign and the editorial surfaces can never be stranded by a
menu that has not been updated in Admin.

| Surface | Source | Rendered by |
| --- | --- | --- |
| Primary menu links (drawer, numbered) | `section.settings.menu` → `main-menu` link list | `sections/melato-header.liquid` |
| Discover rail (campaign, shop, editorial) | Theme code, localized in Liquid | `sections/melato-header.liquid` (`[data-mxh-discovery]`) |
| Desktop discovery bar (≥1180px) | First 5 drawer links + Discover rail, de-duplicated, capped at 8 | `assets/melato-audit-nav-collections.js` |
| Collection category tabs | `main-menu` collection links | `snippets/melato-collection-tabs.liquid` |

Discover rail destinations (EN / FR both resolve through `melato-localized-url`):

```text
/collections/ovum-before-the-world   OVUM Chapter I
/collections/jackets                 Jackets
/collections/pants                   Pants
/collections/tracksuits              Tracksuits
/pages/living-lookbook               Living Lookbook
```

If the menu is empty, the drawer renders a curated fallback list of the same destinations instead
of a three-link stub, so the journey survives an unassigned menu.

### Shopify Admin menu spec (runtime step, cannot be done from the repo)

`main-menu` should contain, in order:

```text
New Arrivals      /collections/new-arrivals
OVUM Chapter I    /collections/ovum-before-the-world
Jackets           /collections/jackets
Pants             /collections/pants
Tracksuits        /collections/tracksuits
Accessories       /collections/accessories
Living Lookbook   /pages/living-lookbook
All Products      /collections/all
```

The code no longer depends on that assignment for the campaign and editorial entries.

---

## 2. Search

- The header search control is now visible at every breakpoint. Previously the mobile stylesheet
  hid `.mxh__search-btn` and search was only reachable from inside the drawer.
- The control renders the search icon plus a visually hidden label at ≤749px, keeps a 44px target,
  and still opens the existing dialog (`mxh-search-{{ section.id }}`) with focus moved to the input.
- The search page (`sections/melato-main-search.liquid`) now posts `type=product`, so the results
  grid cannot fill with pages, articles or policies that the card layout is not designed for.
- Result URLs are escaped (`{{ item.url | escape }}`), matching the PDP escaping contract.
- The no-results state recovers to OVUM Chapter I, New Arrivals, Tracksuits, Accessories, the Living
  Lookbook, Fragrance and All Products, localized for FR.

---

## 3. Collection filters and return-to-results

- The filter drawer now has its own overlay (`[data-filter-overlay]`, `aria-hidden="true"`), and the
  closed dialog is `inert` as well as `aria-hidden`. `assets/melato-collection-filters.js` toggles
  overlay visibility, `aria-hidden` and `inert` on open/close, and still closes on Escape, overlay
  click, Apply and Clear.
- `assets/melato-collection-filters.js` prefers `[data-filter-overlay]` and falls back to the legacy
  `#drip-overlay` so no other template regresses.
- `sections/melato-product-page-rebuild.liquid` renders a breadcrumb/back row above the PDP shell:
  - `Back to results` links to the current `collection` (or the product's first collection, or All
    Products as a last resort).
  - A small script upgrades that link to `document.referrer` when the visitor arrived from a
    same-origin `/collections/*` or `/search` listing, so filtered or searched results are restored
    exactly.
  - FR uses "Retour aux résultats" and a localized trail.
- Collection → product → back-to-results therefore works with or without JavaScript.

---

## 4. Milestone 1 follow-up — the orange element

### Evidence

The OVUM campaign stylesheet only contains the palette (`#f1ede4`, `#141210`, `#6b1d27`, `#d7d0c3`),
so the orange was not authored in the campaign. It came from the legacy "neon → burnt orange" sweep
that is bundled into the always-loaded `assets/melato-core.css`:

| Cause | Selector | Effect on the campaign preview |
| --- | --- | --- |
| Class-substring sweep | `[class*="quick-add"] { background: var(--m-orange); color: #fff }` | Painted the entire OVUM quick-add form — `ovum-quick-add__form`, `__select`, `__button` — solid burnt orange under every campaign product card |
| Attribution sweep | `[class*="announcement"] { background-color: #C04A10 !important }` | Orange announcement strip above the campaign |
| Global ATC sweep | `button[name="add"] { background-color: #C04A10 !important }` | Overrode the campaign and PDP add-to-cart colours |
| Focus sweep | `:focus-visible { outline-color: #C04A10 !important }` | Orange focus ring inside the campaign |
| Active-state sweep | `[aria-current="page"] { background: #C04A10; color: #fff }` | Orange filled block behind the current desktop nav / collection tab |
| Header setting | `melato-header.accent_color = #ffc371` | Orange drawer numerals |
| Announcement JS | `assets/melato-dynamic-bar.js` default scheme `text #ffd9a5`, `accent #ff8f6c` | Peach/orange announcement text and badge |
| Complete the Set (PDP) | `sections/complete-the-set.liquid` `--cts-accent:#c04a10` | Orange CTA, eyebrow, plus sign and "add" label on OVUM PDPs |
| Marquee section default | `sections/announcement-marquee.liquid` fallback accent `#8fff00` | Neon green accent whenever the section accent setting is blank |

### Fix

- The legacy tokens and sweep now use the established Melato palette: oxblood `#6B1D27`
  (`--m-orange`, `--m-orange-hover`, `--m-neon`, `--m-accent`), champagne `#D8C7A7`
  (`--m-accent-text`) for accent text on dark grounds, paper `#F1EDE4` (`--m-paper`), ink `#141210`.
- The `[class*="quick-add"]` wildcard was replaced with explicit quick-add selectors, so OVUM
  quick-add markup is no longer collateral damage.
- The global `button[name="add"]` sweep now excludes `.ovum-quick-add__button`, `.pdp-atc` and
  `[data-pdp-sticky-button]`; `.ovum-campaign` and `.melato-pdp-rebuild` keep their own focus ink.
- Active navigation states use an underline rule instead of a filled accent block.
- `config/settings_data.json` accent/text/header values moved to champagne and paper; the header
  section also guards the retired orange hexes at render time, because the live settings overlay
  can still serve the old values.
- `assets/melato-dynamic-bar.js` default/all schemes moved to champagne and beige.
- `sections/complete-the-set.liquid` defaults `--cts-accent` to oxblood.
- `sections/announcement-marquee.liquid` falls back to champagne instead of neon green.

Current hashes for review:

```text
assets/melato-core.css                          24625bc244a4d0e06ed695826b71ba3b16ffb58a03de9add78972ab2cfd679cf
assets/melato-collection-filters.js              b599463c847add5f90e63af8bb7a95953db61c16107c4795e278a5a84ece14c3
assets/melato-audit-nav-collections.js           75576491845b371ba441b728179a5bf31feee2537718a55d0d1d645bf3cbee3e
sections/melato-header.liquid                    77f109d37271fa859916cef862d7853435c7645914a8b76a5c6b1e0a3d9f0bd8
sections/melato-main-search.liquid               3eec9ce7b5000a14c7ca58897c61c4b6cdee5c2346238bfea241891692f7059f
sections/main-collection.liquid                  352836c27b4ee0e8adb9fbd2ca25228e22ccc0bce112ed246d049402d5efdc6f
sections/melato-product-page-rebuild.liquid      a138590b79668b736abb53a7e6d64602783e76742b6a024fd87f00c1b43cbff5
sections/complete-the-set.liquid                 693727851c25b99c55935459d2d0949c7f2ddc987f9e9a82f38e913ca04e9365
sections/announcement-marquee.liquid             c073dcedd324236aae60c253dfbaf6a6408e6cdee0e07a977a11bd194ad98892
```

The historical `docs/MELATO_THEME_RECONCILIATION.json` stays frozen: its Git-blob provenance test
pins the October 23 evidence bytes, so hash refreshes remain a separately reviewed change (same
decision recorded in `docs/OVUM_CHAPTER_1_MILESTONE.md`).

---

## 5. Verification

### Verified locally

- `npm test` — full suite plus `tests/melato-milestone-2-navigation.test.js` (10 new assertions
  groups covering discovery links, EN/FR localization, mobile search access, desktop nav merge and
  current-page state, product-only search, no-results recovery, filter drawer inert/overlay
  contract, PDP back-to-results, palette values).
- `node scripts/validate-melato-product-page-bible.mjs` — passed.
- The `.github/workflows/melato-storefront-integrity-guard.yml` contract block — passed locally.
- `node --check` on the modified assets is covered by the guard workflow step.

### Requires Shopify runtime access

- Real menu assignment and menu-driven ordering (`main-menu`).
- Whether `/collections/jackets`, `/collections/pants`, `/collections/tracksuits`,
  `/collections/accessories`, `/collections/fragrance` exist and are published in the target theme;
  the code assumes those standard handles, and all of them are already referenced by the existing
  theme and tests.
- Predictive-search suggestions, inventory, filter availability, FR translations from Shopify and
  payment-sheet behaviour inside an unpublished preview.
- Visual sign-off on the rebuilt palette on a real device (the palette fix is code-side and applies
  even when the live settings overlay still carries the old hexes).

---

## 6. Files changed

```text
sections/melato-header.liquid            discovery rail, mobile search, palette guard, curated fallback
sections/melato-main-search.liquid       type=product, escaped URLs, campaign/lookbook recovery
sections/main-collection.liquid          filter drawer overlay + inert markup
sections/melato-product-page-rebuild.liquid  PDP breadcrumb + back-to-results
snippets/melato-navigation-label.liquid  OVUM / Jackets / Pants labels
assets/melato-audit-nav-collections.js   desktop discovery nav merge + current-page state
assets/melato-collection-filters.js      overlay + inert open/close
assets/melato-core.css                   palette sweep replacement, component exclusions
assets/melato-dynamic-bar.js             announcement palette
sections/complete-the-set.liquid          --cts-accent default moved to oxblood
sections/announcement-marquee.liquid      neon fallback accent removed
config/settings_data.json                accent/text/header palette values
locales/en.default.json                  melato_nav.ovum / jackets / pants
locales/fr.json                          melato_nav.ovum / jackets / pants
tests/melato-milestone-2-navigation.test.js
```
