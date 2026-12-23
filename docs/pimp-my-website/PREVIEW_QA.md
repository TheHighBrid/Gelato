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
