/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { Liquid } = require('liquidjs');
const { JSDOM } = require('jsdom');
const { rootedFiles } = require('../scripts/rooted-files.cjs');

const repoFiles = rootedFiles(path.resolve(__dirname, '..'));
const read = (file) => repoFiles.read(file, 'utf8');
const parseJson = (file) => JSON.parse(read(file).replace(/^\s*\/\*[\s\S]*?\*\/\s*/, ''));
const stripSchema = (source) => source.replace(/{%\s*schema\s*%}[\s\S]*?{%\s*endschema\s*%}/g, '');

function createEngine(globals = {}, localeData = null) {
  const dict = localeData || parseJson('locales/en.default.json');
  const engine = new Liquid({
    root: path.resolve(__dirname, '..', 'snippets'),
    extname: '.liquid',
    globals
  });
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
  engine.registerTag('form', {
    parse(token, remain) {
      this.args = token.args;
      this.templates = [];
      const stream = this.liquid.parser.parseStream(remain);
      stream
        .on('tag:endform', () => stream.stop())
        .on('template', (tpl) => this.templates.push(tpl))
        .start();
    },
    *render(ctx, emitter) {
      emitter.write('<form>');
      yield this.liquid.renderer.renderTemplates(this.templates, ctx, emitter);
      emitter.write('</form>');
    }
  });
  engine.registerTag('style', {
    parse(_token, remain) {
      this.templates = [];
      const stream = this.liquid.parser.parseStream(remain);
      stream
        .on('tag:endstyle', () => stream.stop())
        .on('template', (tpl) => this.templates.push(tpl))
        .start();
    },
    *render(ctx, emitter) {
      emitter.write('<style>');
      yield this.liquid.renderer.renderTemplates(this.templates, ctx, emitter);
      emitter.write('</style>');
    }
  });
  engine.registerFilter('t', (key) => key.split('.').reduce((o, k) => o?.[k], dict) || key);
  engine.registerFilter('money', (n) => `$${(Number(n || 0) / 100).toFixed(2)}`);
  engine.registerFilter('money_with_currency', (n) => `$${(Number(n || 0) / 100).toFixed(2)} CAD`);
  engine.registerFilter('json', (v) => JSON.stringify(v ?? null));
  engine.registerFilter('asset_url', (v) => `/assets/${v}`);
  engine.registerFilter('stylesheet_tag', (url) => `<link rel="stylesheet" href="${url}">`);
  engine.registerFilter('image_url', (v) => (typeof v === 'string' ? v : v?.src || 'https://melato.ca/cdn/shop/test.jpg'));
  engine.registerFilter('image_tag', (url, ...pairs) => {
    const args = Object.fromEntries(pairs.filter(Array.isArray));
    const attrs = [`src="${url}"`];
    if (args.class) attrs.push(`class="${args.class}"`);
    if (args.alt !== undefined && args.alt !== null) attrs.push(`alt="${args.alt}"`);
    if (args['aria-hidden']) attrs.push(`aria-hidden="${args['aria-hidden']}"`);
    return `<img ${attrs.join(' ')}>`;
  });
  engine.registerFilter('payment_type_svg_tag', (t) => `<svg data-payment="${t}"></svg>`);
  engine.registerFilter('pluralize', (count, singular, plural) => (Number(count) === 1 ? singular : plural));
  return engine;
}

