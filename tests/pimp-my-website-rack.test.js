const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

test('rack preview keeps the original interactive rack configuration', () => {
  const original = JSON.parse(read('templates/collection.rack-atelier.json'));
  const preview = JSON.parse(read('templates/collection.pimp-my-website-rack.json'));
  assert.equal(preview.order.shift(), 'editorial_styles');
  assert.equal(preview.sections.editorial_styles.type, 'melato-rack-editorial-styles');
  delete preview.sections.editorial_styles;
  assert.deepEqual(preview, original);
  const css = read('assets/melato-rack-editorial-styles.css');
  assert.ok(!css.includes('mrack__viewport'));
  assert.ok(!css.includes('mrack__stage'));
});
