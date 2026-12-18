import test from 'node:test';
import assert from 'node:assert/strict';
import { wrapWithCombo } from '../public/js/bbcode/builder.js';
import { MODES } from '../public/js/bbcode/spec.js';

test('wrapping twice with the same style does not stack tags', () => {
  const combo = { b: true, i: true, color: 'red' };
  const once = wrapWithCombo('te', combo, MODES.PROFILE);
  assert.equal(once, '[b][i][color=red]te[/color][/i][/b]');
  assert.equal(wrapWithCombo(once, combo, MODES.PROFILE), once);
});

test('url wrappers are not stacked either', () => {
  const combo = { url: 'https://www.f-list.net' };
  const once = wrapWithCombo('site', combo, MODES.PROFILE);
  assert.equal(wrapWithCombo(once, combo, MODES.PROFILE), once);
});

test('a different style still wraps around the existing one', () => {
  const bold = wrapWithCombo('te', { b: true }, MODES.PROFILE);
  assert.equal(wrapWithCombo(bold, { i: true }, MODES.PROFILE), '[i][b]te[/b][/i]');
});

test('two separate wrapped runs are wrapped as a whole, not unwrapped', () => {
  const text = '[b]one[/b] and [b]two[/b]';
  assert.equal(wrapWithCombo(text, { b: true }, MODES.PROFILE), `[b]${text}[/b]`);
});
