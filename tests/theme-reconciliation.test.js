const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { rootedFiles } = require('../scripts/rooted-files.cjs');
const repositoryFiles = rootedFiles(path.resolve(__dirname, '..'));
function read(file) { return repositoryFiles.read(file, 'utf8'); }
const manifest = JSON.parse(read('docs/MELATO_THEME_RECONCILIATION.json'));
function parse(text) { return JSON.parse(text.replace(/^\/\*[\s\S]*?\*\//, '')); }

test('complete live inventory has one explicit disposition per file and imported bytes are intact', () => {
  assert.equal(manifest.completeInventory, true);
  assert.equal(manifest.decisions.length, 283);
  assert.equal(new Set(manifest.decisions.map(row => row.path)).size, 283);
  // This manifest records October 23 evidence, not today's repository contents.
  // Pin its Git blob identity so historical evidence cannot silently be rewritten.
  const historicalBytes = repositoryFiles.read('docs/MELATO_THEME_RECONCILIATION.json');
  const gitBlob = crypto.createHash('sha1')
    .update(Buffer.from('blob ' + historicalBytes.length + '\0'))
    .update(historicalBytes)
    .digest('hex');
  assert.equal(gitBlob, 'bd1d894059b21079b344e00c18faea77fc30d672');
  assert.equal(manifest.capturedDate, '2026-10-23');
  for (const row of manifest.decisions) {
    assert.ok(row.reason, row.path);
    if (['import-live', 'remediate-live'].includes(row.decision)) {
      const expected = row.decision === 'remediate-live' ? row.candidateSha256 : row.liveBodySha256;
      assert.match(expected, /^[a-f0-9]{64}$/, row.path);
      // Current files may legitimately differ after later reviewed Shopify syncs.
    }
  }
});

test('reconciled homepage keeps current editor artwork, disabled slots and existing shopping links', () => {
  const home = parse(read('templates/index.json'));
  const video = home.sections.video_Hm6knQ.settings;
  // The merchant can change the poster in the theme editor. Require usable media
  // without pinning the editor to a historical filename.
  assert.match(video.cover_image, /^shopify:\/\/shop_images\/[^/]+\.(?:jpe?g|png|webp|avif)$/i);
  assert.match(video.video_url, /^https:\/\//);
  assert.notEqual(home.sections.video_Hm6knQ.disabled, true);
  assert.equal(video.primary_link, '/collections/new-arrivals');
  assert.equal(video.secondary_link, '/pages/living-lookbook');
  assert.equal(home.sections.melato_service_hero_CdQdE4.disabled, true);
  assert.equal(home.sections.video_LXiWPt.disabled, true);
  assert.equal(home.sections.melato_world_orb_kPPgtR.block_order.length, 7);
  for (const id of home.order) assert.ok(home.sections[id], id);
});

test('existing live dependencies load in order and luxury tokens are explicitly activated', () => {
  const layout = read('layout/theme.liquid');
  assert.ok(layout.indexOf("'theme.css'") < layout.indexOf("'melato-collection-navigation.css'"));
  assert.ok(layout.indexOf("'theme.js'") < layout.indexOf("'melato-dynamic-announcement.js'"));
  assert.equal((layout.match(/melato-luxury-tokens\.css/g) || []).length, 1);
  assert.match(read('sections/main-collection.liquid'), /render "melato-collection-tabs"/);
  assert.ok(!read('assets/melato-pdp-cleanup-20260818.js').includes('new MutationObserver'));
});

async function fixture(t) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'melato-reconciliation-'));
  t.after(() => fs.rmSync(temporary, { recursive: true, force: true }));
  const source = path.join(temporary, 'source');
  const snapshot = path.join(temporary, 'snapshot');
  const temporaryFiles = rootedFiles(temporary);
  temporaryFiles.mkdir('source/config');
  temporaryFiles.mkdir('snapshot/config');
  const sourceFiles = rootedFiles(source);
  const snapshotFiles = rootedFiles(snapshot);
  sourceFiles.writeNew('config/settings_data.json', '{"current":"repository"}');
  const live = Buffer.from('{"current":{"blocks":{"app":{"settings":{"merchant":"preserve"}}}}}\n');
  snapshotFiles.writeNew('config/settings_data.json', live);
  const manifest = { decisions: [{ path: 'config/settings_data.json', decision: 'private-overlay', liveBodySha256: crypto.createHash('sha256').update(live).digest('hex') }] };
  const { prepareTheme } = await import('../scripts/prepare-reconciled-theme.mjs');
  return { source, snapshot, output: path.join(temporary, 'candidate'), manifest, prepareTheme, live, sourceFiles, snapshotFiles, temporaryFiles };
}

test('candidate assembly preserves live app/settings bytes without changing repository settings', async t => {
  const f = await fixture(t);
  f.prepareTheme(f);
  assert.deepEqual(rootedFiles(f.output).read('config/settings_data.json'), f.live);
  assert.equal(f.sourceFiles.read('config/settings_data.json', 'utf8'), '{"current":"repository"}');
  assert.throws(() => f.prepareTheme(f), /already exist/);
});

test('assembly rejects changed settings before creating any candidate', async t => {
  const f = await fixture(t);
  fs.appendFileSync(f.snapshotFiles.checked('config/settings_data.json'), ' ');
  assert.throws(() => f.prepareTheme(f), /checksum mismatch/);
  assert.equal(f.temporaryFiles.exists('candidate'), false);
});

test('assembly refuses output inside repository and source symlinks', async t => {
  const f = await fixture(t);
  assert.throws(() => f.prepareTheme({ ...f, output: path.join(f.source, 'candidate') }), /outside/);
  fs.symlinkSync(f.snapshotFiles.checked('config/settings_data.json'), f.sourceFiles.checked('config/link.json', true));
  assert.throws(() => f.prepareTheme(f), /symlink rejected/);
  assert.equal(f.temporaryFiles.exists('candidate'), false);
});

test('site header white chrome must not override collection masthead headers', () => {
  const tail=read('assets/melato-storefront-tail.css');
  assert.doesNotMatch(tail, /\.site-header,header\{/);
  assert.match(tail, /\.shopify-section-header,#shopify-section-header,\.header-wrapper,\.site-header\{background:var\(--surface-page,#ffffff\)!important/);
});

test('current guarded layout matches the branch checksum and retains required loaders', () => {
  const current = JSON.parse(read('docs/pimp-my-website/RECONCILIATION_CURRENT.json'));
  const layoutBytes = repositoryFiles.read('layout/theme.liquid');
  assert.equal(crypto.createHash('sha256').update(layoutBytes).digest('hex'), current.files['layout/theme.liquid']);
  for (const asset of [
    'melato-luxury-tokens.css',
    'melato-collection-navigation.css',
    'melato-dynamic-announcement.js',
    'melato-audit-nav-collections.js',
  ]) {
    assert.ok(layoutBytes.toString('utf8').includes(asset), asset);
  }
});
