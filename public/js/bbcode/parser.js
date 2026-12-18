// Faithful port of f-list/exported BBCodeParser, CoreBBCodeParser,
// StandardBBCodeParser, and ChatBBCodeParser producing a pure AST + diagnostics.

import {
  KNOWN_TAG_NAMES,
  COLOR_PARAM_REGEX,
  FCHAT_ONLY_TAGS,
  FOREIGN_TAGS,
  MODES,
  OFFICIAL_COLOR_SET,
  PROFILE_ONLY_TAGS,
  TAG_SPEC_MAP,
  URL_FORMAT,
  URL_REGEX,
  USERNAME_REGEX,
} from './spec.js';

const MAX_DEPTH = 100;
const URL_PATTERN = new RegExp(URL_FORMAT, 'gi');
const URL_CLOSE = /\[\s*\/\s*url\s*\]/gi;

export function fixUrl(url) {
  let out = String(url || '').trim();
  if (/^www\./i.test(out)) {
    out = `https://${out}`;
  }
  return out.replace(/ /g, '%20').replace(/\[/g, '%5B').replace(/\]/g, '%5D');
}

export function extractDomain(url) {
  const pieces = URL_REGEX.exec(url);
  if (!pieces) return null;
  const match = pieces[1].match(/(?:(?:https?|ftps?|irc):)?\/\/(?:www\.)?([^/]+)/i);
  return match ? match[1] : null;
}

function getActiveSpecs(mode) {
  const m = mode === MODES.FCHAT ? MODES.FCHAT : MODES.PROFILE;
  const active = new Map();
  for (const [tag, spec] of TAG_SPEC_MAP.entries()) {
    if (spec.modes.includes(m)) {
      active.set(tag, spec);
    }
  }
  return active;
}

function tagAllowsChild(spec, childTag) {
  if (!spec || spec.allowedTags === null) return true;
  return spec.allowedTags.includes(childTag);
}

function tagHead(inside) {
  let body = inside.trim();
  let close = false;
  if (body.startsWith('/')) {
    close = true;
    body = body.slice(1).trim();
  }
  const eq = body.indexOf('=');
  const name = (eq === -1 ? body : body.slice(0, eq)).trim().toLowerCase();
  return { close, name };
}

// Auto-link bare URLs outside [noparse], tag parameters, and [url] bodies.
// A URL match cannot include [ or ], so a following tag stays a tag.
function linkOutsideTags(seg) {
  let out = '';
  let i = 0;
  let closeAt = -1;
  let openAt = -1;
  let found = null;
  while (i < seg.length) {
    if (seg[i] === '[') {
      if (closeAt !== -1 && closeAt <= i) closeAt = -1;
      if (closeAt === -1) closeAt = seg.indexOf(']', i + 1);
      if (openAt !== -1 && openAt <= i) openAt = -1;
      if (openAt === -1) openAt = seg.indexOf('[', i + 1);
      const isTag = closeAt !== -1
        && (openAt === -1 || openAt > closeAt)
        && KNOWN_TAG_NAMES.has(tagHead(seg.slice(i + 1, closeAt)).name);
      if (!isTag) {
        out += '[';
        i += 1;
        continue;
      }
      const head = tagHead(seg.slice(i + 1, closeAt));
      out += seg.slice(i, closeAt + 1);
      i = closeAt + 1;
      if (head.name === 'url' && !head.close) {
        URL_CLOSE.lastIndex = i;
        const end = URL_CLOSE.exec(seg);
        const stop = end ? end.index : seg.length;
        out += seg.slice(i, stop);
        i = stop;
      }
      continue;
    }

    if (!found || found.index < i) {
      URL_PATTERN.lastIndex = i;
      found = URL_PATTERN.exec(seg);
      if (!found) {
        out += seg.slice(i);
        break;
      }
    }
    if (openAt !== -1 && openAt <= i) openAt = -1;
    if (openAt === -1) openAt = seg.indexOf('[', i);
    if (openAt !== -1 && openAt < found.index) {
      out += seg.slice(i, openAt);
      i = openAt;
      continue;
    }
    out += seg.slice(i, found.index);
    out += `[url]${found[0]}[/url]`;
    i = found.index + found[0].length;
  }
  return out;
}

