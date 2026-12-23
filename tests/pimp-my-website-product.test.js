const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

test('product preview preserves the complete canonical section configuration and order', () => {
  const original = JSON.parse(read('templates/product.json').split('*/')[1]);
  const preview = JSON.parse(read('templates/product.pimp-my-website.json'));
  assert.equal(preview.sections.editorial_styles.type, 'melato-pdp-editorial-styles');
  delete preview.sections.editorial_styles;
  assert.equal(preview.order.shift(), 'editorial_styles');
  assert.deepEqual(preview, original);
  const css = read('assets/melato-pdp-editorial-styles.css');
  for (const selector of css.match(/^[^\n{}]+\s*\{/gm) || []) {
    if (!selector.startsWith('@')) assert.ok(selector.includes('template-product--pimp-my-website'), selector);
  }
});
