'use strict';

/**
 * Milestone 5 — storefront QA and release candidate.
 *
 * These assertions pin the two defects found during the end-to-end verification
 * pass and the journey contracts the pass exercised. They are static on purpose:
 * the QA evidence itself is produced by a real-browser CDP harness that is not
 * part of the repository, so the tests guard the fixes and the contract strings
 * the harness observed rather than re-running Chrome.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('M5 mobile header bag cannot spill outside its pill or the viewport', () => {
  const header = read('sections/melato-header.liquid');

  // The mobile pill is a fixed 42px circle: the localised label ("Bag"/"Panier")
  // plus the count cannot fit inside the mobile grid column.
  assert.match(header, /#mxh-\{\{ section\.id \}\} \.mxh__bag \{ min-height: 42px; min-width: 42px; width: 42px; flex: 0 0 auto; padding: 0; gap: 0; font-size: 10px; \}/);
  assert.match(header, /#mxh-\{\{ section\.id \}\} \.mxh__bag > span:first-child \{ display: none; \}/);

  // The rule lives in the mobile media query, not globally.
  const mobileStart = header.indexOf('@media (max-width: 749px) {');
  assert.ok(mobileStart > -1, 'expected a mobile media query in the header section');
  const mobileBlock = header.slice(mobileStart, header.indexOf('\n  }', mobileStart));
  assert.match(mobileBlock, /\.mxh__bag \{ min-height: 42px; min-width: 42px; width: 42px;/);
  assert.match(mobileBlock, /\.mxh__bag > span:first-child \{ display: none; \}/);

  // The accessible name survives the visually hidden label, in both locales.
  assert.match(header, /class="mxh__bag" href="\{\{ routes\.cart_url \}\}" aria-label="\{% if is_fr %\}Panier avec \{\{ cart\.item_count \}\} \{% if cart\.item_count == 1 %\}article\{% else %\}articles\{% endif %\}\{% else %\}Cart with \{\{ cart\.item_count \}\} \{% if cart\.item_count == 1 %\}item\{% else %\}items\{% endif %\}\{% endif %\}"/);
});

test('M5 legacy cart-link sizing no longer collapses Melato cart surfaces', () => {
  const core = read('assets/melato-core.css');

  // The visibility fix pinned every `a[href*="/cart"]` to a 42x42 icon box, which
  // squeezed the header pill, the drawer "View cart" CTA and the lookbook links.
  assert.doesNotMatch(core, /,a\[href="\/cart"\],a\[href\*="\/cart"\]/);
  assert.doesNotMatch(core, /a\[href="\/cart"\] svg,a\[href\*="\/cart"\] svg/);
  assert.match(core, /\.header a\[href="\/cart"\],\.header a\[href\*="\/cart"\],\.header a\[href="\/search"\],\.header a\[href\*="\/search"\]\{display:inline-flex!important;/);
  assert.match(core, /\.header a\[href="\/cart"\] svg,\.header a\[href\*="\/cart"\] svg,\.header a\[href="\/search"\] svg,\.header a\[href\*="\/search"\] svg\{/);
});

test('M5 drawer quantity field and secondary CTA keep usable hit areas', () => {
  const drawer = read('snippets/cart-drawer.liquid');

  // 38x14 inputs inside a 44px stepper are under the 24px minimum tap target.
  assert.match(drawer, /\.qty-stepper__value\{width:38px;height:44px;background:transparent;border:0;/);
  assert.match(drawer, /\.qty-stepper__btn\{width:44px;height:44px;/);

  // "View cart" must stay a full-width secondary action, not a 42px icon box.
  assert.match(drawer, /\.cart-drawer__view-cart\{min-height:42px;display:flex;align-items:center;justify-content:center;/);
  assert.doesNotMatch(drawer, /\.cart-drawer__view-cart\{[^}]*width:\s*42px/);
});

test('M5 journey contracts survive the QA pass in English and French', () => {
  const pdp = read('sections/melato-product-page-rebuild.liquid');
  const collection = read('sections/main-collection.liquid');
  const drawer = read('snippets/cart-drawer.liquid');

  // Product page: variant + bag controls, gallery thumbs, back to the collection.
  assert.match(pdp, /data-pdp-atc/);
  assert.match(pdp, /data-pdp-thumb/);
  assert.match(pdp, /data-pdp-back-to-results/);
  assert.match(pdp, /Retour aux résultats/);
  assert.match(pdp, /Back to results/);
  assert.match(pdp, /assign crumb_back_url = crumb_collection\.url \| default: routes\.all_products_collection_url/);

  // Collection: filters, sort and the session persistence that restores them.
  assert.match(collection, /data-filter-open/);
  assert.match(collection, /data-filter-apply/);
  assert.match(collection, /data-sort-select/);
  const filters = read('assets/melato-collection-filters.js');
  assert.match(filters, /sessionStorage\.setItem\(SESSION_KEY, url\)/);
  assert.match(filters, /sessionStorage\.getItem\(SESSION_KEY\)/);

  // Bag: the checkout entry is a real Shopify form post, never a JS fake.
  assert.match(drawer, /name="checkout"/);
  assert.match(drawer, /action="\{\{ routes\.cart_url \}\}"/);
  assert.match(drawer, /method="post"/);
});

test('M5 QA evidence is recorded with local results and pending Shopify checks', () => {
  const doc = read('docs/MILESTONE_5_STOREFRONT_QA.md');

  assert.match(doc, /390/);
  assert.match(doc, /1440/);
  assert.match(doc, /French/);
  assert.match(doc, /Shopify/);
  assert.match(doc, /npm test/);
  assert.match(doc, /validate-melato-product-page-bible\.mjs/);
  assert.match(doc, /melato-storefront-integrity-guard/);
  // The two confirmed defects and their fixes.
  assert.match(doc, /mxh__bag/);
  assert.match(doc, /cart-drawer__view-cart/);
  // The release blockers that only an authenticated preview can clear.
  assert.match(doc, /Pending|pending/);
  assert.match(doc, /checkout/i);
});
