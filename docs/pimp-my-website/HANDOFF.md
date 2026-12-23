# Redesign handoff

Branch `pimp-my-website` in TheHighBrid/Gelato.

Read BLUEPRINT.md, ROADMAP.md and ACHIEVEMENTS.md first. The earlier docs/rea material describes historical investigation and older work packages.

## M1

Work in the isolated campaign section, its assets, alternate template and tests. Keep the default homepage and global layout unchanged. The alternate template is a preview candidate. Verify it in an unpublished Shopify theme before accepting M1.

## Gates

Run `npm test`, `node scripts/validate-melato-product-page-bible.mjs`, and the JavaScript syntax and Python checks in `.github/workflows/melato-storefront-integrity-guard.yml`. Record results and exact commit in the next handoff. Do not publish to Shopify as part of this branch work.

## Next

Review M1 in Shopify at mobile and desktop widths with actual campaign media, keyboard navigation and reduced motion. Then proceed to M2 collection browsing.
