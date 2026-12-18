import {
  FLIST_LIMITS,
  MODES,
  OFFICIAL_COLORS,
  RAINBOW_PRESETS,
  STUDIO_LIMITS,
  TEMPLATES,
  TAG_SPECS,
  fitsEditorLimit,
  isTagAllowedInMode,
} from './bbcode/spec.js';
import { parseBBCode, stripAllTags, stripIncompatibleTags } from './bbcode/parser.js';
import { applyComboToSelection, previewComboSyntax, toggleSimpleTag, validateCombo, wrapWithCombo } from './bbcode/builder.js';
import { buildColorCycle, generateRainbow, measureFChatLimits, pickColorAt } from './bbcode/rainbow.js';
import { renderAstToFragment } from './bbcode/render.js';
import { decodeShare, encodeShare } from './share.js';

const STORAGE_KEY = 'kasakir.flist-bbcode.v1';

const SNIPPETS = {
  url: '[url=https://www.f-list.net]F-List[/url]',
  user: '[user]Example[/user]',
  icon: '[icon]Example[/icon]',
  eicon: '[eicon]flist[/eicon]',
  hr: '\n[hr]\n',
  row: '\n[row]\n[col=3]Left column[/col]\n[col=3]Right column[/col]\n[/row]\n',
  img: '[img=12345]Caption[/img]',
  channel: '[channel]Frontpage[/channel]',
  session: '[session=Room Title]ADH-0123456789abcdef0123[/session]',
};

function defaultCombo() {
  return {
    b: false,
    i: false,
    u: false,
    s: false,
    spoiler: false,
    noparse: false,
    indent: false,
    quote: false,
    collapse: false,
    collapseTitle: 'Details',
    size: '',
    script: '',
    align: '',
    color: '',
    url: '',
    rainbow: false,
  };
}

const state = {
  mode: MODES.PROFILE,
  view: 'formatter',
  flTheme: 'default',
  liveMedia: false,
  refFilter: 'all',
  refQuery: '',
  showExtras: false,
  combo: defaultCombo(),
  rainbow: {
    preset: 'classic',
    colors: [...RAINBOW_PRESETS[0].colors],
    granularity: 'letter',
    pattern: 'loop',
    offset: 0,
    wrappers: {
      b: true,
      i: false,
      u: false,
      s: false,
      spoiler: false,
      size: '',
      script: '',
      align: '',
    },
  },
};

const $ = (id) => document.getElementById(id);

const copyModifier = /mac|iphone|ipad/i.test(navigator.userAgentData?.platform || navigator.platform || '')
  ? 'Cmd'
  : 'Ctrl';

let toastTimer = null;
let pendingShare = null;
let stylesOpen = false;
const phoneQuery = window.matchMedia('(max-width: 760px)');
function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2200);
}

let draftTrimmed = false;

function loadSavedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (saved.mode === MODES.FCHAT || saved.mode === MODES.PROFILE) state.mode = saved.mode;
    if (['default', 'dark', 'light'].includes(saved.flTheme)) state.flTheme = saved.flTheme;
    if (typeof saved.liveMedia === 'boolean') state.liveMedia = saved.liveMedia;
    if (typeof saved.editorText !== 'string') return null;
    if (!fitsEditorLimit(saved.editorText)) {
      saved.editorText = saved.editorText.slice(0, STUDIO_LIMITS.editorChars);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
      } catch {
        // Leave the stored draft if this rewrite cannot shrink it.
      }
      draftTrimmed = true;
    }
    return saved.editorText;
  } catch {
    return null;
  }
}

let saveTimer = 0;
let autosaveFailed = false;

function writeState() {
  if (autosaveFailed) return;
  try {
    const editor = $('bbcode-editor');
    const editorText = editor ? editor.value.slice(0, STUDIO_LIMITS.editorChars) : '';
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        mode: state.mode,
        flTheme: state.flTheme,
        liveMedia: state.liveMedia,
        editorText,
      }),
    );
  } catch {
    autosaveFailed = true;
    showToast('Autosave is off: browser storage is full');
  }
}

function persistState() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeState, STUDIO_LIMITS.saveDebounceMs);
}

function flushState() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  writeState();
}

function buildComboObject() {
  const c = state.combo;
  return {
    b: c.b,
    i: c.i,
    u: c.u,
    s: c.s,
    spoiler: c.spoiler,
    noparse: c.noparse,
    indent: c.indent,
    quote: c.quote,
    collapse: c.collapse ? c.collapseTitle || 'Details' : false,
    size: c.size || undefined,
    script: c.script || undefined,
    align: c.align || undefined,
    color: c.rainbow ? undefined : c.color || undefined,
    url: c.url.trim() || undefined,
  };
}

function applyComboFormatting(text) {
  const comboObj = buildComboObject();
  if (state.combo.rainbow) {
    const rbResult = generateRainbow(text, {
      colors: state.rainbow.colors.length ? state.rainbow.colors : RAINBOW_PRESETS[0].colors,
      granularity: state.rainbow.granularity,
      pattern: state.rainbow.pattern,
      offset: state.rainbow.offset,
      mode: state.mode,
    });
    const outerObj = { ...comboObj };
    delete outerObj.color;
    delete outerObj.url;
    return wrapWithCombo(rbResult.bbcode, outerObj, state.mode);
  }
  return wrapWithCombo(text, comboObj, state.mode);
}

function sanitizeStateForMode() {
  if (state.mode === MODES.FCHAT) {
    state.combo.size = '';
    state.combo.align = '';
    state.combo.indent = false;
    state.combo.quote = false;
    state.combo.collapse = false;
    state.rainbow.wrappers.size = '';
    state.rainbow.wrappers.align = '';
  }
}

