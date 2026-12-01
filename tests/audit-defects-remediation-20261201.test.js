/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { Liquid } = require('liquidjs');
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

test('PDP-COPY-POLISH: Dopp Kit classifies as bags with Dimensions & Capacity and zero Fit Guide links', async () => {
  const doppProduct = {
    id: 501,
    handle: 'atlas-dopp-kit',
    title: 'Atlas Dopp Kit',
    type: 'Dopp Kit',
    url: '/products/atlas-dopp-kit',
    available: true,
    price: 6999,
    tags: [],
    has_only_default_variant: true,
    featured_image: { src: 'dopp.jpg', alt: 'Atlas Dopp Kit - Front' },
    featured_media: { id: 1, media_type: 'image', alt: 'Atlas Dopp Kit - Front', preview_image: { src: 'dopp.jpg' } },
    media: [{ id: 1, media_type: 'image', alt: 'Atlas Dopp Kit - Front', preview_image: { src: 'dopp.jpg' } }],
    options_with_values: [{ name: 'Size', position: 1, selected_value: 'OS', values: ['OS'] }],
    variants: [{ id: 5011, title: 'OS', option1: 'OS', price: 6999, available: true }],
    selected_or_first_available_variant: { id: 5011, title: 'OS', option1: 'OS', price: 6999, available: true },
    description: '<p>Structured nylon toiletry bag.</p>',
    metafields: {
      custom: {
        material_composition: { value: 'Water-resistant ballistic nylon' },
        fit_notes: { value: 'Compact travel toiletry format.' },
        care_instructions: { value: 'Wipe clean with damp cloth.' }
      },
      reviews: {}
    }
  };

  const enEngine = createEngine({
    shop: { name: 'Melato', currency: 'CAD', enabled_payment_types: [] },
    request: { locale: { iso_code: 'en' }, path: '/products/atlas-dopp-kit' },
    template: { name: 'product' },
    product: doppProduct,
    section: { id: 'pdp-main', settings: {} }
  });
  const htmlEn = await enEngine.parseAndRender(stripSchema(read('sections/melato-product-page-rebuild.liquid')), {});
  assert.match(htmlEn, /data-pdp-family="bags"/);
  assert.match(htmlEn, /<span>Dimensions &amp; Capacity<\/span>/);
  assert.doesNotMatch(htmlEn, /Melato Fit Guide/);
  assert.doesNotMatch(htmlEn, /<(?:a|button)[^>]*class="size-guide-trigger"/);

  const frDict = parseJson('locales/fr.json');
  const frEngine = createEngine({
    shop: { name: 'Melato', currency: 'CAD', enabled_payment_types: [] },
    request: { locale: { iso_code: 'fr' }, path: '/fr/products/atlas-dopp-kit' },
    template: { name: 'product' },
    product: doppProduct,
    section: { id: 'pdp-main', settings: {} }
  }, frDict);
  const htmlFr = await frEngine.parseAndRender(stripSchema(read('sections/melato-product-page-rebuild.liquid')), {});
  assert.match(htmlFr, /<span>Dimensions et capacité<\/span>/);
  assert.doesNotMatch(htmlFr, /Guide des tailles/);
});

