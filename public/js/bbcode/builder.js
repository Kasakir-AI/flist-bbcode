// Any-combination F-List style & color builder.
// Emits tags in strictly valid F-List nesting order and prevents invalid combinations
// (such as big/small/heading + sub/sup, or sub/sup + url, or profile-only tags in F-Chat).

import {
  ALIGN_TAGS,
  INLINE_STYLE_TAGS,
  MODES,
  OFFICIAL_COLOR_SET,
  PROFILE_ONLY_TAGS,
  SCRIPT_TAGS,
  SIZE_TAGS,
  URL_REGEX,
  isTagAllowedInMode,
} from './spec.js';
import { fixUrl } from './parser.js';

export const CANONICAL_WRAPPER_ORDER = Object.freeze([
  'noparse',
  'collapse',
  'quote',
  'indent',
  'align',
  'spoiler',
  'sizeOrScript',
  'b',
  'i',
  'u',
  's',
  'color',
  'url',
]);

export function validateCombo(combo = {}, mode = MODES.PROFILE) {
  const m = mode === MODES.FCHAT ? MODES.FCHAT : MODES.PROFILE;
  const errors = [];

  const color = combo.color ? String(combo.color) : null;
  if (color && !OFFICIAL_COLOR_SET.has(color)) {
    errors.push(
      `Invalid color "${color}". F-List only supports the 12 official lowercase colors (never hex codes).`,
    );
  }

  const size = combo.size ? String(combo.size).toLowerCase() : null;
  const script = combo.script ? String(combo.script).toLowerCase() : null;
  const align = combo.align ? String(combo.align).toLowerCase() : null;

  if (size && !SIZE_TAGS.includes(size)) {
    errors.push(`Unknown size tag "${size}". Valid options: heading, big, small.`);
  }
  if (script && !SCRIPT_TAGS.includes(script)) {
    errors.push(`Unknown script tag "${script}". Valid options: sup, sub.`);
  }
  if (align && !ALIGN_TAGS.includes(align)) {
    errors.push(`Unknown alignment "${align}". Valid options: left, center, right, justify.`);
  }

  // Critical F-List nesting constraint: big/small/heading CANNOT nest with sub/sup in either order.
  if (size && script) {
    errors.push(
      `[${size}] cannot be combined with [${script}] on F-List — size/heading tags and sub/sup tags forbid each other.`,
    );
  }

  // Critical F-List nesting constraint: sub/sup only allow b, i, u, s, color (NOT url).
  const url = combo.url ? String(combo.url).trim() : '';
  if (url && script) {
    errors.push(
      `[url] cannot be nested inside [${script}] on F-List ([${script}] only allows b, i, u, s, and color).`,
    );
  }
  if (url) {
    const fixed = fixUrl(url);
    if (!URL_REGEX.test(fixed)) {
      errors.push(`URL "${url}" must begin with http://, https://, ftp://, ftps://, irc://, or www.`);
    }
  }

  // Check mode locks for all requested tags.
  const requestedTags = [];
  if (combo.noparse) requestedTags.push('noparse');
  if (combo.collapse !== undefined && combo.collapse !== null && combo.collapse !== false) {
    requestedTags.push('collapse');
  }
  if (combo.quote) requestedTags.push('quote');
  if (combo.indent) requestedTags.push('indent');
  if (align) requestedTags.push(align);
  if (combo.spoiler) requestedTags.push('spoiler');
  if (size) requestedTags.push(size);
  if (script) requestedTags.push(script);
  for (const style of INLINE_STYLE_TAGS) {
    if (combo[style]) requestedTags.push(style);
  }
  if (color) requestedTags.push('color');
  if (url) requestedTags.push('url');

  for (const tag of requestedTags) {
    if (!isTagAllowedInMode(tag, m)) {
      if (m === MODES.FCHAT && PROFILE_ONLY_TAGS.has(tag)) {
        errors.push(`[${tag}] is locked in F-Chat Only mode (Profiles & Forums only).`);
      } else {
        errors.push(`[${tag}] is not available in ${m} mode.`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

// Returns the ordered list of opening/closing tag descriptors from outermost to innermost.
export function getComboWrappers(combo = {}, mode = MODES.PROFILE) {
  const check = validateCombo(combo, mode);
  if (!check.valid) {
    return { valid: false, errors: check.errors, wrappers: [] };
  }

  const wrappers = [];

  if (combo.noparse) {
    wrappers.push({ tag: 'noparse', open: '[noparse]', close: '[/noparse]' });
  }
  if (combo.collapse !== undefined && combo.collapse !== null && combo.collapse !== false) {
    const raw = typeof combo.collapse === 'string' ? combo.collapse : 'Details';
    const title = raw.replace(/[[\]]/g, '').trim() || 'Details';
    wrappers.push({ tag: 'collapse', open: `[collapse=${title}]`, close: '[/collapse]' });
  }
  if (combo.quote) {
    wrappers.push({ tag: 'quote', open: '[quote]', close: '[/quote]' });
  }
  if (combo.indent) {
    wrappers.push({ tag: 'indent', open: '[indent]', close: '[/indent]' });
  }
  if (combo.align) {
    const a = String(combo.align).toLowerCase();
    wrappers.push({ tag: a, open: `[${a}]`, close: `[/${a}]` });
  }
  if (combo.spoiler) {
    wrappers.push({ tag: 'spoiler', open: '[spoiler]', close: '[/spoiler]' });
  }

  const tier = combo.size ? String(combo.size).toLowerCase() : combo.script ? String(combo.script).toLowerCase() : null;
  if (tier) {
    wrappers.push({ tag: tier, open: `[${tier}]`, close: `[/${tier}]` });
  }

  for (const style of INLINE_STYLE_TAGS) {
    if (combo[style]) {
      wrappers.push({ tag: style, open: `[${style}]`, close: `[/${style}]` });
    }
  }

  if (combo.color) {
    wrappers.push({ tag: 'color', open: `[color=${combo.color}]`, close: '[/color]' });
  }

  if (combo.url && String(combo.url).trim()) {
    const fixed = fixUrl(combo.url);
    wrappers.push({ tag: 'url', open: `[url=${fixed}]`, close: '[/url]' });
  }

  return { valid: true, errors: [], wrappers };
}

export function wrapWithCombo(text, combo = {}, mode = MODES.PROFILE) {
  const { valid, errors, wrappers } = getComboWrappers(combo, mode);
  if (!valid) {
    throw new Error(errors.join(' '));
  }
  let body = String(text ?? '');
  if (wrappers.length === 0) return body;

  const prefix = wrappers.map((w) => w.open).join('');
  const suffix = wrappers
    .slice()
    .reverse()
    .map((w) => w.close)
    .join('');

  if (body.startsWith(prefix) && body.endsWith(suffix) && body.length >= prefix.length + suffix.length) {
    const inner = body.slice(prefix.length, body.length - suffix.length);
    if (wrappers.every((w) => isBalanced(inner, w.tag))) body = inner;
  }

  return `${prefix}${body}${suffix}`;
}

export function previewComboSyntax(combo = {}, mode = MODES.PROFILE, placeholder = 'text') {
  const { valid, errors, wrappers } = getComboWrappers(combo, mode);
  if (!valid) {
    return { valid: false, errors, preview: '' };
  }
  if (wrappers.length === 0) {
    return { valid: true, errors: [], preview: placeholder };
  }
  const prefix = wrappers.map((w) => w.open).join('');
  const suffix = wrappers
    .slice()
    .reverse()
    .map((w) => w.close)
    .join('');
  return { valid: true, errors: [], preview: `${prefix}${placeholder}${suffix}` };
}

function isBalanced(text, name) {
  let depth = 0;
  for (const m of text.matchAll(new RegExp(`\\[(\\/?)${name}(?:=[^\\]]*)?\\]`, 'gi'))) {
    depth += m[1] ? -1 : 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

export function toggleSimpleTag(fullText, selectionStart, selectionEnd, tag) {
  const src = String(fullText ?? '');
  const start = Math.max(0, Math.min(selectionStart ?? src.length, src.length));
  const end = Math.max(start, Math.min(selectionEnd ?? start, src.length));
  const name = String(tag).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const selected = src.slice(start, end);
  const wrappedSelf = selected.match(new RegExp(`^\\[${name}\\]([\\s\\S]*)\\[\\/${name}\\]$`, 'i'));
  if (wrappedSelf && isBalanced(wrappedSelf[1], name)) {
    const inner = wrappedSelf[1];
    return {
      start,
      end,
      text: inner,
      selectStart: start,
      selectEnd: start + inner.length,
    };
  }

  const open = src.slice(0, start).match(new RegExp(`\\[${name}\\]$`, 'i'));
  const close = src.slice(end).match(new RegExp(`^\\[\\/${name}\\]`, 'i'));
  if (open && close && isBalanced(selected, name)) {
    const regionStart = start - open[0].length;
    const regionEnd = end + close[0].length;
    return {
      start: regionStart,
      end: regionEnd,
      text: selected,
      selectStart: regionStart,
      selectEnd: regionStart + selected.length,
    };
  }

  const openTag = `[${tag}]`;
  const closeTag = `[/${tag}]`;
  if (start === end) {
    const caret = start + openTag.length;
    return {
      start,
      end,
      text: openTag + closeTag,
      selectStart: caret,
      selectEnd: caret,
    };
  }

  const wrapped = openTag + selected + closeTag;
  return {
    start,
    end,
    text: wrapped,
    selectStart: start,
    selectEnd: start + wrapped.length,
  };
}

export function applyComboToSelection(fullText, selectionStart, selectionEnd, combo, mode = MODES.PROFILE, target = 'selection') {
  const src = String(fullText ?? '');
  if (target === 'all') {
    const wrapped = wrapWithCombo(src || 'Sample text', combo, mode);
    return {
      text: wrapped,
      selectionStart: 0,
      selectionEnd: wrapped.length,
    };
  }

  const start = Math.max(0, Math.min(selectionStart ?? src.length, src.length));
  const end = Math.max(start, Math.min(selectionEnd ?? start, src.length));
  const selected = src.slice(start, end);
  const inner = selected.length > 0 ? selected : 'Sample text';
  const wrapped = wrapWithCombo(inner, combo, mode);
  const nextText = src.slice(0, start) + wrapped + src.slice(end);
  return {
    text: nextText,
    selectionStart: start,
    selectionEnd: start + wrapped.length,
  };
}
