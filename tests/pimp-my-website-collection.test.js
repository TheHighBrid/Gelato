const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

test('collection preview preserves native browsing and uses a single heading', () => {
  const preview = JSON.parse(read('templates/collection.pimp-my-website.json'));
  assert.deepEqual(preview.order, ['opening', 'main']);
  assert.equal(preview.sections.main.type, 'main-collection');
  assert.equal(preview.sections.main.settings.show_header, false);
  assert.equal(preview.sections.main.settings.campaign_mode, false);
  assert.equal(preview.sections.main.settings.enable_filtering, true);
  assert.equal(preview.sections.main.settings.enable_sorting, true);
  const opening = read('sections/melato-collection-opening.liquid');
  assert.match(opening, /<h1>{{ collection.title \| escape }}<\/h1>/);
  assert.ok(opening.includes('if collection.image != blank'));
  assert.ok(read('sections/main-collection.liquid').includes('show_header != false'));
  assert.ok(!read('templates/collection.json').includes('melato-collection-opening'));
});
