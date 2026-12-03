import test from 'node:test';
import assert from 'node:assert/strict';
import { MODES } from '../public/js/bbcode/spec.js';
import { parseBBCode } from '../public/js/bbcode/parser.js';

function collectText(node) {
  if (node.type === 'text') return node.value;
  return (node.children || []).map(collectText).join('');
}

function collectTags(node, out = []) {
  if (node.type === 'element') out.push(node.tag);
  for (const ch of node.children || []) collectTags(ch, out);
  return out;
}

test('forbids nesting [sub]/[sup] inside [big]/[small]/[heading] and vice versa', () => {
  const invalidCases = [
    '[big][sub]nested[/sub][/big]',
    '[big][sup]nested[/sup][/big]',
    '[small][sub]nested[/sub][/small]',
    '[small][sup]nested[/sup][/small]',
    '[heading][sub]nested[/sub][/heading]',
    '[heading][sup]nested[/sup][/heading]',
    '[sub][big]nested[/big][/sub]',
    '[sup][small]nested[/small][/sup]',
    '[sub][heading]nested[/heading][/sub]',
  ];

  for (const sample of invalidCases) {
    const res = parseBBCode(sample, { mode: MODES.PROFILE });
    assert.ok(
      res.warnings.some((w) => w.type === 'nesting'),
      `Expected nesting warning for "${sample}"`,
    );
    // Only outer tag should become an element; inner forbidden tag renders literally.
    const tags = collectTags(res.ast);
    assert.equal(tags.length, 1, `Inner forbidden tag should remain literal for "${sample}", got ${tags}`);
    assert.ok(collectText(res.ast).includes('['), `Expected literal bracket text for "${sample}"`);
  }
});

test('forbids double-nesting size/heading or sub/sup tags', () => {
  for (const sample of ['[big][big]x[/big][/big]', '[big][small]x[/small][/big]', '[sub][sup]x[/sup][/sub]', '[sup][sup]x[/sup][/sup]']) {
    const res = parseBBCode(sample, { mode: MODES.PROFILE });
    assert.ok(res.warnings.some((w) => w.type === 'nesting'), `Expected nesting warning for ${sample}`);
    assert.equal(collectTags(res.ast).length, 1);
  }
});

test('enforces [url] allowed inside [big]/[small]/[heading] but forbidden inside [sub]/[sup]', () => {
  const okBig = parseBBCode('[big][url=https://www.f-list.net]F-List[/url][/big]', { mode: MODES.PROFILE });
  assert.equal(okBig.warnings.length, 0);
  assert.deepEqual(collectTags(okBig.ast), ['big', 'url']);

  const badSub = parseBBCode('[sub][url=https://www.f-list.net]F-List[/url][/sub]', { mode: MODES.PROFILE });
  assert.ok(badSub.warnings.some((w) => w.type === 'nesting' && w.tag === 'url'));
  assert.deepEqual(collectTags(badSub.ast), ['sub']);
});

test('enforces [spoiler] and layout tags outside [big]/[small]/[heading]/[sub]/[sup]', () => {
  const validOrder = parseBBCode('[center][spoiler][big][b][color=pink]OK[/color][/b][/big][/spoiler][/center]', {
    mode: MODES.PROFILE,
  });
  assert.equal(validOrder.warnings.length, 0);
  assert.deepEqual(collectTags(validOrder.ast), ['center', 'spoiler', 'big', 'b', 'color']);

  const invalidOrder = parseBBCode('[big][spoiler]No[/spoiler][/big]', { mode: MODES.PROFILE });
  assert.ok(invalidOrder.warnings.some((w) => w.type === 'nesting' && w.tag === 'spoiler'));
  assert.deepEqual(collectTags(invalidOrder.ast), ['big']);
});

test('[noparse] suppresses all nested BBCode parsing without inner warnings', () => {
  const res = parseBBCode('[noparse][big][sub][color=#123456]raw[/color][/sub][/big][/noparse]', {
    mode: MODES.FCHAT,
  });
  assert.equal(res.warnings.length, 0);
  assert.deepEqual(collectTags(res.ast), ['noparse']);
  assert.equal(collectText(res.ast), '[big][sub][color=#123456]raw[/color][/sub][/big]');
});

test('emits syntax warnings for unclosed or mismatched tags', () => {
  const unclosed = parseBBCode('[b][i]hello[/i]');
  assert.ok(unclosed.warnings.some((w) => w.type === 'syntax' && w.tag === 'b'));

  const strayClose = parseBBCode('hello[/b]');
  assert.ok(strayClose.warnings.some((w) => w.type === 'syntax' && w.tag === 'b'));

  const crossed = parseBBCode('[b][i]hello[/b][/i]');
  assert.ok(crossed.warnings.some((w) => w.type === 'syntax'));
});
