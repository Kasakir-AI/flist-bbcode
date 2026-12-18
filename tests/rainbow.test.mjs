import test from 'node:test';
import assert from 'node:assert/strict';
import { MODES, OFFICIAL_COLOR_SET, RAINBOW_PRESETS } from '../public/js/bbcode/spec.js';
import { parseBBCode } from '../public/js/bbcode/parser.js';
import {
  buildColorCycle,
  generateRainbow,
  measureFChatLimits,
  RAINBOW_MODES,
  RAINBOW_PATTERNS,
} from '../public/js/bbcode/rainbow.js';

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

test('measureFChatLimits reports the 50,000-byte F-Chat limit', () => {
  assert.deepEqual(measureFChatLimits('a'.repeat(1000)), {
    chars: 1000,
    bytes: 1000,
    limit: 50000,
    over: false,
    pct: 2,
  });

  assert.deepEqual(measureFChatLimits('a'.repeat(50000)), {
    chars: 50000,
    bytes: 50000,
    limit: 50000,
    over: false,
    pct: 100,
  });

  assert.deepEqual(measureFChatLimits('a'.repeat(50001)), {
    chars: 50001,
    bytes: 50001,
    limit: 50000,
    over: true,
    pct: 100,
  });

  const multi = measureFChatLimits('✦'.repeat(500));
  assert.equal(multi.chars, 500);
  assert.equal(multi.bytes, 1500);
  assert.ok(multi.bytes > multi.chars);
  assert.equal(multi.over, false);
  assert.equal(multi.limit, 50000);
});

const CLASSIC = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink'];

