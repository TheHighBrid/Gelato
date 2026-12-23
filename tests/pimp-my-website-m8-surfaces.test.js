const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const parse = p => JSON.parse(read(p).replace(/^\s*\/\*[\s\S]*?\*\/\s*/, ''));

test('published page and article suffixes retain the native default renderers', () => {
  for (const name of ['page', 'article']) {
    assert.deepEqual(parse('templates/' + name + '.' + name + '.json'), parse('templates/' + name + '.json'));
  }
});

test('journal preview restores native article pagination without changing the merchant default', () => {
  const current = parse('templates/blog.json');
  const preview = parse('templates/blog.pimp-my-website.json');
  assert.equal(current.sections.main.disabled, true);
  assert.equal(preview.sections.main.disabled, undefined);
  delete current.sections.main.disabled;
  assert.deepEqual(preview, current);
});

test('every checked-in template resolves its local sections and assignment suffixes', async () => {
  const { auditSurfaces } = await import('../scripts/audit-pimp-my-website-surfaces.mjs');
  const result = auditSurfaces({ assignments: [
    { type: 'page', suffix: 'page' }, { type: 'page', suffix: 'size-guide' },
    { type: 'page', suffix: 'shipping-returns' }, { type: 'page', suffix: 'saved-products' },
    { type: 'page', suffix: 'living-lookbook' }, { type: 'page', suffix: 'popup-calendar' },
    { type: 'page', suffix: 'editorial' }, { type: 'article', suffix: 'article' },
    { type: 'product', suffix: '' }, { type: 'collection', suffix: 'rack' },
  ] });
  assert.deepEqual(result.failures, []);
  assert.ok(result.inventory.some(row => row.filename === 'templates/customers/login.json'));
  assert.ok(result.inventory.some(row => row.filename === 'templates/product.fragrance.json'));
  assert.ok(result.review.every(message => message.includes('requires Shopify preview')));
});

test('audit detects a missing assigned suffix rather than treating fallback as acceptance', async () => {
  const { auditSurfaces } = await import('../scripts/audit-pimp-my-website-surfaces.mjs');
  assert.deepEqual(auditSurfaces({ assignments: [{ type: 'page', suffix: 'nonexistent' }] }).failures,
    ['Missing assigned template: page.nonexistent']);
});

test('services preview retains the merchant page body and renders native locale-aware links', async () => {
  const { Liquid } = require('liquidjs');
  const { JSDOM } = require('jsdom');
  const liquid = new Liquid();
  liquid.registerFilter('asset_url', value => '/assets/' + value);
  liquid.registerFilter('stylesheet_tag', value => '<link rel="stylesheet" href="' + value + '">');
  const source = read('sections/melato-client-services-nav.liquid');
  const schema = source.match(/{% schema %}([\s\S]*?){% endschema %}/);
  assert.equal(JSON.parse(schema[1]).enabled_on.templates[0], 'page');
  const template = parse('templates/page.client-services.json');
  assert.deepEqual(template.sections.main, parse('templates/page.json').sections.main);
  const body = source.replace(schema[0], '');
  const pages = Object.fromEntries(['contact','faq','shipping-returns','size-guide'].map(handle => [handle, { handle }]));
  for (const [locale, prefix, label] of [['en','/','FAQ'],['fr','/fr','Questions fréquentes'],['ar','/ar','الأسئلة الشائعة']]) {
    const html = await liquid.parseAndRender(body, { section: { id:'test' }, page: { handle:'faq' }, pages,
      request: { locale: { iso_code:locale } }, routes: { root_url:prefix, account_login_url:'/account/login' },
      shop:{ customer_accounts_enabled:true } });
    const doc = new JSDOM(html).window.document;
    const active = doc.querySelector('a[aria-current="page"]');
    assert.equal(active.textContent.trim(),label);
    assert.equal(active.getAttribute('href'),(prefix === '/' ? '' : prefix) + '/pages/faq?view=client-services');
    assert.equal(doc.querySelectorAll('a[aria-current="page"]').length,1);
    assert.ok(doc.querySelector('a[href="/account/login"]'));
    assert.ok(doc.getElementById(doc.querySelector('nav').getAttribute('aria-labelledby')));
  }
  const html = await liquid.parseAndRender(body, { section:{id:'test'}, pages:{faq:{handle:'faq'}}, page:{handle:'faq'}, request:{locale:{iso_code:'en'}}, routes:{root_url:'/'}, shop:{customer_accounts_enabled:false} });
  assert.equal(new JSDOM(html).window.document.querySelectorAll('a').length,1);
});

test('the observed live assignment snapshot has no missing local template; drift is never hidden', async () => {
  const { auditSurfaces } = await import('../scripts/audit-pimp-my-website-surfaces.mjs');
  const snapshot = parse('docs/pimp-my-website/M8_LIVE_INVENTORY.json');
  const result = auditSurfaces(snapshot);
  assert.deepEqual(result.failures, []);
  assert.equal(snapshot.liveTheme.role, 'MAIN');
  assert.equal(snapshot.settingsMatch, false);
  assert.ok(result.drift.some(row => row.filename === 'templates/product.json'));
});
