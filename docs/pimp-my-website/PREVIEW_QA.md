# Preview QA

## Automated checks

Run `npm test`, `node scripts/validate-melato-product-page-bible.mjs`, and the storefront integrity checks in the branch workflow. The preview tests parse new Liquid sections and schemas, validate template references, verify canonical product and cart configuration, and exercise campaign motion and language behavior.

## Shopify preview

Use an unpublished theme containing the branch files. These paths require the corresponding existing resources. Append the preview theme ID as required by Shopify.

| Surface | Preview path | Inspect |
| --- | --- | --- |
| Campaign | `/?view=pimp-my-website` | Image crop, heading, shopping links, optional film and reduced motion |
| Collection | `/collections/new-arrivals?view=pimp-my-website` | Filters, sort, pagination and product links |
| Product | Existing product URL with `?view=pimp-my-website` | Media, variants, price and add to cart |
| Lookbook | `/pages/living-lookbook?view=pimp-my-website` | Frame index, product dialog and return links |
| Rack | `/collections/rack?view=pimp-my-website-rack` | Touch, keyboard, rendering fallback and availability |
| Cart | `/cart?view=pimp-my-website` | Quantity, removal, errors and checkout handoff |

Check desktop and mobile widths in English and French. Test keyboard focus and reduced motion. Record the actual theme ID, screenshots and results before accepting M7. Checkout completion requires an authorized test environment.

## Release

Verify the published theme identity immediately before release. Record the rollback target and obtain owner approval. The branch has no automatic Shopify publication workflow.

## Shopify visual review, 2026-12-23

Theme ID `170386751743`, `MELATO OVUM - Release QA`. Preview-only edits were inspected with Shopify's screenshot tool. The live theme was not published or changed by a publish action. The tool did not return a shareable preview URL.

| Surface | Viewport | Result |
| --- | --- | --- |
| Campaign | 1440, 390 | Readable title, complete image and product selection visible |
| Collection | 1440 | Portrait crop corrected and rechecked, grid and controls visible |
| Product | 1440 | Gallery, price, variant and purchase controls visible |
| Lookbook | 1440, 390 | Editorial frames and shopping links visible |
| Rack | 1440 | Rack and navigation visible |
| Empty cart | 1440 | Removed unused third column and rechecked |

Screenshots are visual evidence only. Interactive variant changes, filters, rack controls, cart mutations, French storefront, keyboard navigation, reduced motion and checkout handoff remain unverified. M7 stays open until these checks pass. Checkout completion needs an authorized test environment.

## Preview navigation

Alternate sections load a shared navigation script that keeps the selected preview template on supported shopping links. Rack links select the rack template. Checkout, external URLs, other explicit template views and cart action endpoints remain unchanged. Dynamic links are handled on click. Native filter submissions and cart mutations still require a Shopify interaction check.
