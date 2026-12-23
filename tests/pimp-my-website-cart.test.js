const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

test('cart preview retains native cart and checkout controls', () => {
  const original = JSON.parse(read('templates/cart.json'));
  const preview = JSON.parse(read('templates/cart.pimp-my-website.json'));
  assert.equal(preview.order.shift(), 'editorial_styles');
  assert.equal(preview.sections.editorial_styles.type, 'melato-cart-editorial-styles');
  delete preview.sections.editorial_styles;
  assert.deepEqual(preview, original);
  const cart = read('sections/main-cart.liquid');
  assert.ok(cart.includes("form 'cart', cart"));
  assert.ok(cart.includes('data-main-cart-checkout'));
  assert.ok(cart.includes('data-cart-error'));
});
