'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Liquid } = require('liquidjs');
const { JSDOM } = require('jsdom');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const stripSchema = source => source.replace(/\{%\s*schema\s*%}[\s\S]*?{%\s*endschema\s*%\}/g, '');

function localeDict(file) {
  return JSON.parse(read(file).replace(/^\s*\/\*[\s\S]*?\*\/\s*/, ''));
}

function createEngine(globals = {}, localeFile = 'locales/en.default.json') {
  const dict = localeDict(localeFile);
  const engine = new Liquid({
    root: path.resolve(root, 'snippets'),
    extname: '.liquid',
    globals
  });
  engine.registerTag('doc', {
    parse(_token, remain) {
      while (remain.length && remain.shift().name !== 'enddoc') {}
    },
    render() { return ''; }
  });
  for (const name of ['form', 'style']) {
    engine.registerTag(name, {
      parse(_token, remain) {
        this.templates = [];
        const stream = engine.parser.parseStream(remain);
        stream.on(`tag:end${name}`, () => stream.stop())
          .on('template', tpl => this.templates.push(tpl))
          .start();
      },
      *render(ctx, emitter) {
        emitter.write(`<${name}>`);
        yield engine.renderer.renderTemplates(this.templates, ctx, emitter);
        emitter.write(`</${name}>`);
      }
    });
  }
  engine.registerFilter('t', key => key.split('.').reduce((node, part) => node && node[part], dict) || key);
  engine.registerFilter('money_with_currency', cents => `$${(Number(cents || 0) / 100).toLocaleString('en-CA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })} CAD`);
  engine.registerFilter('image_url', (value, ...rest) => {
    const src = typeof value === 'string' ? value : value?.src || '';
    const args = {};
    for (const entry of rest) {
      if (Array.isArray(entry)) args[entry[0]] = entry[1];
      else if (entry && typeof entry === 'object') Object.assign(args, entry);
    }
    return args.width ? `${src}?width=${args.width}` : src;
  });
  engine.registerFilter('image_tag', (url, ...pairs) => {
    const args = Object.fromEntries(pairs.filter(Array.isArray));
    return `<img src="${url}"${args.class ? ` class="${args.class}"` : ''}${args.alt ? ` alt="${args.alt}"` : ''}>`;
  });
  engine.registerFilter('payment_type_svg_tag', type => `<svg data-payment="${type}"></svg>`);
  engine.registerFilter('pluralize', (count, singular, plural) => (Number(count) === 1 ? singular : plural));
  return engine;
}

const image = (src, alt = '') => ({ src, alt, aspect_ratio: 0.8 });

