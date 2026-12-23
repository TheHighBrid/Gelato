# M8 — Remaining surfaces and migration

**Status:** implementation started; release blocked pending live reconciliation and exact preview.

Source baseline: `ad8b030165a94295aacb726c77fd9f12f414d271`, branch `pimp-my-website`.
Store observation: 2026-12-23; Shopify Admin read-only inventory. The current MAIN theme is
`170386751743`, MELATO OVUM — Release QA, despite the name and earlier QA record.
Never stage changes on this theme. Historical production theme IDs are not rollback targets.

## Assignment reconciliation

| Resource | Observed published/active assignments | Disposition |
| --- | --- | --- |
| Products | 138 active, all default (two pages exhausted) | Preserve the default canonical PDP. Dedicated fragrance and alternate product templates remain reviewable, not assumed assigned. |
| Collections | 24 returned, 22 default and 2 rack | Preserve native collection and rack; verify collection publication and all alternate previews. |
| Pages | 13 published of 27 returned: 2 default; 4 page; 1 each size-guide, living-lookbook, shipping-returns, saved-products, popup-calendar; 2 editorial | Add page.page compatibility alias using the exact native default markup/configuration. No assignments or page content changed. |
| Blog | news, default | Default main-blog is disabled by merchant configuration; retain it. Alternate journal preview enables native article listing/pagination and preserves existing editorial block. |
| Articles | 2 returned; one default, one article suffix | Add article.article compatibility alias identical to default article. Confirm publication and route in preview. |
| Locales | EN, FR and AR published | Validate EN/FR per brief, plus AR/RTL to avoid regressions. Other six locales are unpublished. |

## Template/asset inventory

Run `node scripts/audit-pimp-my-website-surfaces.mjs docs/pimp-my-website/M8_LIVE_INVENTORY.json`.
Reports every local JSON/Liquid template recursively, its ordered sections, disabled state,
literal Liquid asset/snippet references, assignment coverage, and live checksum differences.
Shopify platform sections `_blocks` and `apps` are reported for runtime review, not treated as local missing sections.

| Surface | Repository disposition | Remaining proof |
| --- | --- | --- |
| Contact, FAQ | `page.client-services.json` optional preview; native page body retained; native links to verified contact, FAQ, shipping and fit guide, and account only if enabled. Existing contact/FAQ upgrade templates unchanged. | EN/FR/AR content and links, contact form validation via test account; no production submission. |
| Shipping, returns, fit and policy | Existing templates, Shopify-hosted policies and canonical source retained. | Inspect EN/FR live-vs-candidate policy text and routes; no copy edits. |
| Account entry | Native account/login routes, legacy customer templates unchanged. | Confirm actual account type, signed-out redirect, test-account sign-in only with permission. |
| Saved | Existing template and local storage handlers retained. | EN/FR labels, save/remove/empty/loading/error state, locale and cross-page sync; source currently contains English-only copy. |
| Search | Existing native GET form/results/recovery retained. | EN/FR results, no results, pagination, predictive request races, keyboard, article/page discoverability. |
| Blog/article | New isolated blog preview, explicit article suffix alias; current merchant defaults untouched. | Article list, pagination, empty blog, actual articles, long titles, locale and SEO. |
| 404 | Existing primary section and feature collection preserved. | Verify localized recovery links and label/copy; source contains hard-coded English. |
| Fragrance | Default PDP is assigned to all active products; archived alternate remains. | Reconcile category rendering and draft fragrance contract with Bible 1.1.1; never change facts or return rules without review. |
| Other | All checked-in templates including gift card, legacy customer, metaobject, landing and editorial are enumerated by inventory script. | Every route assigned or explicit non-active disposition; preview current merchant settings. |

## Live vs repository

Shopify returned all 46 live template files plus the layout and settings file.
42 of 47 template/layout files match the checked-in bytes; five differ:
`templates/index.json`, `templates/index.melato-ovum-redesign.json`,
`templates/index.ovum-chapter-1.json`, `templates/product.jackets.json`, `templates/product.json`.
`config/settings_data.json` also differs; do not overwrite it. Reconciliation requires
comparison of normalized live export and a review of each delta, preserving current merchant settings.
M8 inventory includes only file checksums, not private settings or credentials.

The live and repo app embed identifiers and enabled flags match at observation:
Klaviyo and Judge.me enabled, Pumper Bundles and Essential Free Shipping disabled.
This is not a complete settings or execution comparison. Do not enable, disable, or remove an app.
The repository layout retains canonical and Open Graph tags, global JSON-LD and Shopify
`content_for_header`. Local source inspection is not proof of actual hreflang, schema,
event currency, event de-duplication, consent or live analytics behavior. Verify in isolated preview/debug stream.

## Acceptance and handoff

No product, collection, page, policy, app, inventory, checkout or live theme changes.
New client-service typography uses the locked Cormorant Garamond / Plus Jakarta Sans,
white/black token palette, wrapping links, 44px targets, native navigation, and focus/current-page states.
No motion, image, new dependency, or global stylesheet override.
Check contact and FAQ at `?view=client-services`; inspect journal with `/blogs/news?view=pimp-my-website`.
These paths require a candidate containing the branch files. Do not assume the live theme contains them.
