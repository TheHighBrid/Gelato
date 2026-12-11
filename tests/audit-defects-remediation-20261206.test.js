/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Liquid } = require('liquidjs');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function stripSchema(liquidSource) {
  return liquidSource.replace(/\{%-?\s*schema\s*-?%\}[\s\S]*?\{%-?\s*endschema\s*-?%\}/g, '');
}

function createEngine(globals = {}, localeData = {}) {
  const engine = new Liquid({
    root: [path.join(ROOT, 'snippets'), path.join(ROOT, 'sections')],
    extname: '.liquid',
    globals
  });

  engine.registerFilter('t', (key) => {
    const parts = String(key).split('.');
    let cursor = localeData;
    for (const part of parts) {
      if (cursor && typeof cursor === 'object' && part in cursor) {
        cursor = cursor[part];
      } else {
        return key;
      }
    }
    return cursor;
  });

  engine.registerFilter('asset_url', (file) => `/assets/${file}`);
  engine.registerFilter('stylesheet_tag', (href) => `<link rel="stylesheet" href="${href}">`);
  engine.registerFilter('money', (cents) => `$${(Number(cents || 0) / 100).toFixed(2)}`);
  engine.registerFilter('money_with_currency', (cents) => `CA$${(Number(cents || 0) / 100).toFixed(2)}`);
  engine.registerFilter('image_url', (img, opts = {}) => {
    const src = typeof img === 'string' ? img : (img && img.src) || 'https://melato.ca/cdn/shop/files/sample.jpg';
    const w = opts && opts.width ? `?width=${opts.width}` : '';
    return `${src}${w}`;
  });
  engine.registerFilter('image_tag', (src, attrs = {}) => {
    const cls = attrs && attrs.class ? ` class="${attrs.class}"` : '';
    const alt = attrs && attrs.alt !== undefined ? ` alt="${attrs.alt}"` : '';
    return `<img src="${src}"${cls}${alt}>`;
  });
  engine.registerFilter('within', (url) => url);
  engine.registerFilter('json', (val) => JSON.stringify(val));
  engine.registerFilter('pluralize', (count, singular, plural) => (Number(count) === 1 ? singular : plural));
  engine.registerFilter('payment_type_svg_tag', (type) => `<svg data-payment="${type}"></svg>`);

  engine.registerTag('doc', {
    parse(_token, remain) {
      while (remain.length && remain.shift().name !== 'enddoc') {
        // Consume doc tag contents.
      }
    },
    render() {
      return '';
    }
  });

  engine.registerTag('style', {
    parse(tagToken, remainTokens) {
      this.templates = [];
      const stream = this.liquid.parser.parseStream(remainTokens);
      stream
        .on('tag:endstyle', () => stream.stop())
        .on('template', (tpl) => this.templates.push(tpl))
        .on('end', () => { throw new Error('endstyle not found'); });
      stream.start();
    },
    * render(ctx, emitter) {
      emitter.write('<style>');
      yield this.liquid.renderer.renderTemplates(this.templates, ctx, emitter);
      emitter.write('</style>');
    }
  });

  engine.registerTag('form', {
    parse(tagToken, remainTokens) {
      this.args = tagToken.args;
      this.templates = [];
      const stream = this.liquid.parser.parseStream(remainTokens);
      stream
        .on('tag:endform', () => stream.stop())
        .on('template', (tpl) => this.templates.push(tpl))
        .on('end', () => { throw new Error('endform not found'); });
      stream.start();
    },
    * render(ctx, emitter) {
      emitter.write('<form method="post" action="/cart/add">');
      yield this.liquid.renderer.renderTemplates(this.templates, ctx, emitter);
      emitter.write('</form>');
    }
  });

  return engine;
}