function cartItem(options = {}) {
  const {
    key = '1:aaa',
    title = 'Public F1 Leather Jacket',
    size = 'M',
    color = 'Blackmail',
    quantity = 1,
    imageUrl = 'https://melato.ca/cdn/shop/files/line.jpg',
    optionPairs,
    variantTitle,
    inventory = 6
  } = options;
  const pairs = optionPairs !== undefined
    ? optionPairs
    : [size, color].filter(Boolean).map((value, index) => ({ name: index === 0 ? 'Size' : 'Color', value }));
  const defaultVariantTitle = [size, color].filter(Boolean).join(' / ') || 'Default Title';
  return {
    key,
    url: `/products/${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    product_title: title,
    product: {
      title,
      options: ['Size', 'Color'],
      featured_image: image('https://melato.ca/cdn/shop/files/featured.jpg', `${title} featured`)
    },
    variant: {
      id: key.length * 7,
      title: variantTitle !== undefined ? variantTitle : defaultVariantTitle,
      inventory_management: 'shopify',
      inventory_policy: 'deny',
      inventory_quantity: inventory
    },
    options_with_values: pairs,
    quantity,
    final_line_price: 89000 * quantity,
    image: imageUrl
  };
}

const cartOf = (items, overrides = {}) => ({
  item_count: items.reduce((total, item) => total + item.quantity, 0),
  total_price: items.reduce((total, item) => total + item.final_line_price, 0),
  currency: 'CAD',
  note: '',
  items,
  ...overrides
});

async function renderDrawer(cart, locale = 'en') {
  const engine = createEngine({
    request: { locale: { iso_code: locale } },
    routes: { cart_url: locale === 'fr' ? '/fr/cart' : '/cart' },
    cart
  }, locale === 'fr' ? 'locales/fr.json' : 'locales/en.default.json');
  return engine.parseAndRender(read('snippets/cart-drawer.liquid'));
}

async function renderMainCart(cart, locale = 'en') {
  const engine = createEngine({
    request: { locale: { iso_code: locale, primary: locale === 'en', root_url: locale === 'fr' ? '/fr' : '/' } },
    routes: {
      root_url: locale === 'fr' ? '/fr' : '/',
      cart_url: locale === 'fr' ? '/fr/cart' : '/cart',
      all_products_collection_url: '/collections/all'
    },
    shop: { enabled_payment_types: [], currency: 'CAD' },
    collections: { 'best-sellers': { products: [], products_count: 0 }, all: { products: [], products_count: 0 } },
    cart
  }, locale === 'fr' ? 'locales/fr.json' : 'locales/en.default.json');
  return engine.parseAndRender(stripSchema(read('sections/main-cart.liquid')));
}

test('M4 bag names the selected size and colour on every line', async () => {
  const html = await renderDrawer(cartOf([
    cartItem({ key: '1:aaa', size: 'M' }),
    cartItem({ key: '1:bbb', size: 'L' })
  ]));
  assert.match(html, /data-line-key="1:aaa"/);
  assert.match(html, /data-line-key="1:bbb"/);
  assert.match(html, /data-line-options><span class="cart-item__option"><span class="cart-item__option-name">Size<\/span> <span class="cart-item__option-value">M<\/span>/);
  assert.match(html, /data-line-options><span class="cart-item__option"><span class="cart-item__option-name">Size<\/span> <span class="cart-item__option-value">L<\/span>/);
  assert.match(html, /<span class="cart-item__option-name">Color<\/span> <span class="cart-item__option-value">Blackmail<\/span>/);
});

test('M4 one-size accessory reads naturally in English and French', async () => {
  const accessory = cartItem({
    key: '2:cap',
    title: 'Ovum Cap',
    size: 'One Size',
    color: null,
    optionPairs: [{ name: 'Size', value: 'One Size' }],
    variantTitle: 'One Size',
    imageUrl: 'https://melato.ca/cdn/shop/files/cap.jpg'
  });
  const en = await renderDrawer(cartOf([accessory]));
  assert.match(en, /<span class="cart-item__option cart-item__option--single"><span class="cart-item__option-value">One size<\/span>/);
  assert.doesNotMatch(en, /<span class="cart-item__option-name">Size<\/span> <span class="cart-item__option-value">One Size/);

  const fr = await renderDrawer(cartOf([accessory]), 'fr');
  assert.match(fr, /<span class="cart-item__option cart-item__option--single"><span class="cart-item__option-value">Taille unique<\/span>/);
  assert.doesNotMatch(fr, /cart-item__option-name">Taille<\/span> <span class="cart-item__option-value">Taille unique/);
});

test('M4 a default-title line prints no empty option label', async () => {
  const html = await renderDrawer(cartOf([cartItem({
    key: '3:book',
    title: 'Melato Lookbook',
    size: null,
    color: null,
    optionPairs: [],
    variantTitle: 'Default Title'
  })]));
  assert.doesNotMatch(html, /data-line-options/);
  assert.doesNotMatch(html, /class="cart-item__variant"/);
});

test('M4 falls back to variant title and product option names when pairs are absent', async () => {
  const html = await renderDrawer(cartOf([cartItem({
    key: '1:ccc',
    size: '32',
    color: 'Ivory',
    optionPairs: undefined,
    variantTitle: '32 / Ivory'
  })]));
  assert.match(html, /<span class="cart-item__option-name">Size<\/span> <span class="cart-item__option-value">32<\/span>/);
  assert.match(html, /<span class="cart-item__option-name">Color<\/span> <span class="cart-item__option-value">Ivory<\/span>/);
});

test('M4 bag falls back to the product image and keeps line prices', async () => {
  const html = await renderDrawer(cartOf([
    cartItem({ key: '1:ddd', imageUrl: '' }),
    cartItem({ key: '1:eee', imageUrl: 'https://melato.ca/cdn/shop/files/line-2.jpg', quantity: 2 })
  ]));
  assert.match(html, /class="cart-item__img" src="https:\/\/melato\.ca\/cdn\/shop\/files\/featured\.jpg\?width=120"/);
  assert.match(html, /class="cart-item__img" src="https:\/\/melato\.ca\/cdn\/shop\/files\/line-2\.jpg\?width=120"/);
  assert.match(html, /\$890\.00 CAD/);
  assert.match(html, /\$1,780\.00 CAD/);
});

test('M4 drawer checkout uses the localized Shopify action and shows what is known', async () => {
  const source = read('snippets/cart-drawer.liquid');
  assert.match(source, /<form id="cart-form" action="\{\{ routes\.cart_url \}\}" method="post" data-cart-checkout-form>/);
  assert.match(source, /<button type="submit" name="checkout"/);
  assert.match(source, /data-cart-error role="alert"/);
  assert.match(source, /Complimentary standard delivery\. Taxes calculated at checkout\./);
  assert.match(source, /Livraison standard offerte\. Taxes calculées à la caisse\./);

  const empty = await renderDrawer(cartOf([]));
  assert.match(empty, /data-cart-footer hidden/);
  assert.match(empty, /disabled data-checkout-btn/);
});

test('M4 full cart keeps the native form, option labels and a visible error slot', async () => {
  const html = await renderMainCart(cartOf([
    cartItem({ key: '1:aaa', size: 'M' }),
    cartItem({ key: '1:bbb', size: 'L', quantity: 2 })
  ]));
  const source = read('sections/main-cart.liquid');
  assert.match(source, /\{%- form 'cart', cart -%\}/);
  assert.match(source, /name="updates\[\]"/);
  assert.match(source, /name="checkout"/);
  assert.match(html, /data-line-key="1:aaa"/);
  assert.match(html, /data-line-key="1:bbb"/);
  assert.match(html, /data-line-options/);
  assert.match(html, /data-main-cart-subtotal>\$2,670\.00 CAD/);
  assert.match(html, /data-cart-error role="alert"/);
  assert.match(html, /Taxes calculated at checkout\./);
});

test('M4 French full cart and drawer share the same option labels', async () => {
  const cart = cartOf([cartItem({ key: '1:aaa', size: 'One Size', color: 'Noir', optionPairs: [{ name: 'Size', value: 'One Size' }, { name: 'Color', value: 'Noir' }], variantTitle: 'One Size / Noir' })]);
  const drawer = await renderDrawer(cart, 'fr');
  const page = await renderMainCart(cart, 'fr');
  for (const html of [drawer, page]) {
    assert.match(html, /Taille unique/);
    assert.match(html, /Couleur/);
    assert.match(html, /Noir/);
  }
  assert.match(page, /Taxes calculées à la caisse\./);
});

test('M4 legacy theme cart handlers stay out of the Melato-owned surfaces', () => {
  const theme = read('assets/theme.js');
  assert.equal((theme.match(/closest\('\.cart-drawer, \[data-main-cart-section\]'\)/g) || []).length, 2);
});

test('M4 bundled runtime matches the standalone cart runtime', () => {
  assert.ok(read('assets/melato-core.js').includes(read('assets/melato-cart-drawer.js').trim()));
});

// ---------------------------------------------------------------------------
// Runtime: drawer + full cart stay in sync, rejections stay visible.
// ---------------------------------------------------------------------------

const drawerPage = async cart => `<body>
  ${await renderDrawer(cart)}
  <section data-main-cart-section>
    <div data-main-cart-items>
      <p class="cart-drawer__error cart-drawer__error--page" data-cart-error role="alert" hidden></p>
      <div class="cart-item" data-line-key="1:aaa"><input class="qty-stepper__value" data-line="1:aaa" value="1"></div>
    </div>
    <div data-main-cart-summary>
      <span data-main-cart-subtotal>$0.00 CAD</span>
      <button type="submit" name="checkout" data-main-cart-checkout>Checkout</button>
    </div>
  </section>
  <div id="drip-toast"></div>
  <div id="drip-overlay"></div>
</body>`;

const cartPageResponse = marker => `<html><body><section data-main-cart-section>
  <div data-main-cart-items>${marker}</div>
  <span data-main-cart-subtotal>$0.00 CAD</span>
  <button type="submit" name="checkout" data-main-cart-checkout>Checkout</button>
</section></body></html>`;

function bootRuntime(html, handler) {
  const dom = new JSDOM(html, { url: 'https://melato.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  const calls = [];
  window.fetch = async (url, options = {}) => {
    const call = { url: String(url), options };
    calls.push(call);
    return handler(call, window);
  };
  window.eval(read('assets/melato-cart-drawer.js'));
  return { dom, window, document: window.document, calls };
}

const tick = window => new Promise(resolve => window.setTimeout(resolve, 30));

test('M4 runtime updates one size line, re-renders the bag and syncs the full cart', async () => {
  const first = cartItem({ key: '1:aaa', size: 'M' });
  const second = cartItem({ key: '1:bbb', size: 'L' });
  const current = cartOf([first, second]);

  const { dom, window, document, calls } = bootRuntime(await drawerPage(current), call => {
    if (call.url.includes('cart/change.js')) {
      const body = JSON.parse(call.options.body);
      const items = current.items.map(item => item.key === body.id ? { ...item, quantity: body.quantity, final_line_price: 89000 * body.quantity } : item);
      return { ok: true, json: async () => cartOf(items) };
    }
    if (call.url.includes('cart.js')) return { ok: true, json: async () => current };
    if (call.url.includes('/cart?')) return { ok: true, text: async () => cartPageResponse('SYNCED-CART') };
    return { ok: false, json: async () => ({}) };
  });

  const plus = document.querySelector('.cart-item[data-line-key="1:bbb"] [data-qty-change="1"]');
  plus.click();
  await tick(window);

  const change = calls.find(call => call.url.includes('cart/change.js'));
  assert.deepEqual(JSON.parse(change.options.body), { id: '1:bbb', quantity: 2 });
  assert.equal(document.querySelector('.cart-item[data-line-key="1:bbb"] .qty-stepper__value').value, '2');
  assert.equal(document.querySelector('.cart-item[data-line-key="1:aaa"] .qty-stepper__value').value, '1');
  assert.match(document.querySelector('[data-cart-subtotal]').textContent, /\$2,670\.00 CAD/);
  assert.ok(calls.some(call => call.url.includes('/cart?')));
  assert.match(document.querySelector('[data-main-cart-section]').innerHTML, /SYNCED-CART/);
  dom.window.close();
});

test('M4 runtime surfaces a rejected quantity and restores Shopify quantities', async () => {
  const only = cartItem({ key: '1:aaa', size: 'M' });
  const current = cartOf([only]);

  const { dom, window, document, calls } = bootRuntime(await drawerPage(current), call => {
    if (call.url.includes('cart/change.js')) {
      return { ok: false, status: 422, json: async () => ({ description: 'Only 1 available' }) };
    }
    if (call.url.includes('cart.js')) return { ok: true, json: async () => current };
    if (call.url.includes('/cart?')) return { ok: true, text: async () => cartPageResponse('RESET-CART') };
    return { ok: false, json: async () => ({}) };
  });

  const input = document.querySelector('.cart-item[data-line-key="1:aaa"] .qty-stepper__value');
  input.value = '9';
  input.dispatchEvent(new window.Event('change', { bubbles: true }));
  await tick(window);

  const error = document.querySelector('.cart-drawer [data-cart-error]');
  assert.equal(error.hidden, false);
  assert.match(error.textContent, /Only 1 available/);
  assert.equal(document.querySelector('.cart-item[data-line-key="1:aaa"] .qty-stepper__value').value, '1');
  assert.ok(calls.some(call => call.url.includes('cart.js')));
  assert.ok(calls.some(call => call.url.includes('/cart?')));
  assert.match(document.querySelector('[data-main-cart-section]').innerHTML, /RESET-CART/);
  dom.window.close();
});

test('M4 runtime removes the last line into the recovery empty state', async () => {
  const only = cartItem({ key: '1:aaa', size: 'M' });
  const { dom, window, document } = bootRuntime(await drawerPage(cartOf([only])), call => {
    if (call.url.includes('cart/change.js')) return { ok: true, json: async () => cartOf([]) };
    if (call.url.includes('/cart?')) return { ok: true, text: async () => cartPageResponse('EMPTY-CART') };
    return { ok: false, json: async () => ({}) };
  });

  document.querySelector('[data-remove-line="1:aaa"]').click();
  await tick(window);

  assert.match(document.querySelector('[data-cart-items]').innerHTML, /Your cart is empty|Votre panier est vide|Empty/);
  assert.equal(document.querySelector('[data-cart-footer]').hidden, true);
  assert.equal(document.querySelector('[data-checkout-btn]').disabled, true);
  dom.window.close();
});

test('M4 runtime opens the bag with a visible error when add is rejected', async () => {
  const current = cartOf([cartItem({ key: '1:aaa' })]);
  const { dom, window, document } = bootRuntime(`${await drawerPage(current)}
    <form action="/cart/add" method="post"><input name="id" value="999"><button name="add" type="submit">Add to cart</button></form>`, call => {
    if (call.url.includes('cart/add.js')) {
      return { ok: false, status: 422, json: async () => ({ description: 'Cannot find variant' }) };
    }
    if (call.url.includes('cart.js')) return { ok: true, json: async () => current };
    return { ok: false, json: async () => ({}) };
  });

  const form = document.querySelector('form[action="/cart/add"]');
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await tick(window);

  const drawer = document.getElementById('cart-drawer');
  assert.equal(drawer.classList.contains('is-open'), true);
  assert.equal(drawer.getAttribute('aria-hidden'), 'false');
  const error = drawer.querySelector('[data-cart-error]');
  assert.equal(error.hidden, false);
  assert.match(error.textContent, /Cannot find variant/);
  assert.equal(form.querySelector('[name="add"]').textContent, 'Add to cart');
  dom.window.close();
});

test('M4 runtime handles a direct quantity edit on the full cart page', async () => {  const current = cartOf([cartItem({ key: '1:aaa' })]);
  const { dom, window, document, calls } = bootRuntime(await drawerPage(current), call => {
    if (call.url.includes('cart/change.js')) {
      const body = JSON.parse(call.options.body);
      const items = current.items.map(item => item.key === body.id ? { ...item, quantity: body.quantity, final_line_price: 89000 * body.quantity } : item);
      return { ok: true, json: async () => cartOf(items) };
    }
    if (call.url.includes('/cart?')) return { ok: true, text: async () => cartPageResponse('PAGE-SYNC') };
    return { ok: false, json: async () => ({}) };
  });

  const input = document.querySelector('[data-main-cart-section] .qty-stepper__value');
  input.value = '3';
  input.dispatchEvent(new window.Event('change', { bubbles: true }));
  await tick(window);

  const change = calls.find(call => call.url.includes('cart/change.js'));
  assert.deepEqual(JSON.parse(change.options.body), { id: '1:aaa', quantity: 3 });
  assert.equal(document.querySelector('.cart-item[data-line-key="1:aaa"] .qty-stepper__value').value, '3');
  assert.match(document.querySelector('[data-main-cart-section]').innerHTML, /PAGE-SYNC/);
  dom.window.close();
});

test('M4 runtime re-renders French option labels after a quantity change', async () => {
  const only = cartItem({
    key: '1:aaa',
    size: 'One Size',
    color: 'Noir',
    optionPairs: [{ name: 'Size', value: 'One Size' }, { name: 'Color', value: 'Noir' }],
    variantTitle: 'One Size / Noir'
  });
  const current = cartOf([only]);
  const html = `<html lang="fr"><body>
    ${await renderDrawer(current, 'fr')}
    <div id="drip-toast"></div>
    <div id="drip-overlay"></div>
  </body></html>`;

  const { dom, window, document } = bootRuntime(html, call => {
    if (call.url.includes('cart/change.js')) return { ok: true, json: async () => current };
    return { ok: false, json: async () => ({}) };
  });

  document.querySelector('[data-qty-change="1"]').click();
  await tick(window);

  const items = document.querySelector('[data-cart-items]').innerHTML;
  assert.match(items, /Taille unique/);
  assert.match(items, /Couleur/);
  assert.match(items, /Noir/);
  assert.doesNotMatch(items, /One Size/);
  dom.window.close();
});
