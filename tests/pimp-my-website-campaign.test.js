const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const section = read('sections/melato-campaign-entrance.liquid');
const runtime = read('assets/melato-campaign-entrance.js');

test('campaign preview references valid section settings and keeps the default homepage separate', () => {
  const schema = JSON.parse(section.match(/{% schema %}([\s\S]*?){% endschema %}/)[1]);
  const preview = JSON.parse(read('templates/index.pimp-my-website.json'));
  const campaign = preview.sections.campaign;
  assert.equal(campaign.type, 'melato-campaign-entrance');
  assert.deepEqual(preview.order, ['campaign', 'selection']);
  assert.equal(preview.sections.selection.type, 'melato-campaign-editorial-feed');
  assert.ok(preview.sections.selection.block_order.length > 0);
  for (const block of Object.values(preview.sections.selection.blocks)) {
    assert.ok(block.settings.image);
    assert.ok(block.settings.product_1);
  }
  assert.equal(preview.sections.selection.settings.collection, 'new-arrivals');
  const ids = new Set(schema.settings.map(setting => setting.id));
  for (const key of Object.keys(campaign.settings)) assert.ok(ids.has(key), key);
  assert.equal(campaign.settings.enable_video, false);
  assert.ok(campaign.settings.image.startsWith('shopify://shop_images/'));
  assert.ok(section.includes('aria-labelledby'));
  assert.ok(section.includes("request.locale.iso_code == 'fr'"));
  assert.ok(!read('templates/index.json').includes('melato-campaign-entrance'));
});

function setup(reduced = false) {
  const dom = new JSDOM('<section data-mc-entrance><video data-mc-video data-src="https://example.com/film.mp4"></video><button data-mc-motion hidden data-play="Play" data-pause="Pause"></button></section>', { runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  const listeners = new Set();
  const motion = { matches: reduced, addEventListener: (_, fn) => listeners.add(fn), removeEventListener: (_, fn) => listeners.delete(fn) };
  window.matchMedia = query => query.includes('reduced-motion') ? motion : { matches: false };
  const video = window.document.querySelector('video');
  let paused = true;
  Object.defineProperty(video, 'paused', { get: () => paused });
  video.pause = () => { paused = true; };
  video.play = () => { paused = false; video.dispatchEvent(new window.Event('playing')); return Promise.resolve(); };
  window.eval(runtime);
  return { dom, window, video, motion, listeners, button: window.document.querySelector('button') };
}

test('campaign film respects pause, resume, reduced motion and section unload', () => {
  const f = setup();
  assert.equal(f.video.getAttribute('src'), 'https://example.com/film.mp4');
  assert.ok(f.video.classList.contains('is-playing'));
  assert.equal(f.button.textContent, 'Pause');
  f.button.click();
  assert.equal(f.video.paused, true);
  assert.equal(f.button.textContent, 'Play');
  assert.ok(f.video.classList.contains('is-playing'));
  f.button.click();
  assert.equal(f.video.paused, false);
  f.motion.matches = true;
  f.listeners.forEach(fn => fn());
  assert.equal(f.video.paused, true);
  assert.equal(f.button.hidden, true);
  assert.ok(!f.video.classList.contains('is-playing'));
  f.window.document.querySelector('section').dispatchEvent(new f.window.Event('shopify:section:unload', { bubbles: true }));
  assert.equal(f.listeners.size, 0);
  f.dom.window.close();
});

test('reduced motion never requests the film on initial load', () => {
  const f = setup(true);
  assert.equal(f.video.getAttribute('src'), null);
  assert.equal(f.button.hidden, true);
  f.dom.window.close();
});
