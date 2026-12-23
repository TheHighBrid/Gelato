const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Liquid } = require('liquidjs');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const sections = [
  'melato-campaign-entrance', 'melato-campaign-selection', 'melato-collection-opening',
  'melato-pdp-editorial-styles', 'melato-lookbook-return',
  'melato-rack-editorial-styles', 'melato-cart-editorial-styles',
];
const templates = [
  'index.pimp-my-website', 'collection.pimp-my-website',
  'product.pimp-my-website', 'page.pimp-my-website',
  'collection.pimp-my-website-rack', 'cart.pimp-my-website',
];

test('preview templates resolve their sections and contain valid ordering', () => {
  for (const name of templates) {
    const template = JSON.parse(read('templates/' + name + '.json'));
    assert.equal(new Set(template.order).size, template.order.length, name);
    for (const id of template.order) {
      const section = template.sections[id];
      assert.ok(section, name + ': ' + id);
      assert.ok(fs.existsSync(path.join(root, 'sections', section.type + '.liquid')), section.type);
    }
  }
});

test('new section Liquid and schemas parse', () => {
  const liquid = new Liquid();
  for (const name of sections) {
    const source = read('sections/' + name + '.liquid');
    const schema = source.match(/{% schema %}([\s\S]*?){% endschema %}/);
    assert.ok(schema, name);
    assert.ok(JSON.parse(schema[1]).name, name);
    assert.doesNotThrow(() => liquid.parse(source.replace(schema[0], '')), name);
  }
});

test('campaign renders localized, escaped headings and working collection links', async () => {
  const liquid = new Liquid();
  liquid.registerFilter('asset_url', value => '/assets/' + value);
  liquid.registerFilter('stylesheet_tag', value => '<link href="' + value + '">');
  const source = read('sections/melato-campaign-entrance.liquid').replace(/{% schema %}[\s\S]*?{% endschema %}/, '');
  const context = {
    section: { id: 'campaign', settings: {
      heading: 'First <Skin>', heading_fr: 'Première peau', caption: 'Chapter 01',
      caption_fr: 'Chapitre 01', collection: { url: '/collections/new-arrivals' },
      lookbook_url: '/pages/living-lookbook', enable_video: false,
    } },
    request: { locale: { iso_code: 'en' } },
    routes: { all_products_collection_url: '/collections/all' },
  };
  const english = await liquid.parseAndRender(source, context);
  assert.ok(english.includes('First &lt;Skin&gt;'));
  assert.ok(english.includes('href="/collections/new-arrivals"'));
  assert.ok(!english.includes('data-mc-video'));
  context.request.locale.iso_code = 'fr';
  const french = await liquid.parseAndRender(source, context);
  assert.ok(french.includes('Première peau'));
  assert.ok(french.includes('Découvrir la collection'));
});

test('preview preserves collection portrait heads and uses both cart assurance columns', () => {
  const collection = read('assets/melato-collection-opening.css');
  const cart = read('assets/melato-cart-editorial-styles.css');
  assert.match(collection, /\.mc-collection-opening__image img\s*\{[^}]*object-position:\s*center top/);
  assert.match(cart, /\.melato-empty-cart__trust\s*\{\s*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
});
