import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const needle = ['sen', 'try'].join('');
const skipDirs = new Set(['.git', 'node_modules', '.claude', '.agents', '.cursor']);

async function walk(dir, hits) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const path = join(dir, entry.name);
    const rel = relative(root, path);
    if (skipDirs.has(entry.name)) continue;
    if (entry.isDirectory()) {
      await walk(path, hits);
      continue;
    }
    if (!entry.isFile()) continue;
    if (rel.toLowerCase().includes(needle)) hits.push(rel);
    const buf = await readFile(path);
    if (buf.toString('utf8').toLowerCase().includes(needle)) hits.push(rel);
  }
}

test('the shipped tree contains no error-reporting SDK leftovers', async () => {
  const hits = [];
  await walk(root, hits);
  assert.deepEqual(hits, []);

  const html = await readFile(join(root, 'public/index.html'), 'utf8');
  assert.equal(html.includes('/vendor/'), false);
  assert.match(html, /<script type="module" src="\/js\/app\.js"><\/script>/);

  const headers = await readFile(join(root, 'public/_headers'), 'utf8');
  assert.equal(headers.includes('api.kasakir.dev'), false);
  assert.match(headers, /connect-src 'self'/);

  await assert.rejects(() => stat(join(root, 'public/vendor')), { code: 'ENOENT' });
});