test('FLT-COLLECTION-OVERLAY-01: filter drawer portals into .melato-utility-layer above #drip-overlay', () => {
  const filtersJs = read('assets/melato-collection-filters.js');
  const dom = new JSDOM(`
    <!doctype html>
    <html>
      <body class="template-collection">
        <main id="main-content">
          <section class="melato-collection">
            <button type="button" data-filter-open aria-expanded="false">Filter</button>
            <div id="melato-filter-drawer" class="melato-filter-drawer" aria-hidden="true">
              <button type="button" data-filter-close>×</button>
              <input type="checkbox" name="filter.p.t.category" value="aa-1-10-2" data-filter-input>
            </div>
            <div id="melato-product-grid"></div>
          </section>
        </main>
        <div class="melato-utility-layer">
          <div id="drip-overlay" class="drip-overlay" aria-hidden="true" data-overlay></div>
        </div>
      </body>
    </html>
  `, { url: 'https://melato.ca/collections/all', runScripts: 'outside-only' });

  dom.window.requestAnimationFrame = (fn) => fn();
  dom.window.cancelAnimationFrame = () => {};
  dom.window.eval(filtersJs);
  const drawer = dom.window.document.getElementById('melato-filter-drawer');
  const utilityLayer = dom.window.document.querySelector('.melato-utility-layer');
  assert.equal(drawer.parentElement, utilityLayer);

  dom.window.document.querySelector('[data-filter-open]').click();
  assert.equal(dom.window.document.body.classList.contains('melato-filter-drawer-open'), true);
  assert.equal(drawer.getAttribute('aria-hidden'), 'false');
  assert.equal(dom.window.document.getElementById('drip-overlay').getAttribute('aria-hidden'), 'false');

  dom.window.document.querySelector('[data-filter-close]').click();
  assert.equal(dom.window.document.body.classList.contains('melato-filter-drawer-open'), false);
  assert.equal(drawer.getAttribute('aria-hidden'), 'true');
  dom.window.close();
});

test('COL-WOMENS-DEADLINK-01: preserves live product handles without inventing 404 URLs', async () => {
  const engine = createEngine({
    routes: { root_url: '/' }
  });
  const localized = await engine.parseAndRender(read('snippets/melato-localized-url.liquid'), {
    url: '/products/sunset-deposition-corset-dress-copy'
  });
  assert.equal(localized.trim(), '/products/sunset-deposition-corset-dress-copy');

  const navJs = read('assets/melato-audit-nav-collections.js');
  assert.doesNotMatch(navJs, /sunset-deposition-corset-dress-copy/);
  assert.doesNotMatch(navJs, /rex-x-fur-jacket-1/);
});

