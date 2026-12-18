import test from 'node:test';
import assert from 'node:assert/strict';
import { STUDIO_LIMITS, fitsEditorLimit } from '../public/js/bbcode/spec.js';

test('fitsEditorLimit follows the studio editor cap', () => {
  assert.equal(STUDIO_LIMITS.editorChars, 200000);
  assert.equal(STUDIO_LIMITS.rainbowInputChars, 5000);
  assert.equal(STUDIO_LIMITS.livePreviewImages, 100);
  assert.equal(STUDIO_LIMITS.saveDebounceMs, 400);
  assert.equal(fitsEditorLimit(''), true);
  assert.equal(fitsEditorLimit('a'.repeat(STUDIO_LIMITS.editorChars)), true);
  assert.equal(fitsEditorLimit('a'.repeat(STUDIO_LIMITS.editorChars + 1)), false);
});