test('P1-COLL-FILTER-OVERLAY: filter drawer stacks above #drip-overlay and deduplicates taxonomy labels', () => {
  const filtersJs = read('assets/melato-collection-filters.js');
  assert.match(filtersJs, /classList\.add\('melato-filter-drawer-open'\)/);
  assert.match(filtersJs, /classList\.remove\('melato-filter-drawer-open'\)/);

  const visibilityCss = read('assets/melato-visibility-fixes-202611.css');
  assert.match(visibilityCss, /body\.melato-filter-drawer-open\s+\.melato-utility-layer\s*\{[^}]*z-index:\s*2147482000\s*!important/);

  const mainCol = read('sections/main-collection.liquid');
  assert.match(mainCol, /\.melato-filter-drawer\{[^}]*z-index:2147483500/);
  const houseCol = read('assets/melato-house-collection.css');
  assert.match(houseCol, /body\.template-collection\s+\.melato-filter-drawer\s*\{[^}]*z-index:\s*2147483500\s*!important/);

  const coreJs = read('assets/melato-core.js');
  const dom = new JSDOM(`<!doctype html><html><body class="template-collection">
    <div id="melato-filter-drawer">
      <div class="melato-filter-group" data-filter-group="filter.p.t.category">
        <label class="melato-filter-option"><input type="checkbox" name="filter.p.t.category" value="aa-1-25-9-2" data-filter-input><span>Bodysuits</span></label>
        <label class="melato-filter-option"><input type="checkbox" name="filter.p.t.category" value="aa-1-4" data-filter-input><span>Dresses</span></label>
        <label class="melato-filter-option"><input type="checkbox" name="filter.p.t.category" value="aa-1-15" data-filter-input><span>Skirts</span></label>
        <label class="melato-filter-option"><input type="checkbox" name="filter.p.t.category" value="aa-1-13-6" data-filter-input><span>Shirts</span></label>
        <label class="melato-filter-option"><input type="checkbox" name="filter.p.t.category" value="aa-1-13-8__aa-1-25-9-7" data-filter-input><span>T-Shirts</span></label>
        <label class="melato-filter-option"><input type="checkbox" name="filter.p.t.category" value="hb-3-2-8-3" data-filter-input><span>Eaux de Parfum</span></label>
      </div>
    </div>
  </body></html>`, { url: 'https://melato.ca/collections/all', runScripts: 'outside-only' });

  dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  dom.window.requestAnimationFrame = (cb) => cb();
  dom.window.eval(coreJs);
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  const visibleLabels = Array.from(dom.window.document.querySelectorAll('#melato-filter-drawer .melato-filter-option'))
    .filter((row) => !row.hidden)
    .map((row) => row.querySelector('span').textContent.trim());

  assert.deepEqual(visibleLabels, ['Eve’s Wardrobe', 'Tops', 'Eaux de Parfum']);
  assert.equal(visibleLabels.includes('T-Tops'), false);

  const topsCheckbox = dom.window.document.querySelector('input[value="aa-1-13-6"]');
  topsCheckbox.checked = true;
  topsCheckbox.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  assert.equal(dom.window.document.querySelector('input[value="aa-1-13-8__aa-1-25-9-7"]').checked, true);
  dom.window.close();
});

