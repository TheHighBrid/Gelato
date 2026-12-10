# Milestone 4 — Bag Review and Checkout Handoff

Branch: `melato-storefront-v2`
Base: `5683fea` (Milestones 1–3 committed)
Scope: make the bag honest at every step — the right piece, the right size and colour, the quantity
Shopify actually accepted, and a checkout entry that hands the same cart to Shopify's checkout. The
theme stays unpublished.

---

## 1. Reference study — Casablanca Paris

Casablanca's public bag was read on desktop and mobile and the flow stopped before any payment step.
Only public, unauthenticated pages were used.

| Observation | Casablanca | Melato decision |
| --- | --- | --- |
| Add confirmation | Toast: `Added N item(s) to your cart` with a `Go to cart` action | Keep the existing toast, but open the bag so the shopper sees the line, options and subtotal |
| Bag heading | `Your Cart`; empty state `Your cart is currently empty.` + `Continue shopping` | Keep Melato's `Your Cart` heading and its existing recovery empty state |
| Line identity | Product name, then `Colour: <name>`, size, quantity, line price, `Remove` | Keep; Melato now names **both** option values on every line instead of printing the raw variant string |
| One-size lines | A single option value, no empty size label | Same rule; `One Size` reads as `One size` / `Taille unique` with no `Size` prefix |
| Quantity control | Stepper with immediate recalculation | Keep the existing stepper; rejected quantities now show the server message and re-read Shopify |
| Totals | `Subtotal` in the minicart, full totals on the cart page | Keep; subtotal is live in both surfaces and always re-read from Shopify |
| Checkout entry | `Securely checkout` / `View Full bag`; market-prefixed localized URLs | Keep Melato's `Checkout` and `View cart`, localized through `routes.cart_url`; **no** "Secure checkout" copy (banned by `tests/conversion-seo-fixes-20260827.test.js`) |
| Shipping/taxes | Free-shipping threshold messaging; taxes shown at checkout | Keep the existing complimentary-standard-delivery claim and state that taxes are calculated at checkout |
| Upsell | "You may also like" inside the bag | Rejected here; the bag keeps its single job and the recovery grid stays on the empty/main cart only |

Casablanca's minicart is client-rendered; Melato keeps server-rendered cart markup and layered the
AJAX runtime over it, so the bag still renders and checks out with JavaScript disabled.

---

## 2. What the bag now shows

`snippets/melato-cart-line-options.liquid` (new), `snippets/melato-cart-option.liquid` (new),
`snippets/cart-drawer.liquid`, `sections/main-cart.liquid`

Every line is built from the line item's own `options_with_values`, so a product bought in two sizes
is two lines with two named sizes:

```text
Size M · Color Blackmail          $890.00 CAD
Size L · Color Blackmail          $890.00 CAD
```

Rules, shared by the drawer and the full cart:

- Option name and value are separate elements, so `Size` and `M` can style and translate
  independently.
- `One Size` collapses to a single value with no name: `One size` (EN) / `Taille unique` (FR).
  An accessory never shows `Size One Size` or an empty size label.
- `Default Title` is suppressed everywhere, so a default-variant product prints no option row at all.
- French replaces `Size` → `Taille` and `Color`/`Colour` → `Couleur`; vendor option names such as
  `Blackmail` stay as product data, matching the PDP.
- If a line has no option pairs, the snippet falls back to `variant.title` split on Shopify's ` / `,
  labelled with the product's own option names. That keeps the audit fixture
  (`variant: { title: 'S' }`) and any legacy line readable.
- Line image falls back to `item.product.featured_image` when the line image is blank, and the alt
  text falls back to the product title. Image height is derived from the aspect ratio with a `0.8`
  fallback instead of producing an invalid `Infinity` height.
- Quantity inputs carry `min="0"`, `step="1"`, `inputmode="numeric"`, and `max` when the variant is
  Shopify-tracked, deny-oversell and has positive stock — so the browser's own stepper cannot ask for
  a quantity Shopify will refuse.
