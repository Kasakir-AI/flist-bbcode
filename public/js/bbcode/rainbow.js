// F-List Rainbow Text Generator
// Strictly uses only F-List's 12 official lowercase color names (never hex codes).
// Supports Per Letter, Per Word, Compact Bands, Per Line; Loop, Wave, Reverse;
// Offset shifting; valid extra F-List formatting wrappers; and F-Chat's 50,000-byte limit for messages and ads.

import { FLIST_LIMITS, KNOWN_TAG_NAMES, MODES, OFFICIAL_COLOR_SET, RAINBOW_PRESETS } from './spec.js';
import { wrapWithCombo } from './builder.js';

export const RAINBOW_MODES = Object.freeze(['letter', 'word', 'bands', 'line']);
export const RAINBOW_PATTERNS = Object.freeze(['loop', 'wave', 'reverse']);

const utf8Encoder = new TextEncoder();
const graphemeSegmenter =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

export function splitGraphemes(text) {
  const str = String(text ?? '');
  if (graphemeSegmenter) {
    return Array.from(graphemeSegmenter.segment(str), (s) => s.segment);
  }
  return Array.from(str);
}

export function validatePalette(colors) {
  if (!Array.isArray(colors) || colors.length === 0) {
    throw new Error('Rainbow palette must contain at least one official F-List color.');
  }
  const clean = [];
  for (const raw of colors) {
    const c = String(raw);
    if (!OFFICIAL_COLOR_SET.has(c)) {
      throw new Error(
        `Invalid F-List color "${c}". Only the 12 official lowercase colors are allowed (never hex codes).`,
      );
    }
    clean.push(c);
  }
  return clean;
}

export function buildColorCycle(colors, pattern = 'loop') {
  const base = validatePalette(colors);
  if (pattern === 'reverse') {
    return base.slice().reverse();
  }
  if (pattern === 'wave') {
    if (base.length <= 1) return base.slice();
    // Ping-pong cycle without duplicating the turning points: [A, B, C] -> [A, B, C, B]
    const back = base.slice(1, -1).reverse();
    return [...base, ...back];
  }
  return base.slice();
}

export function pickColorAt(cycle, step, offset = 0) {
  const len = cycle.length;
  const shift = ((Math.trunc(Number(offset) || 0) % len) + len) % len;
  return cycle[(step + shift) % len];
}

export function measureFChatLimits(bbcode) {
  const str = String(bbcode ?? '');
  const chars = str.length;
  const bytes = utf8Encoder.encode(str).length;
  const limit = FLIST_LIMITS.fchat;
  const over = bytes > limit;
  const pct = Math.min(100, Math.round((bytes / limit) * 100));
  return { chars, bytes, limit, over, pct };
}

const RAW_SPAN_TAGS = new Set(['url', 'user', 'icon', 'eicon', 'noparse', 'img', 'channel', 'session']);
const TAG_PATTERN = /\[(\/?)([A-Za-z0-9]+)(?:=([^\]]*))?\]/y;

function tokenize(src) {
  const tokens = [];
  let textStart = 0;
  let i = 0;
  while (i < src.length) {
    if (src[i] === '[') {
      TAG_PATTERN.lastIndex = i;
      const match = TAG_PATTERN.exec(src);
      if (match && KNOWN_TAG_NAMES.has(match[2].toLowerCase())) {
        if (i > textStart) tokens.push({ type: 'text', raw: src.slice(textStart, i) });
        tokens.push({
          type: 'tag',
          raw: match[0],
          closing: match[1] === '/',
          name: match[2].toLowerCase(),
        });
        i = TAG_PATTERN.lastIndex;
        textStart = i;
        continue;
      }
    }
    i += 1;
  }
  if (textStart < src.length) tokens.push({ type: 'text', raw: src.slice(textStart) });
  return tokens;
}

function matchingClose(tokens, from, name) {
  for (let i = from; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type === 'tag' && tok.closing && tok.name === name) return i;
  }
  return name === 'noparse' ? tokens.length - 1 : -1;
}

function textSegments(src) {
  const tokens = tokenize(src);
  const parts = [];
  const pushText = (text) => {
    if (!text) return;
    const prev = parts[parts.length - 1];
    if (prev && prev.kind === 'text') prev.text += text;
    else parts.push({ kind: 'text', text });
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type === 'text') {
      pushText(tok.raw);
      continue;
    }
    if (tok.name === 'color') continue;
    if (!tok.closing && RAW_SPAN_TAGS.has(tok.name)) {
      const end = matchingClose(tokens, i + 1, tok.name);
      if (end !== -1) {
        parts.push({ kind: 'literal', text: tokens.slice(i, end + 1).map((part) => part.raw).join('') });
        i = end;
        continue;
      }
    }
    parts.push({ kind: 'literal', text: tok.raw });
  }
  return parts;
}

function colorLetters(text, ctx) {
  const runs = [];
  for (const ch of splitGraphemes(text)) {
    if (/^\s+$/.test(ch)) {
      runs.push({ color: null, text: ch });
    } else {
      const color = pickColorAt(ctx.cycle, ctx.step, ctx.offset);
      ctx.step += 1;
      const prev = runs[runs.length - 1];
      if (prev && prev.color === color) prev.text += ch;
      else runs.push({ color, text: ch });
    }
  }
  return runs.map((run) => (run.color ? `[color=${run.color}]${run.text}[/color]` : run.text)).join('');
}

