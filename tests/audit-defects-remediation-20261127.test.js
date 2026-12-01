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
      while (remain.length && remain.shift().name !== 'enddoc') {}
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

test('MEL-CONV-MOBILE-STICKY-CTA-OVERLAP: chat launchers do not overlap each other, drawers, or mobile sticky ATC', () => {
  const visibilityCss = read('assets/melato-visibility-fixes-202611.css');
  assert.match(visibilityCss, /body:has\(#bv-chat-frame\)\s+#melato-ai-concierge[\s\S]*bottom:\s*112px/);
  assert.match(visibilityCss, /body\.melato-cart-open\s+#bv-chat-frame[\s\S]*pointer-events:\s*none\s*!important/);
  assert.match(visibilityCss, /body\.template-product:has\(\.pdp-sticky-atc\.is-visible\)\s+#bv-chat-frame[\s\S]*bottom:\s*calc\(96px/);
  assert.match(visibilityCss, /body\.template-product:has\(\.pdp-sticky-atc\.is-visible\):has\(#bv-chat-frame\)\s+#melato-ai-concierge[\s\S]*bottom:\s*calc\(188px/);

  const cartLiquid = read('snippets/cart-drawer.liquid');
  assert.match(cartLiquid, /\.cart-drawer\{[^}]*z-index:2147483500/);
  assert.match(cartLiquid, /\.cart-drawer__view-cart\{[^}]*width:100%/);

  const conciergeJs = read('assets/melato-ai-concierge-widget.js');
  const dom = new JSDOM('<!doctype html><html><body><iframe id="bv-chat-frame"></iframe></body></html>', {
    url: 'https://melato.ca/products/hot-pursuit-panel-track-jacket',
    runScripts: 'outside-only'
  });
  dom.window.eval(conciergeJs);
  dom.window.MelatoAI.createWidget();
  assert.equal(dom.window.document.body.classList.contains('melato-bv-chat-present'), true);
  dom.window.close();
});

test('MEL-PRES-DESKTOP-BAG-PILL-CLIPPING: header bag pill is auto-width and not constrained to 42px', () => {
  const coreCss = read('assets/melato-core.css');
  assert.doesNotMatch(coreCss, /,a\[href="\/cart"\],a\[href\*="\/cart"\]/);

  const headerLiquid = read('sections/melato-header.liquid');
  assert.match(headerLiquid, /#mxh-\{\{\s*section\.id\s*\}\}\s+\.mxh__bag\s*\{[^}]*width:\s*auto\s*!important/);

  const houseCss = read('assets/melato-house.css');
  assert.match(houseCss, /\.melato-house-header\s+\.mxh__bag\s*\{[^}]*width:\s*auto/);
});

test('MEL-NAV-DUPLICATE-CATEGORY-FILTERS: taxonomy filter labels deduplicate without T-Tops corruption and drawer clears overlay', async () => {
  const coreJs = read('assets/melato-core.js');
  const dom = new JSDOM(`<!doctype html><html><body class="template-collection">
    <div id="melato-filter-drawer">
      <div class="melato-filter-group" data-filter-group="filter.p.t.category">
        <label class="melato-filter-option"><input type="checkbox" name="filter.p.t.category" value="aa-1-25-9-2" data-filter-input><span>Bodysuits</span></label>
        <label class="melato-filter-option"><input type="checkbox" name="filter.p.t.category" value="aa-1-4" data-filter-input><span>Dresses</span></label>
        <label class="melato-filter-option"><input type="checkbox" name="filter.p.t.category" value="aa-1-15" data-filter-input><span>Skirts</span></label>
        <label class="melato-filter-option"><input type="checkbox" name="filter.p.t.category" value="aa-1-13-6" data-filter-input><span>Shirts</span></label>
        <label class="melato-filter-option"><input type="checkbox" name="filter.p.t.category" value="aa-1-13-8__aa-1-25-9-7" data-filter-input><span>T-Shirts</span></label>
        <label class="melato-filter-option"><input type="checkbox" name="filter.p.t.category" value="aa-1-1-7-5__aa-1-10-2-12" data-filter-input><span>Track Jackets</span></label>
        <label class="melato-filter-option"><input type="checkbox" name="filter.p.t.category" value="aa-1-1-1-6" data-filter-input><span>Track Pants</span></label>
        <label class="melato-filter-option"><input type="checkbox" name="filter.p.t.category" value="hb-3-2-8-3" data-filter-input><span>Eaux de Parfum</span></label>
      </div>
    </div>
  </body></html>`, { url: 'https://melato.ca/collections/new-arrivals', runScripts: 'outside-only' });

  dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  dom.window.requestAnimationFrame = (cb) => cb();
  dom.window.eval(coreJs);
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  const visibleLabels = Array.from(dom.window.document.querySelectorAll('#melato-filter-drawer .melato-filter-option'))
    .filter((row) => !row.hidden)
    .map((row) => row.querySelector('span').textContent.trim());

  assert.deepEqual(visibleLabels, ['Eve’s Wardrobe', 'Tops', 'Tracksuits', 'Eaux de Parfum']);
  assert.equal(visibleLabels.includes('T-Tops'), false);

  const topsCheckbox = dom.window.document.querySelector('input[value="aa-1-13-6"]');
  topsCheckbox.checked = true;
  topsCheckbox.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  assert.equal(dom.window.document.querySelector('input[value="aa-1-13-8__aa-1-25-9-7"]').checked, true);
  dom.window.close();

  const mainCol = read('sections/main-collection.liquid');
  assert.match(mainCol, /\.melato-filter-drawer\{[^}]*z-index:2147483500/);
  assert.match(mainCol, /\.melato-collection-hero\{[^}]*min-height:320px;height:auto;display:flex;align-items:flex-end/);
});

test('MEL-A11Y-MISSING-ALT-TEXT-AND-SUBNAV-CLIPPING: zero empty alts on cards/hero, unclipped mobile ann bar, clean JSON-LD, CA payment icons', async () => {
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
      featured_image: { src: 'front.jpg', alt: 'Purljury Knit Dress Front' },
      images: [{ src: 'front.jpg', alt: 'Purljury Knit Dress Front' }, { src: 'back.jpg', alt: '' }],
      options_by_name: {},
      selected_or_first_available_variant: { price: 24500 }
    }
  });
  assert.doesNotMatch(cardHtml, /alt=""/);
  assert.match(cardHtml, /class="product-card__img product-card__img--secondary"[^>]*alt="Purljury Knit Dress"/);

  const homeConv = read('sections/melato-home-conversion.liquid');
  assert.match(homeConv, /melato-home-clean__media"\s+aria-hidden="true"/);
  assert.match(homeConv, /aria-hidden:\s*'true'/);

  const annBar = read('sections/melato-announcement-bar.liquid');
  assert.match(annBar, /@media\(max-width:749px\)\{[^}]*#melato-announcement-bar\{height:auto!important/);

  const jsonldEngine = createEngine({
    shop: { name: 'Melato', url: 'https://melato.ca' },
    routes: { search_url: '/search' },
    request: { locale: { iso_code: 'en' }, path: '/', origin: 'https://melato.ca' },
    template: { name: 'index' },
    canonical_url: 'https://melato.ca/',
    page_title: 'Melato | Premium Designer Apparel | Retro &amp; Modern Curated Collections',
    page_description: ''
  });
  const jsonldOut = await jsonldEngine.parseAndRender(read('snippets/melato-global-jsonld.liquid'), {});
  assert.doesNotMatch(jsonldOut, /&amp;/);
  assert.match(jsonldOut, /Retro & Modern Curated Collections/);

  const baseFilterEngine = createEngine({
    shop: { enabled_payment_types: ['visa', 'master', 'mb_way', 'bancontact'] },
    localization: { country: { iso_code: 'CA' } },
    cart: { currency: { iso_code: 'CAD' } },
    request: { locale: { iso_code: 'en' }, path: '/products/test' },
    template: { name: 'product' },
    product: { id: 1, handle: 'test', title: 'Test', type: 'Jacket', options: [], tags: [], metafields: { custom: {}, reviews: {} } }
  });
  const pdpFiltered = await baseFilterEngine.parseAndRender(read('snippets/melato-rendered-output-filters-base.liquid'), {
    html: '<form><button>Add</button></form>',
    context: 'main'
  });
  assert.match(pdpFiltered, /data-payment="visa"/);
  assert.doesNotMatch(pdpFiltered, /data-payment="mb_way"/);
  assert.doesNotMatch(pdpFiltered, /data-payment="bancontact"/);
});

test('MEL-SEO-LOCALE-UNTRANSLATED-AR-AND-FR-GAPS: footer renders EN/FR locale switcher excluding AR and translates FR templates', async () => {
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
  assert.match(footerHtml, /value="en"/);
  assert.match(footerHtml, /value="fr"/);
  assert.doesNotMatch(footerHtml, /value="ar"/);
  assert.doesNotMatch(footerHtml, /data-payment="mb_way"/);

  const shipEngine = createEngine({ request: { locale: { iso_code: 'fr' } } });
  const shipHtml = await shipEngine.parseAndRender(read('templates/page.shipping-returns.liquid'), { page: { content: '<h1>Shipping & Returns</h1><p>Body</p>' } });
  assert.match(shipHtml, /Livraison et retours/);

  const outFilterEngine = createEngine({
    shop: { enabled_payment_types: [] },
    localization: { country: { iso_code: 'CA' } },
    cart: { currency: { iso_code: 'CAD' } },
    request: { locale: { iso_code: 'fr' }, path: '/fr/products/purljury-knit-dress' },
    template: { name: 'product' },
    product: { id: 2, handle: 'purljury-knit-dress', title: 'Purljury Knit Dress', type: 'Dress', options: [], tags: [], metafields: { custom: {}, reviews: {} } }
  });
  const frPdpHtml = await outFilterEngine.parseAndRender(read('snippets/melato-rendered-output-filters.liquid'), {
    html: '<details><summary>Details</summary></details><details><summary>GARMENT MEASUREMENTS (CM)</summary></details>',
    context: 'main'
  });
  assert.match(frPdpHtml, /<summary>Détails<\/summary>/);
  assert.match(frPdpHtml, /<summary>Mesures du vêtement \(cm\)<\/summary>/);
});