const PLAIN_TEXT_OUTPUTS = [
  ['letter', 'loop', 'te', '[color=red]t[/color][color=orange]e[/color]'],
  ['letter', 'loop', 'Hello world', '[color=red]H[/color][color=orange]e[/color][color=yellow]l[/color][color=green]l[/color][color=cyan]o[/color] [color=blue]w[/color][color=purple]o[/color][color=pink]r[/color][color=red]l[/color][color=orange]d[/color]'],
  ['letter', 'loop', 'line one\nline two', '[color=red]l[/color][color=orange]i[/color][color=yellow]n[/color][color=green]e[/color] [color=cyan]o[/color][color=blue]n[/color][color=purple]e[/color]\n[color=pink]l[/color][color=red]i[/color][color=orange]n[/color][color=yellow]e[/color] [color=green]t[/color][color=cyan]w[/color][color=blue]o[/color]'],
  ['letter', 'wave', 'te', '[color=red]t[/color][color=orange]e[/color]'],
  ['letter', 'wave', 'Hello world', '[color=red]H[/color][color=orange]e[/color][color=yellow]l[/color][color=green]l[/color][color=cyan]o[/color] [color=blue]w[/color][color=purple]o[/color][color=pink]r[/color][color=purple]l[/color][color=blue]d[/color]'],
  ['letter', 'wave', 'line one\nline two', '[color=red]l[/color][color=orange]i[/color][color=yellow]n[/color][color=green]e[/color] [color=cyan]o[/color][color=blue]n[/color][color=purple]e[/color]\n[color=pink]l[/color][color=purple]i[/color][color=blue]n[/color][color=cyan]e[/color] [color=green]t[/color][color=yellow]w[/color][color=orange]o[/color]'],
  ['letter', 'reverse', 'te', '[color=pink]t[/color][color=purple]e[/color]'],
  ['letter', 'reverse', 'Hello world', '[color=pink]H[/color][color=purple]e[/color][color=blue]l[/color][color=cyan]l[/color][color=green]o[/color] [color=yellow]w[/color][color=orange]o[/color][color=red]r[/color][color=pink]l[/color][color=purple]d[/color]'],
  ['letter', 'reverse', 'line one\nline two', '[color=pink]l[/color][color=purple]i[/color][color=blue]n[/color][color=cyan]e[/color] [color=green]o[/color][color=yellow]n[/color][color=orange]e[/color]\n[color=red]l[/color][color=pink]i[/color][color=purple]n[/color][color=blue]e[/color] [color=cyan]t[/color][color=green]w[/color][color=yellow]o[/color]'],
  ['word', 'loop', 'te', '[color=red]te[/color]'],
  ['word', 'loop', 'Hello world', '[color=red]Hello[/color] [color=orange]world[/color]'],
  ['word', 'loop', 'line one\nline two', '[color=red]line[/color] [color=orange]one[/color]\n[color=yellow]line[/color] [color=green]two[/color]'],
  ['word', 'wave', 'te', '[color=red]te[/color]'],
  ['word', 'wave', 'Hello world', '[color=red]Hello[/color] [color=orange]world[/color]'],
  ['word', 'wave', 'line one\nline two', '[color=red]line[/color] [color=orange]one[/color]\n[color=yellow]line[/color] [color=green]two[/color]'],
  ['word', 'reverse', 'te', '[color=pink]te[/color]'],
  ['word', 'reverse', 'Hello world', '[color=pink]Hello[/color] [color=purple]world[/color]'],
  ['word', 'reverse', 'line one\nline two', '[color=pink]line[/color] [color=purple]one[/color]\n[color=blue]line[/color] [color=cyan]two[/color]'],
  ['bands', 'loop', 'te', '[color=red]t[/color][color=orange]e[/color]'],
  ['bands', 'loop', 'Hello world', '[color=red]He[/color][color=orange]l[/color][color=yellow]l[/color][color=green]o[/color] [color=cyan]wo[/color][color=blue]r[/color][color=purple]l[/color][color=pink]d[/color]'],
  ['bands', 'loop', 'line one\nline two', '[color=red]li[/color][color=orange]ne[/color] [color=yellow]on[/color][color=green]e[/color]\n[color=cyan]li[/color][color=blue]ne[/color] [color=purple]tw[/color][color=pink]o[/color]'],
  ['bands', 'wave', 'te', '[color=red]t[/color][color=orange]e[/color]'],
  ['bands', 'wave', 'Hello world', '[color=red]H[/color][color=orange]e[/color][color=yellow]l[/color][color=green]l[/color][color=cyan]o[/color] [color=blue]w[/color][color=purple]o[/color][color=pink]r[/color][color=purple]l[/color][color=blue]d[/color]'],
  ['bands', 'wave', 'line one\nline two', '[color=red]l[/color][color=orange]i[/color][color=yellow]n[/color][color=green]e[/color] [color=cyan]o[/color][color=blue]n[/color][color=purple]e[/color]\n[color=pink]l[/color][color=purple]i[/color][color=blue]n[/color][color=cyan]e[/color] [color=green]t[/color][color=yellow]w[/color][color=orange]o[/color]'],
  ['bands', 'reverse', 'te', '[color=pink]t[/color][color=purple]e[/color]'],
  ['bands', 'reverse', 'Hello world', '[color=pink]He[/color][color=purple]l[/color][color=blue]l[/color][color=cyan]o[/color] [color=green]wo[/color][color=yellow]r[/color][color=orange]l[/color][color=red]d[/color]'],
  ['bands', 'reverse', 'line one\nline two', '[color=pink]li[/color][color=purple]ne[/color] [color=blue]on[/color][color=cyan]e[/color]\n[color=green]li[/color][color=yellow]ne[/color] [color=orange]tw[/color][color=red]o[/color]'],
  ['line', 'loop', 'te', '[color=red]te[/color]'],
  ['line', 'loop', 'Hello world', '[color=red]Hello world[/color]'],
  ['line', 'loop', 'line one\nline two', '[color=red]line one[/color]\n[color=orange]line two[/color]'],
  ['line', 'wave', 'te', '[color=red]te[/color]'],
  ['line', 'wave', 'Hello world', '[color=red]Hello world[/color]'],
  ['line', 'wave', 'line one\nline two', '[color=red]line one[/color]\n[color=orange]line two[/color]'],
  ['line', 'reverse', 'te', '[color=pink]te[/color]'],
  ['line', 'reverse', 'Hello world', '[color=pink]Hello world[/color]'],
  ['line', 'reverse', 'line one\nline two', '[color=pink]line one[/color]\n[color=purple]line two[/color]'],
];

test('plain text rainbow output is unchanged for every granularity and pattern', () => {
  for (const [granularity, pattern, text, expected] of PLAIN_TEXT_OUTPUTS) {
    const res = generateRainbow(text, { colors: CLASSIC, granularity, pattern });
    assert.equal(res.bbcode, expected, `${granularity}/${pattern} ${JSON.stringify(text)}`);
  }
});

const REWRAP_INPUTS = ['te', 'Hello world', '[b]Bold[/b] and plain', 'line one\nline two'];