function colorWords(text, ctx) {
  return String(text)
    .split(/(\s+)/)
    .map((tok) => {
      if (!tok || /^\s+$/.test(tok)) return tok;
      const color = pickColorAt(ctx.cycle, ctx.step, ctx.offset);
      ctx.step += 1;
      return `[color=${color}]${tok}[/color]`;
    })
    .join('');
}

function countNonWhitespace(text) {
  return splitGraphemes(text).filter((g) => !/^\s+$/.test(g)).length;
}

function colorBands(text, ctx) {
  if (ctx.nonWsCount === 0) return String(text);

  const runs = [];
  for (const ch of splitGraphemes(text)) {
    if (ch === '\n' || ch === '\r') {
      runs.push({ color: null, text: ch });
      continue;
    }
    if (/^\s+$/.test(ch)) {
      const prev = runs[runs.length - 1];
      if (prev && prev.color) prev.text += ch;
      else runs.push({ color: null, text: ch });
      continue;
    }

    const bandIdx = Math.min(
      ctx.desiredBands - 1,
      Math.floor((ctx.nonWsSeen * ctx.desiredBands) / ctx.nonWsCount),
    );
    ctx.nonWsSeen += 1;
    const color = pickColorAt(ctx.cycle, bandIdx, ctx.offset);
    const prev = runs[runs.length - 1];
    if (prev && prev.color === color) prev.text += ch;
    else runs.push({ color, text: ch });
  }

  return runs
    .map((run) => {
      if (!run.color) return run.text;
      const trailing = run.text.match(/^([\s\S]*?)([ \t]+)$/);
      if (trailing) return `[color=${run.color}]${trailing[1]}[/color]${trailing[2]}`;
      return `[color=${run.color}]${run.text}[/color]`;
    })
    .join('');
}

function colorLines(text, ctx) {
  const lines = String(text).split(/\r?\n/);
  const endsWithNewline = /\r?\n$/.test(text);
  const out = lines.map((line, index) => {
    if (line.trim().length === 0) return line;
    if (index === 0 && ctx.lineOpen) return `[color=${ctx.lineColor}]${line}[/color]`;
    const color = pickColorAt(ctx.cycle, ctx.step, ctx.offset);
    ctx.step += 1;
    ctx.lineColor = color;
    return `[color=${color}]${line}[/color]`;
  });
  if (endsWithNewline) {
    ctx.lineOpen = false;
  } else {
    const last = lines[lines.length - 1];
    ctx.lineOpen = last.trim().length > 0 || (lines.length === 1 && ctx.lineOpen);
  }
  return out.join('\n');
}

function colorText(src, granularity, colors, pattern, offset, cycle) {
  const parts = textSegments(src);
  const ctx = {
    cycle,
    offset,
    step: 0,
    lineOpen: false,
    lineColor: null,
    nonWsCount: 0,
    nonWsSeen: 0,
    desiredBands: 0,
  };
  if (granularity === 'bands') {
    ctx.nonWsCount = parts.reduce(
      (count, part) => count + (part.kind === 'text' ? countNonWhitespace(part.text) : 0),
      0,
    );
    // Wave bands turn around at the end color, so the span is 2n-1 when enough letters exist.
    ctx.desiredBands =
      pattern === 'wave' && colors.length > 1
        ? Math.min(ctx.nonWsCount, colors.length * 2 - 1)
        : Math.min(ctx.nonWsCount, cycle.length);
  }

  return parts
    .map((part) => {
      if (part.kind === 'literal') return part.text;
      if (granularity === 'word') return colorWords(part.text, ctx);
      if (granularity === 'bands') return colorBands(part.text, ctx);
      if (granularity === 'line') return colorLines(part.text, ctx);
      return colorLetters(part.text, ctx);
    })
    .join('');
}

export function generateRainbow(text, options = {}) {
  const src = String(text ?? '');
  const preset = options.preset ? RAINBOW_PRESETS.find((p) => p.id === options.preset) : null;
  const rawColors = options.colors && options.colors.length > 0 ? options.colors : preset ? preset.colors : RAINBOW_PRESETS[0].colors;
  const colors = validatePalette(rawColors);

  const granularity = RAINBOW_MODES.includes(options.granularity) ? options.granularity : 'letter';
  const pattern = RAINBOW_PATTERNS.includes(options.pattern) ? options.pattern : 'loop';
  const offset = Math.trunc(Number(options.offset) || 0);
  const mode = options.mode === MODES.FCHAT ? MODES.FCHAT : MODES.PROFILE;

  const cycle = buildColorCycle(colors, pattern);

  const colored = src.length > 0 ? colorText(src, granularity, colors, pattern, offset, cycle) : '';

  // Optional outer formatting wrappers (never allows inner color or url conflicts).
  let output = colored;
  if (options.wrappers && colored.length > 0) {
    const cleanWrappers = { ...options.wrappers };
    delete cleanWrappers.color;
    delete cleanWrappers.url;
    output = wrapWithCombo(colored, cleanWrappers, mode);
  }

  return {
    bbcode: output,
    colors,
    cycle,
    granularity,
    pattern,
    offset,
    limits: measureFChatLimits(output),
  };
}