- Both surfaces keep their server-rendered money through `melato-money-with-currency`, and each line
  price is tied to `data-line-key` for the runtime.

---

## 3. Sync, errors and empty state

`assets/melato-cart-drawer.js` (mirrored into the `melato-cart-drawer.js` block of
`assets/melato-core.js`)

- **One writer per surface.** `assets/theme.js` used to handle `[data-qty-change]` and
  `.qty-stepper__value` document-wide, so a click in the drawer or on the cart page fired two
  `/cart/change.js` requests. Both legacy handlers now return early when the event originates inside
  `.cart-drawer` or `[data-main-cart-section]`; the Melato runtime owns those surfaces.
- **Quantity changes** are optimistic-free: the runtime posts `{ id: lineKey, quantity }`, re-renders
  the drawer from the response, then re-fetches the cart page HTML (cache-busted) and swaps
  `[data-main-cart-section]`. A monotonic sequence guard drops stale responses, and a re-render
  restores the inputs to Shopify's quantities.
- **Rejections stay visible.** On a non-2xx response the server's own message is printed in a
  persistent `role="alert"` slot on both surfaces (`[data-cart-error]`), the drawer is re-read from
  `cart.js`, and the cart page is re-synced. A toast alone was not enough: the message disappeared
  before a shopper could read it, and the input kept the rejected number.
- **Additions** open the bag, toast, and sync the cart page when one is present. A rejected add opens
  the bag with the server message in the error slot instead of silently doing nothing.
- **Unavailable variants** therefore surface as the Shopify error inside the open bag, with the
  controls restored.
- **Removal** posts quantity `0` through the same path; removing the last line renders the existing
  recovery empty state and hides the footer (`data-cart-footer[hidden]`) and the order-note block
  (`data-cart-extras[hidden]`), and disables checkout.
- Direct edits and Enter in a quantity field are handled at the document level for both surfaces, so
  the full cart no longer depends on the legacy `theme.js` path.
- `aria-busy` is set on both item containers while a request is in flight, and the drawer dims its
  items slightly, so an in-flight change is visible rather than feeling ignored.

---

## 4. Checkout handoff

`snippets/cart-drawer.liquid`, `sections/main-cart.liquid`

- The drawer keeps a real Shopify form: `action="{{ routes.cart_url }}"`, `method="post"`, a submit
  button named `checkout`, and a hidden `note`. On `/fr` `routes.cart_url` is `/fr/cart`, so the
  handoff keeps the market locale; there is no hard-coded `/checkout` link.
- The full cart keeps `{% form 'cart', cart %}`, `name="updates[]"` inputs and `name="checkout"`, so
  the no-JS path still posts the same cart to Shopify.
- Copy is explicit about what the theme knows and what Shopify decides:
  `Complimentary standard delivery. Taxes calculated at checkout.` /
  `Livraison standard offerte. Taxes calculées à la caisse.` The previous drawer note claimed free
  delivery only and said nothing about taxes.
- No accelerated or express checkout surface was added to the bag. The Bible guard's
  `payment_button` / `content_for_additional_checkout_buttons` ban remains scoped to the PDP, and the
  existing additional-buttons block on the main cart is untouched.
- Checkout is disabled server-side and at runtime when the cart is empty, so an empty form cannot be
  submitted.

---

## 5. Files changed

```text
assets/melato-cart-drawer.js                     option labels, errors, sync, empty footer, note
assets/melato-core.js                            same runtime inside the shipped bundle
assets/theme.js                                  legacy cart handlers yield to the Melato surfaces
sections/main-cart.liquid                        option labels, image fallback, error slot, subtotal hook, tax note
snippets/cart-drawer.liquid                      option labels, image fallback, error slot, footer/extras, tax note
snippets/melato-cart-line-options.liquid         new line-identity renderer
snippets/melato-cart-option.liquid               new single option renderer
tests/melato-milestone-4-cart-checkout.test.js   new
docs/MILESTONE_4_CART_CHECKOUT.md                this document
```

