const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

test('lookbook preview preserves all existing frames and product mappings', () => {
  const original = JSON.parse(read('templates/page.living-lookbook.json').split('*/')[1]);
  const preview = JSON.parse(read('templates/page.pimp-my-website.json'));
  assert.equal(preview.sections.return_links.type, 'melato-lookbook-return');
  assert.equal(preview.order.pop(), 'return_links');
  delete preview.sections.return_links;
  assert.deepEqual(preview, original);
  const links = read('sections/melato-lookbook-return.liquid');
  assert.ok(links.includes('routes.root_url'));
  assert.ok(links.includes('href="#main-content"'));
  assert.ok(links.includes("request.locale.iso_code == 'fr'"));
});
