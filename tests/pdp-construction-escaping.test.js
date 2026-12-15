const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('canonical construction details render as escaped text, not executable markup', () => {
  const source = fs.readFileSync('sections/melato-product-page-rebuild.liquid', 'utf8');
  assert.match(source, /assign construction_details = product\.metafields\.custom\.construction\.value/);
  assert.match(source, /echo detail \| escape_once/);
  assert.doesNotMatch(source, /<li>\{\{ detail \}\}<\/li>/);
  assert.match(source, /<p>\{\{ construction_paragraph \| escape_once \}\}<\/p>/);
  assert.doesNotMatch(source, /<p>\{\{ construction_paragraph \}\}<\/p>/);
  assert.match(source, /assign construction_details = product\.metafields\.custom\.design_features\.value/);
});

test('product-supplied palette and surface values cannot break HTML data attributes', () => {
  const source = fs.readFileSync('sections/melato-product-page-rebuild.liquid', 'utf8');
  for (const [attribute, expression] of [
    ['data-palette-1', 'palette_1'],
    ['data-palette-2', 'palette_2'],
    ['data-palette-3', 'palette_3'],
    ['data-foreground', 'fg_seed'],
    ['data-surface', 'section.settings.surface'],
    ['data-pdp-family', 'family'],
  ]) {
    assert.ok(source.includes(attribute + '="{{ ' + expression + ' | escape }}"'), attribute + ' must HTML-escape its value');
    assert.ok(!source.includes(attribute + '="{{ ' + expression + ' }}"'), attribute + ' must not interpolate unescaped values');
  }
});


test('dynamic product navigation URLs are escaped inside href attributes', () => {
  const source = fs.readFileSync('sections/melato-product-page-rebuild.liquid', 'utf8');
  assert.ok(source.includes('href="{{ matching_product.url | escape }}"'), 'matching_product.url link must be escaped');
  assert.ok(!source.includes('href="{{ matching_product.url }}"'), 'matching_product.url must not be unescaped');
  assert.ok(
    source.includes("href=\"{% render 'melato-localized-url', url: size_guide_url %}\""),
    'size guide links must preserve the localized URL render'
  );
  const localized = fs.readFileSync('snippets/melato-localized-url.liquid', 'utf8');
  assert.match(localized, /echo target_url \| escape/, 'localized URLs must be escaped at output');
});

test('fit and matching-product labels are escaped as plain text', () => {
  const source = fs.readFileSync('sections/melato-product-page-rebuild.liquid', 'utf8');
  assert.match(source, /for item in fit_details -%}<li>\{\{ item \| escape \}\}<\/li>/);
  assert.match(source, /\{\{ fit_copy \| escape \}\}/);
  assert.match(source, /\{\{ matching_product\.title \| escape \}\}<\/a>/);
  assert.doesNotMatch(source, /\{\{ matching_product\.title \}\}<\/a>/);
});


test('product titles and subtitle are HTML-escaped across all PDP text surfaces', () => {
  const source = fs.readFileSync('sections/melato-product-page-rebuild.liquid', 'utf8');
  for (const tag of ['h1', 'h3', 'strong']) {
    const escapedTitle = tag === 'h1'
      ? /<h1[^>]*>\{\{ product\.title \| escape \}\}<\/h1>/
      : tag === 'h3'
        ? /<h3[^>]*>\{\{ product\.title \| escape \}\}<\/h3>/
        : /<strong[^>]*>\{\{ product\.title \| escape \}\}<\/strong>/;
    assert.match(source, escapedTitle);
  }
  assert.match(source, /<p class="pdp-thesis">\{\{ subtitle \| escape \}\}<\/p>/);
  assert.doesNotMatch(source, /\{\{ product\.title \}\}/);
  assert.doesNotMatch(source, /\{\{ subtitle \}\}/);
});