test('P1-PDP-MOBILE-STICKY-ATC-CHAT-OVERLAP: consolidates to one launcher and clears mobile sticky ATC', () => {
  const visibilityCss = read('assets/melato-visibility-fixes-202611.css');
  assert.match(visibilityCss, /body\.melato-external-chat-present\s+#melato-ai-concierge\s*\{[^}]*display:\s*none\s*!important/);
  assert.match(visibilityCss, /#ShopifyChat[\s\S]*bottom:\s*calc\(96px\s*\+\s*env\(safe-area-inset-bottom,\s*0px\)\)\s*!important/);
  assert.match(visibilityCss, /#bv-chat-frame[\s\S]*bottom:\s*calc\(96px\s*\+\s*env\(safe-area-inset-bottom,\s*0px\)\)\s*!important/);
  assert.match(visibilityCss, /body\.melato-cart-open\s+#ShopifyChat[\s\S]*pointer-events:\s*none\s*!important/);

  const conciergeJs = read('assets/melato-ai-concierge-widget.js');
  const dom = new JSDOM('<!doctype html><html><body><iframe id="ShopifyChat"></iframe></body></html>', {
    url: 'https://melato.ca/products/bent-nass-velour-track-jackets',
    runScripts: 'outside-only'
  });
  dom.window.eval(conciergeJs);
  dom.window.MelatoAI.createWidget();
  assert.equal(dom.window.document.body.classList.contains('melato-external-chat-present'), true);
  dom.window.close();
});

test('P2-HEADER-BAG-OVERFLOW & P2-CART-EMPTY-GRID-AND-DRAWER-THUMB: bag pill auto-width, 2-col empty trust grid, 240px drawer thumb', () => {
  const coreCss = read('assets/melato-core.css');
  assert.doesNotMatch(coreCss, /,a\[href="\/cart"\],a\[href\*="\/cart"\]/);

  const headerLiquid = read('sections/melato-header.liquid');
  assert.match(headerLiquid, /#mxh-\{\{\s*section\.id\s*\}\}\s+\.mxh__bag\s*\{[^}]*width:\s*auto\s*!important/);
  assert.match(headerLiquid, /#mxh-\{\{\s*section\.id\s*\}\}\s+\.mxh__text-btn\s*\{[^}]*white-space:\s*nowrap/);

  const houseCss = read('assets/melato-house.css');
  assert.match(houseCss, /\.melato-house-header\s+\.mxh__bag\s*\{[^}]*width:\s*auto/);

  const mainCart = read('sections/main-cart.liquid');
  assert.match(mainCart, /\.melato-empty-cart__trust\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.doesNotMatch(mainCart, /\.melato-empty-cart__trust\{[^}]*repeat\(3,/);

  const cartDrawer = read('snippets/cart-drawer.liquid');
  assert.match(cartDrawer, /\.cart-drawer\{[^}]*z-index:2147483500/);
  assert.match(cartDrawer, /\.cart-drawer__view-cart\{[^}]*white-space:nowrap/);

  const cartJs = read('assets/melato-cart-drawer.js');
  assert.match(cartJs, /function sizedCartImageUrl\(/);
  assert.match(cartJs, /searchParams\.set\('width', String\(width\)\)/);
});

test('P2-HOME-CONTRAST-AND-ALT-TEXT & mobile announcement: hero h2 light ink, wishlist contrast, non-empty card alts, active announcement', async () => {
  const homeConv = read('sections/melato-home-conversion.liquid');
  assert.match(homeConv, /#MelatoHomeClean-\{\{\s*section\.id\s*\}\}\s+h2\{[^}]*color:#f5f1e8!important/);
  assert.match(homeConv, /aria-hidden:\s*'true'/);
  assert.doesNotMatch(homeConv, /melato-ann__item:first-child/);

  const visibilityCss = read('assets/melato-visibility-fixes-202611.css');
  assert.match(visibilityCss, /\.melato-home-clean\s+\.melato-home-clean__header\s+h2[\s\S]*color:\s*#f5f1e8\s*!important/);
  assert.match(visibilityCss, /html\s+body\s+\.product-card__wishlist\s*\{[^}]*color:\s*#f5f1e8\s*!important/);
  assert.doesNotMatch(visibilityCss, /melato-ann__item:first-child/);
  assert.match(visibilityCss, /\.melato-ann__item:not\(\[hidden\]\):not\(\[aria-hidden="true"\]\)/);

  const cardEngine = createEngine({
    settings: { card_image_ratio: 'portrait', card_hover_second_image: true, card_swatch_style: 'square' },
    template: { name: 'index' }
  });
  const cardHtml = await cardEngine.parseAndRender(read('snippets/product-card.liquid'), {
    product: {
      id: 101,
      title: 'Purljury Knit Dress',
      url: '/products/purljury-knit-dress',
      available: true,
      price: 24500,
      tags: [],
      featured_image: { src: 'front.jpg', alt: '   ' },
      images: [{ src: 'front.jpg', alt: '   ' }, { src: 'back.jpg', alt: '' }],
      options_by_name: {},
      selected_or_first_available_variant: { price: 24500 }
    }
  });
  assert.doesNotMatch(cardHtml, /alt=""/);
  assert.match(cardHtml, /class="product-card__img product-card__img--primary"[^>]*alt="Purljury Knit Dress"/);
  assert.match(cardHtml, /class="product-card__img product-card__img--secondary"[^>]*alt="Purljury Knit Dress"/);
});

test('P2-PDP-COORDINATED-SET-AND-DUPLICATE-SPEC & escaping: deduplicates legacy Bent Nass blocks and prevents &amp;amp;', async () => {
  const jacketProduct = {
    id: 701,
    handle: 'bent-nass-velour-track-jackets',
    title: 'Bent Nass Velour Track Jacket',
    type: 'Track Jacket',
    url: '/products/bent-nass-velour-track-jackets',
    available: true,
    price: 34500,
    tags: [],
    has_only_default_variant: false,
    featured_image: { src: 'jacket.jpg', alt: '' },
    featured_media: { id: 10, media_type: 'image', alt: '', preview_image: { src: 'jacket.jpg' } },
    media: [{ id: 10, media_type: 'image', alt: '', preview_image: { src: 'jacket.jpg' } }],
    options_with_values: [{ name: 'Sizes', position: 1, selected_value: 'S', values: ['L', 'S', 'XS', 'M', 'XL'] }],
    variants: [
      { id: 1, title: 'L', option1: 'L', price: 34500, available: true },
      { id: 2, title: 'S', option1: 'S', price: 34500, available: true },
      { id: 3, title: 'XS', option1: 'XS', price: 34500, available: false },
      { id: 4, title: 'M', option1: 'M', price: 34500, available: true },
      { id: 5, title: 'XL', option1: 'XL', price: 34500, available: false }
    ],
    selected_or_first_available_variant: { id: 2, title: 'S', option1: 'S', price: 34500, available: true },
    description: [
      '<p>Precision-cut black silk velvet track jacket.</p>',
      '<h3>FABRIC &amp; COMPOSITION</h3><p>100% silk velvet</p>',
      '<h3>FIT &amp; SIZE GUIDE</h3><p>Unisex oversized fit</p>',
      '<h3>MANUFACTURING</h3><p>Single-layer precision cutting</p>',
      '<h3>PACKAGING</h3><p>Black Melato dust bag</p>'
    ].join(''),
    metafields: {
      custom: {
        material_composition: { value: '100% silk velvet, 22 momme' },
        fit_notes: { value: 'Unisex oversized fit' },
        care_instructions: { value: 'Dry clean only' },
        construction: { value: ['Oversized raglan silhouette'] }
      },
      reviews: {}
    }
  };

  const engine = createEngine({
    shop: { name: 'Melato', currency: 'CAD', enabled_payment_types: [] },
    request: { locale: { iso_code: 'en' }, path: '/products/bent-nass-velour-track-jackets' },
    template: { name: 'product' },
    product: jacketProduct,
    section: { id: 'pdp-main', settings: {} }
  });
  const html = await engine.parseAndRender(stripSchema(read('sections/melato-product-page-rebuild.liquid')), {});
  assert.doesNotMatch(html, /<summary>FABRIC &amp; COMPOSITION<\/summary>/i);
  assert.doesNotMatch(html, /<summary>FIT &amp; SIZE GUIDE<\/summary>/i);
  assert.doesNotMatch(html, /<summary>MANUFACTURING<\/summary>/i);
  assert.match(html, /<summary>PACKAGING<\/summary>/i);
  const renderedSizes = [...html.matchAll(/<input type="radio" name="options\[Sizes\]" value="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(renderedSizes, ['XS', 'S', 'M', 'L', 'XL']);

  const entityProduct = {
    ...jacketProduct,
    id: 702,
    handle: 'hook-eye-test',
    description: '<h3>Fit</h3><p>Hook &amp; eye closure</p><h3>Construction</h3><p>Hand-finished &amp; piped</p>',
    metafields: { custom: {}, reviews: {} }
  };
  const entityEngine = createEngine({
    shop: { name: 'Melato', currency: 'CAD', enabled_payment_types: [] },
    request: { locale: { iso_code: 'en' }, path: '/products/hook-eye-test' },
    template: { name: 'product' },
    product: entityProduct,
    section: { id: 'pdp-main', settings: {} }
  });
  const entityHtml = await entityEngine.parseAndRender(stripSchema(read('sections/melato-product-page-rebuild.liquid')), {});
  assert.match(entityHtml, /Hook &amp; eye closure/);
  assert.match(entityHtml, /Hand-finished &amp; piped/);
  assert.doesNotMatch(entityHtml, /&amp;amp;/);
});

test('P1-LOC-FR-AND-HREFLANG-INCOMPLETE: translates merchandising headings, PDP specs, footer switcher, templates, and JSON-LD', async () => {
  const merchSource = stripSchema(read('sections/melato-pdp-contextual-merchandising.liquid'));
  const merchEngine = createEngine({
    request: { locale: { iso_code: 'fr' } },
    product: { id: 1, type: 'Eau de Parfum', tags: [], metafields: { custom: {} } },
    collections: {
      'new-arrivals': { title: 'New Arrivals', url: '/fr/collections/new-arrivals', products_count: 1, products: [{ id: 2, available: true, title: 'Item', url: '/fr/products/item', price: 10000 }] },
      accessories: { title: 'Accessories', url: '/fr/collections/accessories', products_count: 1, products: [{ id: 3, available: true, title: 'Acc', url: '/fr/products/acc', price: 9000 }] }
    },
    section: { id: 'merch', settings: {} }
  });
  const merchHtml = await merchEngine.parseAndRender(merchSource, {});
  assert.match(merchHtml, />Nouveautés</);
  assert.match(merchHtml, />Accessoires</);
  assert.match(merchHtml, />Tout voir</);

  const outFilterEngine = createEngine({
    shop: { enabled_payment_types: ['visa', 'mb_way'] },
    localization: { country: { iso_code: 'CA' } },
    cart: { currency: { iso_code: 'CAD' } },
    request: { locale: { iso_code: 'fr' }, path: '/fr/products/silk-bloom-eau-de-parfum' },
    template: { name: 'product' },
    product: { id: 8, handle: 'silk-bloom-eau-de-parfum', title: 'Silk Bloom Eau de Parfum', type: 'Eau de Parfum', options: [], tags: [], metafields: { custom: {}, reviews: {} } }
  });
  const frPdpOut = await outFilterEngine.parseAndRender(read('snippets/melato-rendered-output-filters.liquid'), {
    html: '<details><summary>FRAGRANCE PROFILE</summary></details><details><summary>NOTE STRUCTURE</summary></details><details><summary>PRODUCT DETAILS</summary></details>',
    context: 'main'
  });
  assert.match(frPdpOut, /<summary>Profil olfactif<\/summary>/);
  assert.match(frPdpOut, /<summary>Structure des notes<\/summary>/);
  assert.match(frPdpOut, /<summary>Détails du produit<\/summary>/);

  const frDict = parseJson('locales/fr.json');
  const footerEngine = createEngine({
    shop: { name: 'Melato', enabled_payment_types: ['visa', 'mb_way'] },
    localization: {
      language: { iso_code: 'fr' },
      country: { iso_code: 'CA' },
      available_languages: [
        { iso_code: 'en', endonym_name: 'English' },
        { iso_code: 'fr', endonym_name: 'français' },
        { iso_code: 'ar', endonym_name: 'العربية' }
      ]
    },
    cart: { currency: { iso_code: 'CAD' } },
    routes: { root_url: '/fr', all_products_collection_url: '/fr/collections/all' },
    request: { locale: { iso_code: 'fr' } },
    linklists: {},
    section: { id: 'footer', settings: {} }
  }, frDict);
  const footerHtml = await footerEngine.parseAndRender(stripSchema(read('sections/melato-footer.liquid')), {});
  assert.match(footerHtml, /name="locale_code"/);
  assert.doesNotMatch(footerHtml, /value="ar"/);
  assert.doesNotMatch(footerHtml, /data-payment="mb_way"/);
});
