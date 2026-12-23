import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => fs.readFileSync(path.join(root, p));
const parse = p => JSON.parse(read(p).toString().replace(/^\s*\/\*[\s\S]*?\*\/\s*/, ''));
const paths = dir => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(ent =>
  ent.isDirectory() ? paths(dir + '/' + ent.name) : [dir + '/' + ent.name]);

export function auditSurfaces(snapshot) {
  const failures = [], review = [];
  const templates = paths('templates').filter(p => /\.(json|liquid)$/.test(p)).sort();
  const inventory = templates.map(filename => {
    const sections = [];
    if (filename.endsWith('.json')) {
      const obj = parse(filename);
      const ids = Object.keys(obj.sections || {});
      const order = obj.order || [];
      if (new Set(order).size !== order.length || ids.length !== order.length ||
          ids.some(id => !order.includes(id))) failures.push(filename + ': invalid section order');
      for (const [id, section] of Object.entries(obj.sections || {})) {
        const type = section.type;
        const platform = type === '_blocks' || type === 'apps' || type?.startsWith('shopify://apps/');
        if (platform) review.push(filename + ': platform section ' + type + ' requires Shopify preview');
        else if (!type || !fs.existsSync(path.join(root, 'sections', type + '.liquid')))
          failures.push(filename + ': unresolved section ' + id + ' (' + type + ')');
        sections.push({ id, type, disabled: section.disabled === true });
      }
    }
    return { filename, sections };
  });
  const present = new Set(templates.map(p => p.replace(/\.(json|liquid)$/, '')));
  for (const assignment of snapshot?.assignments || []) {
    const suffix = assignment.suffix ? '.' + assignment.suffix : '';
    if (!present.has('templates/' + assignment.type + suffix))
      failures.push('Missing assigned template: ' + assignment.type + suffix);
  }
  // Audit literal Liquid dependencies without mistaking dynamic merchant assets for local files.
  // App extensions and dynamic URLs require a real-theme runtime check.
  for (const folder of ['layout', 'sections', 'snippets', 'blocks', 'templates']) {
    if (!fs.existsSync(path.join(root, folder))) continue;
    for (const filename of paths(folder).filter(p => p.endsWith('.liquid'))) {
      const source = read(filename).toString();
      for (const match of source.matchAll(/['"]([^'"\n]+)['"]\s*\|\s*asset_url/g)) {
        if (!fs.existsSync(path.join(root, 'assets', match[1])))
          failures.push(filename + ': unresolved literal asset ' + match[1]);
      }
      for (const match of source.matchAll(/(?:render|include)\s+['"]([^'"\n]+)['"]/g)) {
        if (!fs.existsSync(path.join(root, 'snippets', match[1] + '.liquid')))
          failures.push(filename + ': unresolved literal snippet ' + match[1]);
      }
    }
  }
  const drift = [];
  for (const file of snapshot?.files || []) {
    if (!fs.existsSync(path.join(root, file.filename))) drift.push({ filename: file.filename, status: 'missing' });
    else if (createHash('md5').update(read(file.filename)).digest('hex') !== file.checksumMd5)
      drift.push({ filename: file.filename, status: 'different' });
  }
  return { inventory, failures, review, drift };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const snapshot = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : undefined;
  const result = auditSurfaces(snapshot);
  console.log(JSON.stringify(result, null, 2));
  if (result.failures.length) process.exitCode = 1;
}