export function stripAllTags(input) {
  const src = String(input ?? '');
  let out = '';
  let i = 0;
  while (i < src.length) {
    const open = src.indexOf('[', i);
    if (open === -1) {
      out += src.slice(i);
      break;
    }
    out += src.slice(i, open);
    const close = src.indexOf(']', open + 1);
    if (close === -1) {
      out += src.slice(open);
      break;
    }
    if (KNOWN_TAG_NAMES.has(tagHead(src.slice(open + 1, close)).name)) {
      i = close + 1;
    } else {
      out += '[';
      i = open + 1;
    }
  }
  return out;
}

function autoLinkBareUrls(input) {
  if (!input) return input;
  const segments = input.split(/(\[noparse\][\s\S]*?\[\/noparse\])/gi);
  return segments.map((seg, idx) => (idx % 2 === 1 ? seg : linkOutsideTags(seg))).join('');
}

export function parseBBCode(rawInput, options = {}) {
  const mode = options.mode === MODES.FCHAT ? MODES.FCHAT : MODES.PROFILE;
  const makeLinksClickable = options.makeLinksClickable !== false;
  const activeTags = getActiveSpecs(mode);
  const warnings = [];
  const incompatibleTagsFound = new Set();

  const source = typeof rawInput === 'string' ? rawInput : '';
  const input = makeLinksClickable && source.length > 0 ? autoLinkBareUrls(source) : source;

  let line = 1;
  let column = 1;
  let currentTag = { tag: '<root>', line: 1, column: 1 };

  function pushWarning(type, tag, message, loc = null) {
    warnings.push({
      type,
      tag,
      line: loc ? loc.line : line,
      column: loc ? loc.column : column,
      inside: currentTag.tag,
      message,
    });
  }

  function appendText(parent, text) {
    if (!parent || !text) return;
    const last = parent.children[parent.children.length - 1];
    if (last && last.type === 'text') {
      last.value += text;
    } else {
      parent.children.push({ type: 'text', value: text });
    }
  }

  function createNode(spec, param, textContent, loc) {
    const tag = spec.tag;

    if (spec.type === 'simple') {
      if (param.length > 0) {
        pushWarning('param', tag, `Unexpected parameter "${param}" on [${tag}] tag.`, loc);
      }
      return {
        type: 'element',
        tag,
        param: '',
        children: [],
      };
    }

    if (tag === 'color') {
      if (!COLOR_PARAM_REGEX.test(param)) {
        const lower = param.toLowerCase();
        let detail;
        if (/^#?[0-9a-f]{3,8}$/i.test(param) || /^rgb/i.test(param)) {
          detail = `Invalid color "${param}". F-List does not support hex or RGB colors — use one of the 12 official lowercase names.`;
        } else if (OFFICIAL_COLOR_SET.has(lower)) {
          detail = `Invalid color "${param}". F-List color names are strictly lowercase — use [color=${lower}].`;
        } else if (lower === 'grey') {
          detail = `Invalid color "${param}". F-List spells this "gray" (American spelling, lowercase).`;
        } else {
          detail = `Invalid color "${param}". Must be one of: red, orange, yellow, green, cyan, blue, purple, pink, white, gray, brown, black.`;
        }
        pushWarning('color', 'color', detail, loc);
        return null;
      }
      return {
        type: 'element',
        tag: 'color',
        param,
        color: param,
        children: [],
      };
    }

    if (tag === 'url') {
      let url = '';
      let display = textContent;
      if (param.length > 0) {
        url = param.trim();
        if (textContent.length === 0) display = param;
      } else if (textContent.length > 0) {
        url = textContent.trim();
      } else {
        pushWarning('url', 'url', '[url] tag contains no URL.', loc);
        return null;
      }
      const fixed = fixUrl(url);
      if (!URL_REGEX.test(fixed)) {
        pushWarning(
          'url',
          'url',
          `Invalid URL "${url}". F-List requires http://, https://, ftp://, ftps://, or irc:// (or www.).`,
          loc,
        );
        return {
          type: 'element',
          tag: 'url',
          param,
          invalid: true,
          href: fixed,
          display: `[BAD URL] ${fixed}`,
          domain: null,
          children: [],
        };
      }
      return {
        type: 'element',
        tag: 'url',
        param,
        invalid: false,
        href: fixed,
        display,
        domain: extractDomain(fixed),
        children: [],
      };
    }

    if (tag === 'spoiler') {
      if (param.length > 0) {
        pushWarning('param', 'spoiler', `Unexpected parameter "${param}" on [spoiler] tag (F-List spoilers do not support custom labels).`, loc);
      }
      return {
        type: 'element',
        tag: 'spoiler',
        param: '',
        children: [],
      };
    }

    if (tag === 'quote') {
      if (param !== '') {
        pushWarning('param', 'quote', `Unexpected parameter "${param}" on [quote] tag (F-List quotes do not take an author parameter).`, loc);
      }
      return {
        type: 'element',
        tag: 'quote',
        param: '',
        children: [],
      };
    }

    if (tag === 'collapse') {
      if (param === '') {
        pushWarning('param', 'collapse', '[collapse] requires a title parameter, e.g. [collapse=Header]...[/collapse].', loc);
      }
      return {
        type: 'element',
        tag: 'collapse',
        param,
        title: param,
        children: [],
      };
    }

    if (tag === 'col') {
      const size = param === '1' || param === '2' || param === '3' ? param : 'auto';
      if (param !== '' && size === 'auto') {
        pushWarning('param', 'col', `[col=${param}] is not a standard preset (1, 2, or 3); falling back to equal auto width.`, loc);
      }
      return {
        type: 'element',
        tag: 'col',
        param,
        colSize: size,
        children: [],
      };
    }

    if (tag === 'user' || tag === 'icon' || tag === 'eicon') {
      if (param !== '') {
        pushWarning('param', tag, `Unexpected parameter "${param}" on [${tag}] tag.`, loc);
      }
      if (!USERNAME_REGEX.test(textContent) || textContent.trim().length === 0) {
        pushWarning('param', tag, `Invalid name "${textContent}" inside [${tag}]. Only letters, digits, spaces, _ and - are allowed.`, loc);
        return null;
      }
      return {
        type: 'element',
        tag,
        param: '',
        value: textContent,
        children: [],
      };
    }

    if (tag === 'img') {
      if (!/^\d+$/.test(param)) {
        pushWarning('param', 'img', `[img=${param}] requires a numeric F-List inline image ID (external URLs are not supported).`, loc);
        return null;
      }
      return {
        type: 'element',
        tag: 'img',
        param,
        inlineId: param,
        alt: textContent,
        children: [],
      };
    }

    if (tag === 'channel') {
      if (param !== '') {
        pushWarning('param', 'channel', `Unexpected parameter "${param}" on [channel] tag.`, loc);
      }
      return {
        type: 'element',
        tag: 'channel',
        param: '',
        channelId: textContent,
        label: textContent,
        children: [],
      };
    }

    if (tag === 'session') {
      if (param === '') {
        pushWarning('param', 'session', '[session] expects a room title parameter, e.g. [session=Room Title]ADH-code[/session].', loc);
      }
      return {
        type: 'element',
        tag: 'session',
        param,
        channelId: textContent,
        label: param || textContent,
        children: [],
      };
    }

    return null;
  }

  function parseSegment(start, selfSpec, parent, isAllowed, depth, inLiteral = false) {
    const prevTag = currentTag;
    const selfAllowed = selfSpec !== null ? isAllowed(selfSpec.tag) : true;
    const literalHere = inLiteral || (selfSpec !== null && (selfSpec.tag === 'noparse' || selfSpec.type === 'text'));

    let nextAllowed = isAllowed;
    if (selfSpec !== null) {
      const parentAllowed = isAllowed;
      nextAllowed = (name) => tagAllowsChild(selfSpec, name) && parentAllowed(name);
      currentTag = { tag: selfSpec.tag, line, column };
    }

    let tagStart = -1;
    let paramStart = -1;
    let mark = start;

    for (let i = start; i < input.length; ++i) {
      const ch = input[i];
      ++column;
      if (ch === '\n') {
        ++line;
        column = 1;
      }

      if (ch === '[') {
        tagStart = i;
        paramStart = -1;
      } else if (ch === '=' && paramStart === -1 && tagStart !== -1) {
        paramStart = i;
      } else if (ch === ']' && tagStart !== -1) {
        const paramIndex = paramStart === -1 ? i : paramStart;
        let tagKey = input.substring(tagStart + 1, paramIndex).trim().toLowerCase();
        if (tagKey.length === 0) {
          tagStart = -1;
          continue;
        }
        const param = paramStart > tagStart ? input.substring(paramStart + 1, i).trim() : '';
        const isClose = tagKey[0] === '/';
        if (isClose) tagKey = tagKey.slice(1).trim();

        const spec = activeTags.get(tagKey);
        if (!spec) {
          if (!literalHere && !isClose && parent !== null) {
            const loc = { line, column };
            if (mode === MODES.FCHAT && PROFILE_ONLY_TAGS.has(tagKey)) {
              incompatibleTagsFound.add(tagKey);
              pushWarning('mode', tagKey, `[${tagKey}] is a Profiles & Forums tag and does not work in F-Chat.`, loc);
            } else if (mode === MODES.PROFILE && FCHAT_ONLY_TAGS.has(tagKey)) {
              incompatibleTagsFound.add(tagKey);
              pushWarning('mode', tagKey, `[${tagKey}] is an F-Chat-only tag and is not parsed on Profiles & Forums.`, loc);
            } else if (Object.prototype.hasOwnProperty.call(FOREIGN_TAGS, tagKey)) {
              pushWarning('foreign', tagKey, FOREIGN_TAGS[tagKey], loc);
            }
          }
          tagStart = -1;
          continue;
        }

        const loc = { line, column };

        if (!isClose) {
          const allowed = nextAllowed(tagKey);

          if (!allowed && !literalHere && parent !== null) {
            pushWarning(
              'nesting',
              tagKey,
              `[${tagKey}] is not allowed inside [${currentTag.tag}] on F-List (rendered as literal text).`,
              loc,
            );
          }

          if (parent !== null) {
            appendText(parent, input.substring(mark, allowed && depth <= MAX_DEPTH ? tagStart : i + 1));
            mark = i + 1;
          }

          if (!allowed || parent === null || depth > MAX_DEPTH) {
            if (depth > MAX_DEPTH && !literalHere && parent !== null) {
              pushWarning('nesting', tagKey, `Maximum nesting depth (${MAX_DEPTH}) exceeded.`, loc);
            }
            if (!spec.noClosingTag && !literalHere && depth <= MAX_DEPTH) {
              i = parseSegment(i + 1, spec, parent, nextAllowed, depth + 1, literalHere);
              mark = i + 1;
            }
            tagStart = -1;
            paramStart = -1;
            continue;
          }

          let node = null;
          if (spec.type === 'text') {
            const contentStart = i + 1;
            const endIdx = parseSegment(contentStart, spec, null, nextAllowed, depth + 1, true);
            const closingStart = input.lastIndexOf('[', endIdx);
            const hasExplicitClose =
              closingStart >= contentStart &&
              input[endIdx] === ']' &&
              input.substring(closingStart + 1, endIdx).trim().toLowerCase() === `/${tagKey}`;
            const rawInner = hasExplicitClose
              ? input.substring(contentStart, closingStart)
              : input.substring(contentStart, endIdx);
            node = createNode(spec, param, rawInner, loc);
            if (node === null) {
              appendText(parent, input.substring(tagStart, Math.min(endIdx + 1, input.length)));
            } else {
              parent.children.push(node);
            }
            i = endIdx;
          } else {
            node = createNode(spec, param, '', loc);
            if (node === null) {
              appendText(parent, input.substring(tagStart, i + 1));
            } else {
              parent.children.push(node);
            }
            if (!spec.noClosingTag) {
              const targetParent = node !== null ? node : parent;
              const childLiteral = literalHere || spec.tag === 'noparse';
              i = parseSegment(i + 1, spec, targetParent, nextAllowed, depth + 1, childLiteral);
              if (node === null) {
                const closePos = input.lastIndexOf('[', i);
                if (closePos >= 0 && i < input.length) {
                  appendText(parent, input.substring(closePos, i + 1));
                }
              }
            }
          }

          mark = i + 1;
          currentTag = selfSpec !== null ? { tag: selfSpec.tag, line: currentTag.line, column: currentTag.column } : prevTag;
          tagStart = -1;
          paramStart = -1;
        } else if (selfSpec !== null) {
          if (selfSpec.tag === tagKey) {
            if (parent !== null) {
              appendText(parent, input.substring(mark, selfAllowed ? tagStart : i + 1));
            }
            currentTag = prevTag;
            return i;
          }
          if (!selfAllowed) {
            currentTag = prevTag;
            return mark - 1;
          }
          if (nextAllowed(tagKey) && !literalHere) {
            pushWarning('syntax', tagKey, `Unexpected closing [/${tagKey}] tag. Expected [/${selfSpec.tag}] first.`, loc);
          }
          tagStart = -1;
          paramStart = -1;
        } else if (nextAllowed(tagKey) && !literalHere) {
          pushWarning('syntax', tagKey, `Found closing [/${tagKey}] tag that was never opened.`, loc);
          tagStart = -1;
          paramStart = -1;
        }
      }
    }

    if (mark < input.length && parent !== null) {
      appendText(parent, input.substring(mark));
      mark = input.length;
    }
    if (selfSpec !== null && selfAllowed && !inLiteral) {
      pushWarning('syntax', selfSpec.tag, `Unclosed [${selfSpec.tag}] tag — automatically closed at end of input.`);
    }
    currentTag = prevTag;
    if (parent === null) return input.length;
    return mark;
  }

  const root = { type: 'root', mode, children: [] };
  if (input.length > 0) {
    parseSegment(0, null, root, () => true, 0);
  }

  return {
    mode,
    ast: root,
    warnings,
    incompatibleTags: [...incompatibleTagsFound],
  };
}

