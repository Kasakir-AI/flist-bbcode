import test from 'node:test';
import assert from 'node:assert/strict';
import { MODES } from '../public/js/bbcode/spec.js';
import { applyComboToSelection, previewComboSyntax, validateCombo, wrapWithCombo } from '../public/js/bbcode/builder.js';
import { parseBBCode } from '../public/js/bbcode/parser.js';

test('wraps any valid combination in canonical F-List nesting order that parses with zero warnings', () => {
  const out = wrapWithCombo(
    'F-List Studio',
    {
      collapse: 'About',
      quote: true,
      indent: true,
      align: 'center',
      spoiler: true,
      size: 'big',
      b: true,
      i: true,
      u: true,
      s: true,
      color: 'cyan',
      url: 'https://www.f-list.net',
    },
    MODES.PROFILE,
  );

  assert.equal(
    out,
    '[collapse=About][quote][indent][center][spoiler][big][b][i][u][s][color=cyan][url=https://www.f-list.net]F-List Studio[/url][/color][/s][/u][/i][/b][/big][/spoiler][/center][/indent][/quote][/collapse]',
  );

  const parsed = parseBBCode(out, { mode: MODES.PROFILE });
  assert.equal(parsed.warnings.length, 0, `Expected 0 warnings, got: ${JSON.stringify(parsed.warnings)}`);
});

test('wraps F-Chat-safe combo with [spoiler], [sub], styles, and color cleanly', () => {
  const out = wrapWithCombo(
    'Whisper',
    { spoiler: true, script: 'sub', b: true, i: true, color: 'pink' },
    MODES.FCHAT,
  );

  assert.equal(out, '[spoiler][sub][b][i][color=pink]Whisper[/color][/i][/b][/sub][/spoiler]');
  const parsed = parseBBCode(out, { mode: MODES.FCHAT });
  assert.equal(parsed.warnings.length, 0);
});

test('prevents invalid big/small/heading + sub/sup nesting combinations', () => {
  for (const size of ['big', 'small', 'heading']) {
    for (const script of ['sub', 'sup']) {
      const check = validateCombo({ size, script }, MODES.PROFILE);
      assert.equal(check.valid, false, `Expected ${size} + ${script} to be invalid`);
      assert.throws(() => wrapWithCombo('hi', { size, script }, MODES.PROFILE));
    }
  }
});

test('prevents [url] inside [sub] or [sup]', () => {
  const check = validateCombo({ script: 'sup', url: 'https://www.f-list.net' }, MODES.PROFILE);
  assert.equal(check.valid, false);
  assert.throws(() => wrapWithCombo('link', { script: 'sub', url: 'https://www.f-list.net' }, MODES.FCHAT));
});

test('rejects hex codes, uppercase colors, and profile-only tags in F-Chat mode', () => {
  assert.equal(validateCombo({ color: '#ff0000' }, MODES.PROFILE).valid, false);
  assert.equal(validateCombo({ color: 'Red' }, MODES.PROFILE).valid, false);
  assert.equal(validateCombo({ color: 'grey' }, MODES.PROFILE).valid, false);

  for (const combo of [{ size: 'big' }, { align: 'center' }, { collapse: 'Bio' }, { quote: true }, { indent: true }]) {
    const check = validateCombo(combo, MODES.FCHAT);
    assert.equal(check.valid, false, `Expected ${JSON.stringify(combo)} to be locked in F-Chat mode`);
  }
});

test('applyComboToSelection wraps selected slice or all text accurately', () => {
  const sel = applyComboToSelection('Hello world!', 6, 11, { b: true, color: 'yellow' }, MODES.FCHAT, 'selection');
  assert.equal(sel.text, 'Hello [b][color=yellow]world[/color][/b]!');
  assert.equal(sel.text.slice(sel.selectionStart, sel.selectionEnd), '[b][color=yellow]world[/color][/b]');

  const all = applyComboToSelection('Hello world!', 0, 0, { align: 'center', b: true }, MODES.PROFILE, 'all');
  assert.equal(all.text, '[center][b]Hello world![/b][/center]');

  const preview = previewComboSyntax({ noparse: true, b: true, color: 'orange' }, MODES.FCHAT, 'hi');
  assert.equal(preview.valid, true);
  assert.equal(preview.preview, '[noparse][b][color=orange]hi[/color][/b][/noparse]');
});

test('collapse titles and URLs cannot contain raw brackets', () => {
  assert.equal(
    wrapWithCombo('body', { collapse: 'Plot [1]' }, MODES.PROFILE),
    '[collapse=Plot 1]body[/collapse]',
  );
  assert.equal(
    wrapWithCombo('body', { collapse: '[[]]' }, MODES.PROFILE),
    '[collapse=Details]body[/collapse]',
  );

  const url = 'https://example.com/a[1]';
  const check = validateCombo({ url }, MODES.PROFILE);
  assert.equal(check.valid, true, check.errors.join(' '));
  assert.equal(wrapWithCombo('link', { url }, MODES.PROFILE), '[url=https://example.com/a%5B1%5D]link[/url]');
  const parsed = parseBBCode('[url=https://example.com/a%5B1%5D]link[/url]');
  assert.equal(parsed.warnings.length, 0);
  assert.equal(parsed.ast.children[0].href, 'https://example.com/a%5B1%5D');
});