`layout/theme.liquid` and `docs/MELATO_THEME_RECONCILIATION.json` are deliberately untouched, as in
Milestone 2 and 3. The manifest records 2026-10-23 evidence and its Git blob is pinned by
`tests/theme-reconciliation.test.js`.

The OVUM campaign quick-add, collection filters, Back to results, Milestone 3 gallery and variant
behaviour, and the EN/FR routes are unchanged; the campaign and PDP still submit into the same
drawer.

---

## 6. Verification

### Ran locally (all passing)

```text
npm test                                        172 / 172
node scripts/validate-melato-product-page-bible.mjs
find assets -maxdepth 1 -name '*.js' | xargs node --check
python3 <integrity guard contract block>        Melato storefront integrity guard passed.
```

The new tests render the real snippets through LiquidJS and exercise the runtime in JSDOM:

- two sizes of `Public F1 Leather Jacket` render as two named lines (`Size M`, `Size L`);
  colour appears as `Color Blackmail`;
- one-size accessory renders `One size` (EN) and `Taille unique` (FR) with no name label;
- a `Default Title` line renders no option row and no empty variant span;
- the `variant.title` / product-option fallback still labels `32` and `Ivory`;
- blank line image falls back to `product.featured_image`; line prices stay `$890.00` / `$1,780.00`;
- drawer keeps `routes.cart_url`, `name="checkout"`, `[data-cart-error][role=alert]`, the tax note,
  and hides the footer / disables checkout when empty;
- full cart keeps `{% form 'cart', cart %}`, `name="updates[]"`, `name="checkout"`, option labels,
  the subtotal hook and the tax note;
- French drawer and cart share the same option labels and the translated tax note;
- `theme.js` guards the Melato-owned surfaces exactly twice (click + change);
- the standalone runtime is byte-identical inside `melato-core.js`;
- runtime: a size line increments, the other line is untouched, subtotal updates, `/cart` page HTML
  is re-fetched and swapped;
- runtime: a rejected quantity (`Only 1 available`) leaves the error visible, re-reads `cart.js`,
  restores `1`, and re-syncs the cart page;
- runtime: removing the last line renders the recovery empty state, hides the footer and disables
  checkout;
- runtime: a rejected add opens the bag with `Cannot find variant` visible and restores the button;
- runtime: a direct quantity edit on the full cart page posts `{ id, quantity }` and swaps the page;
- runtime: a French re-render keeps `Taille unique` and `Couleur` with no raw `One Size`.

### Not verified — requires a Shopify preview

No authenticated Shopify preview or theme ID was available in this environment, so none of the
following was checked against Shopify and must be run first when a preview is connected:

1. Add `public-f1-leather-jacket` in two different sizes (e.g. M and L, Blackmail) from the PDP on
   desktop 1440px and mobile 390px; confirm two separate bag lines with the correct image, title,
   `Size`/`Color` values and line prices.
2. Add a one-size accessory; confirm `One size` / `Taille unique` with no empty size label and no
   stray separator.
3. Change quantity with the stepper, the keyboard and a direct typed value in the drawer; confirm the
   drawer, the `/cart` page and the header count all match, and that only one `/cart/change.js` call
   fires per change.
4. Request a quantity above Shopify's stock; confirm Shopify's message appears in the bag error slot,
   the input returns to the accepted quantity, and the totals match Shopify.
5. Remove one line and then the last line; confirm the recovery empty state, hidden footer and a
   disabled checkout.
6. Submit `Checkout` from the drawer and from `/cart`; confirm Shopify's checkout opens with the
   exact items and quantities, the shipping and tax lines Shopify computes, and stop before payment.
7. Repeat 1–6 on `/fr` (`routes.cart_url` → `/fr/cart`), confirming French option names, the
   `Taille unique` label, the French tax note and the localized checkout.
8. Confirm the OVUM campaign quick-add, collection filters, Back to results and the Milestone 3
   gallery/variant behaviour still work with the new bag runtime loaded.
