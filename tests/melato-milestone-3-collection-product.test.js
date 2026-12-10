'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { Liquid } = require('liquidjs');

const repo = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(repo, file), 'utf8');
const stripSchema = source => source.replace(/{%\s*schema\s*%}[\s\S]*?{%\s*endschema\s*%}/g, '');
const parseJsonTemplate = file => JSON.parse(read(file).replace(/^\s*\/\*[\s\S]*?\*\/\s*/, ''));

const locale = (name) => JSON.parse(read(`locales/${name}.json`).replace(/^\s*\/\*[\s\S]*?\*\/\s*/, ''));

function createEngine(globals = {}, dictionary = locale('en.default')) {
  const engine = new Liquid({
    root: path.join(repo, 'snippets'),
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

  engine.registerTag('style', {
    parse(_token, remain) {
      this.templates = [];
      const stream = this.liquid.parser.parseStream(remain);
      stream.on('tag:endstyle', () => stream.stop()).on('template', tpl => this.templates.push(tpl)).start();
    },
    *render(ctx, emitter) {
      emitter.write('<style>');
      yield this.liquid.renderer.renderTemplates(this.templates, ctx, emitter);
      emitter.write('</style>');
    }
  });

  engine.registerTag('form', {
    parse(_token, remain) {
      this.templates = [];
      const stream = this.liquid.parser.parseStream(remain);
      stream.on('tag:endform', () => stream.stop()).on('template', tpl => this.templates.push(tpl)).start();
    },
    *render(ctx, emitter) {
      emitter.write('<form>');
      yield this.liquid.renderer.renderTemplates(this.templates, ctx, emitter);
      emitter.write('</form>');
    }
  });

  engine.registerFilter('t', key => String(key).split('.').reduce((node, part) => node?.[part], dictionary) || key);
  engine.registerFilter('money', cents => `$${(Number(cents || 0) / 100).toFixed(2)}`);
  engine.registerFilter('money_with_currency', cents => `$${(Number(cents || 0) / 100).toFixed(2)} CAD`);
  engine.registerFilter('json', value => JSON.stringify(value ?? null));
  engine.registerFilter('asset_url', value => `/assets/${value}`);
  engine.registerFilter('stylesheet_tag', url => `<link rel="stylesheet" href="${url}">`);
  engine.registerFilter('pluralize', (count, singular, plural) => (Number(count) === 1 ? singular : plural));
  engine.registerFilter('handle', value => String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''));
  engine.registerFilter('image_url', value => (typeof value === 'string' ? value : value?.src || ''));
  engine.registerFilter('image_tag', (url, ...pairs) => {
    const args = {};
    for (const pair of pairs) {
      if (Array.isArray(pair)) args[pair[0]] = pair[1];
      else if (pair && typeof pair === 'object') Object.assign(args, pair);
    }
    return `<img src="${url}" class="${args.class || ''}" alt="${args.alt || ''}" loading="${args.loading || 'lazy'}">`;
  });
  engine.registerFilter('placeholder_svg_tag', () => '<svg class="placeholder"></svg>');
  engine.registerFilter('default_pagination', () => '');

  return engine;
}

const image = (id, alt) => ({
  id,
  alt,
  media_type: 'image',
  src: `https://melato.ca/cdn/shop/files/${id}.jpg`,
  preview_image: { id, alt, src: `https://melato.ca/cdn/shop/files/${id}.jpg`, aspect_ratio: 0.8 }
});

function variant(id, title, options, extra = {}) {
  return {
    id,
    title,
    price: 360000,
    compare_at_price: null,
    available: true,
    options,
    option1: options[0],
    option2: options[1] || null,
    option3: null,
    featured_image: null,
    inventory_management: 'shopify',
    inventory_policy: 'deny',
    inventory_quantity: 2,
    ...extra
  };
}

function ovumProduct(media, variants) {
  return {
    id: 501,
    title: 'Public F1 Leather Jacket',
    handle: 'public-f1-leather-jacket',
    url: '/products/public-f1-leather-jacket',
    type: 'Jacket',
    description: '<p>Leather jacket.</p>',
    price: 360000,
    available: true,
    tags: ['OVUM'],
    options: ['Size', 'Color'],
    options_by_name: {
      Size: { name: 'Size', position: 1, values: ['S', 'M', 'L'], selected_value: 'M' },
      Color: { name: 'Color', position: 2, values: ['Blackmail'], selected_value: 'Blackmail' }
    },
    options_with_values: [
      { name: 'Size', position: 1, selected_value: 'M', values: ['S', 'M', 'L'] },
      { name: 'Color', position: 2, selected_value: 'Blackmail', values: ['Blackmail'] }
    ],
    variants,
    selected_or_first_available_variant: variants[1],
    featured_image: media[0],
    featured_media: media[0],
    media,
    images: media,
    collections: [{ handle: 'ovum-before-the-world', title: 'OVUM Chapter I', url: '/collections/ovum-before-the-world' }],
    metafields: { custom: {} }
  };
}

const defaultVariants = [
  variant(5101, 'S / Blackmail', ['S', 'Blackmail']),
  variant(5102, 'M / Blackmail', ['M', 'Blackmail']),
  variant(5103, 'L / Blackmail', ['L', 'Blackmail'], { available: false, inventory_quantity: 0 })
];

function pdpGlobals(product, isFr = false) {
  return {
    request: { locale: { iso_code: isFr ? 'fr' : 'en', primary: !isFr, root_url: '/' }, path: '/products/public-f1-leather-jacket' },
    shop: { name: 'Melato', url: 'https://melato.ca', currency: 'CAD', money_format: '${{amount}}' },
    cart: { currency: { iso_code: 'CAD' }, item_count: 0 },
    routes: { root_url: '/', all_products_collection_url: '/collections/all', cart_url: '/cart', cart_add_url: '/cart/add' },
    template: { name: 'product' },
    product,
    collection: { handle: 'ovum-before-the-world', title: 'OVUM Chapter I', url: '/collections/ovum-before-the-world' },
    section: { id: 'm3', settings: { eyebrow: 'Product focus', accent: '#6b1d27' } },
    settings: {}
  };
}

const renderPdp = async (product, isFr = false) => {
  const engine = createEngine(pdpGlobals(product, isFr), locale(isFr ? 'fr' : 'en.default'));
  return engine.parseAndRender(stripSchema(read('sections/melato-product-page-rebuild.liquid')), {});
};

test('M3 collection card reports availability from real Shopify inventory only', async () => {
  const cardSettings = {
    settings: { card_hover_second_image: true, card_image_ratio: 'portrait', card_swatch_style: 'square', card_show_rating: false, card_show_vendor: false, card_quick_view: false },
    template: { name: 'collection' },
    collection: { handle: 'ovum-before-the-world', products: [] }
  };

  const base = {
    id: 1,
    title: 'Public F1 Leather Jacket',
    handle: 'public-f1-leather-jacket',
    url: '/products/public-f1-leather-jacket',
    price: 360000,
    available: true,
    tags: [],
    images: [image(1, '')],
    featured_image: image(1, ''),
    options_by_name: {},
    selected_or_first_available_variant: variant(1, 'M', ['M']),
    variants: [variant(1, 'M', ['M'])]
  };

  const render = async (overrides, dictionary) => createEngine({ ...cardSettings, ...overrides, settings: cardSettings.settings }, dictionary)
    .renderFile('product-card', { product: { ...base, ...overrides } });

  const low = await render({});
  assert.match(low, /data-product-availability="low"/);
  assert.match(low, /product-card__availability--low/);
  assert.match(low, /Last pieces/);
  assert.match(low, /product-card__availability-dot/);

  const soldOut = await render({ available: false, variants: [variant(1, 'M', ['M'], { available: false, inventory_quantity: 0 })], selected_or_first_available_variant: variant(1, 'M', ['M'], { available: false, inventory_quantity: 0 }) });
  assert.match(soldOut, /data-product-availability="out"/);
  assert.match(soldOut, /product-card__availability--out/);
  assert.match(soldOut, /Sold Out/);

  const untracked = await render({ variants: [variant(1, 'M', ['M'], { inventory_management: null, inventory_policy: null, inventory_quantity: null })] });
  assert.match(untracked, /data-product-availability="in"/);
  assert.match(untracked, /product-card__availability--in/);
  assert.match(untracked, /In stock/);

  const ample = await render({ variants: [variant(1, 'M', ['M'], { inventory_quantity: 9 })] });
  assert.match(ample, /data-product-availability="in"/);
  assert.match(ample, /In stock/);
  assert.doesNotMatch(ample, /Last pieces/);

  const french = await render({}, locale('fr'));
  assert.match(french, /Dernières pièces/);
  assert.match(french, /product-card__availability--low/);

  const frenchIn = await render({ variants: [variant(1, 'M', ['M'], { inventory_quantity: 9 })] }, locale('fr'));
  assert.match(frenchIn, /En stock/);
});

test('M3 collection card keeps the parsed-price contract intact', () => {
  const card = read('snippets/product-card.liquid');
  assert.match(card, /class="product-card__price" aria-label="\{\{ card_price_label \| strip \| escape \}\}"/);
  assert.doesNotMatch(card, /visually-hidden">Price:/);
  assert.doesNotMatch(card, /aria-label="Price/);
  assert.match(card, /data-product-card/);
  assert.match(card, /data-product-handle="\{\{ product\.handle \}\}"/);
});

test('M3 collection grid keeps filters, sorting, pagination and back to campaign', () => {
  const collection = read('sections/main-collection.liquid');
  assert.match(collection, /data-filter-open/);
  assert.match(collection, /data-sort-select/);
  assert.match(collection, /data-load-more/);
  assert.match(collection, /data-native-pagination/);
  assert.match(collection, /data-progressive-pagination/);
  assert.match(collection, /melato-product-grid__inner/);
  assert.match(collection, /render 'product-card', product:product/);
  assert.match(collection, /campaign_back_url/);
  assert.match(collection, /render 'melato-collection-campaign-header'/);
});

test('M3 comparable card rhythm ships with the loaded palette layer', () => {
  const core = read('assets/melato-core.css');
  assert.match(core, /Milestone 3 — collection merchandising/);
  assert.match(core, /\.product-card__availability\b/);
  assert.match(core, /\.melato-collection \.product-card__heading/);
  assert.match(core, /-webkit-line-clamp: 2/);
  assert.match(read('layout/theme.liquid'), /'melato-core\.css' \| asset_url \| stylesheet_tag/);
});

test('M3 media view labels follow the Bible view order and stay bilingual', async () => {
  const engine = createEngine({ require: () => {} });
  const label = (media, index, isFr) => engine.parseAndRender(read('snippets/melato-media-view-label.liquid'), { media, index, is_fr: isFr });

  assert.equal(await label({ alt: 'Nuit Blanche Jean - Front - Midnight Indigo', src: '' }, 4, false), 'front|Front');
  assert.equal(await label({ alt: 'Nuit Blanche Jean - Back - Midnight Indigo', src: '' }, 1, false), 'back|Back');
  assert.equal(await label({ alt: 'Nuit Blanche Jean - Macro Close-up - Midnight Indigo', src: '' }, 1, false), 'detail|Detail');
  assert.equal(await label({ alt: 'Nuit Blanche Jean - Side - Midnight Indigo', src: '' }, 1, false), 'side|Side');
  assert.equal(await label({ alt: 'Nuit Blanche Jean - Inside Look - Midnight Indigo', src: '' }, 1, false), 'inside|Inside');
  assert.equal(await label({ alt: 'Nuit Blanche Jean - Model Posing - Midnight Indigo', src: '' }, 1, false), 'model|On model');
  assert.equal(await label({ alt: 'Public F1 Leather Jacket, Blackmail, Back', src: '' }, 1, false), 'back|Back');

  assert.equal(await label({ alt: '', src: '' }, 1, true), 'front|Avant');
  assert.equal(await label({ alt: '', src: '' }, 4, true), 'side|Côté');
  assert.equal(await label({ alt: '', src: '' }, 7, false), '|');

  const source = read('snippets/melato-media-view-label.liquid');
  assert.match(source, /1 Front, 2 Back, 3 Macro\/Close-up, 4 Side, 5 Inside Look, 6 Model Posing/);
  assert.doesNotMatch(source, /neon|#ffc371/i);
});

test('M3 PDP gallery labels the real media sequence and degrades for shorter galleries', async () => {
  const four = [
    image(11, 'Public F1 Leather Jacket - Front - Blackmail'),
    image(12, 'Public F1 Leather Jacket - Back - Blackmail'),
    image(13, 'Public F1 Leather Jacket - 45 degree - Blackmail'),
    image(14, 'Public F1 Leather Jacket - Detail - Blackmail')
  ];

  const html = await renderPdp(ovumProduct(four, defaultVariants));
  assert.match(html, /class="pdp-gallery"/);
  assert.match(html, /data-pdp-stage/);
  assert.equal((html.match(/class="pdp-thumb(?![\w-])/g) || []).length, 4);
  assert.match(html, /data-media-label="Front"/);
  assert.match(html, /data-media-label="Back"/);
  assert.match(html, /data-media-label="Side"/);
  assert.match(html, /data-media-label="Detail"/);
  assert.match(html, /<span class="pdp-view-tag" data-pdp-view-tag>Front<\/span>/);
  assert.match(html, /data-pdp-view-count aria-hidden="true">1 \/ 4</);
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /loading="eager"/);
  assert.match(html, /alt="Public F1 Leather Jacket - Front - Blackmail"/);

  const single = await renderPdp(ovumProduct([four[0]], defaultVariants));
  assert.match(single, /class="pdp-gallery"/);
  assert.doesNotMatch(single, /class="pdp-thumb(?![\w-])/);
  assert.doesNotMatch(single, /class="pdp-thumbs"/);
  assert.match(single, /data-pdp-view-count aria-hidden="true">1 \/ 1</);

  const three = await renderPdp(ovumProduct(four.slice(0, 3), defaultVariants));
  assert.equal((three.match(/class="pdp-thumb(?![\w-])/g) || []).length, 3);
  assert.match(three, /1 \/ 3/);
});

test('M3 PDP labels only real photo positions and keeps video previews usable', async () => {
  const mixed = [
    image(11, ''),
    image(12, ''),
    { id: 13, media_type: 'video', alt: '', src: 'https://melato.ca/cdn/shop/files/video.mp4', preview_image: { id: 13, alt: '', src: 'https://melato.ca/cdn/shop/files/13.jpg' } },
    image(14, '')
  ];

  const html = await renderPdp(ovumProduct(mixed, defaultVariants));
  assert.equal((html.match(/class="pdp-thumb(?![\w-])/g) || []).length, 4);
  assert.match(html, /1 \/ 4/);
  assert.match(html, /data-media-label=""/);
  assert.match(html, /alt="Public F1 Leather Jacket - Product view 3 - Blackmail"/);
  assert.match(html, /alt="Public F1 Leather Jacket - Front - Blackmail"/);
  assert.match(html, /alt="Public F1 Leather Jacket - Detail - Blackmail"/);
});

test('M3 PDP derives a Bible-format alt when the media has none', async () => {
  const media = [image(11, ''), image(12, '')];
  const html = await renderPdp(ovumProduct(media, defaultVariants));
  assert.match(html, /alt="Public F1 Leather Jacket - Front - Blackmail"/);
  assert.match(html, /alt="Public F1 Leather Jacket - Back - Blackmail"/);
});

test('M3 PDP keeps buying order and surfaces availability next to price', async () => {
  const html = await renderPdp(ovumProduct([image(11, ''), image(12, '')], defaultVariants));
  const order = ['class="pdp-gallery"', '<h1 class="pdp-title"', 'class="pdp-price-row"', 'class="pdp-availability"', 'class="pdp-option"', 'data-pdp-atc', 'class="pdp-shipping-returns"'];
  const positions = order.map((token) => html.indexOf(token));
  positions.forEach((position, index) => assert.ok(position > -1, `${order[index]} should render`));
  assert.deepEqual([...positions].sort((a, b) => a - b), positions);

  assert.match(html, /data-pdp-availability data-stock-state="low"/);
  assert.match(html, /data-pdp-availability-label>Only 2 left</);
  assert.match(html, /<legend>Size<\/legend>/);
  assert.match(html, /<legend>Color<\/legend>/);
  assert.match(html, /data-variant-id/);
  assert.match(html, /data-pdp-atc/);
});

test('M3 PDP availability is French on the FR storefront', async () => {
  const html = await renderPdp(ovumProduct([image(11, '')], defaultVariants), true);
  assert.match(html, /En stock|Plus que 2 en stock|Épuisé/);
  assert.match(html, /<legend>Taille<\/legend>/);
  assert.match(html, /<legend>Couleur<\/legend>/);
});

test('M3 variant media sync reuses the labelled gallery view', () => {
  const sync = read('sections/melato-variant-media-sync.liquid');
  assert.match(sync, /render 'melato-media-view-label'/);
  assert.match(sync, /data-media-label="\{\{ media_view_label \| escape \}\}"/);
  assert.match(sync, /window\.MelatoPDPGalleryView/);
  assert.match(sync, /for media in product\.media/);
  assert.match(sync, /alt_parts = media_alt \| split: ', '/);

  const pdp = read('sections/melato-product-page-rebuild.liquid');
  assert.match(pdp, /window\.MelatoPDPGalleryView=galleryView/);
  assert.match(pdp, /data-pdp-view-tag/);
  assert.match(pdp, /data-pdp-view-count/);
});

test('M3 PDP JavaScript updates the view label, counter and availability without a new runtime file', () => {
  const pdp = read('sections/melato-product-page-rebuild.liquid');
  assert.match(pdp, /function galleryView\(button\)/);
  assert.match(pdp, /viewCount\.textContent=\(thumbList\.indexOf\(button\)\+1\)/);
  assert.match(pdp, /function availabilityInfo\(variant\)/);
  assert.match(pdp, /variant\.inventory_management==='shopify'/);
  assert.match(pdp, /updateAvailability\(availabilityInfo\(variant\)\)/);
  assert.doesNotMatch(pdp, /melato-pdp-polish\.js/);
});

test('M3 editorial panels link verified OVUM products with specific calls to action', () => {
  const campaign = parseJsonTemplate('templates/index.ovum-chapter-1.json');
  const section = campaign.sections.ovum_chapter_01;
  const blocks = section.blocks;

  const verifiedHandles = new Set([
    'public-f1-leather-jacket',
    'nwar-velour-track-jacket',
    'bent-nass-velour-track-pant',
    'ovum-satin-track-jacket-pearl'
  ]);

  const productBlocks = Object.values(blocks).filter(block => block.type === 'product');
  assert.equal(productBlocks.length, 4);
  for (const block of productBlocks) {
    assert.ok(verifiedHandles.has(block.settings.product), `${block.settings.product} must be a verified OVUM handle`);
  }

  const editorial = Object.values(blocks).filter(block => block.type === 'editorial');
  assert.equal(editorial.length, 2);
  for (const block of editorial) {
    assert.ok(verifiedHandles.has(block.settings.product), `${block.settings.product} must be a verified OVUM handle`);
    assert.match(block.settings.cta_label, /^Shop the /);
    assert.doesNotMatch(block.settings.cta_label, /See the piece/);
  }

  assert.equal(section.settings.collection, 'ovum-before-the-world');
  assert.equal(section.settings.primary_cta_url, '/collections/ovum-before-the-world');
});

test('M3 editorial panels resolve their product link through the section, not a new component', () => {
  const sectionSource = read('sections/melato-ovum-chapter-01.liquid');
  assert.match(sectionSource, /assign editorial_url = block\.settings\.product\.url/);
  assert.match(sectionSource, /class="ovum-editorial__link" href="\{\{ editorial_url \| escape \}\}"/);
  assert.match(read('snippets/melato-ovum-quick-add.liquid'), /class="ovum-product__view" href="\{\{ quick_product\.url \| escape \}\}"/);
});

test('M3 editorial panels name the product, price and state they shop', () => {
  const section = read('sections/melato-ovum-chapter-01.liquid');
  assert.match(section, /class="ovum-editorial__piece"/);
  assert.match(section, /ovum-editorial__piece-title/);
  assert.match(section, /ovum-editorial__piece-price/);
  assert.match(section, /editorial_piece_variant\.price \| default: editorial_piece\.price \| money/);
  assert.match(section, /'products\.sold_out' \| t/);

  const css = read('assets/melato-ovum-chapter-01.css');
  assert.match(css, /\.ovum-editorial__piece\b/);
  assert.match(css, /\.ovum-editorial__piece-price\b/);
});

test('M3 shipping microcopy and Bible disclosures stay intact after the gallery rebuild', () => {
  const pdp = read('sections/melato-product-page-rebuild.liquid');
  assert.match(pdp, /Ships in 1 to 3 business days\./);
  assert.match(pdp, /Complimentary standard delivery on all orders\./);
  assert.match(pdp, /render 'size-guide-drawer', product: product/);
  assert.match(pdp, /Complete the Set/);
  assert.doesNotMatch(pdp, /payment_button/);
});
