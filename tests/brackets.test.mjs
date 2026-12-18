import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBBCode } from '../public/js/bbcode/parser.js';
import { generateRainbow } from '../public/js/bbcode/rainbow.js';

function links(input) {
  const found = [];
  const walk = (node) => {
    if (node.type === 'element' && node.tag === 'url') found.push(node);
    for (const child of node.children || []) walk(child);
  };
  const parsed = parseBBCode(input, { mode: 'profile' });
  walk(parsed.ast);
  return { found, warnings: parsed.warnings };
}

test('a stray [ before a url tag does not autolink inside the url body', () => {
  const { found, warnings } = links('Note [see [url=https://a.com]https://b.com[/url]');
  assert.equal(found.length, 1);
  assert.deepEqual(warnings.filter((w) => /url/i.test(w.message)), []);
});

test('an unclosed [ does not turn off autolinking after it', () => {
  assert.equal(links('Note [see https://example.com').found.length, 1);
});

test('a url inside ordinary brackets is still autolinked', () => {
  assert.equal(links('[OOC: see https://example.com]').found.length, 1);
});

const red = { colors: ['red'], granularity: 'letter' };

test('rainbow never colors inside noparse, even with an inner [noparse]', () => {
  const src = '[noparse]Use [noparse] to escape[/noparse] ok';
  const out = generateRainbow(src, red).bbcode;
  assert.ok(out.includes('[noparse]Use [noparse] to escape[/noparse]'), out);
});

test('rainbow treats an unclosed noparse as literal to the end', () => {
  const out = generateRainbow('[noparse]literal text', red).bbcode;
  assert.ok(!out.includes('[color'), out);
});

test('rainbow colors ordinary bracketed words like [OOC]', () => {
  const out = generateRainbow('[OOC] Hi', { colors: ['red', 'orange'], granularity: 'letter' }).bbcode;
  assert.ok(out.includes('[color=red][[/color]') || out.includes('[color=red]['), out);
  assert.ok(!out.startsWith('[OOC]'), out);
});

test('autolinking stays fast at the editor size limit', () => {
  for (const input of ['['.repeat(200000), 'https://a.co '.repeat(15000), '[b]'.repeat(66000)]) {
    const started = performance.now();
    parseBBCode(input, { mode: 'profile' });
    assert.ok(performance.now() - started < 400, `${input.slice(0, 12)}… took too long`);
  }
});