function updateModeControls() {
  const isFChat = state.mode === MODES.FCHAT;
  $('mode-profile').classList.toggle('is-active', !isFChat);
  $('mode-profile').setAttribute('aria-pressed', String(!isFChat));
  $('mode-fchat').classList.toggle('is-active', isFChat);
  $('mode-fchat').setAttribute('aria-pressed', String(isFChat));

  document.querySelectorAll('[data-profile-only="true"]').forEach((btn) => {
    btn.disabled = isFChat;
    btn.classList.toggle('is-locked', isFChat);
  });

  document.querySelectorAll('[data-fchat-only="true"]').forEach((btn) => {
    btn.hidden = !isFChat;
  });
}

function updateComboUI() {
  const c = state.combo;

  document.querySelectorAll('[data-combo-flag]').forEach((btn) => {
    const active = Boolean(c[btn.dataset.comboFlag]);
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  document.querySelectorAll('[data-combo-size]').forEach((btn) => {
    const active = c.size === btn.dataset.comboSize;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  document.querySelectorAll('[data-combo-script]').forEach((btn) => {
    const active = c.script === btn.dataset.comboScript;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  document.querySelectorAll('[data-combo-align]').forEach((btn) => {
    const active = c.align === btn.dataset.comboAlign;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  $('combo-rainbow-toggle').classList.toggle('is-active', c.rainbow);
  $('combo-rainbow-toggle').setAttribute('aria-pressed', String(c.rainbow));

  document.querySelectorAll('#combo-swatches .swatch').forEach((btn) => {
    const col = btn.dataset.color || '';
    const active = !c.rainbow && c.color === col;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  $('collapse-title-wrap').hidden = !c.collapse;
  $('combo-extras').hidden = !(state.showExtras || c.collapse || c.url.trim().length > 0);

  const comboObj = buildComboObject();
  const check = validateCombo(comboObj, state.mode);
  const errors = [...check.errors];
  if (c.rainbow && c.url.trim()) {
    errors.push('Rainbow color tags cannot be placed inside [url] (F-List [url] only accepts plain display text).');
  }
  const conflictEl = $('combo-conflict');
  const formulaEl = $('combo-formula');

  if (errors.length > 0) {
    conflictEl.textContent = `⚠ ${errors.join(' ')}`;
    conflictEl.hidden = false;
    formulaEl.textContent = 'Fix the nesting conflict above, then wrap.';
    $('apply-selection').disabled = true;
    $('apply-all').disabled = true;
    return;
  }

  conflictEl.hidden = true;
  $('apply-selection').disabled = false;
  $('apply-all').disabled = false;

  if (c.rainbow) {
    const outerObj = { ...comboObj };
    delete outerObj.color;
    delete outerObj.url;
    const outerPreview = previewComboSyntax(outerObj, state.mode, '<rainbow>');
    formulaEl.textContent = outerPreview.preview;
  } else {
    const syn = previewComboSyntax(comboObj, state.mode, 'text');
    formulaEl.textContent =
      syn.preview === 'text'
        ? 'Pick styles above, then wrap the selection or everything.'
        : syn.preview;
  }
}

let editorFrame = 0;
let editorPainted = false;

function updateEditorAndPreview() {
  if (!editorPainted) {
    editorPainted = true;
    paintEditor();
    return;
  }
  if (editorFrame) return;
  editorFrame = requestAnimationFrame(() => {
    editorFrame = 0;
    paintEditor();
  });
}

function paintEditor() {
  const editor = $('bbcode-editor');
  const raw = editor.value;
  const parsed = parseBBCode(raw, { mode: state.mode });

  // Render live F-List preview safely.
  const previewEl = $('live-preview');
  previewEl.textContent = '';
  if (raw.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'fl-empty-hint';
    empty.textContent = 'The preview shows up here as you type.';
    previewEl.appendChild(empty);
  } else {
    previewEl.appendChild(
      renderAstToFragment(parsed.ast, {
        liveMedia: state.liveMedia,
      }),
    );
  }

  // Update diagnostics bar & one-click strip incompatible tags.
  const statusEl = $('diag-status');
  const stripBtn = $('strip-incompatible');
  const listEl = $('diag-list');

  if (parsed.warnings.length === 0) {
    statusEl.className = 'diag-ok';
    statusEl.textContent = state.mode === MODES.FCHAT ? '✓ Works in F-Chat' : '✓ Works on profiles and forums';
    listEl.hidden = true;
    listEl.textContent = '';
  } else {
    statusEl.className = 'diag-warn';
    const n = parsed.warnings.length;
    statusEl.textContent = `⚠ ${n} compatibility ${n === 1 ? 'warning' : 'warnings'} in ${state.mode === MODES.FCHAT ? 'F-Chat' : 'Profile'} mode`;
    listEl.textContent = '';
    for (const w of parsed.warnings.slice(0, 12)) {
      const li = document.createElement('li');
      li.className = 'diag-item';
      const loc = document.createElement('span');
      loc.className = 'diag-loc';
      loc.textContent = `L${w.line}:${w.column}`;
      const msg = document.createElement('span');
      msg.textContent = w.message;
      li.appendChild(loc);
      li.appendChild(msg);
      listEl.appendChild(li);
    }
    if (parsed.warnings.length > 12) {
      const more = document.createElement('li');
      more.className = 'diag-item';
      more.textContent = `…and ${parsed.warnings.length - 12} more warnings.`;
      listEl.appendChild(more);
    }
    listEl.hidden = false;
  }

  if (parsed.incompatibleTags.length > 0) {
    stripBtn.hidden = false;
    stripBtn.textContent = `Strip incompatible (${parsed.incompatibleTags.map((t) => `[${t}]`).join(', ')})`;
  } else {
    stripBtn.hidden = true;
  }

  // Update char/byte limit pill.
  const limits = measureFChatLimits(raw);
  const pill = $('editor-limit-pill');
  pill.classList.remove('is-warn', 'is-over');
  if (state.mode === MODES.FCHAT) {
    const cap = FLIST_LIMITS.fchat.toLocaleString('en-US');
    pill.textContent = limits.chars === limits.bytes
      ? `${limits.bytes.toLocaleString('en-US')} / ${cap} bytes`
      : `${limits.chars.toLocaleString('en-US')} chars · ${limits.bytes.toLocaleString('en-US')} / ${cap} bytes`;
    if (limits.over) pill.classList.add('is-over');
  } else {
    const cap = FLIST_LIMITS.profile.toLocaleString('en-US');
    pill.textContent = limits.chars === limits.bytes
      ? `${limits.chars.toLocaleString('en-US')} / ${cap} chars`
      : `${limits.chars.toLocaleString('en-US')} chars · ${limits.bytes.toLocaleString('en-US')} / ${cap} bytes`;
    if (limits.bytes > FLIST_LIMITS.profile) pill.classList.add('is-over');
  }

  persistState();
}

function renderRainbowPaletteUI() {
  // Presets
  const presetBox = $('rb-presets');
  presetBox.textContent = '';
  for (const preset of RAINBOW_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `preset-btn${state.rainbow.preset === preset.id ? ' is-active' : ''}`;

    const dots = document.createElement('span');
    dots.className = 'preset-dots';
    dots.setAttribute('aria-hidden', 'true');
    for (const col of preset.colors.slice(0, 5)) {
      const d = document.createElement('span');
      d.className = `dot dot-${col}`;
      dots.appendChild(d);
    }

    btn.appendChild(dots);
    btn.appendChild(document.createTextNode(preset.name));
    btn.addEventListener('click', () => {
      state.rainbow.preset = preset.id;
      state.rainbow.colors = [...preset.colors];
      state.rainbow.offset = 0;
      renderRainbowPaletteUI();
      updateRainbowUI();
      updateComboUI();
    });
    presetBox.appendChild(btn);
  }

  // Active sequence chips
  const seqBox = $('rb-sequence');
  seqBox.textContent = '';
  if (state.rainbow.colors.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'seq-empty';
    empty.textContent = 'Add colors below to build your own sequence.';
    seqBox.appendChild(empty);
  } else {
    state.rainbow.colors.forEach((col, idx) => {
      const chip = document.createElement('span');
      chip.className = 'seq-chip';

      const dot = document.createElement('span');
      dot.className = `dot dot-${col}`;
      dot.setAttribute('aria-hidden', 'true');
      chip.appendChild(dot);

      const label = document.createElement('span');
      label.textContent = col;
      chip.appendChild(label);

      if (idx > 0) {
        const left = document.createElement('button');
        left.type = 'button';
        left.className = 'seq-chip-btn';
        left.textContent = '‹';
        left.title = `Move ${col} left`;
        left.addEventListener('click', () => {
          const arr = state.rainbow.colors;
          [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
          state.rainbow.preset = 'custom';
          renderRainbowPaletteUI();
          updateRainbowUI();
        });
        chip.appendChild(left);
      }

      if (idx < state.rainbow.colors.length - 1) {
        const right = document.createElement('button');
        right.type = 'button';
        right.className = 'seq-chip-btn';
        right.textContent = '›';
        right.title = `Move ${col} right`;
        right.addEventListener('click', () => {
          const arr = state.rainbow.colors;
          [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
          state.rainbow.preset = 'custom';
          renderRainbowPaletteUI();
          updateRainbowUI();
        });
        chip.appendChild(right);
      }

      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'seq-chip-btn';
      rm.textContent = '×';
      rm.title = `Remove ${col}`;
      rm.addEventListener('click', () => {
        state.rainbow.colors.splice(idx, 1);
        state.rainbow.preset = 'custom';
        renderRainbowPaletteUI();
        updateRainbowUI();
      });
      chip.appendChild(rm);

      seqBox.appendChild(chip);
    });
  }
}

let rainbowFrame = 0;
let rainbowPainted = false;

function rainbowSource() {
  const field = $('rb-input');
  if (field.value.length > STUDIO_LIMITS.rainbowInputChars) {
    field.value = field.value.slice(0, STUDIO_LIMITS.rainbowInputChars);
  }
  return field.value;
}

function updateRainbowUI() {
  if (state.view !== 'rainbow') return;
  if (!rainbowPainted) {
    rainbowPainted = true;
    paintRainbow();
    return;
  }
  if (rainbowFrame) return;
  rainbowFrame = requestAnimationFrame(() => {
    rainbowFrame = 0;
    if (state.view !== 'rainbow') return;
    paintRainbow();
  });
}

function rainbowOutput() {
  if (rainbowFrame) {
    cancelAnimationFrame(rainbowFrame);
    rainbowFrame = 0;
    paintRainbow();
  }
  return $('rb-output').textContent;
}

function paintRainbow() {
  const rb = state.rainbow;

  document.querySelectorAll('[data-rb-gran]').forEach((btn) => {
    const active = rb.granularity === btn.dataset.rbGran;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  document.querySelectorAll('[data-rb-pattern]').forEach((btn) => {
    const active = rb.pattern === btn.dataset.rbPattern;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  document.querySelectorAll('[data-rb-flag]').forEach((btn) => {
    const active = Boolean(rb.wrappers[btn.dataset.rbFlag]);
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  document.querySelectorAll('[data-rb-script]').forEach((btn) => {
    const active = rb.wrappers.script === btn.dataset.rbScript;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  document.querySelectorAll('[data-rb-size]').forEach((btn) => {
    const active = rb.wrappers.size === btn.dataset.rbSize;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  document.querySelectorAll('[data-rb-align]').forEach((btn) => {
    const active = rb.wrappers.align === btn.dataset.rbAlign;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  const activeColors = rb.colors.length > 0 ? rb.colors : ['red'];
  const cycle = buildColorCycle(activeColors, rb.pattern);
  const maxOffset = Math.max(0, cycle.length - 1);
  if (rb.offset > maxOffset) rb.offset = maxOffset;

  const slider = $('rb-offset');
  slider.max = String(maxOffset);
  slider.value = String(rb.offset);
  const startCol = pickColorAt(cycle, 0, rb.offset);
  $('rb-offset-readout').textContent = `${rb.offset} (${startCol})`;

  const text = rainbowSource();
  const result = generateRainbow(text, {
    colors: activeColors,
    granularity: rb.granularity,
    pattern: rb.pattern,
    offset: rb.offset,
    mode: state.mode,
    wrappers: {
      b: rb.wrappers.b,
      i: rb.wrappers.i,
      u: rb.wrappers.u,
      s: rb.wrappers.s,
      spoiler: rb.wrappers.spoiler,
      size: rb.wrappers.size || undefined,
      script: rb.wrappers.script || undefined,
      align: rb.wrappers.align || undefined,
    },
  });

  $('rb-output').textContent = result.bbcode;

  const prevEl = $('rb-preview');
  prevEl.textContent = '';
  if (!result.bbcode) {
    const hint = document.createElement('span');
    hint.className = 'fl-empty-hint';
    hint.textContent = 'Type on the left to see the rainbow here.';
    prevEl.appendChild(hint);
  } else {
    const parsed = parseBBCode(result.bbcode, { mode: state.mode });
    prevEl.appendChild(renderAstToFragment(parsed.ast, { liveMedia: state.liveMedia }));
  }

  const lim = result.limits;
  const statusEl = $('rb-limit-status');
  const countPill = $('rb-char-count');
  const bar = $('rb-fchat-bar');
  const cap = FLIST_LIMITS.fchat.toLocaleString('en-US');

  countPill.classList.remove('is-warn', 'is-over');
  bar.classList.remove('is-warn', 'is-over');

  const byteNote = lim.bytes !== lim.chars ? ` (${lim.bytes.toLocaleString('en-US')} B)` : '';
  countPill.textContent = `${lim.chars.toLocaleString('en-US')} chars${byteNote}`;
  $('rb-fchat-label').textContent = `${lim.bytes.toLocaleString('en-US')} / ${cap}`;
  bar.max = FLIST_LIMITS.fchat;
  bar.value = Math.min(FLIST_LIMITS.fchat, lim.bytes);

  if (lim.over) {
    statusEl.className = 'diag-warn';
    statusEl.textContent = `Too long for F-Chat. Messages and ads hold ${cap} bytes.`;
    countPill.classList.add('is-over');
    bar.classList.add('is-over');
  } else {
    statusEl.className = 'diag-ok';
    statusEl.textContent = '✓ Fits in an F-Chat message or ad';
    if (lim.pct >= 80) bar.classList.add('is-warn');
  }

  $('rb-limit-tip').hidden = !(lim.over && rb.granularity === 'letter');
}

function applyEditorEdit(edit) {
  const editor = $('bbcode-editor');
  const next = editor.value.slice(0, edit.start) + edit.text + editor.value.slice(edit.end);
  if (!fitsEditorLimit(next)) {
    showToast('That edit would be too long');
    return false;
  }
  // The browser records undo only for a visible, focused editor.
  if (state.view !== 'formatter') switchView('formatter');
  if ($('view-formatter').dataset.phonePanel === 'preview') setPhonePanel('edit');
  editor.focus();
  editor.setSelectionRange(edit.start, edit.end);
  const applied = edit.text === ''
    ? document.execCommand('delete')
    : document.execCommand('insertText', false, edit.text);
  if (!applied) {
    editor.setRangeText(edit.text, edit.start, edit.end);
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  }
  editor.setSelectionRange(edit.selectStart, edit.selectEnd);
  return true;
}

function templateById(id) {
  return TEMPLATES.find((tpl) => tpl.id === id) || null;
}

function defaultSampleText() {
  return templateById('profile').text;
}

function fillTemplateSelect() {
  const select = $('template-select');
  let groupName = '';
  let optgroup = null;
  for (const tpl of TEMPLATES) {
    if (tpl.group !== groupName) {
      groupName = tpl.group;
      optgroup = document.createElement('optgroup');
      optgroup.label = tpl.group;
      select.appendChild(optgroup);
    }
    const option = document.createElement('option');
    option.value = tpl.id;
    option.textContent = tpl.label;
    optgroup.appendChild(option);
  }
}

function hideShareBar() {
  pendingShare = null;
  const bar = $('share-bar');
  const hadFocus = bar.contains(document.activeElement);
  bar.hidden = true;
  if (hadFocus) $('bbcode-editor').focus();
}

function syncPhoneLayout() {
  const view = $('view-formatter');
  const panel = view.dataset.phonePanel === 'preview' ? 'preview' : 'edit';
  view.dataset.phonePanel = panel;
  view.classList.toggle('styles-open', stylesOpen);
  $('styles-toggle').setAttribute('aria-expanded', String(!phoneQuery.matches || stylesOpen));
  $('phone-edit').setAttribute('aria-pressed', String(panel === 'edit'));
  $('phone-preview').setAttribute('aria-pressed', String(panel === 'preview'));
}

function setPhonePanel(panel) {
  $('view-formatter').dataset.phonePanel = panel;
  syncPhoneLayout();
}

function clearShareFragment() {
  history.replaceState(null, '', `${location.pathname}${location.search}`);
}

function applySharedText(shared, toast) {
  const editor = $('bbcode-editor');
  if (state.mode !== shared.mode) {
    state.mode = shared.mode;
    sanitizeStateForMode();
    updateModeControls();
    updateComboUI();
    updateRainbowUI();
  }
  const applied = applyEditorEdit({
    start: 0,
    end: editor.value.length,
    text: shared.text,
    selectStart: 0,
    selectEnd: 0,
  });
  hideShareBar();
  if (applied) showToast(toast);
  else updateEditorAndPreview();
}

async function consumeShareLink() {
  if (location.hash.length <= 1) return;
  const fragment = location.hash;
  clearShareFragment();
  const shared = await decodeShare(fragment);
  if (!shared) {
    showToast('That share link is broken or too long');
    return;
  }
  const current = $('bbcode-editor').value;
  const replaceNow = current.length === 0 || current === defaultSampleText() || current === shared.text;
  if (replaceNow) {
    applySharedText(shared, 'Opened shared BBCode');
    return;
  }
  pendingShare = shared;
  switchView('formatter');
  setPhonePanel('edit');
  $('share-bar').hidden = false;
  $('share-open').focus();
}

function insertAtCursor(snippet) {
  const editor = $('bbcode-editor');
  const start = editor.selectionStart ?? editor.value.length;
  const end = editor.selectionEnd ?? start;
  const caret = start + snippet.length;
  return applyEditorEdit({
    start,
    end,
    text: snippet,
    selectStart: caret,
    selectEnd: caret,
  });
}

function renderReferenceDrawer() {
  const list = $('ref-tag-list');
  list.textContent = '';

  const q = state.refQuery.trim().toLowerCase();
  const filter = state.refFilter;

  const filtered = TAG_SPECS.filter((spec) => {
    if (filter === 'fchat-safe' && !spec.modes.includes(MODES.FCHAT)) return false;
    if (filter === 'profile-only' && !(spec.modes.length === 1 && spec.modes[0] === MODES.PROFILE)) return false;
    if (filter === 'fchat-only' && !(spec.modes.length === 1 && spec.modes[0] === MODES.FCHAT)) return false;
    if (['formatting', 'layout', 'links'].includes(filter) && spec.category !== filter) return false;
    if (!q) return true;
    const hay = `${spec.tag} ${spec.name} ${spec.syntax} ${spec.description} ${spec.nestingNote} ${spec.category}`.toLowerCase();
    return hay.includes(q);
  });

  if (filtered.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'ref-desc';
    empty.textContent = 'No F-List BBCode tags match that search.';
    list.appendChild(empty);
    return;
  }

  for (const spec of filtered) {
    const card = document.createElement('article');
    card.className = 'ref-tag-card';

    const top = document.createElement('div');
    top.className = 'ref-tag-top';

    const name = document.createElement('span');
    name.className = 'ref-tag-name';
    name.textContent = `[${spec.tag}] ${spec.name}`;

    const badge = document.createElement('span');
    if (spec.modes.length === 2) {
      badge.className = 'mode-badge is-both';
      badge.textContent = 'Profiles and F-Chat';
    } else if (spec.modes[0] === MODES.FCHAT) {
      badge.className = 'mode-badge is-fchat';
      badge.textContent = 'F-Chat only';
    } else {
      badge.className = 'mode-badge is-profile';
      badge.textContent = 'Profiles only';
    }

    top.appendChild(name);
    top.appendChild(badge);
    card.appendChild(top);

    const syn = document.createElement('code');
    syn.className = 'ref-syntax';
    syn.textContent = spec.syntax;
    card.appendChild(syn);

    const desc = document.createElement('p');
    desc.className = 'ref-desc';
    desc.textContent = spec.description;
    card.appendChild(desc);

    const nesting = document.createElement('p');
    nesting.className = 'ref-nesting';
    nesting.textContent = spec.nestingNote;
    card.appendChild(nesting);

    const actions = document.createElement('div');
    actions.className = 'ref-actions';
    const insertBtn = document.createElement('button');
    insertBtn.type = 'button';
    insertBtn.className = 'btn btn-sm';
    const allowedNow = isTagAllowedInMode(spec.tag, state.mode);
    insertBtn.disabled = !allowedNow;
    insertBtn.textContent = allowedNow ? 'Insert example' : `Locked in ${state.mode === MODES.FCHAT ? 'F-Chat' : 'profile'} mode`;
    insertBtn.addEventListener('click', () => {
      switchView('formatter');
      if (!insertAtCursor(spec.example)) return;
      closeDrawer();
      showToast(`Inserted [${spec.tag}] example`);
    });
    actions.appendChild(insertBtn);
    card.appendChild(actions);

    list.appendChild(card);
  }
}

function openDrawer() {
  $('ref-backdrop').hidden = false;
  $('ref-drawer').hidden = false;
  renderReferenceDrawer();
  $('ref-search').focus();
}

function closeDrawer() {
  $('ref-backdrop').hidden = true;
  $('ref-drawer').hidden = true;
}

function switchView(next) {
  state.view = next;
  const isFormatter = next === 'formatter';
  $('view-formatter').hidden = !isFormatter;
  $('view-rainbow').hidden = isFormatter;
  $('tab-formatter').classList.toggle('is-active-soft', isFormatter);
  $('tab-formatter').setAttribute('aria-selected', String(isFormatter));
  $('tab-rainbow').classList.toggle('is-active-soft', !isFormatter);
  $('tab-rainbow').setAttribute('aria-selected', String(!isFormatter));
  if (next === 'rainbow') {
    if (rainbowFrame) {
      cancelAnimationFrame(rainbowFrame);
      rainbowFrame = 0;
    }
    rainbowPainted = true;
    paintRainbow();
  }
}

function setFListTheme(theme) {
  state.flTheme = theme;
  $('live-preview').dataset.flTheme = theme;
  $('rb-preview').dataset.flTheme = theme;
  document.querySelectorAll('[data-fl-theme-btn]').forEach((btn) => {
    const active = btn.dataset.flThemeBtn === theme;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  persistState();
}

function initSwatchesAndColors() {
  // Combo color swatches (None + 12 official lowercase F-List colors)
  const swatchContainer = $('combo-swatches');
  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'swatch swatch-none is-active';
  clearBtn.dataset.color = '';
  clearBtn.title = 'No color';
  clearBtn.setAttribute('aria-label', 'No color');
  clearBtn.addEventListener('click', () => {
    state.combo.color = '';
    state.combo.rainbow = false;
    updateComboUI();
  });
  swatchContainer.appendChild(clearBtn);

  for (const col of OFFICIAL_COLORS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `swatch swatch-${col}`;
    btn.dataset.color = col;
    btn.title = `[color=${col}]`;
    btn.setAttribute('aria-label', `Color ${col}`);
    btn.addEventListener('click', () => {
      state.combo.color = state.combo.color === col ? '' : col;
      if (state.combo.color) state.combo.rainbow = false;
      updateComboUI();
    });
    swatchContainer.appendChild(btn);
  }

  // Rainbow sequence color adders
  const adders = $('rb-adders');
  for (const col of OFFICIAL_COLORS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'adder-btn';
    const dot = document.createElement('span');
    dot.className = `dot dot-${col}`;
    dot.setAttribute('aria-hidden', 'true');
    btn.appendChild(dot);
    btn.appendChild(document.createTextNode(`+ ${col}`));
    btn.addEventListener('click', () => {
      state.rainbow.colors.push(col);
      state.rainbow.preset = 'custom';
      renderRainbowPaletteUI();
      updateRainbowUI();
      updateComboUI();
    });
    adders.appendChild(btn);
  }

  // Tag Reference 12 official colors grid
  const refColors = $('ref-colors-grid');
  for (const col of OFFICIAL_COLORS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ref-color-chip';
    const dot = document.createElement('span');
    dot.className = `dot dot-${col}`;
    dot.setAttribute('aria-hidden', 'true');
    btn.appendChild(dot);
    btn.appendChild(document.createTextNode(col));
    btn.title = `Insert [color=${col}]${col}[/color]`;
    btn.addEventListener('click', () => {
      switchView('formatter');
      if (!insertAtCursor(`[color=${col}]${col}[/color]`)) return;
      closeDrawer();
      showToast(`Inserted [color=${col}]`);
    });
    refColors.appendChild(btn);
  }
}

function wireEvents() {
  // Mode switcher
  $('mode-profile').addEventListener('click', () => {
    state.mode = MODES.PROFILE;
    sanitizeStateForMode();
    updateModeControls();
    updateComboUI();
    updateEditorAndPreview();
    updateRainbowUI();
    if (!$('ref-drawer').hidden) renderReferenceDrawer();
  });

  $('mode-fchat').addEventListener('click', () => {
    state.mode = MODES.FCHAT;
    sanitizeStateForMode();
    updateModeControls();
    updateComboUI();
    updateEditorAndPreview();
    updateRainbowUI();
    if (!$('ref-drawer').hidden) renderReferenceDrawer();
  });

  // View tabs
  $('tab-formatter').addEventListener('click', () => switchView('formatter'));
  $('tab-rainbow').addEventListener('click', () => switchView('rainbow'));

  $('styles-toggle').addEventListener('click', () => {
    stylesOpen = !stylesOpen;
    syncPhoneLayout();
  });
  $('phone-edit').addEventListener('click', () => setPhonePanel('edit'));
  $('phone-preview').addEventListener('click', () => setPhonePanel('preview'));
  phoneQuery.addEventListener('change', syncPhoneLayout);

  // Combo toggles
  document.querySelectorAll('[data-combo-flag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.comboFlag;
      state.combo[k] = !state.combo[k];
      updateComboUI();
    });
  });

  document.querySelectorAll('[data-combo-size]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = state.combo.size === btn.dataset.comboSize ? '' : btn.dataset.comboSize;
      state.combo.size = next;
      if (next && state.combo.script) {
        const cleared = state.combo.script;
        state.combo.script = '';
        showToast(`Turned off [${cleared}]. F-List doesn't allow it with [${next}].`);
      }
      updateComboUI();
    });
  });

  document.querySelectorAll('[data-combo-script]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = state.combo.script === btn.dataset.comboScript ? '' : btn.dataset.comboScript;
      state.combo.script = next;
      if (next && state.combo.size) {
        const cleared = state.combo.size;
        state.combo.size = '';
        showToast(`Turned off [${cleared}]. F-List doesn't allow it with [${next}].`);
      }
      updateComboUI();
    });
  });

  document.querySelectorAll('[data-combo-align]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.combo.align = state.combo.align === btn.dataset.comboAlign ? '' : btn.dataset.comboAlign;
      updateComboUI();
    });
  });

  $('combo-rainbow-toggle').addEventListener('click', () => {
    state.combo.rainbow = !state.combo.rainbow;
    if (state.combo.rainbow) state.combo.color = '';
    updateComboUI();
  });

  $('toggle-extras').addEventListener('click', () => {
    state.showExtras = !state.showExtras;
    updateComboUI();
  });

  $('combo-collapse-title').addEventListener('input', (e) => {
    state.combo.collapseTitle = e.target.value;
    updateComboUI();
  });

  $('combo-url-input').addEventListener('input', (e) => {
    state.combo.url = e.target.value;
    updateComboUI();
  });

  $('reset-combo').addEventListener('click', () => {
    Object.assign(state.combo, defaultCombo());
    $('combo-collapse-title').value = 'Details';
    $('combo-url-input').value = '';
    updateComboUI();
  });

  const handleWrap = (target) => {
    const editor = $('bbcode-editor');
    try {
      let applied;
      if (state.combo.rainbow) {
        const s = editor.selectionStart ?? editor.value.length;
        const e = editor.selectionEnd ?? s;
        if (target === 'all') {
          const text = applyComboFormatting(editor.value || 'Sample F-List text');
          applied = applyEditorEdit({
            start: 0,
            end: editor.value.length,
            text,
            selectStart: 0,
            selectEnd: text.length,
          });
        } else {
          const sel = editor.value.slice(s, e);
          const wrapped = applyComboFormatting(sel || 'Sample F-List text');
          applied = applyEditorEdit({
            start: s,
            end: e,
            text: wrapped,
            selectStart: s,
            selectEnd: s + wrapped.length,
          });
        }
      } else {
        const s = editor.selectionStart ?? editor.value.length;
        const e = editor.selectionEnd ?? s;
        const res = applyComboToSelection(editor.value, s, e, buildComboObject(), state.mode, target);
        applied = applyEditorEdit({
          start: target === 'all' ? 0 : s,
          end: target === 'all' ? editor.value.length : e,
          text: target === 'all' ? res.text : res.text.slice(res.selectionStart, res.selectionEnd),
          selectStart: res.selectionStart,
          selectEnd: res.selectionEnd,
        });
      }
      if (applied) showToast(target === 'all' ? 'Wrapped all text' : 'Wrapped selection');
    } catch (err) {
      showToast(err.message);
    }
  };

  $('apply-selection').addEventListener('click', () => handleWrap('selection'));
  $('apply-all').addEventListener('click', () => handleWrap('all'));

  // Quick snippets
  document.querySelectorAll('[data-insert]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const snip = SNIPPETS[btn.dataset.insert];
      if (snip) insertAtCursor(snip);
    });
  });

  // Editor events & keyboard shortcuts
  const editor = $('bbcode-editor');
  editor.addEventListener('input', updateEditorAndPreview);
  editor.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const key = e.key.toLowerCase();
    const map = {
      b: 'b',
      i: 'i',
      u: 'u',
      s: 's',
      k: 'spoiler',
      n: 'noparse',
    };
    if (map[key]) {
      e.preventDefault();
      const edit = toggleSimpleTag(editor.value, editor.selectionStart, editor.selectionEnd, map[key]);
      applyEditorEdit(edit);
    } else if (key === 'l') {
      e.preventDefault();
      insertAtCursor(SNIPPETS.url);
    }
  });

  // Templates
  $('template-select').addEventListener('change', (e) => {
    const tpl = templateById(e.target.value);
    e.target.value = '';
    if (!tpl) return;
    if (state.mode !== tpl.mode) {
      state.mode = tpl.mode;
      sanitizeStateForMode();
      updateModeControls();
      updateComboUI();
      updateRainbowUI();
    }
    const applied = applyEditorEdit({
      start: 0,
      end: editor.value.length,
      text: tpl.text,
      selectStart: 0,
      selectEnd: 0,
    });
    if (applied) showToast('Template loaded');
  });

  // Strip incompatible tags (one-click mode cleanup)
  $('strip-incompatible').addEventListener('click', () => {
    const text = stripIncompatibleTags(editor.value, state.mode);
    const applied = applyEditorEdit({
      start: 0,
      end: editor.value.length,
      text,
      selectStart: 0,
      selectEnd: 0,
    });
    if (applied) showToast(`Stripped incompatible tags for ${state.mode === MODES.FCHAT ? 'F-Chat' : 'profiles'}.`);
  });

  // Strip all BBCode to plain text
  $('strip-all-tags').addEventListener('click', () => {
    const text = stripAllTags(editor.value);
    const applied = applyEditorEdit({
      start: 0,
      end: editor.value.length,
      text,
      selectStart: 0,
      selectEnd: 0,
    });
    if (applied) showToast('Converted to plain text');
  });

  $('share-editor').addEventListener('click', async () => {
    const text = editor.value;
    if (measureFChatLimits(text).bytes > FLIST_LIMITS.profile) {
      showToast('Too long to share. Links hold up to 50,000 bytes.');
      return;
    }
    const linkPromise = encodeShare({ text, mode: state.mode })
      .then((fragment) => `${location.origin}${location.pathname}#${fragment}`);
    try {
      // Start the write inside the click: Safari rejects a clipboard write that begins after an await.
      if (typeof ClipboardItem === 'function' && navigator.clipboard?.write) {
        const blob = linkPromise.then((link) => new Blob([link], { type: 'text/plain' }));
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
      } else {
        await navigator.clipboard.writeText(await linkPromise);
      }
      showToast('Link copied');
    } catch {
      history.replaceState(null, '', await linkPromise);
      showToast("Couldn't copy. The link is in the address bar.");
    }
  });

  $('share-open').addEventListener('click', () => {
    const shared = pendingShare;
    if (!shared) return;
    applySharedText(shared, `Opened shared BBCode. Press ${copyModifier}+Z to get your draft back.`);
  });

  $('share-keep').addEventListener('click', hideShareBar);

  // Copy editor BBCode
  $('copy-editor').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(editor.value);
      showToast('Copied BBCode to clipboard');
    } catch {
      editor.select();
      showToast(`Text selected. Press ${copyModifier}+C to copy.`);
    }
  });

  // F-List preview theme switcher (synced across Formatter & Rainbow tabs)
  document.querySelectorAll('[data-fl-theme-btn]').forEach((btn) => {
    btn.addEventListener('click', () => setFListTheme(btn.dataset.flThemeBtn));
  });

  // Optional Live Avatars / Eicons toggle
  $('live-media-toggle').addEventListener('change', (e) => {
    state.liveMedia = e.target.checked;
    updateEditorAndPreview();
    updateRainbowUI();
    showToast(state.liveMedia ? 'Live avatars and eicons are on' : 'Showing avatar and eicon badges');
  });

  // Rainbow controls
  $('rb-input').addEventListener('input', updateRainbowUI);
  $('rb-use-selection').addEventListener('click', () => {
    const sel = editor.value.slice(editor.selectionStart, editor.selectionEnd).trim();
    if (!sel) {
      showToast('Select text in the editor first');
      return;
    }
    $('rb-input').value = sel.slice(0, STUDIO_LIMITS.rainbowInputChars);
    updateRainbowUI();
    showToast('Selection loaded');
  });

  $('rb-reverse-seq').addEventListener('click', () => {
    state.rainbow.colors.reverse();
    state.rainbow.preset = 'custom';
    renderRainbowPaletteUI();
    updateRainbowUI();
  });

  $('rb-clear-seq').addEventListener('click', () => {
    state.rainbow.colors = [];
    state.rainbow.preset = 'custom';
    renderRainbowPaletteUI();
    updateRainbowUI();
  });

  document.querySelectorAll('[data-rb-gran]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.rainbow.granularity = btn.dataset.rbGran;
      updateRainbowUI();
    });
  });

  document.querySelectorAll('[data-rb-pattern]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.rainbow.pattern = btn.dataset.rbPattern;
      updateRainbowUI();
    });
  });

  $('rb-offset').addEventListener('input', (e) => {
    state.rainbow.offset = Number(e.target.value) || 0;
    updateRainbowUI();
  });

  document.querySelectorAll('[data-rb-flag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.rbFlag;
      state.rainbow.wrappers[k] = !state.rainbow.wrappers[k];
      updateRainbowUI();
    });
  });

  document.querySelectorAll('[data-rb-script]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = state.rainbow.wrappers.script === btn.dataset.rbScript ? '' : btn.dataset.rbScript;
      state.rainbow.wrappers.script = next;
      if (next) state.rainbow.wrappers.size = '';
      updateRainbowUI();
    });
  });

  document.querySelectorAll('[data-rb-size]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = state.rainbow.wrappers.size === btn.dataset.rbSize ? '' : btn.dataset.rbSize;
      state.rainbow.wrappers.size = next;
      if (next) state.rainbow.wrappers.script = '';
      updateRainbowUI();
    });
  });

  document.querySelectorAll('[data-rb-align]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.rainbow.wrappers.align = state.rainbow.wrappers.align === btn.dataset.rbAlign ? '' : btn.dataset.rbAlign;
      updateRainbowUI();
    });
  });

  $('rb-switch-bands').addEventListener('click', () => {
    state.rainbow.granularity = 'bands';
    updateRainbowUI();
    showToast('Using compact bands');
  });

  $('rb-insert').addEventListener('click', () => {
    const out = rainbowOutput();
    if (!out) return;
    switchView('formatter');
    if (insertAtCursor(out)) showToast('Inserted rainbow BBCode into editor');
  });

  $('rb-replace').addEventListener('click', () => {
    const out = rainbowOutput();
    if (!out) return;
    switchView('formatter');
    const applied = applyEditorEdit({
      start: 0,
      end: editor.value.length,
      text: out,
      selectStart: 0,
      selectEnd: 0,
    });
    if (applied) showToast('Replaced editor with rainbow BBCode');
  });

  $('rb-copy').addEventListener('click', async () => {
    const out = rainbowOutput();
    if (!out) return;
    try {
      await navigator.clipboard.writeText(out);
      showToast('Copied rainbow BBCode');
    } catch {
      showToast(`Couldn't copy. Select the text and press ${copyModifier}+C.`);
    }
  });

  // Tag Reference drawer
  $('open-reference').addEventListener('click', openDrawer);
  $('close-reference').addEventListener('click', closeDrawer);
  $('ref-backdrop').addEventListener('click', closeDrawer);

  $('ref-search').addEventListener('input', (e) => {
    state.refQuery = e.target.value;
    renderReferenceDrawer();
  });

  document.querySelectorAll('[data-ref-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.refFilter = btn.dataset.refFilter;
      document.querySelectorAll('[data-ref-filter]').forEach((b) => b.classList.toggle('is-active', b === btn));
      renderReferenceDrawer();
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('ref-drawer').hidden) {
      closeDrawer();
    }
  });
}

function init() {
  const savedText = loadSavedState();
  const editor = $('bbcode-editor');
  editor.maxLength = STUDIO_LIMITS.editorChars;
  $('rb-input').maxLength = STUDIO_LIMITS.rainbowInputChars;
  fillTemplateSelect();
  editor.value = savedText !== null ? savedText : defaultSampleText();

  initSwatchesAndColors();
  wireEvents();
  window.addEventListener('pagehide', flushState);

  $('live-media-toggle').checked = state.liveMedia;
  setFListTheme(state.flTheme);

  sanitizeStateForMode();
  syncPhoneLayout();
  updateModeControls();
  renderRainbowPaletteUI();
  updateComboUI();
  updateEditorAndPreview();
  updateRainbowUI();
  if (draftTrimmed) showToast('Your saved draft was over 200,000 characters, so it was trimmed');
  window.addEventListener('hashchange', () => {
    consumeShareLink();
  });
  consumeShareLink();
}

init();