test('applying the rainbow twice matches applying it once', () => {
  for (const preset of RAINBOW_PRESETS) {
    for (const granularity of RAINBOW_MODES) {
      for (const pattern of RAINBOW_PATTERNS) {
        const options = { preset: preset.id, granularity, pattern };
        for (const text of REWRAP_INPUTS) {
          const once = generateRainbow(text, options);
          const twice = generateRainbow(once.bbcode, options);
          assert.equal(
            twice.bbcode,
            once.bbcode,
            `${preset.id}/${granularity}/${pattern} ${JSON.stringify(text)}`,
          );
          for (const mode of [MODES.PROFILE, MODES.FCHAT]) {
            const parsed = parseBBCode(once.bbcode, { mode });
            assert.equal(
              parsed.warnings.length,
              0,
              `${preset.id}/${granularity}/${pattern} ${mode} ${JSON.stringify(text)} ${parsed.warnings[0]?.message ?? ''}`,
            );
          }
        }
      }
    }
  }
});

test('rainbow colors letters and leaves formatting tags in place', () => {
  const letter = generateRainbow('[b]hi[/b] there', {
    colors: CLASSIC,
    granularity: 'letter',
  });
  assert.equal(
    letter.bbcode,
    '[b][color=red]h[/color][color=orange]i[/color][/b] [color=yellow]t[/color][color=green]h[/color][color=cyan]e[/color][color=blue]r[/color][color=purple]e[/color]',
  );

  const word = generateRainbow('[b]hi[/b] there', {
    colors: CLASSIC,
    granularity: 'word',
  });
  assert.equal(word.bbcode, '[b][color=red]hi[/color][/b] [color=orange]there[/color]');

  const line = generateRainbow('[b]hi[/b] there', {
    colors: CLASSIC,
    granularity: 'line',
  });
  assert.equal(line.bbcode, '[b][color=red]hi[/color][/b][color=red] there[/color]');

  const bands = generateRainbow('[b]ABCD[/b]EFGH', {
    colors: ['red', 'yellow', 'cyan'],
    granularity: 'bands',
  });
  assert.equal(
    bands.bbcode,
    '[b][color=red]ABC[/color][color=yellow]D[/color][/b][color=yellow]EF[/color][color=cyan]GH[/color]',
  );

  const replaced = generateRainbow('[color=blue]te[/color]', {
    colors: CLASSIC,
    granularity: 'letter',
  });
  assert.equal(replaced.bbcode, '[color=red]t[/color][color=orange]e[/color]');
});

test('rainbow leaves url, noparse, and other literal tags verbatim', () => {
  const url = generateRainbow('[url=https://www.f-list.net]link[/url] text', {
    colors: CLASSIC,
    granularity: 'letter',
  });
  assert.equal(
    url.bbcode,
    '[url=https://www.f-list.net]link[/url] [color=red]t[/color][color=orange]e[/color][color=yellow]x[/color][color=green]t[/color]',
  );

  const literal = '[noparse][b]x[/b][/noparse]';
  assert.equal(generateRainbow(literal, { colors: CLASSIC }).bbcode, literal);

  const rawSamples = [
    ['[user]Name[/user] z', '[user]Name[/user] [color=red]z[/color]'],
    ['[icon]Name[/icon] z', '[icon]Name[/icon] [color=red]z[/color]'],
    ['[eicon]flist[/eicon] z', '[eicon]flist[/eicon] [color=red]z[/color]'],
    ['[img=12345]Caption[/img] z', '[img=12345]Caption[/img] [color=red]z[/color]'],
    ['[channel]Story[/channel] z', '[channel]Story[/channel] [color=red]z[/color]'],
    ['[session=Starport Lounge]ADH-1[/session] z', '[session=Starport Lounge]ADH-1[/session] [color=red]z[/color]'],
  ];
  for (const [text, expected] of rawSamples) {
    assert.equal(
      generateRainbow(text, { colors: ['red'], granularity: 'letter' }).bbcode,
      expected,
    );
  }
});

test('per-letter still skips whitespace and merges identical colors inside a text segment', () => {
  const spaced = generateRainbow('[b]A B[/b]', {
    colors: ['red', 'blue'],
    granularity: 'letter',
  });
  assert.equal(spaced.bbcode, '[b][color=red]A[/color] [color=blue]B[/color][/b]');

  const merged = generateRainbow('[b]AB[/b]', {
    colors: ['pink'],
    granularity: 'letter',
  });
  assert.equal(merged.bbcode, '[b][color=pink]AB[/color][/b]');
});