test('PDP-BUNDLE-SOLD-OUT-01: sold-out denim renders sorted sizes, fit guide, and Set unavailable without partial total', async () => {
  const soldOutVariants = ['38', '30', '32', '28', '34', '36', '40'].map((sz, i) => ({
    id: 900 + i,
    title: sz,
    option1: sz,
    available: false,
    price: 8599,
    compare_at_price: 0
  }));
  const jeanProduct = {
    id: 777,
    title: 'Nuit Blanche Zip Flare Jean',
    handle: 'nuit-blanche-zip-flare-jean',
    type: 'Bottoms',
    tags: [],
    url: '/products/nuit-blanche-zip-flare-jean',
    price: 8599,
    available: false,
    has_only_default_variant: false,
    selected_or_first_available_variant: soldOutVariants[0],
    options_with_values: [{ name: 'Sizes', position: 1, values: ['38', '30', '32', '28', '34', '36', '40'] }],
    variants: soldOutVariants,
    media: [{ id: 1, media_type: 'image', alt: 'Nuit Blanche Zip Flare Jean', src: 'https://melato.ca/cdn/shop/files/jean.jpg' }],
    metafields: { custom: {} }
  };
  const walletCompanion = {
    id: 888,
    title: 'Return to Sender Chain Wallet',
    url: '/products/return-to-sender-chain-wallet',
    price: 19500,
    available: true,
    selected_or_first_available_variant: { id: 8881, title: 'OS', available: true, price: 19500 },
    variants: [{ id: 8881, title: 'OS', available: true, price: 19500 }],
    options_with_values: [{ name: 'Size', position: 1, values: ['OS'] }],
    metafields: { custom: {} }
  };
  jeanProduct.metafields.custom.companion_product = { value: walletCompanion };

  const engine = createEngine({
    request: { locale: { iso_code: 'en', primary: true, root_url: '/' } },
    routes: { root_url: '/', product_recommendations_url: '/recommendations/products' },
    shop: { currency: 'CAD', enabled_payment_types: [] },
    localization: { country: { iso_code: 'CA' } },
    cart: { currency: { iso_code: 'CAD' } },
    product: jeanProduct,
    section: { id: 'pdp', settings: {} },
    template: { name: 'product' }
  });

  const pdpHtml = await engine.parseAndRender(stripSchema(read('sections/melato-product-page-rebuild.liquid')), {});
  // Fit guide renders even though option name is plural "Sizes" and product.type is "Bottoms"
  assert.match(pdpHtml, /href="\/pages\/size-guide"[^>]*>Fit guide</);
  // Sizes are sorted numerically 28..40
  const values = [...pdpHtml.matchAll(/name="options\[Sizes\]" value="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(values, ['28', '30', '32', '34', '36', '38', '40']);

  const filtered = await engine.parseAndRender(read('snippets/melato-rendered-output-filters.liquid'), {
    html: pdpHtml,
    context: 'main',
    template: { name: 'product' },
    product: jeanProduct,
    shop: { currency: 'CAD' }
  });
  assert.match(filtered, /<strong data-melato-set-total>Set unavailable<\/strong>/);
  assert.doesNotMatch(filtered, /FULL SET\s*CA\$195\.00/i);
  assert.match(filtered, /<select data-melato-set-current[^>]*disabled><option value="" disabled selected>Sold out<\/option><\/select>/);
  assert.match(filtered, /<button type="button" class="melato-full-set-button" data-melato-set-add disabled>ADD FULL SET<\/button>/);

  // Verify the inline runtime script in melato-theme-audit-hotfix does not overwrite Set unavailable with CA$195.00
  const dom = new JSDOM(`<!doctype html><html lang="en"><body>${filtered}</body></html>`, {
    url: 'https://melato.ca/products/nuit-blanche-zip-flare-jean',
    runScripts: 'outside-only'
  });
  const runtimeScript = dom.window.document.querySelector('script[data-melato-full-set-runtime]');
  assert.ok(runtimeScript);
  dom.window.eval(runtimeScript.textContent);
  assert.equal(dom.window.document.querySelector('[data-melato-set-total]').textContent, 'Set unavailable');
  assert.equal(dom.window.document.querySelector('[data-melato-set-add]').disabled, true);
  dom.window.close();
});

test('LOC-SEO-HREFLANG-FR-01: search title avoids &amp;quot; double-escaping and FR translates header/specs/origin', async () => {
  const themeLiquid = read('layout/theme.liquid');
  const headOnly = themeLiquid.split('</head>')[0] + '</head>';
  const engine = createEngine({
    request: { locale: { iso_code: 'en', primary: true, root_url: '/' }, path: '/search' },
    routes: { root_url: '/', all_products_collection_url: '/collections/all', search_url: '/search', cart_url: '/cart' },
    shop: { name: 'Melato', secure_url: 'https://melato.ca', currency: 'CAD' },
    settings: { font_size_base: 14, line_height_body: 1.5 },
    template: { name: 'search' },
    page_title: 'Search: 54 results found for &quot;jacket&quot;',
    page_description: 'Search results for &quot;jacket&quot;',
    canonical_url: 'https://melato.ca/search?q=jacket',
    current_page: 1,
    content_for_header: ''
  });
  const headHtml = await engine.parseAndRender(headOnly, {});
  assert.match(headHtml, /<title>Search: 54 results found for (?:&quot;|&#34;)jacket(?:&quot;|&#34;) \| Melato<\/title>/);
  assert.doesNotMatch(headHtml, /&amp;quot;/);

  // FR header Account translation
  const headerSource = stripSchema(read('sections/melato-header.liquid'));
  const frHeaderEngine = createEngine({
    request: { locale: { iso_code: 'fr', primary: false, root_url: '/fr' } },
    routes: { root_url: '/fr', all_products_collection_url: '/fr/collections/all', search_url: '/fr/search', cart_url: '/fr/cart', account_url: '/fr/account', account_login_url: '/fr/account/login' },
    shop: { name: 'Melato', customer_accounts_enabled: true },
    cart: { item_count: 0 },
    section: { id: 'header', settings: { show_account: true } }
  });
  const frHeaderHtml = await frHeaderEngine.parseAndRender(headerSource, {});
  assert.match(frHeaderHtml, />Compte<\/a>/);
  assert.doesNotMatch(frHeaderHtml, />Account<\/a>/);

  // FR remaining PDP spec headers & Origin
  const frPdpFilterEngine = createEngine({
    request: { locale: { iso_code: 'fr', primary: false, root_url: '/fr' } },
    shop: { currency: 'CAD' }
  });
  const frFiltered = await frPdpFilterEngine.parseAndRender(read('snippets/melato-rendered-output-filters.liquid'), {
    html: '<details><summary>Technical Details</summary></details><details><summary>Colour Palette</summary></details><div class="pdp-conversion-assurances__fact"><strong>Origin</strong><span>Made in Portugal</span></div>',
    context: 'main',
    template: { name: 'product' },
    product: { title: 'Veste', type: 'Track Jacket', variants: [], metafields: { custom: {} } }
  });
  assert.match(frFiltered, /<summary>Détails techniques<\/summary>/);
  assert.match(frFiltered, /<summary>Palette de couleurs<\/summary>/);
  assert.match(frFiltered, /<strong>Origine<\/strong><span>Fabriqué au Portugal<\/span>/);
});

test('UI-HEADER-CART-LAYOUT-01 & PDP-MEDIA-ZOOM-01: collection tabs have horizontal padding and PDP zoom opens on main image click', () => {
  const colNavCss = read('assets/melato-collection-navigation.css');
  const visCss = read('assets/melato-visibility-fixes-202611.css');
  assert.match(colNavCss, /\.mx-collection-tabs a\{[^}]*padding:0 6px/);
  assert.match(visCss, /\.mx-collection-tabs a\s*\{[^}]*padding:\s*0 6px/);
  assert.match(visCss, /body\.template-cart \[data-main-cart-section\]/);
  assert.match(visCss, /body:has\(\.melato-pdp-zoom\.is-open\) #bv-chat-frame/);

  const coreJs = read('assets/melato-core.js');
  const dom = new JSDOM(`
    <!doctype html>
    <html lang="en">
      <body class="template-product">
        <div class="melato-pdp-rebuild">
          <img class="pdp-main-image" src="https://melato.ca/cdn/shop/files/jacket.jpg?width=800" alt="Jacket">
        </div>
      </body>
    </html>
  `, { url: 'https://melato.ca/products/test', runScripts: 'outside-only' });
  dom.window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  dom.window.requestAnimationFrame = (fn) => fn();
  dom.window.eval(coreJs);
  dom.window.document.querySelector('.pdp-main-image').click();
  const zoom = dom.window.document.querySelector('.melato-pdp-zoom');
  assert.ok(zoom);
  assert.equal(zoom.classList.contains('is-open'), true);
  assert.equal(zoom.querySelector('.melato-pdp-zoom__image').src, 'https://melato.ca/cdn/shop/files/jacket.jpg?width=2000');
  dom.window.document.querySelector('.melato-pdp-zoom__close').click();
  assert.equal(zoom.classList.contains('is-open'), false);
  dom.window.close();
});
