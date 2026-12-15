const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const repo = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(repo, file), 'utf8');

function parseJsonTemplate(file) {
  const source = read(file).replace(/^\s*\/\*[\s\S]*?\*\/\s*/, '');
  return JSON.parse(source);
}

test('Living Lookbook production template uses the 28-frame shoppable edition', () => {
  const template = parseJsonTemplate('templates/page.living-lookbook.json');
  const sectionIds = new Set(Object.keys(template.sections));
  for (const sectionId of template.order) assert.ok(sectionIds.has(sectionId), `Missing ordered section: ${sectionId}`);
  assert.equal(template.order.length, 1);
  assert.equal(template.sections.main?.type, 'melato-lookbook-shop');
  assert.equal(template.sections.main?.block_order.length, 28);
});

const REMOVED_FRAMES = [
  'divFront',
  'divCast',
  'divBack',
  'divExit',
  'sideTape',
  'detourStudio',
  'dressPack',
  'waqaa',
  'astroFront',
  'astroProfile',
  'suitBack',
  'sunday',
  'colourblock',
  'bonjour',
  'ciao',
  'casino',
  'enroute2',
  'riad',
  'redlight',
  'nightedit',
  'burgundy',
  'casting',
  'ojos',
  'goldFront',
  'goldBack',
  'blushStudio',
  'blushCollar',
  'rexWorn',
  'rexCollar',
  'frame0',
  'frame10',
  'colourblock2',
  'intent',
  'The argument, from behind',
  'Divididos, facing',
  'Same set, second body',
  'Leaving, still divided',
  'Side tape, walking',
  'Je devais voir Anne-So',
  'The violation, standing',
  'The other script',
  'Figure XII',
  'In profile, still orbiting',
  'The other uniform',
  'Sunday edition',
  'Colourblock as personality test',
  'Bonjour',
  'Ciao',
  'House always dressed',
  'Still en route',
  'Riad, with citrus',
  'Redlight',
  'The night edit',
  'Blush, under lights',
  'The plaque, close',
  'Rex X, worn',
  'The shawl, at the throat'
];

function assertLivingBookSection() {
  const section = read('sections/melato-living-book-vol01.liquid');
  assert.match(section, /melato-living-book-vol01\.css/);
  assert.match(section, /melato-living-book-vol01\.js/);
  assert.match(section, /data-lbv-root/);
  assert.match(section, /hide_store_chrome/);
  assert.doesNotMatch(section, /data-lbv-assets/);
  assert.doesNotMatch(section, /lbv-(?:goldset|sidetape|divididos|waqaa|astro|suit)-/);
}

function assertLivingBookCss() {
  const css = read('assets/melato-living-book-vol01.css');
  assert.match(css, /body\.template-page--living-lookbook/);
  assert.match(css, /\.lbv-book/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /100dvh/);
  assert.match(css, /\.lbv-spread\.is-current/);
  assert.match(css, /\.lbv-enter/);
  assert.match(css, /\.lbv-reader\[hidden\]/);
  assert.match(css, /\.lbv-toc:not\(\[hidden\]\)/);
  assert.doesNotMatch(css, /rotateY/);
  assert.doesNotMatch(css, /filter:\s*blur/);
  assert.doesNotMatch(css, /animation-fill-mode:\s*both/);
  assert.doesNotMatch(css, /\.lbv-spread\.enter[^{]*both/);
}

function assertLivingBookEngine() {
  const engine = read('assets/melato-living-book-vol01.js');
  const data = JSON.parse(engine.match(/const DATA = (\{[^\n]+\});/)[1]);
  assert.match(engine, /The Living Book/);
  assert.match(engine, /cdn\.shopify\.com\/s\/files\/1\/0809\/3358\/5151\/files/);
  assert.match(engine, /\/collections\/tracksuits/);
  assert.match(engine, /\/pages\/our-story/);
  assert.match(engine, /is-arming/);
  assert.match(engine, /Enter the book/);
  assert.match(engine, /mountSpread\(0, 'is-current'\)/);
  assert.match(engine, /MELATO_TAWAKAL26_TLB_OTTAWA_001/);
  assert.match(engine, /The_Living_Lookbook_Editorial_Shots_Vol2_15/);
  for (const removedFrame of REMOVED_FRAMES) {
    assert.equal(Object.hasOwn(data.FRAMES, removedFrame), false, 'rejected Living Lookbook frame ID leaked back in: ' + removedFrame);
    assert.ok(Object.values(data.FRAMES).every(frame => frame.title !== removedFrame && frame.caption !== removedFrame), 'rejected Living Lookbook caption leaked back in: ' + removedFrame);
  }
  assert.match(engine, /data-lbv-assets/);
  assert.doesNotMatch(engine, /The_Living_Lookbook-Frame-02_5/);
  assert.doesNotMatch(engine, /The_Living_Lookbook-Frame-0_10/);
  assert.doesNotThrow(() => new vm.Script(engine));
}

test('Living Book Vol. 01 section, assets and engine are present', () => {
  assertLivingBookSection();
  assertLivingBookCss();
  assertLivingBookEngine();
});

test('House living book route points at the editorial page', () => {
  const house = read('assets/melato-house.js');
  assert.match(house, /livingBook:\s*'\/pages\/living-lookbook'/);
  const rail = read('snippets/melato-world-rail.liquid');
  assert.match(rail, /href="\/pages\/living-lookbook"/);
});