test('PDP-SIZE-SORT: waist and alpha size pills render in ascending canonical order', async () => {
  const jeanProduct = {
    id: 502,
    handle: 'nuit-blanche-zip-flare-jean',
    title: 'Nuit Blanche Zip Flare Jean',
    type: 'Jeans',
    url: '/products/nuit-blanche-zip-flare-jean',
    available: false,
    price: 15999,
    tags: ['denim'],
    has_only_default_variant: false,
    featured_image: { src: 'jean.jpg', alt: 'Nuit Blanche Zip Flare Jean - Front' },
    featured_media: { id: 2, media_type: 'image', alt: 'Nuit Blanche Zip Flare Jean - Front', preview_image: { src: 'jean.jpg' } },
    media: [{ id: 2, media_type: 'image', alt: 'Nuit Blanche Zip Flare Jean - Front', preview_image: { src: 'jean.jpg' } }],
    options_with_values: [
      { name: 'Sizes', position: 1, selected_value: '38', values: ['38', '30', '32', '28', '34', '36', '40'] }
    ],
    variants: ['38', '30', '32', '28', '34', '36', '40'].map((s, idx) => ({
      id: 6000 + idx,
      title: s,
      option1: s,
      price: 15999,
      available: false
    })),
    selected_or_first_available_variant: { id: 6000, title: '38', option1: '38', price: 15999, available: false },
    description: '<p>Sculpted two-tone zip flare jean.</p>',
    metafields: { custom: {}, reviews: {} }
  };

  const engine = createEngine({
    shop: { name: 'Melato', currency: 'CAD', enabled_payment_types: [] },
    request: { locale: { iso_code: 'en' }, path: '/products/nuit-blanche-zip-flare-jean' },
    template: { name: 'product' },
    product: jeanProduct,
    section: { id: 'pdp-main', settings: {} }
  });
  const html = await engine.parseAndRender(stripSchema(read('sections/melato-product-page-rebuild.liquid')), {});
  const renderedSizes = [...html.matchAll(/<input type="radio" name="options\[Sizes\]" value="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(renderedSizes, ['28', '30', '32', '34', '36', '38', '40']);
});

test('PDP-CTS-ALT-AND-JSONLD: Complete the Set images emit fallback alts and Product JSON-LD decodes &amp;', async () => {
  const blazer = {
    id: 503,
    handle: 'red-tape-piped-blazer',
    title: 'Red Tape & Piped Blazer',
    type: 'Blazer',
    url: '/products/red-tape-piped-blazer',
    available: true,
    price: 22999,
    tags: [],
    has_only_default_variant: true,
    featured_image: { src: 'blazer.jpg', alt: '' },
    featured_media: { id: 3, media_type: 'image', alt: '', preview_image: { src: 'blazer.jpg' } },
    media: [{ id: 3, media_type: 'image', alt: '', preview_image: { src: 'blazer.jpg' } }],
    options_with_values: [{ name: 'Size', position: 1, selected_value: 'M', values: ['M'] }],
    variants: [{ id: 7001, title: 'M', option1: 'M', price: 22999, available: true }],
    selected_or_first_available_variant: { id: 7001, title: 'M', option1: 'M', price: 22999, available: true },
    description: '<p>Wool blazer.</p><h3>Fit &amp; dimensions</h3><p>Structured tailored fit.</p>',
    metafields: {
      custom: {
        companion_product: {
          value: {
            id: 504,
            title: '9 to Noir Tailored Flare Pant',
            url: '/products/9-to-noir-tailored-flare-pant',
            price: 7499,
            featured_image: { src: 'pant.jpg', alt: '' }
          }
        }
      },
      reviews: {}
    }
  };

  const pdpEngine = createEngine({
    shop: { name: 'Melato', currency: 'CAD', enabled_payment_types: [] },
    request: { locale: { iso_code: 'en' }, path: '/products/red-tape-piped-blazer' },
    template: { name: 'product' },
    product: blazer,
    section: { id: 'pdp-main', settings: {} }
  });
  const pdpHtml = await pdpEngine.parseAndRender(stripSchema(read('sections/melato-product-page-rebuild.liquid')), {});
  assert.match(pdpHtml, /class="pdp-set-image"[^>]*alt="Red Tape &amp; Piped Blazer - Front view"|alt="Red Tape & Piped Blazer - Front view"/);
  assert.match(pdpHtml, /class="pdp-set-image"[^>]*alt="9 to Noir Tailored Flare Pant - Front view"/);
  assert.doesNotMatch(pdpHtml, /class="pdp-set-image"[^>]*alt=""/);

  const jsonldEngine = createEngine({
    shop: { name: 'Melato', url: 'https://melato.ca', currency: 'CAD' },
    cart: { currency: { iso_code: 'CAD' } },
    routes: { all_products_collection_url: '/collections/all' },
    request: { locale: { iso_code: 'fr' }, origin: 'https://melato.ca' },
    canonical_url: 'https://melato.ca/fr/products/red-tape-piped-blazer',
    product: blazer
  });
  const jsonldOut = await jsonldEngine.parseAndRender(read('snippets/melato-product-jsonld.liquid'), {});
  assert.match(jsonldOut, /"name": "Red Tape & Piped Blazer"/);
  assert.match(jsonldOut, /"name": "Accueil"/);
  assert.match(jsonldOut, /"name": "Produits"/);
});