export function analyzeCompatibility(input, mode) {
  const result = parseBBCode(input, { mode });
  return {
    mode: result.mode,
    warnings: result.warnings,
    incompatibleTags: result.incompatibleTags,
    hasIncompatibleTags: result.incompatibleTags.length > 0,
    isClean: result.warnings.length === 0,
  };
}

// Strips tags incompatible with the target mode while preserving [noparse] contents
// verbatim and keeping inner prose from container tags.
export function stripIncompatibleTags(input, mode) {
  if (!input) return '';
  const targetMode = mode === MODES.FCHAT ? MODES.FCHAT : MODES.PROFILE;
  const disallowed = targetMode === MODES.FCHAT ? PROFILE_ONLY_TAGS : FCHAT_ONLY_TAGS;

  // Protect [noparse]...[/noparse] spans from modification.
  const segments = input.split(/(\[noparse\][\s\S]*?\[\/noparse\])/gi);

  const cleaned = segments
    .map((segment, idx) => {
      if (idx % 2 === 1) return segment;
      let out = segment;

      if (targetMode === MODES.FCHAT) {
        // Remove inline image tags completely since profile inline IDs have no F-Chat equivalent.
        out = out.replace(/\[img\s*=\s*[^\]]*\][\s\S]*?\[\/img\]/gi, '');
        // Remove self-closing [hr] (and any stray [/hr]).
        out = out.replace(/\[\/?hr(?:\s*=[^\]]*)?\]/gi, '');
      }

      if (targetMode === MODES.PROFILE) {
        // Preserve readable room title for [session=Title]ADH-code[/session] -> Title (or content if no title).
        out = out.replace(/\[session\s*=\s*([^\]]*)\]([\s\S]*?)\[\/session\]/gi, (_, title, inner) => {
          const t = title.trim();
          return t || inner;
        });
      }

      // Unwrap remaining disallowed container tags, preserving inner text.
      out = out.replace(/\[(\/?)\s*([a-z0-9]+)(?:\s*=[^\]]*)?\]/gi, (full, slash, rawName) => {
        const name = rawName.toLowerCase();
        if (disallowed.has(name)) {
          return '';
        }
        return full;
      });

      return out;
    })
    .join('');

  // Tidy accidental triple+ blank lines created when stripping [hr] or [row]/[col].
  return cleaned.replace(/\n{3,}/g, '\n\n');
}
