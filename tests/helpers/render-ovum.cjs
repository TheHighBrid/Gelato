const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Liquid } = require('liquidjs');

const repo = path.resolve(__dirname, '../..');

function parseTemplate(file) {
  return JSON.parse(fs.readFileSync(path.join(repo, file), 'utf8').replace(/^\/\*[\s\S]*?\*\//, ''));
}

function image(id, alt) {
  return {
    id,
    alt,
    aspect_ratio: 0.8,
    width: 1200,
    height: 1500,
  };
}

function variant(id, title, price, available = true, compareAt = null) {
  return {
    id,
    title,
    price,
    compare_at_price: compareAt,
    available,
    featured_image: null,
    option1: title.split(' / ')[0],
    option2: title.split(' / ')[1] || null,
    option3: null,
    options: title.split(' / '),
  };
}

function product({ id, title, handle, price, imageId, variants, tags = ['OVUM', 'Chapter I', 'First Skin'] }) {
  const first = variants.find(item => item.available) || variants[0];
  return {
    id,
    title,
    handle,
    url: `/products/${handle}`,
    price,
    compare_at_price: null,
    available: variants.some(item => item.available),
    featured_image: image(imageId, `${title} product image`),
    images: [image(imageId, `${title} product image`)],
    variants,
    selected_or_first_available_variant: first,
    has_only_default_variant: variants.length === 1 && variants[0].title === 'Default Title',
    tags,
    type: 'Apparel',
  };
}

const products = {
  'publicly-f1-leather-jacket': product({
    id: 1,
    title: 'Publicly Leather Jacket',
    handle: 'publicly-f1-leather-jacket',
    price: 36000,
    imageId: 'public-f1',
    variants: [
      variant(101, 'S / Blackmail / Red Handed', 36000),
      variant(102, 'M / Blackmail / Red Handed', 36000),
      variant(103, 'L / Blackmail / Red Handed', 36000),
    ],
  }),
  'nwar-velour-track-jacket': product({
    id: 2,
    title: 'Nwar Velour Track Jacket',
    handle: 'nwar-velour-track-jacket',
    price: 19000,
    imageId: 'nwar',
    variants: [
      variant(201, 'S / Blackmail', 19000),
      variant(202, 'M / Blackmail', 19000, false),
      variant(203, 'L / Blackmail', 19000),
    ],
  }),
  'bent-nass-velour-track-pant': product({
    id: 3,
    title: 'Bent Nass Velour Track Pant',
    handle: 'bent-nass-velour-track-pant',
    price: 12000,
    imageId: 'bent-nass',
    variants: [
      variant(301, '29 / Blackmail / Ivory', 12000),
      variant(302, '30 / Blackmail / Ivory', 12000),
      variant(303, '31 / Blackmail / Ivory', 12000, false),
      variant(304, '32 / Blackmail / Ivory', 12000),
    ],
  }),
  'ovum-satin-track-jacket-pearl': product({
    id: 4,
    title: 'Ovum Satin Track Jacket',
    handle: 'ovum-satin-track-jacket-pearl',
    price: 15999,
    imageId: 'ovum-satin',
    variants: [
      variant(401, 'S / Pearl', 15999),
      variant(402, 'M / Pearl', 15999),
      variant(403, 'L / Pearl', 15999),
    ],
  }),
};

const collection = {
  title: 'OVUM: before the world',
  handle: 'ovum-before-the-world',
  url: '/collections/ovum-before-the-world',
  image: image('ovum-collection', 'OVUM Chapter I campaign image'),
  products_count: 22,
  products: Object.values(products),
};

function buildBlocks() {
  const template = parseTemplate('templates/index.ovum-chapter-1.json');
  const section = template.sections.ovum_chapter_01;
  return section.block_order.map((id, index) => {
    const source = section.blocks[id];
    const settings = { ...source.settings };
    if (settings.product && typeof settings.product === 'string') settings.product = products[settings.product] || null;
    return {
      id,
      type: source.type,
      settings,
      shopify_attributes: '',
      index,
    };
  });
}

function engine() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'melato-ovum-test-'));
  for (const dir of ['sections', 'snippets']) {
    for (const name of fs.readdirSync(path.join(repo, dir))) {
      if (!name.endsWith('.liquid')) continue;
      if (dir === 'sections' && !name.startsWith('melato-ovum')) continue;
      if (dir === 'snippets' && !name.startsWith('melato-ovum') && name !== 'melato-collection-campaign-header.liquid') continue;
      let source = fs.readFileSync(path.join(repo, dir, name), 'utf8')
        .replace(/{%\s*doc\s*%}[\s\S]*?{%\s*enddoc\s*%}/g, '')
        .replace(/{%\s*schema\s*%}[\s\S]*?{%\s*endschema\s*%}/g, '');
      if (name === 'melato-ovum-quick-add.liquid') {
        source = source
          .replace(/{%-?\s*form\s+'product'[\s\S]*?-%}/, '<form action="/cart/add" method="post" data-test-product-form>')
          .replace(/{%-?\s*endform\s*-?%}/g, '</form>');
      }
      fs.writeFileSync(path.join(root, name), source);
    }
  }

  const liquid = new Liquid({ root, extname: '.liquid' });

  liquid.registerFilter('asset_url', file => `/assets/${file}`);
  liquid.registerFilter('stylesheet_tag', url => `<link rel="stylesheet" href="${url}">`);
  liquid.registerFilter('money_with_currency', cents => `$${(Number(cents || 0) / 100).toFixed(2)} CAD`);
  liquid.registerFilter('money', cents => `$${(Number(cents || 0) / 100).toFixed(2)}`);
  liquid.registerFilter('image_url', (value, ...args) => {
    if (!value) return '';
    let width = 1200;
    for (const arg of args) {
      if (Array.isArray(arg) && arg[0] === 'width') width = arg[1];
      else if (arg && typeof arg === 'object' && arg.width) width = arg.width;
      else if (typeof arg === 'number') width = arg;
    }
    return `/cdn/${value.id || 'image'}_${width}.jpg`;
  });
  liquid.registerFilter('pluralize', (count, singular, plural) => (Number(count) === 1 ? singular : plural));
  liquid.registerFilter('image_tag', (value, ...args) => {
    const attributes = {};
    for (const arg of args) {
      if (Array.isArray(arg)) attributes[arg[0]] = arg[1];
      else if (arg && typeof arg === 'object') Object.assign(attributes, arg);
    }
    const widths = String(attributes.widths || '800').split(',').map(value => value.trim());
    const width = widths[0] || '800';
    return `<img src="${value}" class="${attributes.class || ''}" alt="${attributes.alt || ''}" width="${width}" height="${width}" loading="${attributes.loading || 'lazy'}">`;
  });

  return liquid;
}

