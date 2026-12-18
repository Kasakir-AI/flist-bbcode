import test from 'node:test';
import assert from 'node:assert/strict';
import * as parser from '../public/js/bbcode/parser.js';

const { parseBBCode } = parser;

function collectText(node) {
  if (node.type === 'text') return node.value;
  return (node.children || []).map(collectText).join('');
}

function collectHrefs(node, out = []) {
  if (node.tag === 'url' && node.href) out.push(node.href);
  for (const child of node.children || []) collectHrefs(child, out);
  return out;
}

function parseTimed(sample) {
  const start = performance.now();
  const result = parseBBCode(sample);
  return { result, ms: performance.now() - start };
}

test('deep or unclosed tags parse with warnings instead of throwing', () => {
  const bold = parseTimed('[b]'.repeat(5000));
  assert.ok(bold.result.warnings.length > 0);
  assert.equal(bold.result.ast.type, 'root');

  // An unclosed [noparse] is a literal region, so it does not emit a warning.
  // It must still return an AST.
  const literal = parseTimed('[noparse]'.repeat(5000));
  assert.ok(Array.isArray(literal.result.warnings));
  assert.equal(literal.result.ast.children[0].tag, 'noparse');
});

test('long tag runs parse in under 200ms and return warnings instead of throwing', () => {
  const cases = [
    { name: 'b', sample: '[b]'.repeat(16000), warnings: true },
    { name: 'noparse', sample: '[noparse]'.repeat(5500), warnings: false, tag: 'noparse' },
    { name: 'noparse-b', sample: `[noparse]${'[b]'.repeat(16000)}[/noparse]`, warnings: false },
    { name: 'url', sample: '[url]'.repeat(10000), warnings: true },
    { name: 'quote', sample: '[quote]'.repeat(7000), warnings: true },
  ];

  for (const { name, sample, warnings } of cases) {
    const { result, ms } = parseTimed(sample);
    assert.ok(ms < 200, `${name} took ${ms.toFixed(1)}ms (${sample.length} chars)`);
    assert.ok(Array.isArray(result.warnings));
    if (warnings) {
      assert.ok(result.warnings.length > 0, `${name} should warn`);
    } else {
      assert.equal(result.warnings.length, 0, `${name} warnings: ${JSON.stringify(result.warnings.slice(0, 3))}`);
      assert.equal(result.ast.children[0].tag, 'noparse');
    }
    if (name === 'noparse-b') {
      assert.ok(collectText(result.ast).includes('[b]'));
    }
  }
});

test('a URL inside a tag does not swallow the closing tag', () => {
  const bold = parseBBCode('[b]https://example.com[/b]');
  assert.equal(bold.warnings.length, 0, JSON.stringify(bold.warnings));
  assert.equal(bold.ast.children[0].tag, 'b');
  assert.equal(bold.ast.children[0].children[0].tag, 'url');
  assert.equal(bold.ast.children[0].children[0].href, 'https://example.com');

  const explicit = parseBBCode('[url=https://example.com]https://example.com[/url]');
  assert.equal(explicit.warnings.length, 0, JSON.stringify(explicit.warnings));
  assert.equal(explicit.ast.children.length, 1);
  assert.equal(explicit.ast.children[0].tag, 'url');
  assert.equal(explicit.ast.children[0].href, 'https://example.com');
  assert.equal(explicit.ast.children[0].display, 'https://example.com');

  const collapse = parseBBCode('[collapse=see https://x.y]..[/collapse]');
  assert.equal(collapse.warnings.length, 0, JSON.stringify(collapse.warnings));
  assert.equal(collapse.ast.children[0].tag, 'collapse');
  assert.equal(collapse.ast.children[0].title, 'see https://x.y');
  assert.equal(collectText(collapse.ast), '..');
  assert.deepEqual(collectHrefs(collapse.ast), []);
});

test('Plain Text removes real tags and leaves ordinary brackets', () => {
  assert.equal(typeof parser.stripAllTags, 'function');
  assert.equal(parser.stripAllTags('[b]Hi[/b] [OOC] [1]'), 'Hi [OOC] [1]');
  assert.equal(parser.stripAllTags('[ b ]x[ / B ]'), 'x');
  assert.equal(parser.stripAllTags('[SIZE=20]Hi[/size] [color=cyan]x[/color]'), 'Hi x');
  assert.equal(parser.stripAllTags('[collapse=Plot]secret[/collapse]'), 'secret');
});
