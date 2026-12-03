// F-List Rainbow Text Generator
// Strictly uses only F-List's 12 official lowercase color names (never hex codes).
// Supports Per Letter, Per Word, Compact Bands, Per Line; Loop, Wave, Reverse;
// Offset shifting; valid extra F-List formatting wrappers; and F-Chat 1,200 / 4,096 limit tracking.

import { FLIST_LIMITS, MODES, OFFICIAL_COLOR_SET, RAINBOW_PRESETS } from './spec.js';
import { wrapWithCombo } from './builder.js';

export const RAINBOW_MODES = Object.freeze(['letter', 'word', 'bands', 'line']);
export const RAINBOW_PATTERNS = Object.freeze(['loop', 'wave', 'reverse']);

const utf8Encoder = new TextEncoder();

export function splitGraphemes(text) {
  const str = String(text ?? '');
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(seg.segment(str), (s) => s.segment);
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
  const rpAdLimit = FLIST_LIMITS.rpAd;
  const chatLimit = FLIST_LIMITS.chatMessage;
  const overRpAd = bytes > rpAdLimit;
  const overChat = bytes > chatLimit;

  let status = 'ok';
  if (overChat) status = 'over-chat';
  else if (overRpAd) status = 'over-ad';

  return {
    chars,
    bytes,
    rpAdLimit,
    chatLimit,
    overRpAd,
    overChat,
    rpAdPct: Math.min(100, Math.round((bytes / rpAdLimit) * 100)),
    chatPct: Math.min(100, Math.round((bytes / chatLimit) * 100)),
    status,
  };
}

function generatePerLetter(text, cycle, offset) {
  const graphemes = splitGraphemes(text);
  const runs = [];
  let step = 0;

  for (const ch of graphemes) {
    if (/^\s+$/.test(ch)) {
      runs.push({ color: null, text: ch });
    } else {
      const color = pickColorAt(cycle, step, offset);
      step += 1;
      const prev = runs[runs.length - 1];
      if (prev && prev.color === color) {
        prev.text += ch;
      } else {
        runs.push({ color, text: ch });
      }
    }
  }

  return runs
    .map((run) => (run.color ? `[color=${run.color}]${run.text}[/color]` : run.text))
    .join('');
}

function generatePerWord(text, cycle, offset) {
  const tokens = String(text).split(/(\s+)/);
  let step = 0;
  return tokens
    .map((tok) => {
      if (!tok || /^\s+$/.test(tok)) return tok;
      const color = pickColorAt(cycle, step, offset);
      step += 1;
      return `[color=${color}]${tok}[/color]`;
    })
    .join('');
}

function generateCompactBands(text, colors, pattern, offset) {
  const graphemes = splitGraphemes(text);
  const nonWsCount = graphemes.filter((g) => !/^\s+$/.test(g)).length;
  if (nonWsCount === 0) return String(text);

  const cycle = buildColorCycle(colors, pattern);
  // For wave bands, return symmetrically to the starting color when enough characters exist.
  const desiredBands =
    pattern === 'wave' && colors.length > 1 ? Math.min(nonWsCount, colors.length * 2 - 1) : Math.min(nonWsCount, cycle.length);

  const runs = [];
  let nonWsSeen = 0;

  for (const ch of graphemes) {
    if (ch === '\n' || ch === '\r') {
      runs.push({ color: null, text: ch });
      continue;
    }

    let bandIdx;
    if (/^\s+$/.test(ch)) {
      // Keep intra-line spaces inside the current band so we don't split tags needlessly.
      const prev = runs[runs.length - 1];
      if (prev && prev.color) {
        prev.text += ch;
      } else {
        runs.push({ color: null, text: ch });
      }
      continue;
    }

    bandIdx = Math.min(desiredBands - 1, Math.floor((nonWsSeen * desiredBands) / nonWsCount));
    nonWsSeen += 1;
    const color = pickColorAt(cycle, bandIdx, offset);

    const prev = runs[runs.length - 1];
    if (prev && prev.color === color) {
      prev.text += ch;
    } else {
      runs.push({ color, text: ch });
    }
  }

  return runs
    .map((run) => {
      if (!run.color) return run.text;
      // Keep trailing spaces outside the closing tag so output looks tidy.
      const m = run.text.match(/^([\s\S]*?)([ \t]+)$/);
      if (m) {
        return `[color=${run.color}]${m[1]}[/color]${m[2]}`;
      }
      return `[color=${run.color}]${run.text}[/color]`;
    })
    .join('');
}

function generatePerLine(text, cycle, offset) {
  const lines = String(text).split(/\r?\n/);
  let step = 0;
  return lines
    .map((line) => {
      if (line.trim().length === 0) return line;
      const color = pickColorAt(cycle, step, offset);
      step += 1;
      return `[color=${color}]${line}[/color]`;
    })
    .join('\n');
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

  let colored = '';
  if (src.length > 0) {
    if (granularity === 'word') {
      colored = generatePerWord(src, cycle, offset);
    } else if (granularity === 'bands') {
      colored = generateCompactBands(src, colors, pattern, offset);
    } else if (granularity === 'line') {
      colored = generatePerLine(src, cycle, offset);
    } else {
      colored = generatePerLetter(src, cycle, offset);
    }
  }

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
