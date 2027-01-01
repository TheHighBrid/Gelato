const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const render = require('./helpers/render-rack.cjs');
const originals = require('./fixtures/rack-products.json');

const prepared = [
  'conquista-velour-track-jacket', 'ojos-velour-track-jacket',
  'crush-theory-velour-track-jacket', 'chu-velour-track-jacket',
  'divididos-velour-track-jacket', 'shell-company-technical-track-jacket',
  'offshore-account-panel-track-jacket', 'hot-pursuit-panel-track-jacket',
  'burden-of-plush-velour-track-jacket', 'ryu-velour-track-jacket',
  'reasonable-doubt-track-jacket', 'cho-velour-track-jacket'
];
const photoOnly = [
  'passion-fruit-velour-track-jacket', 'reliance-bamboo-track-jacket',
  'midas-runner-track-jacket', 'ovum-satin-track-jacket-pearl',
  'agape-velour-track-jacket', 'aurelia-velour-track-jacket',
  'clockout-velour-track-jacket', 'hargneux-velour-track-jacket',
  'rossoneiri-satin-track-jacket', 'bent-nass-silk-velvet-track-jacket',
  'nwar-velour-track-jacket', 'sho-velour-track-jackett',
  'black-cherry-velour-track-jacket', 'grand-prixve-track-jacket-1',
  'midknight-blue-velour-track-jacket'
];
const fixture = handle => ({
  handle,
  title: handle,
  type: handle === 'black-cherry-velour-track-jacket' ? 'Velour Track Jacket' : 'Track Jacket',
  price: 10000,
  url: '/products/' + handle,
  variants: [],

});
const allProducts = Object.fromEntries([...prepared,...photoOnly].map(handle=>[handle,fixture(handle)]));
const rackProducts = [
  ...originals.map(p=>({...p,type:prepared.includes(p.handle)?'Track Jacket':'Other',price:10000})),
  allProducts['passion-fruit-velour-track-jacket'],
  allProducts['conquista-velour-track-jacket'],
  allProducts['chu-velour-track-jacket']
];
const uniformProducts = [...prepared,...photoOnly.slice(0,-2)]
  .map(handle=>allProducts[handle]);

test('Rack renders every prepared jacket, including later collection products, once with sequential indices', async () => {
  const html=await render({rackProducts,uniformProducts,allProducts});
  const document=new JSDOM(html).window.document;
  const items=[...document.querySelectorAll('[data-rack-item]')];
  const handles=items.map(el=>el.dataset.handle);
  assert.equal(items.length,18);
  assert.equal(new Set(handles).size,items.length);
  assert.ok(prepared.every(handle=>handles.includes(handle)));
  assert.ok(originals.every(p=>handles.includes(p.handle)));
  assert.deepEqual(items.map(el=>Number(el.dataset.index)),Array.from({length:18},(_,i)=>i));
  assert.ok(photoOnly.every(handle=>!handles.includes(handle)), 'unprepared photos never masquerade as rail garments');
});
