# Achievements and evidence

## M0

- Identified one failing homepage test that pinned a historical poster filename. Updated it to validate the merchant-editable image, video and active section alongside existing navigation assertions.
- Preserved the October reconciliation manifest. Added a separate current checksum for the guarded layout and a loader check.
- Baseline checks passed locally with Node 24 after the repair. The repository's Product Page Bible and storefront integrity checks also passed.
- Created the isolated `pimp-my-website` branch from main. No Shopify theme was published.

## M1

Campaign entrance implementation and automated checks are recorded in the branch diff. Shopify preview and visual acceptance remain pending.

## Evidence limits

The local snapshot matched main for the homepage, guarded layout and historical manifest at inspection. The current published Shopify theme ID and active routes have not been verified. The public reference pages were checked at a high level on 2026-12-23. Casablanca Paris was unavailable to the web reader. No claim of visual equivalence or live deployment is made.

### Implementation verification

- Added the alternate `index.pimp-my-website.json` template, campaign section and scoped CSS/JavaScript.
- The section supports separate mobile imagery, optional hosted film, pause/resume, reduced motion and English/French controls.
- The preview uses the existing merchant poster as a starting point. Film is disabled by default because the recorded source is SD.
- All 181 Node tests, Product Page Bible validation and storefront integrity checks passed locally.
- Shopify preview, actual image quality and visual acceptance remain unverified.

## M2

- Added an alternate collection template and responsive editorial opening using the collection's own image and title.
- Reused the native collection section for filtering, sorting, pagination and product cards.
- All 182 tests and both repository guards passed locally. Shopify preview remains pending.

## M3

- Added an alternate product template with scoped gallery spacing, typography and buybox presentation.
- Preserved the complete canonical product section configuration and relative order. Product facts and purchase controls are unchanged.
- All 183 tests and both repository guards passed locally. Variant and visual checks in Shopify remain pending.

## M4

- Added an alternate lookbook page with return navigation and scoped editorial spacing.
- Preserved all existing frames and product mappings. All 184 tests and both repository guards passed locally.
- The preview requires an existing Living Lookbook page. Shopify interaction review remains pending.

## M5

- Added a separate rack collection preview with scoped heading and control styling.
- Preserved the existing rack configuration, WebGL runtime and native product links.
- All 185 tests and both repository guards passed locally. Pointer, touch and visual review remain pending.

## M6

- Added an alternate cart page with scoped presentation styles and the unchanged native cart form.
- PRs #136 and #137 remain open. Shared cart source files and checkout behavior were left untouched.
- All 186 tests and both repository guards passed locally. Cart and checkout preview testing remains pending.
- Added branch CI for the full test suite, Bible validation and storefront integrity checks.

## Remaining milestones

M7 requires Shopify preview and visual, accessibility, language, cart and checkout regression checks. M8 requires a verified production theme and owner approval. Neither has been completed.

## M7

- Added automated preview QA for template references, section schemas, Liquid parsing and localized campaign rendering.
- Added a Shopify preview matrix in `PREVIEW_QA.md`.
- Automated checks pass with 189 tests. Interactive Shopify preview and release acceptance remain open.

### CI recovery

The first branch workflow stopped in setup-node because the repository lacked a lockfile. Added the matching npm lockfile and verified an offline npm ci dry run. Check the subsequent GitHub Actions run for the full result.

The next CI run reached tests and found four OVUM failures caused by stale test handles. Shopify confirmed the active handle as `publicly-f1-leather-jacket`. Updated test expectations and fixtures to match the existing template. A clean offline npm ci succeeded and all 189 local tests passed.

## CI verified

GitHub Actions run [51451580571](https://github.com/TheHighBrid/Gelato/actions/runs/51451580571) passed for commit `3e443d9e1862c09d8e37fea2a6001c7a3a133eb0`. Installation, all 189 tests, Bible validation and storefront integrity checks succeeded. Shopify visual and checkout preview acceptance remains pending.

## M7 visual review

- Changed the campaign to a split editorial composition with a separate product selection. Verified desktop and mobile screenshots.
- Reviewed desktop collection, product, lookbook, rack and empty cart, plus mobile lookbook. Corrected the collection portrait crop and the empty cart's unused third column, then rechecked both.
- Staged alternate theme files for preview only. No Shopify publication was performed. See PREVIEW_QA.md for unverified interactions and language checks.

### Preview navigation and CI

- GitHub Actions [51464870829](https://github.com/TheHighBrid/Gelato/actions/runs/51464870829) passed for commit `29cd1aa5651ecab5e7ffc717dd37db2d1ba7a50a`.
- Added preview-only navigation across campaign, collections, products, lookbook, rack and cart. Checkout and external links remain untouched.
- Added automated tests for localized URLs, query parameters, dynamic links and excluded routes. The suite now passes 194 tests.

## M8/M9 first pass — 2026-12-23

- Recovered exact branch baseline and ran all 194 inherited tests and both mandatory guards.
- Queried actual Shopify live theme identity, template inventory, page/product/collection/blog/article
  assignments and published locales; found two missing assigned suffixes and five live template
  divergences plus settings mismatch.
- Added native compatibility aliases, an isolated journal template, and bilingual client-service
  navigation (also Arabic for the published locale), with no product, policy, assignment or live changes.
- Added recursive template/asset/assignment verification and regression tests; 200 tests pass.
- Browser verified live EN FAQ accordion and observed untranslated FR FAQ body, unlocalized wishlist
  destination and potential contrast issue. These findings remain open.
- M9 evidence and rollback runbook recorded; no exact candidate frozen. Shopify duplicate request
  returned no ID and no new theme appeared when checked; no changes staged or published.
