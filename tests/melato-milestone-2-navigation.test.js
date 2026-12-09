/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Milestone 2 — navigation and product discovery.
 * Guards the discovery rail, mobile search access, product-only search,
 * collection filter drawer closing, PDP back-to-results and the palette fix.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Liquid } = require('liquidjs');
const { JSDOM } = require('jsdom');
const { rootedFiles } = require('../scripts/rooted-files.cjs');

const repo = path.resolve(__dirname, '..');
const repoFiles = rootedFiles(repo);
const read = (file) => repoFiles.read(file, 'utf8');
const parseJson = (file) => JSON.parse(read(file).replace(/^\s*\/\*[\s\S]*?\*\/\s*/, ''));
const stripSchema = (source) => source.replace(/{%\s*schema\s*%}[\s\S]*?{%\s*endschema\s*%}/g, '');
const stripComments = (source) => source.replace(/\/\*[\s\S]*?\*\//g, '');

function createEngine(globals = {}, localeData = null) {
  const dict = localeData || parseJson('locales/en.default.json');
  const engine = new Liquid({
    root: path.join(repo, 'snippets'),
    extname: '.liquid',
    globals
  });
  engine.registerTag('doc', {
    parse(_token, remain) {
      while (remain.length && remain.shift().name !== 'enddoc') {}
    },
    render() { return ''; }
  });
  engine.registerTag('paginate', {
    parse(_token, remain) {
      this.templates = [];
      const stream = this.liquid.parser.parseStream(remain);
      stream
        .on('tag:endpaginate', () => stream.stop())
        .on('template', (tpl) => this.templates.push(tpl))
        .start();
    },
    *render(ctx, emitter) {
      yield this.liquid.renderer.renderTemplates(this.templates, ctx, emitter);
    }
  });
  engine.registerTag('form', {
    parse(_token, remain) {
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
  engine.registerFilter('script_tag', (url) => `<script src="${url}"></script>`);
  engine.registerFilter('image_url', (v) => (typeof v === 'string' ? v : v?.src || 'https://melato.ca/cdn/shop/test.jpg'));
  engine.registerFilter('image_tag', (url, ...pairs) => {
    const args = Object.fromEntries(pairs.filter(Array.isArray));
    const attrs = [`src="${url}"`];
    if (args.class) attrs.push(`class="${args.class}"`);
    if (args.alt !== undefined && args.alt !== null) attrs.push(`alt="${args.alt}"`);
    return `<img ${attrs.join(' ')}>`;
  });
  engine.registerFilter('payment_type_svg_tag', (t) => `<svg data-payment="${t}"></svg>`);
  engine.registerFilter('pluralize', (count, singular, plural) => (Number(count) === 1 ? singular : plural));
  engine.registerFilter('default_pagination', () => '');
  return engine;
}

function headerGlobals({ fr = false, menuLinks = [] } = {}) {
  const prefix = fr ? '/fr' : '';
  return {
    request: { locale: { iso_code: fr ? 'fr' : 'en', primary: !fr, root_url: prefix || '/' }, path: `${prefix}/` },
    shop: { name: 'Melato', customer_accounts_enabled: false },
    routes: {
      root_url: prefix || '/',
      search_url: `${prefix}/search`,
      cart_url: `${prefix}/cart`,
      all_products_collection_url: `${prefix}/collections/all`,
      account_url: `${prefix}/account`,
      account_login_url: `${prefix}/account/login`
    },
    customer: null,
    cart: { item_count: 0 },
    linklists: { 'main-menu': { links: menuLinks } },
    section: { id: 'header', settings: { show_account: true, menu: { links: menuLinks } } },
    settings: {}
  };
}

const drawerMenuLinks = [
  { title: 'New Arrivals', url: '/collections/new-arrivals', active: false, links: [] },
  { title: 'Tracksuits', url: '/collections/tracksuits', active: false, links: [] },
  { title: 'Jackets', url: '/collections/jackets', active: false, links: [] },
  { title: 'Pants', url: '/collections/pants', active: false, links: [] },
  { title: 'Accessories', url: '/collections/accessories', active: false, links: [] }
];

test('header discovery rail exposes OVUM, shop categories and the Living Lookbook', async () => {
  const engine = createEngine(headerGlobals({ menuLinks: drawerMenuLinks }));
  const html = await engine.parseAndRender(stripSchema(read('sections/melato-header.liquid')), {});
  const dom = new JSDOM(html);

  const discovery = dom.window.document.querySelector('[data-mxh-discovery]');
  assert.ok(discovery, 'drawer must render the discovery rail');

  const hrefs = Array.from(discovery.querySelectorAll('a')).map((a) => a.getAttribute('href'));
  assert.deepEqual(hrefs, [
    '/collections/ovum-before-the-world',
    '/collections/jackets',
    '/collections/pants',
    '/collections/tracksuits',
    '/pages/living-lookbook'
  ]);

  const labels = Array.from(discovery.querySelectorAll('a')).map((a) => a.textContent.trim());
  assert.deepEqual(labels, ['OVUM Chapter I', 'Jackets', 'Pants', 'Tracksuits', 'Living Lookbook']);
});

test('discovery rail and menu destination URLs keep the French locale prefix', async () => {
  const fr = parseJson('locales/fr.json');
  const frLinks = drawerMenuLinks.map((link) => ({ ...link, url: `/fr${link.url}` }));
  const engine = createEngine(headerGlobals({ fr: true, menuLinks: frLinks }), fr);
  const html = await engine.parseAndRender(stripSchema(read('sections/melato-header.liquid')), {});
  const dom = new JSDOM(html);

  const discoveryHrefs = Array.from(dom.window.document.querySelectorAll('[data-mxh-discovery] a')).map((a) => a.getAttribute('href'));
  assert.deepEqual(discoveryHrefs, [
    '/fr/collections/ovum-before-the-world',
    '/fr/collections/jackets',
    '/fr/collections/pants',
    '/fr/collections/tracksuits',
    '/fr/pages/living-lookbook'
  ]);

  const labels = Array.from(dom.window.document.querySelectorAll('[data-mxh-discovery] a')).map((a) => a.textContent.trim());
  assert.ok(labels.includes('OVUM Chapitre I'));
  assert.ok(labels.includes('Vestes'));
  assert.ok(labels.includes('Pantalons'));
  assert.ok(labels.includes('Lookbook interactif'));
});

test('header keeps search reachable on mobile and in the drawer', async () => {
  const engine = createEngine(headerGlobals({ menuLinks: drawerMenuLinks }));
  const html = await engine.parseAndRender(stripSchema(read('sections/melato-header.liquid')), {});

  assert.match(html, /data-mxh-search-open/);
  assert.match(html, /aria-controls="mxh-search-header"/);
  assert.match(html, /class="[^"]*melato-icon--search/);

  const mobileRules = html.slice(html.indexOf('@media (max-width: 749px)'));
  const mobileBlock = mobileRules.slice(0, mobileRules.indexOf('}\n  }') + 3);
  assert.doesNotMatch(mobileBlock, /\.mxh__search-btn[,{][^}]*display:\s*none/);
  assert.match(html, /mxh__search-btn \.mxh__search-label \{ display: none !important; \}/);
});

test('desktop discovery nav merges menu and discovery links without duplicates', async () => {
  const engine = createEngine(headerGlobals({ menuLinks: drawerMenuLinks }));
  const html = await engine.parseAndRender(stripSchema(read('sections/melato-header.liquid')), {});

  const dom = new JSDOM(html, { url: 'https://melato.test/collections/jackets', runScripts: 'outside-only', pretendToBeVisual: true });
  dom.window.eval(fs.readFileSync(path.join(repo, 'assets/melato-audit-nav-collections.js'), 'utf8'));
  await new Promise((resolve) => dom.window.requestAnimationFrame(() => resolve()));

  const nav = dom.window.document.querySelector('.mxh__desktop-nav');
  assert.ok(nav, 'desktop discovery nav must be generated after the header bar');

  const hrefs = Array.from(nav.querySelectorAll('a')).map((a) => a.getAttribute('href'));
  assert.ok(hrefs.length <= 8, `desktop nav must stay capped, received ${hrefs.length}`);
  assert.equal(new Set(hrefs).size, hrefs.length, 'desktop nav must not duplicate destinations');
  assert.ok(hrefs.includes('/collections/ovum-before-the-world'));
  assert.ok(hrefs.includes('/pages/living-lookbook'));

  const current = nav.querySelector('a[aria-current="page"]');
  assert.equal(current?.getAttribute('href'), '/collections/jackets');
  dom.window.close();
});

test('legacy orange header accent falls back to champagne', async () => {
  const globals = headerGlobals({ menuLinks: drawerMenuLinks });
  globals.section.settings.accent_color = '#ffc371';
  const engine = createEngine(globals);
  const html = await engine.parseAndRender(stripSchema(read('sections/melato-header.liquid')), {});

  assert.match(html, /--mxh-accent: #D8C7A7/);
  assert.doesNotMatch(html, /--mxh-accent: #ffc371/i);
});

test('search requests product results only and escapes result URLs', () => {
  const source = read('sections/melato-main-search.liquid');
  assert.match(source, /<input type="hidden" name="type" value="product">/);
  assert.match(source, /href="\{\{ item\.url \| escape \}\}"/);
  assert.doesNotMatch(source, /href="\{\{ item\.url \}\}"/);
});

test('search no-results recovery routes back to the campaign and the lookbook', async () => {
  const engine = createEngine({
    ...headerGlobals(),
    search: { performed: true, terms: 'zzzz', results_count: 0, results: [] }
  });
  const html = await engine.parseAndRender(stripSchema(read('sections/melato-main-search.liquid')), {});
  const dom = new JSDOM(html);

  const empty = dom.window.document.querySelector('[data-search-recovery]');
  assert.ok(empty, 'empty state must render a recovery block');
  const hrefs = Array.from(empty.querySelectorAll('a')).map((a) => a.getAttribute('href'));
  assert.ok(hrefs.includes('/collections/ovum-before-the-world'));
  assert.ok(hrefs.includes('/pages/living-lookbook'));
  assert.ok(hrefs.includes('/collections/new-arrivals'));
  assert.ok(hrefs.includes('/collections/all'));

  const fr = parseJson('locales/fr.json');
  const frEngine = createEngine({
    ...headerGlobals({ fr: true }),
    search: { performed: true, terms: 'zzzz', results_count: 0, results: [] }
  }, fr);
  const frHtml = await frEngine.parseAndRender(stripSchema(read('sections/melato-main-search.liquid')), {});
  const frDom = new JSDOM(frHtml);
  const frHrefs = Array.from(frDom.window.document.querySelectorAll('[data-search-recovery] a')).map((a) => a.getAttribute('href'));
  assert.ok(frHrefs.includes('/fr/collections/ovum-before-the-world'));
  assert.ok(frHrefs.includes('/fr/pages/living-lookbook'));
});

test('collection filter drawer closes cleanly with a labelled overlay and inert state', async () => {
  const engine = createEngine({
    ...headerGlobals(),
    template: { name: 'collection' },
    collection: {
      handle: 'ovum-before-the-world',
      title: 'First Skin',
      url: '/collections/ovum-before-the-world',
      products_count: 0,
      sort_by: 'manual',
      default_sort_by: 'manual',
      filters: [],
      products: [],
      description: ''
    },
    section: {
      id: 'main',
      settings: { enable_filtering: true, enable_sorting: true, columns_desktop: 4, columns_mobile: 2, products_per_page: 24 }
    }
  });
  const html = await engine.parseAndRender(stripSchema(read('sections/main-collection.liquid')), {});
  const dom = new JSDOM(html);

  const drawer = dom.window.document.querySelector('[data-filter-drawer]');
  const overlay = dom.window.document.querySelector('[data-filter-overlay]');
  assert.ok(drawer, 'filter drawer must render');
  assert.ok(overlay, 'filter drawer needs a dedicated overlay');
  assert.equal(drawer.getAttribute('aria-hidden'), 'true');
  assert.ok(drawer.hasAttribute('inert'), 'closed drawer must be inert');
  assert.equal(overlay.getAttribute('aria-hidden'), 'true');

  const script = read('assets/melato-collection-filters.js');
  assert.match(script, /querySelector\('\[data-filter-overlay\]'\)\s*\|\|\s*document\.getElementById\('drip-overlay'\)/);
  assert.match(script, /drawer\.removeAttribute\('inert'\)/);
  assert.match(script, /drawer\.setAttribute\('inert', ''\)/);
  assert.match(script, /overlay\.setAttribute\('aria-hidden', 'false'\)/);
  assert.match(script, /overlay\.setAttribute\('aria-hidden', 'true'\)/);
});

test('product page returns visitors to the collection results they came from', async () => {
  const engine = createEngine({
    ...headerGlobals(),
    request: { locale: { iso_code: 'en', primary: true, root_url: '/' }, path: '/products/public-f1-leather-jacket' },
    template: { name: 'product' },
    collection: { handle: 'ovum-before-the-world', title: 'OVUM Chapter I', url: '/collections/ovum-before-the-world' },
    product: {
      id: 9001,
      title: 'Public F1 Leather Jacket',
      handle: 'public-f1-leather-jacket',
      url: '/products/public-f1-leather-jacket',
      type: 'Jacket',
      description: '',
      price: 89000,
      compare_at_price: null,
      available: true,
      tags: [],
      options: [],
      options_with_values: [],
      variants: [{ id: 1, title: 'Default', available: true, price: 89000, compare_at_price: null, options: ['Default'], featured_image: null }],
      selected_or_first_available_variant: { id: 1, title: 'Default', available: true, price: 89000, compare_at_price: null, options: ['Default'], featured_image: null },
      media: [],
      images: [],
      featured_media: null,
      featured_image: null,
      metafields: { custom: {} },
      collections: [{ handle: 'ovum-before-the-world', title: 'OVUM Chapter I', url: '/collections/ovum-before-the-world' }]
    },
    section: { id: 'pdp', settings: {} },
    settings: {}
  });
  const html = await engine.parseAndRender(stripSchema(read('sections/melato-product-page-rebuild.liquid')), {});

  assert.match(html, /class="pdp-crumb"/);
  assert.match(html, /data-pdp-back-to-results/);
  assert.match(html, /href="\/collections\/ovum-before-the-world"/);
  assert.match(html, /Back to results/);
  assert.match(html, /aria-current="page"/);

  const source = read('sections/melato-product-page-rebuild.liquid');
  assert.match(source, /referrer\.pathname/);
  assert.match(source, /\/collections\(\\\/\|\$\)/);
});

test('legacy burnt-orange palette values are replaced with the Melato palette', () => {
  const settings = stripComments(read('config/settings_data.json'));
  assert.doesNotMatch(settings, /#ff8f6c|#ff4c0a|#ffd9a5|#ffcf8d|#ffc371/i);
  assert.match(settings, /"color_accent": "#D8C7A7"/);
  assert.match(settings, /"accent_color": "#D8C7A7"/);

  const core = read('assets/melato-core.css');
  assert.doesNotMatch(core, /#C04A10|#D8560F|#E07030/i);
  assert.match(core, /--m-orange:\s+#6B1D27/);
  assert.match(core, /--m-accent-text:\s+#D8C7A7/);
  assert.match(core, /--m-paper:\s+#F1EDE4/);

  // The old class-substring sweep painted the whole OVUM quick-add form orange.
  assert.doesNotMatch(core, /\[class\*="quick-add"\]/);
  assert.match(core, /button\[name="add"\]:not\(\.ovum-quick-add__button\):not\(\.pdp-atc\)/);
  assert.match(core, /\.ovum-campaign :focus-visible/);

  const dynamicBar = read('assets/melato-dynamic-bar.js');
  assert.doesNotMatch(dynamicBar, /#ff8f6c|#ffd9a5/);

  // Surfaces that render inside the campaign preview keep the palette too.
  assert.doesNotMatch(read('sections/complete-the-set.liquid'), /#c04a10/i);
  assert.doesNotMatch(read('sections/announcement-marquee.liquid'), /8fff00/i);
});
