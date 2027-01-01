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
const supplied = [
  'passion-fruit-velour-track-jacket', 'reliance-bamboo-track-jacket',
  'agape-velour-track-jacket', 'aurelia-velour-track-jacket',
  'clockout-velour-track-jacket', 'hargneux-velour-track-jacket',
  'rossoneiri-satin-track-jacket', 'bent-nass-silk-velvet-track-jacket',
  'nwar-velour-track-jacket', 'black-cherry-velour-track-jacket',
  'grand-prixve-track-jacket-1', 'midknight-blue-velour-track-jacket'
];
const photoOnly = [
  'midas-runner-track-jacket', 'ovum-satin-track-jacket-pearl', 'sho-velour-track-jackett'
];
const overflow = ['nwar-velour-track-jacket','grand-prixve-track-jacket-1','midknight-blue-velour-track-jacket'];
const fixture = handle => ({
  handle,
  title: handle,
  type: handle === 'black-cherry-velour-track-jacket' ? 'Velour Track Jacket' : 'Track Jacket',
  price: 10000,
  url: '/products/' + handle,
  variants: [],

});
const allProducts = Object.fromEntries([...prepared,...supplied,...photoOnly].map(handle=>[handle,fixture(handle)]));
const rackProducts = [
  ...originals.map(p=>({...p,type:prepared.includes(p.handle)?'Track Jacket':'Other',price:10000})),
  allProducts['passion-fruit-velour-track-jacket'],
  allProducts['conquista-velour-track-jacket'],
  allProducts['chu-velour-track-jacket']
];
const uniformProducts = [...prepared,...supplied.filter(handle=>!overflow.includes(handle)),...photoOnly]
  .map(handle=>allProducts[handle]);

test('Rack renders every prepared jacket, including later collection products, once with sequential indices', async () => {
  const html=await render({rackProducts,uniformProducts,allProducts});
  const document=new JSDOM(html).window.document;
  const items=[...document.querySelectorAll('[data-rack-item]')];
  const handles=items.map(el=>el.dataset.handle);
  assert.equal(items.length,30);
  assert.equal(new Set(handles).size,items.length);
  assert.ok([...prepared,...supplied].every(handle=>handles.includes(handle)));
  assert.ok(originals.every(p=>handles.includes(p.handle)));
  assert.deepEqual(items.map(el=>Number(el.dataset.index)),Array.from({length:30},(_,i)=>i));
  for (const item of items.filter(el=>supplied.includes(el.dataset.handle))) {
    const data=JSON.parse(item.querySelector('[data-rack-data]').textContent);
    assert.equal(data.front, '/files/rack-'+data.handle+'-front.webp');
    assert.equal(data.back, data.handle==='nwar-velour-track-jacket'?null:'/files/rack-'+data.handle+'-back.webp');
    assert.equal(data.bakedHanger,false);
    assert.deepEqual(data.angles,[]);
    for (const url of [data.front,data.back].filter(Boolean)) {
      const file=require('node:fs').readFileSync(require('node:path').join(__dirname,'..',url.replace('/files/','/assets/')));
      assert.equal(file.toString('ascii',0,4),'RIFF');
      assert.equal(file.toString('ascii',8,12),'WEBP');
      assert.equal(file.toString('ascii',12,16),'VP8X');
      assert.ok(file[20]&0x10,'image declares an alpha channel');
    }
  }
  assert.ok(photoOnly.every(handle=>!handles.includes(handle)), 'unprepared photos never masquerade as rail garments');
});
