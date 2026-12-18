import test from 'node:test';
import assert from 'node:assert/strict';
import { toggleSimpleTag } from '../public/js/bbcode/builder.js';

function applyEdit(fullText, edit) {
  const text = fullText.slice(0, edit.start) + edit.text + fullText.slice(edit.end);
  return { text, selectionStart: edit.selectStart, selectionEnd: edit.selectEnd };
}

test('toggling a simple tag twice returns the original text', () => {
  const original = 'hello';
  const wrapped = applyEdit(original, toggleSimpleTag(original, 0, original.length, 'b'));
  const restored = applyEdit(
    wrapped.text,
    toggleSimpleTag(wrapped.text, wrapped.selectionStart, wrapped.selectionEnd, 'b'),
  );
  assert.equal(restored.text, original);
  assert.equal(restored.text.slice(restored.selectionStart, restored.selectionEnd), original);
});

test('removes simple tags that surround the selection', () => {
  const src = 'say [b]hello[/b] there';
  const start = src.indexOf('hello');
  const next = applyEdit(src, toggleSimpleTag(src, start, start + 'hello'.length, 'b'));
  assert.equal(next.text, 'say hello there');
  assert.equal(next.text.slice(next.selectionStart, next.selectionEnd), 'hello');
});

test('empty selection inserts the tag pair with the caret between them', () => {
  const next = applyEdit('', toggleSimpleTag('', 0, 0, 'b'));
  assert.equal(next.text, '[b][/b]');
  assert.equal(next.selectionStart, 3);
  assert.equal(next.selectionEnd, 3);
});

test('plain selection is wrapped and the wrapped string stays selected', () => {
  const next = applyEdit('hello', toggleSimpleTag('hello', 0, 5, 'b'));
  assert.equal(next.text, '[b]hello[/b]');
  assert.equal(next.text.slice(next.selectionStart, next.selectionEnd), '[b]hello[/b]');
});

test('uppercase simple tags unwrap', () => {
  const src = '[B]x[/B]';
  const next = applyEdit(src, toggleSimpleTag(src, 0, src.length, 'b'));
  assert.equal(next.text, 'x');
  assert.equal(next.text.slice(next.selectionStart, next.selectionEnd), 'x');
});

test('a selection spanning two sibling tags is wrapped, never unbalanced', () => {
  const src = '[b]one[/b] and [b]two[/b]';
  const whole = applyEdit(src, toggleSimpleTag(src, 0, src.length, 'b')).text;
  assert.equal(whole, `[b]${src}[/b]`);

  const middle = applyEdit(src, toggleSimpleTag(src, 3, 21, 'b')).text;
  assert.equal(middle, '[b][b]one[/b] and [b]two[/b][/b]');
});
