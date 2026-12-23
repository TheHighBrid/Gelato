const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const previewUrl = require('../assets/melato-preview-navigation.js');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const home = 'https://melato.ca/?view=pimp-my-website';

test('preview navigation retains language, query parameters and the rack template', () => {
  assert.equal(previewUrl('/fr/products/jacket?variant=12#details', home),
    'https://melato.ca/fr/products/jacket?variant=12&view=pimp-my-website#details');
  assert.equal(previewUrl('/collections/rack', home), 'https://melato.ca/collections/rack?view=pimp-my-website-rack');
  assert.equal(previewUrl('/collections/new-arrivals/products/jacket', home),
    'https://melato.ca/collections/new-arrivals/products/jacket?view=pimp-my-website');
  assert.equal(previewUrl('/cart', home), 'https://melato.ca/cart?view=pimp-my-website');
  assert.equal(previewUrl('/pages/living-lookbook', home), 'https://melato.ca/pages/living-lookbook?view=pimp-my-website');
});

test('preview navigation leaves checkout, external links, anchors and other views alone', () => {
  for (const href of ['/checkout', '/cart/add', '#details', 'https://example.com/products/jacket', 'mailto:hello@melato.ca', '/products/jacket?view=other'])
    assert.equal(previewUrl(href, home), null, href);
  assert.equal(previewUrl('/cart', 'https://melato.ca/'), null);
});

test('only alternate sections load preview navigation', () => {
  for (const name of ['campaign-entrance', 'collection-opening', 'pdp-editorial-styles', 'lookbook-return', 'rack-editorial-styles', 'cart-editorial-styles'])
    assert.ok(read('sections/melato-' + name + '.liquid').includes('melato-preview-navigation.js'), name);
  assert.ok(!read('layout/theme.liquid').includes('melato-preview-navigation.js'));
});

test('preview links are updated on load and for dynamically inserted links', async () => {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM('<a href="/collections/new-arrivals">Collection</a><div id="dynamic"></div>', {
    url: home, runScripts: 'outside-only',
  });
  const { window } = dom;
  window.eval(read('assets/melato-preview-navigation.js'));
  await new Promise(resolve => window.document.addEventListener('DOMContentLoaded', resolve, { once: true }));
  assert.equal(window.document.querySelector('a').search, '?view=pimp-my-website');
  window.document.querySelector('#dynamic').innerHTML = '<a href="/products/jacket?variant=12">Product</a>';
  const link = window.document.querySelector('#dynamic a');
  window.document.addEventListener('click', event => event.preventDefault());
  link.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  assert.equal(link.search, '?variant=12&view=pimp-my-website');
  dom.window.close();
});
