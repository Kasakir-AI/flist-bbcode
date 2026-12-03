import test from 'node:test';
import assert from 'node:assert/strict';
import { MODES, OFFICIAL_COLOR_SET, RAINBOW_PRESETS } from '../public/js/bbcode/spec.js';
import { parseBBCode } from '../public/js/bbcode/parser.js';
import { buildColorCycle, generateRainbow, measureFChatLimits } from '../public/js/bbcode/rainbow.js';

test('all presets use exclusively F-List 12 official lowercase colors', () => {
  assert.ok(RAINBOW_PRESETS.length >= 10);
  for (const preset of RAINBOW_PRESETS) {
    assert.ok(preset.colors.length > 0);
    for (const col of preset.colors) {
      assert.ok(OFFICIAL_COLOR_SET.has(col), `Preset "${preset.id}" has non-official color "${col}"`);
    }
  }
});

test('rejects hex codes, uppercase colors, and empty palettes', () => {
  assert.throws(() => generateRainbow('hi', { colors: ['#ff0000', '#00ff00'] }));
  assert.throws(() => generateRainbow('hi', { colors: ['Red', 'Blue'] }));
  assert.throws(() => generateRainbow('hi', { colors: ['grey'] }));
  assert.throws(() => buildColorCycle([]));
});

test('Per Letter skips whitespace and merges consecutive identical colors', () => {
  const res = generateRainbow('A B C', {
    colors: ['red', 'blue'],
    granularity: 'letter',
    pattern: 'loop',
  });
  assert.equal(res.bbcode, '[color=red]A[/color] [color=blue]B[/color] [color=red]C[/color]');
  assert.equal(parseBBCode(res.bbcode, { mode: MODES.FCHAT }).warnings.length, 0);

  const merged = generateRainbow('AB', {
    colors: ['pink'],
    granularity: 'letter',
  });
  assert.equal(merged.bbcode, '[color=pink]AB[/color]');
});

test('Per Word, Compact Bands, and Per Line modes generate valid compact BBCode', () => {
  const word = generateRainbow('one two three', {
    colors: ['red', 'yellow', 'cyan'],
    granularity: 'word',
  });
  assert.equal(word.bbcode, '[color=red]one[/color] [color=yellow]two[/color] [color=cyan]three[/color]');

  const bands = generateRainbow('ABCDEFGHIJKL', {
    colors: ['red', 'yellow', 'cyan'],
    granularity: 'bands',
  });
  assert.equal(bands.bbcode, '[color=red]ABCD[/color][color=yellow]EFGH[/color][color=cyan]IJKL[/color]');
  assert.ok(bands.bbcode.length < generateRainbow('ABCDEFGHIJKL', { colors: ['red', 'yellow', 'cyan'], granularity: 'letter' }).bbcode.length);

  const lines = generateRainbow('Line 1\n\nLine 2', {
    colors: ['orange', 'green'],
    granularity: 'line',
  });
  assert.equal(lines.bbcode, '[color=orange]Line 1[/color]\n\n[color=green]Line 2[/color]');
});

test('Loop, Wave, Reverse patterns and Offset slider behave accurately', () => {
  assert.deepEqual(buildColorCycle(['red', 'yellow', 'blue'], 'loop'), ['red', 'yellow', 'blue']);
  assert.deepEqual(buildColorCycle(['red', 'yellow', 'blue'], 'wave'), ['red', 'yellow', 'blue', 'yellow']);
  assert.deepEqual(buildColorCycle(['red', 'yellow', 'blue'], 'reverse'), ['blue', 'yellow', 'red']);

  const wave = generateRainbow('ABCDE', {
    colors: ['red', 'yellow', 'blue'],
    granularity: 'letter',
    pattern: 'wave',
  });
  assert.equal(
    wave.bbcode,
    '[color=red]A[/color][color=yellow]B[/color][color=blue]C[/color][color=yellow]D[/color][color=red]E[/color]',
  );

  const shifted = generateRainbow('ABC', {
    colors: ['red', 'yellow', 'blue'],
    granularity: 'letter',
    pattern: 'loop',
    offset: 1,
  });
  assert.equal(shifted.bbcode, '[color=yellow]A[/color][color=blue]B[/color][color=red]C[/color]');
});

test('extra formatting wrappers follow valid F-List nesting and enforce mode rules', () => {
  const wrapped = generateRainbow('Hi', {
    colors: ['cyan', 'pink'],
    granularity: 'letter',
    mode: MODES.PROFILE,
    wrappers: { align: 'center', spoiler: true, size: 'big', b: true, i: true },
  });
  assert.equal(
    wrapped.bbcode,
    '[center][spoiler][big][b][i][color=cyan]H[/color][color=pink]i[/color][/i][/b][/big][/spoiler][/center]',
  );
  assert.equal(parseBBCode(wrapped.bbcode, { mode: MODES.PROFILE }).warnings.length, 0);

  // Profile-only wrapper in F-Chat mode must throw.
  assert.throws(() =>
    generateRainbow('Hi', {
      colors: ['cyan', 'pink'],
      mode: MODES.FCHAT,
      wrappers: { size: 'big' },
    }),
  );

  // Invalid size + script wrapper must throw.
  assert.throws(() =>
    generateRainbow('Hi', {
      colors: ['cyan', 'pink'],
      mode: MODES.PROFILE,
      wrappers: { size: 'big', script: 'sub' },
    }),
  );
});

test('measureFChatLimits tracks 1,200 RP Ad and 4,096 Chat Message thresholds accurately', () => {
  const small = measureFChatLimits('[color=red]Hello[/color]');
  assert.equal(small.status, 'ok');
  assert.equal(small.overRpAd, false);
  assert.equal(small.overChat, false);

  const adOverflow = measureFChatLimits('a'.repeat(1201));
  assert.equal(adOverflow.status, 'over-ad');
  assert.equal(adOverflow.overRpAd, true);
  assert.equal(adOverflow.overChat, false);

  const chatOverflow = measureFChatLimits('a'.repeat(4097));
  assert.equal(chatOverflow.status, 'over-chat');
  assert.equal(chatOverflow.overRpAd, true);
  assert.equal(chatOverflow.overChat, true);

  // UTF-8 byte count catches multi-byte characters accurately.
  const multi = measureFChatLimits('✦'.repeat(500));
  assert.equal(multi.chars, 500);
  assert.equal(multi.bytes, 1500);
  assert.equal(multi.overRpAd, true);
});
