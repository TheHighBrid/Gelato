const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const { products, renderCampaign, renderCollectionHeader, renderProductContext } = require('./helpers/render-ovum.cjs');

const repo = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(repo, file), 'utf8');
const parseTemplate = file => JSON.parse(read(file).replace(/^\/\*[\s\S]*?\*\//, ''));

test('OVUM Chapter I template maps the complete campaign-to-product path', () => {
  const home = parseTemplate('templates/index.ovum-chapter-1.json');
  const campaign = home.sections.ovum_chapter_01;
  assert.equal(campaign.type, 'melato-ovum-chapter-01');
  assert.equal(campaign.settings.collection, 'ovum-before-the-world');
  assert.equal(campaign.settings.primary_cta_url, '/collections/ovum-before-the-world');

  const schemaSource = read('sections/melato-ovum-chapter-01.liquid').match(/\{%\s*schema\s*%\}([\s\S]*?)\{%\s*endschema\s*%\}/)[1];
  const schema = JSON.parse(schemaSource);
  assert.equal(schema.name, 'OVUM Chapter I campaign');
  assert.ok(schema.settings.some(setting => setting.id === 'collection'));
  assert.deepEqual(schema.blocks.map(block => block.type), ['product', 'manifesto', 'editorial', 'quote', 'collection_cta']);
  assert.equal(schema.presets.length, 1);
  assert.ok(schema.max_blocks >= 9);

  const blockOrder = campaign.block_order;
  assert.deepEqual(blockOrder.map(id => campaign.blocks[id].type), [
    'manifesto',
    'product',
    'product',
    'product',
    'product',
    'editorial',
    'editorial',
    'quote',
    'collection_cta',
  ]);
  assert.deepEqual(blockOrder.filter(id => campaign.blocks[id].type === 'product').map(id => campaign.blocks[id].settings.product), [
    'publicly-f1-leather-jacket',
    'nwar-velour-track-jacket',
    'bent-nass-velour-track-pant',
    'ovum-satin-track-jacket-pearl',
  ]);

  const collectionTemplate = parseTemplate('templates/collection.ovum-before-the-world.json');
  const collectionSection = collectionTemplate.sections.main;
  assert.equal(collectionSection.type, 'main-collection');
  assert.equal(collectionSection.settings.campaign_mode, true);
  assert.equal(collectionSection.settings.enable_filtering, true);
  assert.equal(collectionSection.settings.enable_sorting, true);
  assert.equal(collectionSection.settings.columns_desktop, 4);
  assert.equal(collectionSection.settings.campaign_title, 'FIRST SKIN');

  const productTemplate = parseTemplate('templates/product.ovum-chapter-1.json');
  assert.equal(productTemplate.sections.ovum_context.type, 'melato-ovum-product-context');
  assert.equal(productTemplate.sections.main_product.type, 'melato-product-page-rebuild');
  assert.equal(
    productTemplate.order.filter(id => productTemplate.sections[id].type === 'melato-product-page-rebuild').length,
    1
  );
  assert.ok(productTemplate.order.indexOf('ovum_context') < productTemplate.order.indexOf('main_product'));
});

test('campaign section and quick add reuse the native Shopify product form and cart drawer', () => {
  const section = read('sections/melato-ovum-chapter-01.liquid');
  const snippet = read('snippets/melato-ovum-quick-add.liquid');
  const drawer = read('assets/melato-cart-drawer.js');
  const collection = read('sections/main-collection.liquid');

  assert.match(section, /\{%- render 'melato-ovum-quick-add'/);
  assert.match(section, /block\.settings\.product/);
  assert.match(section, /data-ovum-campaign/);

  assert.match(snippet, /\{%- form 'product'/);
  assert.match(snippet, /name="id"/);
  assert.match(snippet, /name="add"/);
  assert.match(snippet, /data-ovum-variant-select/);
  assert.match(snippet, /data-ovum-variants|data-price=|data-available=/);
  assert.doesNotMatch(snippet, /cart\/add\.js/);
  assert.doesNotMatch(snippet, /fetch\s*\(/);

  assert.match(drawer, /cart\/add\.js/);
  assert.match(drawer, /isProductAddForm/);
  assert.match(drawer, /action\.includes\('\/cart\/add'\)/);

  assert.match(collection, /render 'melato-collection-campaign-header'/);
  assert.match(collection, /campaign_mode/);
  assert.match(read('snippets/melato-collection-campaign-header.liquid'), /melato-collection-campaign/);
  assert.match(collection, /data-filter-drawer/);
  assert.match(collection, /data-filter-input/);
  assert.match(collection, /data-sort-select/);
  assert.match(collection, /data-product-grid/);
});

test('campaign styles include responsive, focus and reduced-motion contracts', () => {
  const css = read('assets/melato-ovum-chapter-01.css');
  assert.match(css, /@media \(max-width: 1023px\)/);
  assert.match(css, /@media \(max-width: 749px\)/);
  assert.match(css, /scroll-snap-type: x mandatory/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /\.ovum-products__rail/);
  assert.match(css, /\.ovum-quick-add__select/);
});

test('campaign JavaScript parses and stays scoped to campaign product cards', () => {
  const source = read('assets/melato-ovum-chapter-01.js');
  assert.doesNotThrow(() => new vm.Script(source));
  assert.match(source, /data-ovum-quick-add/);
  assert.match(source, /data-ovum-variant-select/);
  assert.match(source, /shopify:section:load/);
  assert.doesNotMatch(source, /cart\/add/);
  assert.doesNotMatch(source, /new MutationObserver/);
  assert.doesNotMatch(source, /document\.body/);
});

test('campaign section renders real variants and native add forms', async () => {
  const html = await renderCampaign();
  const dom = new JSDOM(html);
  const document = dom.window.document;

  assert.equal(document.querySelector('.ovum-hero__title').textContent.trim(), 'OVUM');
  assert.equal(document.querySelector('.ovum-hero__chapter').textContent.trim(), 'FIRST SKIN');
  assert.equal(document.querySelector('.ovum-hero__actions a').getAttribute('href'), '/collections/ovum-before-the-world');

  const cards = Array.from(document.querySelectorAll('[data-ovum-quick-add]'));
  assert.equal(cards.length, 4);
  for (const card of cards) {
    const form = card.querySelector('form[action="/cart/add"]');
    assert.ok(form, 'each card renders a native Shopify add form');
    assert.ok(form.querySelector('[name="id"]'), 'each card carries a real variant control');
    assert.ok(form.querySelector('[name="add"]'), 'each card carries an add control');
    assert.equal(form.querySelector('[name="quantity"]').value, '1');
  }

  const selects = Array.from(document.querySelectorAll('[data-ovum-variant-select]'));
  assert.equal(selects.length, 4);
  assert.equal(document.querySelectorAll('[data-ovum-variant-select] option').length, 13);
  assert.equal(document.querySelectorAll('[data-ovum-variant-select] option[disabled]').length, 2);
  assert.ok(selects.every(select => select.closest('[data-ovum-quick-add]')));
  assert.ok(selects.every(select => select.id && document.querySelector(`label[for="${select.id}"]`)));

  assert.equal(document.querySelectorAll('.ovum-products__rail > li').length, 4);
  assert.equal(document.querySelectorAll('.ovum-editorial').length, 2);
  assert.equal(document.querySelectorAll('.ovum-manifesto').length, 1);
  assert.equal(document.querySelectorAll('.ovum-collection-cta').length, 1);
  assert.ok(document.querySelector('.ovum-editorial__image[alt]'));
});

test('quick-add selector keeps price, compare-at and availability in sync', () => {
  const dom = new JSDOM(`<!doctype html><html lang="en"><body>
    <article data-ovum-quick-add>
      <img data-ovum-image src="/a.jpg" alt="">
      <span data-ovum-price>$100.00 CAD</span>
      <s data-ovum-compare hidden></s>
      <select data-ovum-variant-select>
        <option value="1" data-price="$100.00 CAD" data-compare="" data-available="true" data-variant-title="S" selected>S</option>
        <option value="2" data-price="$110.00 CAD" data-compare="$130.00 CAD" data-available="false" data-variant-title="M">M</option>
        <option value="3" data-price="$120.00 CAD" data-compare="" data-available="true" data-variant-title="L" data-image="/l.jpg">L</option>
      </select>
      <button type="submit" name="add" data-ovum-atc>Add to cart</button>
      <p data-ovum-status aria-live="polite">S</p>
    </article>
  </body></html>`, { url: 'https://melato.test/', runScripts: 'outside-only', pretendToBeVisual: true });

  const { window } = dom;
  window.eval(read('assets/melato-ovum-chapter-01.js'));
  window.document.dispatchEvent(new window.Event('DOMContentLoaded'));

  const card = window.document.querySelector('[data-ovum-quick-add]');
  const select = card.querySelector('[data-ovum-variant-select]');
  const price = card.querySelector('[data-ovum-price]');
  const compare = card.querySelector('[data-ovum-compare]');
  const button = card.querySelector('[data-ovum-atc]');
  const status = card.querySelector('[data-ovum-status]');
  const image = card.querySelector('[data-ovum-image]');

  assert.equal(price.textContent, '$100.00 CAD');
  assert.equal(button.textContent, 'Add to cart');
  assert.equal(button.disabled, false);
  assert.equal(compare.hidden, true);

  select.value = '2';
  select.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.equal(price.textContent, '$110.00 CAD');
  assert.equal(compare.textContent, '$130.00 CAD');
  assert.equal(compare.hidden, false);
  assert.equal(button.textContent, 'Sold out');
  assert.equal(button.disabled, true);
  assert.match(status.textContent, /M — Sold out/);

  select.value = '3';
  select.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.equal(price.textContent, '$120.00 CAD');
  assert.equal(compare.hidden, true);
  assert.equal(button.textContent, 'Add to cart');
  assert.equal(button.disabled, false);
  assert.equal(image.getAttribute('src'), '/l.jpg');

  // Shopify editor section reload must be able to initialise a fresh card.
  const second = window.document.createElement('article');
  second.setAttribute('data-ovum-quick-add', '');
  second.innerHTML = '<select data-ovum-variant-select><option data-price="$1.00" data-available="true" data-variant-title="One" selected>One</option></select><button data-ovum-atc>Add to cart</button>';
  window.document.body.appendChild(second);
  window.document.dispatchEvent(new window.Event('shopify:section:load', { bubbles: true }));
  assert.equal(second.dataset.ovumReady, 'true');
  dom.window.close();
});

test('French campaign quick add reports the sold-out state in French', () => {
  const dom = new JSDOM(`<!doctype html><html lang="fr-CA"><body>
    <article data-ovum-quick-add>
      <span data-ovum-price>$100.00 CAD</span>
      <s data-ovum-compare hidden></s>
      <select data-ovum-variant-select>
        <option value="1" data-price="$100.00 CAD" data-available="true" data-variant-title="S" selected>S</option>
        <option value="2" data-price="$110.00 CAD" data-available="false" data-variant-title="M">M</option>
      </select>
      <button data-ovum-atc>Ajouter au panier</button>
      <p data-ovum-status></p>
    </article>
  </body></html>`, { url: 'https://melato.test/fr/', runScripts: 'outside-only', pretendToBeVisual: true });
  dom.window.eval(read('assets/melato-ovum-chapter-01.js'));
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  const select = dom.window.document.querySelector('[data-ovum-variant-select]');
  select.value = '2';
  select.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  assert.equal(dom.window.document.querySelector('[data-ovum-atc]').textContent, 'Rupture de stock');
  dom.window.close();
});

test('campaign quick add submits the selected real variant through the existing cart drawer', async () => {
  const campaignHtml = await renderCampaign();
  const dom = new JSDOM(campaignHtml, { url: 'https://melato.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  const document = window.document;

  document.body.insertAdjacentHTML('beforeend', `
    <div id="cart-drawer" class="cart-drawer" aria-hidden="true" inert>
      <div data-cart-items></div>
      <template data-cart-empty-template><div class="cart-drawer__empty">Empty</div></template>
      <div data-cart-count-label><span data-cart-item-count>0</span> items</div>
      <span data-cart-subtotal>$0.00</span>
      <button data-checkout-btn>Checkout</button>
      <button data-cart-close>Close</button>
    </div>
    <div id="drip-overlay"></div>
  `);

  window.eval(read('assets/melato-ovum-chapter-01.js'));
  window.document.dispatchEvent(new window.Event('DOMContentLoaded'));

  const requests = [];
  window.fetch = async (url, options) => {
    requests.push({ url: String(url), options });
    if (String(url).includes('cart/add.js')) {
      return { ok: true, json: async () => ({ items: [], item_count: 1, total_price: 36000, currency: 'CAD' }) };
    }
    return { ok: true, json: async () => ({ items: [], item_count: 1, total_price: 36000, currency: 'CAD' }) };
  };

  window.eval(read('assets/melato-cart-drawer.js'));

  const form = document.querySelector('[data-ovum-quick-add] form');
  const select = form.querySelector('[data-ovum-variant-select]');
  select.value = '102';
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise(resolve => window.setTimeout(resolve, 50));

  assert.ok(requests.length >= 1, 'the cart drawer issued a request');
  assert.match(requests[0].url, /cart\/add\.js$/);
  assert.ok(requests[0].options.body instanceof window.FormData);
  assert.equal(requests[0].options.body.get('id'), '102');
  assert.equal(requests[0].options.body.get('quantity'), '1');
  const drawer = document.getElementById('cart-drawer');
  assert.equal(drawer.getAttribute('aria-hidden'), 'false');
  assert.ok(drawer.classList.contains('is-open'));
  assert.equal(form.querySelector('[data-ovum-atc]').textContent, 'Add to cart');
  dom.window.close();
});

test('campaign collection masthead links into the canonical filter grid', async () => {
  const html = await renderCollectionHeader();
  const dom = new JSDOM(`<body>${html}</body>`);
  const document = dom.window.document;
  assert.ok(document.querySelector('.melato-collection-campaign'));
  assert.equal(document.querySelector('.melato-collection-campaign__title').textContent.trim(), 'FIRST SKIN');
  assert.equal(document.querySelector('.melato-collection-campaign__eyebrow').textContent.trim(), 'OVUM / CHAPTER I');
  assert.match(document.querySelector('.melato-collection-campaign__meta').textContent, /22 pieces/);
  assert.equal(document.querySelector('.melato-collection-campaign__meta a').getAttribute('href'), '#melato-product-grid');
  assert.equal(document.querySelector('.melato-collection-campaign__back').getAttribute('href'), '/');
  assert.ok(document.querySelector('.melato-collection-campaign__image[alt]'));
});

test('product context only appears for OVUM-tagged products', async () => {
  const ovum = await renderProductContext(products['publicly-f1-leather-jacket']);
  assert.match(ovum, /ovum-pdp-context/);
  assert.match(ovum, /OVUM \/ CHAPTER I/);
  assert.match(ovum, /\/collections\/ovum-before-the-world/);

  const other = await renderProductContext({ ...products['publicly-f1-leather-jacket'], tags: ['Accessories'] });
  assert.doesNotMatch(other, /ovum-pdp-context/);
});
