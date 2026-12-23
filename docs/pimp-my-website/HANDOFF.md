# Redesign handoff

Branch `pimp-my-website` in TheHighBrid/Gelato.

Read BLUEPRINT.md, ROADMAP.md and ACHIEVEMENTS.md first. The earlier docs/rea material describes historical investigation and older work packages.

## M1

Work in the isolated campaign section, its assets, alternate template and tests. Keep the default homepage and global layout unchanged. The alternate template is a preview candidate. Verify it in an unpublished Shopify theme before accepting M1.

## Gates

Run `npm test`, `node scripts/validate-melato-product-page-bible.mjs`, and the JavaScript syntax and Python checks in `.github/workflows/melato-storefront-integrity-guard.yml`. Record results and exact commit in the next handoff. Do not publish to Shopify as part of this branch work.

## Next

Review M1 in Shopify at mobile and desktop widths with actual campaign media, keyboard navigation and reduced motion. Then proceed to M2 collection browsing.

## M1 implementation

The alternate homepage template is `templates/index.pimp-my-website.json`. In a Shopify preview theme containing these files, use `/?view=pimp-my-website` to inspect it. The default homepage is unchanged. The initial poster is inherited from the checked-in homepage and needs visual review at real viewport sizes.

M0 commit `96ab3d09b0f1bb5ed68a4cb014b27af961bddf20` established the branch. M1 automated verification passed 181 tests and both repository guards. Next work is M2 collection browsing in an isolated component. Preview acceptance remains open.

## M2 implementation

Preview a collection with `/collections/new-arrivals?view=pimp-my-website` on a Shopify preview theme containing the branch files. The default collection template is unchanged. The native collection renderer owns the shopping controls. Automated checks passed with 182 tests. M3 must preserve the Product Page Bible and existing product renderer.

## M3 implementation

Preview an existing product with `?view=pimp-my-website` on the Shopify preview theme. The alternate template retains the canonical renderer and loads scoped presentation styles. Verify variant selection, gallery switching, mobile layout and cart before acceptance. All 183 tests and both repository guards passed locally.

## M4 implementation

Open the existing Living Lookbook page with `?view=pimp-my-website` on the preview theme. The alternate template copies the current frame configuration. Keep it synchronized with `page.living-lookbook.json` when frames change. Verify index, product dialog, return links and mobile layout. All 184 tests and both guards passed locally.

## M5 implementation

Preview `/collections/rack?view=pimp-my-website-rack` on the preview theme. The rack retains its existing collection setting and interaction code. Verify WebGL and fallback behavior, touch, keyboard, availability and reduced motion. All 185 tests and both guards passed locally.

## Next gate

M6 covers cart and checkout. Inspect the current cart PRs and their heads before changing shared cart files. M7 requires a real Shopify preview and M8 requires explicit production approval.

## M6 implementation

Use `/cart?view=pimp-my-website` on the preview theme. The cart template retains the native form and checkout controls. PRs #136 and #137 remain open. Review their latest heads before changing shared cart files.

## M7 and M8

M7 requires a real preview of the campaign, collection, product, lookbook, rack and cart at desktop and mobile sizes in English and French. Test keyboard access, reduced motion, variant changes, cart errors and checkout handoff. M8 remains gated on verified theme identity, owner approval and a rollback record. No Shopify publication has occurred.

Branch CI is defined in `.github/workflows/pimp-my-website.yml`. It runs the same local checks on branch pushes and pull requests targeting the branch.

## M7 in progress

See PREVIEW_QA.md for preview paths and acceptance checks. The automated preview contract tests pass locally. Shopify preview, visual approval, live checkout handoff and production identity remain unverified. Branch CI was added at M6, but no GitHub Actions run was returned for that push when checked.

## CI recovery

The first branch run failed before tests because setup-node could not find package-lock.json. The lockfile is now included. Check the latest branch run for the full result.

The second CI run exposed stale OVUM test fixtures. The active Shopify product handle was verified and fixtures now match the existing branch template. No product data was changed.

## CI verified

GitHub Actions run [51451580571](https://github.com/TheHighBrid/Gelato/actions/runs/51451580571) passed for commit `3e443d9e1862c09d8e37fea2a6001c7a3a133eb0`. Installation, all 189 tests, Bible validation and storefront integrity checks succeeded. Shopify visual and checkout preview acceptance remains pending.

## Current M7 handoff

Visual review is recorded in PREVIEW_QA.md. The preview tool returned no shareable URL. Shopify theme changes are pending in the tool and have not been published. The GitHub branch is the source of the redesign.

Complete interactive EN and FR checks, keyboard and reduced-motion checks, cart mutations and checkout handoff in a suitable preview environment. Then record M7 evidence. M8 remains subject to owner approval and a verified rollback target.

## Preview navigation

The alternate sections load `assets/melato-preview-navigation.js` to preserve preview views across shopping links. Verify the campaign to collection to product to cart path in Shopify, including native filters and language switching. The script is absent from the default layout. All 194 local tests and both repository guards passed after the change.

## M8/M9 current handoff — 2026-12-23

Owner's latest milestone definition supersedes the older M8 release label. M8 is remaining surfaces
and migration; M9 is the gated release candidate. See M8_MIGRATION.md, M8_LIVE_INVENTORY.json and
M9_RELEASE_MATRIX.md for verified assignment counts, explicit remaining work, current MAIN identity,
the ambiguous Shopify duplicate request, and the release/rollback runbook.
M8 adds exact compatibility aliases and isolated client-services and journal previews. Do not use
the former Release QA theme as a candidate: Shopify now reports it MAIN. No production publication
or checkout purchase authorized. Next step is fresh unpublished candidate verification and reconciliation.