async function renderCampaign() {
  const template = parseTemplate('templates/index.ovum-chapter-1.json');
  const source = template.sections.ovum_chapter_01;
  const section = {
    id: 'ovum-test',
    settings: { ...source.settings, collection },
    blocks: buildBlocks(),
    shopify_attributes: '',
  };

  const html = await engine().renderFile('melato-ovum-chapter-01', {
    section,
    collections: { 'ovum-before-the-world': collection },
    routes: { root_url: '/' },
    request: { locale: { iso_code: 'en' } },
    shop: { currency: 'CAD' },
    settings: {},
  });

  return `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}</style></head><body>${html}</body></html>`;
}

async function renderProductContext(product) {
  const context = {
    product,
    collections: { 'ovum-before-the-world': collection },
    section: {
      id: 'ovum-context-test',
      settings: {
        eyebrow: 'OVUM / CHAPTER I',
        title: 'First Skin',
        collection,
        link_label: 'View the chapter',
        show_for_all_products: false,
        paper_color: '#f1ede4',
        ink_color: '#141210',
        accent_color: '#6b1d27',
        line_color: '#d7d0c3',
      },
      shopify_attributes: '',
    },
    routes: { root_url: '/' },
    request: { locale: { iso_code: 'en' } },
    shop: { currency: 'CAD' },
    settings: {},
  };
  return engine().renderFile('melato-ovum-product-context', context);
}

async function renderCollectionHeader() {
  const context = {
    collection,
    title: 'FIRST SKIN',
    copy: 'The complete OVUM chapter, arranged for selection.',
    image: collection.image,
    image_alt: 'OVUM Chapter I campaign image',
    image_caption: 'OVUM / Chapter I — First Skin',
    back_url: '/',
    back_label: 'OVUM Chapter I',
    eyebrow: 'OVUM / CHAPTER I',
    is_fr: false,
    request: { locale: { iso_code: 'en' } },
    shop: { currency: 'CAD' },
    settings: {},
  };
  return engine().renderFile('melato-collection-campaign-header', context);
}

module.exports = {
  collection,
  products,
  renderCampaign,
  renderCollectionHeader,
  renderProductContext,
};
