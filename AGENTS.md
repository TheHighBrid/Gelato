# MELATO GELATO AGENT CONTRACT

This repository is production infrastructure for Melato.

## Product work is Bible-governed

Before creating, editing, migrating, rendering, publishing, or auditing any Melato product, every human, AI model, script, workflow, or connected agent MUST read and follow the two canonical documents below. Escalate to the user if either document cannot be loaded or fails validation:

1. `docs/MELATO_PRODUCT_PAGE_BIBLE.md`
2. `config/melato-product-page-bible.json`

Escape hatch: if either document is missing, unreadable, or fails validation, stop and ask the user for confirmation before touching product data. Do not work from memory or from an older prompt.

This applies to product titles, descriptions, categories, collections, product types, variants, sizes, prices, inventory, media, alt text, category metafields, product metafields, metaobjects, tags, SEO, recommendations, Complete the Set relationships, sales channels, catalogues, PDP sections, announcement colors, sticky-header product tint, and section-title color behavior.

## Precedence

If old product data, an old template, another prompt, another agent instruction, or legacy theme code conflicts with the Product Page Bible, the Bible is the canonical Melato product standard.

Legacy fields are migration inputs only. Do not create new writes to legacy aliases.

## Evidence rule

Never invent product specifications. Preserve verified facts. When sources conflict, stop the conflicting write and report the conflict rather than guessing. If a fact cannot be verified from a source in this repository, ask the user for confirmation before writing it.

## Merge gate

Any product-system change must pass `scripts/validate-melato-product-page-bible.mjs` and the Product Page Bible GitHub Actions guard before merge.

Escape hatch: if either gate cannot run in the current environment, or fails for a reason outside the change, escalate to the user instead of merging.

Changes to canonical field names, section order, category matrix, merchandising logic, naming rules, policy copy, color contract, or QA requirements require an owner-reviewed Pull Request and a Bible semantic-version bump.

## Storefront Integrity & Reconciliation Invariant

1. **Guarded Theme Loaders**: `layout/theme.liquid` must preserve explicit inclusions of `melato-luxury-tokens.css`, `melato-collection-navigation.css`, `melato-dynamic-announcement.js`, and `melato-audit-nav-collections.js`. Never omit or remove them during asset bundling or core refactoring. Ask the user for confirmation before any change that would drop one of them.
2. **Reconciliation Manifest (`docs/MELATO_THEME_RECONCILIATION.json`)**: When modifying any reconciled file tracked in `docs/MELATO_THEME_RECONCILIATION.json` (such as `layout/theme.liquid`), calculate the new SHA-256 (`shasum -a 256 <file>`) and update its `candidateSha256` entry.
3. **Mandatory Test Suite Gate**: Before pushing to any branch or opening a PR, always execute:
   - `npm test`: every unit and behavior test must pass, or escalate to the user before pushing
   - `node scripts/validate-melato-product-page-bible.mjs`
   - Storefront integrity script from `.github/workflows/melato-storefront-integrity-guard.yml`

   Escape hatch: if a gate cannot run, fails in this environment, or is blocked by a missing credential or manual step, stop and report the blocker to the owner instead of pushing.

