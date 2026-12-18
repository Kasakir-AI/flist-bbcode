// F-List BBCode specification derived from https://wiki.f-list.net/List_of_BBCode_tags
// and f-list/exported (CoreBBCodeParser, StandardBBCodeParser, ChatBBCodeParser).

export const OFFICIAL_COLORS = Object.freeze([
  'red',
  'orange',
  'yellow',
  'green',
  'cyan',
  'blue',
  'purple',
  'pink',
  'white',
  'gray',
  'brown',
  'black',
]);

export const OFFICIAL_COLOR_SET = new Set(OFFICIAL_COLORS);

// Exact case-sensitive color regex from f-list/exported bbcode/core.ts
export const COLOR_PARAM_REGEX = /^(red|blue|white|yellow|pink|gray|green|orange|purple|black|brown|cyan)$/;

// Exact username/icon/eicon content regex from f-list/exported
export const USERNAME_REGEX = /^[a-zA-Z0-9_\-\s]+$/;

// URL format from f-list/exported bbcode/core.ts. Brackets are excluded so a tag
// after a URL, or a URL inside a tag parameter, is not swallowed by the match.
export const URL_FORMAT = '((?:https?|ftps?|irc)://[^\\s/$.?#"\'\\[\\]]+\\.[^\\s"\\[\\]]+)';
export const URL_REGEX = new RegExp(`^${URL_FORMAT}$`, 'i');
export const FIND_URL_REGEX = new RegExp(`(\\[url[=\\]]\\s*)?${URL_FORMAT}`, 'gi');

export const MODES = Object.freeze({
  PROFILE: 'profile',
  FCHAT: 'fchat',
});

// F-Chat's server variables chat_max and lfrp_max, counted in UTF-8 bytes, read from the live F-Chat counter on 2026-12-18.
export const FLIST_LIMITS = Object.freeze({
  fchat: 50000,
  profile: 50000,
});

// Bounds for the studio itself. F-List's post limit is FLIST_LIMITS; these leave room to edit.
export const STUDIO_LIMITS = Object.freeze({
  editorChars: 200000,
  rainbowInputChars: 5000,
  livePreviewImages: 100,
  saveDebounceMs: 400,
});

export function fitsEditorLimit(text) {
  return String(text ?? '').length <= STUDIO_LIMITS.editorChars;
}

export const ALLOWED_IN_SIZE_OR_HEADING = Object.freeze(['url', 'i', 'u', 'b', 'color', 's']);
export const ALLOWED_IN_SCRIPT = Object.freeze(['b', 'i', 'u', 's', 'color']);

export const SIZE_TAGS = Object.freeze(['heading', 'big', 'small']);
export const SCRIPT_TAGS = Object.freeze(['sup', 'sub']);
export const ALIGN_TAGS = Object.freeze(['left', 'center', 'right', 'justify']);
export const INLINE_STYLE_TAGS = Object.freeze(['b', 'i', 'u', 's']);

export const TAG_SPECS = Object.freeze([
  // --- Core Formatting (Profiles & Forums + F-Chat) ---
  {
    tag: 'b',
    name: 'Bold',
    category: 'formatting',
    modes: ['profile', 'fchat'],
    type: 'simple',
    allowedTags: null,
    noClosingTag: false,
    syntax: '[b]text[/b]',
    example: '[b]Bold text[/b]',
    description: 'Renders text in bold weight.',
    nestingNote: 'Allowed everywhere except inside [noparse] and text-only tags like [url], [user], [icon], [eicon].',
    shortcut: 'Ctrl+B',
  },
  {
    tag: 'i',
    name: 'Italic',
    category: 'formatting',
    modes: ['profile', 'fchat'],
    type: 'simple',
    allowedTags: null,
    noClosingTag: false,
    syntax: '[i]text[/i]',
    example: '[i]Italic text[/i]',
    description: 'Slants text into italics. Note: has no visible effect during /me actions in F-Chat.',
    nestingNote: 'Allowed inside [big], [small], [heading], [sub], and [sup].',
    shortcut: 'Ctrl+I',
  },
  {
    tag: 'u',
    name: 'Underline',
    category: 'formatting',
    modes: ['profile', 'fchat'],
    type: 'simple',
    allowedTags: null,
    noClosingTag: false,
    syntax: '[u]text[/u]',
    example: '[u]Underlined text[/u]',
    description: 'Adds a single underline beneath the text.',
    nestingNote: 'Allowed inside [big], [small], [heading], [sub], and [sup].',
    shortcut: 'Ctrl+U',
  },
  {
    tag: 's',
    name: 'Strikethrough',
    category: 'formatting',
    modes: ['profile', 'fchat'],
    type: 'simple',
    allowedTags: null,
    noClosingTag: false,
    syntax: '[s]text[/s]',
    example: '[s]Struck text[/s]',
    description: 'Draws a line through the middle of text.',
    nestingNote: 'Allowed inside [big], [small], [heading], [sub], and [sup].',
    shortcut: 'Ctrl+S',
  },
  {
    tag: 'color',
    name: 'Color',
    category: 'formatting',
    modes: ['profile', 'fchat'],
    type: 'custom',
    allowedTags: null,
    noClosingTag: false,
    syntax: '[color=cyan]text[/color]',
    example: '[color=cyan]Colored text[/color]',
    description: 'Applies one of F-List\'s 12 official lowercase color names: red, orange, yellow, green, cyan, blue, purple, pink, white, gray, brown, black. Hex codes and uppercase names are rejected.',
    nestingNote: 'Allowed inside [big], [small], [heading], [sub], and [sup]. Parameter is strictly case-sensitive.',
    shortcut: 'Ctrl+D',
  },
  {
    tag: 'sup',
    name: 'Superscript',
    category: 'formatting',
    modes: ['profile', 'fchat'],
    type: 'simple',
    allowedTags: ALLOWED_IN_SCRIPT,
    noClosingTag: false,
    syntax: '[sup]text[/sup]',
    example: 'Text[sup]superscript[/sup]',
    description: 'Shrinks text and raises it above the baseline. Works in F-Chat.',
    nestingNote: 'Only allows [b], [i], [u], [s], [color] inside. Cannot nest with [sup], [sub], [big], [small], [heading], or [url].',
    shortcut: 'Ctrl+↑',
  },
  {
    tag: 'sub',
    name: 'Subscript',
    category: 'formatting',
    modes: ['profile', 'fchat'],
    type: 'simple',
    allowedTags: ALLOWED_IN_SCRIPT,
    noClosingTag: false,
    syntax: '[sub]text[/sub]',
    example: '[sub]Small subscript note[/sub]',
    description: 'Shrinks text and aligns it lower on the line. Often used as an F-Chat-safe alternative to [small].',
    nestingNote: 'Only allows [b], [i], [u], [s], [color] inside. Cannot nest with [sub], [sup], [big], [small], [heading], or [url].',
    shortcut: 'Ctrl+↓',
  },
  {
    tag: 'spoiler',
    name: 'Spoiler',
    category: 'formatting',
    modes: ['profile', 'fchat'],
    type: 'custom',
    allowedTags: null,
    noClosingTag: false,
    syntax: '[spoiler]hidden text[/spoiler]',
    example: '[spoiler]Hidden until clicked![/spoiler]',
    description: 'Hides content behind a clickable "[click to show spoiler]" link until revealed.',
    nestingNote: 'Must wrap OUTSIDE [big], [small], [heading], [sub], and [sup] because those tags disallow [spoiler] inside them.',
    shortcut: 'Ctrl+K',
  },
  {
    tag: 'noparse',
    name: 'Noparse',
    category: 'formatting',
    modes: ['profile', 'fchat'],
    type: 'simple',
    allowedTags: [],
    noClosingTag: false,
    syntax: '[noparse][b]literal[/b][/noparse]',
    example: '[noparse][color=cyan][b]Raw BBCode[/b][/color][/noparse]',
    description: 'Displays inner BBCode tags verbatim without parsing them.',
    nestingNote: 'Disallows all nested BBCode tags inside it.',
    shortcut: 'Ctrl+N',
  },

  // --- Core Links & Icons (Profiles & Forums + F-Chat) ---
  {
    tag: 'url',
    name: 'Hyperlink',
    category: 'links',
    modes: ['profile', 'fchat'],
    type: 'text',
    allowedTags: [],
    noClosingTag: false,
    syntax: '[url=https://example.com]label[/url]',
    example: '[url=https://www.f-list.net]F-List[/url]',
    description: 'Creates a clickable link with a link icon and [domain] suffix. Requires http://, https://, ftp://, ftps://, or irc:// (www. upgrades to https://).',
    nestingNote: 'Text-only tag: formatting tags like [b] or [color] must wrap OUTSIDE [url]. Not allowed inside [sub] or [sup].',
    shortcut: 'Ctrl+L',
  },
  {
    tag: 'user',
    name: 'Character Link',
    category: 'links',
    modes: ['profile', 'fchat'],
    type: 'text',
    allowedTags: [],
    noClosingTag: false,
    syntax: '[user]Character Name[/user]',
    example: '[user]Example[/user]',
    description: 'Links to an F-List character profile. Accepts letters, digits, underscores, hyphens, and spaces.',
    nestingNote: 'Text-only tag; takes no parameter and cannot contain nested BBCode.',
    shortcut: 'Ctrl+R',
  },
  {
    tag: 'icon',
    name: 'Character Avatar',
    category: 'links',
    modes: ['profile', 'fchat'],
    type: 'text',
    allowedTags: [],
    noClosingTag: false,
    syntax: '[icon]Character Name[/icon]',
    example: '[icon]Example[/icon]',
    description: 'Displays a 50×50 character avatar linked to their profile. Disabled in some public F-Chat rooms like Frontpage and LFRP.',
    nestingNote: 'Text-only tag; takes no parameter and cannot contain nested BBCode.',
    shortcut: 'Ctrl+O',
  },
  {
    tag: 'eicon',
    name: 'Extended Icon',
    category: 'links',
    modes: ['profile', 'fchat'],
    type: 'text',
    allowedTags: [],
    noClosingTag: false,
    syntax: '[eicon]icon name[/eicon]',
    example: '[eicon]flist[/eicon]',
    description: 'Displays a 50×50 global extended icon (animated GIF or static PNG). Disabled in some public F-Chat rooms like Frontpage and LFRP.',
    nestingNote: 'Text-only tag; takes no parameter and cannot contain nested BBCode.',
    shortcut: 'Ctrl+E',
  },

  // --- F-Chat Only Tags (ChatBBCodeParser) ---
  {
    tag: 'channel',
    name: 'Public Channel',
    category: 'chat',
    modes: ['fchat'],
    type: 'text',
    allowedTags: [],
    noClosingTag: false,
    syntax: '[channel]Channel Name[/channel]',
    example: '[channel]Frontpage[/channel]',
    description: 'Creates a clickable F-Chat link to a public channel. Only parsed in F-Chat.',
    nestingNote: 'F-Chat only. Text-only tag; cannot contain nested BBCode.',
    shortcut: '',
  },
  {
    tag: 'session',
    name: 'Private Channel',
    category: 'chat',
    modes: ['fchat'],
    type: 'text',
    allowedTags: [],
    noClosingTag: false,
    syntax: '[session=Room Title]ADH-code[/session]',
    example: '[session=Roleplay Lounge]ADH-0123456789abcdef0123[/session]',
    description: 'Creates a clickable F-Chat link to a private room using its title parameter and ADH channel code (from /code). Only parsed in F-Chat.',
    nestingNote: 'F-Chat only. Text-only tag; cannot contain nested BBCode.',
    shortcut: '',
  },

  // --- Profiles & Forums Only (StandardBBCodeParser) ---
  {
    tag: 'big',
    name: 'Big Text',
    category: 'formatting',
    modes: ['profile'],
    type: 'simple',
    allowedTags: ALLOWED_IN_SIZE_OR_HEADING,
    noClosingTag: false,
    syntax: '[big]text[/big]',
    example: '[big]Larger emphasis text[/big]',
    description: 'Enlarges text for profiles and forums. Not supported in F-Chat.',
    nestingNote: 'Profiles/Forums only. Only allows [b], [i], [u], [s], [color], [url] inside. Cannot nest with [big], [small], [heading], [sub], or [sup].',
    shortcut: '',
  },
  {
    tag: 'small',
    name: 'Small Text',
    category: 'formatting',
    modes: ['profile'],
    type: 'simple',
    allowedTags: ALLOWED_IN_SIZE_OR_HEADING,
    noClosingTag: false,
    syntax: '[small]text[/small]',
    example: '[small]Fine print footnote[/small]',
    description: 'Reduces font size for profiles and forums. Use [sub] instead in F-Chat.',
    nestingNote: 'Profiles/Forums only. Only allows [b], [i], [u], [s], [color], [url] inside. Cannot nest with [big], [small], [heading], [sub], or [sup].',
    shortcut: '',
  },
  {
    tag: 'heading',
    name: 'Heading',
    category: 'layout',
    modes: ['profile'],
    type: 'simple',
    allowedTags: ALLOWED_IN_SIZE_OR_HEADING,
    noClosingTag: false,
    syntax: '[heading]Section Title[/heading]',
    example: '[heading]About Me[/heading]',
    description: 'Renders a block-level section heading (h2) in the theme\'s link color. Not supported in F-Chat.',
    nestingNote: 'Profiles/Forums only. Only allows [b], [i], [u], [s], [color], [url] inside. Cannot nest with [big], [small], [heading], [sub], or [sup].',
    shortcut: '',
  },
  {
    tag: 'left',
    name: 'Align Left',
    category: 'layout',
    modes: ['profile'],
    type: 'simple',
    allowedTags: null,
    noClosingTag: false,
    syntax: '[left]text[/left]',
    example: '[left]Left-aligned block[/left]',
    description: 'Aligns a block of text to the left. Useful inside a centered [collapse] body.',
    nestingNote: 'Profiles/Forums only. Can wrap formatting, [big], [small], [collapse], etc.',
    shortcut: '',
  },
  {
    tag: 'center',
    name: 'Align Center',
    category: 'layout',
    modes: ['profile'],
    type: 'simple',
    allowedTags: null,
    noClosingTag: false,
    syntax: '[center]text[/center]',
    example: '[center][heading]Centered Header[/heading][/center]',
    description: 'Centers a block of text or nested layout elements.',
    nestingNote: 'Profiles/Forums only. Wrap OUTSIDE [heading], [big], [small], or [collapse].',
    shortcut: '',
  },
  {
    tag: 'right',
    name: 'Align Right',
    category: 'layout',
    modes: ['profile'],
    type: 'simple',
    allowedTags: null,
    noClosingTag: false,
    syntax: '[right]text[/right]',
    example: '[right]Right-aligned signature[/right]',
    description: 'Aligns a block of text to the right edge.',
    nestingNote: 'Profiles/Forums only. Wrap OUTSIDE [big], [small], [heading], or [collapse].',
    shortcut: '',
  },
  {
    tag: 'justify',
    name: 'Justify',
    category: 'layout',
    modes: ['profile'],
    type: 'simple',
    allowedTags: null,
    noClosingTag: false,
    syntax: '[justify]paragraph[/justify]',
    example: '[justify]Justifies multi-line paragraphs so left and right edges line up cleanly across the profile width.[/justify]',
    description: 'Justifies paragraph text evenly across both edges.',
    nestingNote: 'Profiles/Forums only.',
    shortcut: '',
  },
  {
    tag: 'indent',
    name: 'Indent',
    category: 'layout',
    modes: ['profile'],
    type: 'simple',
    allowedTags: null,
    noClosingTag: false,
    syntax: '[indent]text[/indent]',
    example: '[indent]Indented block of text (5% left padding).[/indent]',
    description: 'Indents an entire block by 5% on the left side.',
    nestingNote: 'Profiles/Forums only. Can be nested for deeper indentation.',
    shortcut: '',
  },
  {
    tag: 'quote',
    name: 'Quote',
    category: 'layout',
    modes: ['profile'],
    type: 'custom',
    allowedTags: null,
    noClosingTag: false,
    syntax: '[quote]quoted text[/quote]',
    example: '[quote]A memorable character quote goes here.[/quote]',
    description: 'Renders a styled blockquote box with a "Quote:" header. Takes no parameter on F-List.',
    nestingNote: 'Profiles/Forums only. Passing a parameter like [quote=Name] triggers a parser warning on F-List.',
    shortcut: '',
  },
  {
    tag: 'collapse',
    name: 'Collapsible Box',
    category: 'layout',
    modes: ['profile'],
    type: 'custom',
    allowedTags: null,
    noClosingTag: false,
    syntax: '[collapse=Header]body[/collapse]',
    example: '[collapse=Backstory]\nHidden details expand when clicked.\n[/collapse]',
    description: 'Creates an interactive collapsible section with a clickable header bar.',
    nestingNote: 'Profiles/Forums only. Requires a =Header parameter. Wrap [center] outside [collapse] to center the header.',
    shortcut: '',
  },
  {
    tag: 'hr',
    name: 'Horizontal Rule',
    category: 'layout',
    modes: ['profile'],
    type: 'simple',
    allowedTags: [],
    noClosingTag: true,
    syntax: '[hr]',
    example: '[hr]',
    description: 'Inserts a horizontal divider line. Self-closing — do not add [/hr].',
    nestingNote: 'Profiles/Forums only. Self-closing tag (no closing tag).',
    shortcut: '',
  },
  {
    tag: 'row',
    name: 'Grid Row',
    category: 'layout',
    modes: ['profile'],
    type: 'simple',
    allowedTags: null,
    noClosingTag: false,
    syntax: '[row][col]Left[/col][col]Right[/col][/row]',
    example: '[row]\n[col]Column A[/col]\n[col]Column B[/col]\n[/row]',
    description: 'Creates a responsive horizontal flex row for multi-column profile layouts (StandardBBCodeParser).',
    nestingNote: 'Profiles/Forums only. Pair with [col] or [col=1|2|3] children.',
    shortcut: '',
  },
  {
    tag: 'col',
    name: 'Grid Column',
    category: 'layout',
    modes: ['profile'],
    type: 'custom',
    allowedTags: null,
    noClosingTag: false,
    syntax: '[col]content[/col] or [col=1|2|3]content[/col]',
    example: '[col=2]One-third width column on desktop[/col]',
    description: 'Responsive column inside [row]. Optional width preset: 1 (quarter), 2 (third), 3 (half), or omit for equal auto width.',
    nestingNote: 'Profiles/Forums only. Use inside [row].',
    shortcut: '',
  },
  {
    tag: 'img',
    name: 'Inline Profile Image',
    category: 'links',
    modes: ['profile'],
    type: 'text',
    allowedTags: [],
    noClosingTag: false,
    syntax: '[img=12345]Caption[/img]',
    example: '[img=12345]Character Inline[/img]',
    description: 'Embeds an uploaded F-List profile inline image by its numeric inline ID (never an external URL).',
    nestingNote: 'Profiles/Forums only. Parameter must be a numeric inline ID; external image URLs are not supported.',
    shortcut: '',
  },
]);

export const TAG_SPEC_MAP = new Map(TAG_SPECS.map((spec) => [spec.tag, spec]));

export const PROFILE_ONLY_TAGS = new Set(
  TAG_SPECS.filter((s) => s.modes.length === 1 && s.modes[0] === MODES.PROFILE).map((s) => s.tag),
);

export const FCHAT_ONLY_TAGS = new Set(
  TAG_SPECS.filter((s) => s.modes.length === 1 && s.modes[0] === MODES.FCHAT).map((s) => s.tag),
);

// Common non-F-List BBCode tags users accidentally copy from phpBB/forums/Discord generators.
export const FOREIGN_TAGS = Object.freeze({
  size: 'F-List does not support [size=…]. Use [big] or [small] on profiles, or [sub]/[sup] in F-Chat.',
  font: 'F-List does not support custom [font=…] tags.',
  list: 'F-List does not support [list] / [*] tags. Use plain bullet characters (• or -) with [indent] instead.',
  '*': 'F-List does not support [*] list item tags. Use plain bullet characters (• or -) instead.',
  code: 'F-List does not support [code] blocks. Use [noparse] to show literal BBCode.',
  table: 'F-List does not support [table] tags. Use [row] and [col] on profiles instead.',
  tr: 'F-List does not support [tr] tags. Use [row] and [col] on profiles instead.',
  td: 'F-List does not support [td] tags. Use [row] and [col] on profiles instead.',
  th: 'F-List does not support [th] tags. Use [row] and [col] on profiles instead.',
  align: 'F-List does not support [align=…]. Use [left], [center], [right], or [justify] on profiles.',
  highlight: 'F-List does not support [highlight] tags.',
  youtube: 'F-List does not support [youtube] embeds. Link with [url=https://…] instead.',
  video: 'F-List does not support [video] embeds. Link with [url=https://…] instead.',
});

// Every tag name the studio recognizes, F-List's own plus the foreign ones it warns about.
export const KNOWN_TAG_NAMES = new Set([...TAG_SPEC_MAP.keys(), ...Object.keys(FOREIGN_TAGS)]);

export function getTagsForMode(mode) {
  const m = mode === MODES.FCHAT ? MODES.FCHAT : MODES.PROFILE;
  return TAG_SPECS.filter((s) => s.modes.includes(m));
}

export function isTagAllowedInMode(tag, mode) {
  const spec = TAG_SPEC_MAP.get(String(tag).toLowerCase());
  if (!spec) return false;
  const m = mode === MODES.FCHAT ? MODES.FCHAT : MODES.PROFILE;
  return spec.modes.includes(m);
}

export const RAINBOW_PRESETS = Object.freeze([
  { id: 'classic', name: 'Full Rainbow', colors: ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink'] },
  { id: 'pride6', name: '6-Color Pride', colors: ['red', 'orange', 'yellow', 'green', 'blue', 'purple'] },
  { id: 'fire', name: 'Fire & Ember', colors: ['red', 'orange', 'yellow', 'orange'] },
  { id: 'ocean', name: 'Ocean Depths', colors: ['white', 'cyan', 'blue', 'purple'] },
  { id: 'sunset', name: 'Sunset Glow', colors: ['yellow', 'orange', 'red', 'pink', 'purple'] },
  { id: 'pastel', name: 'Pastel Candy', colors: ['pink', 'white', 'cyan', 'yellow'] },
  { id: 'forest', name: 'Forest & Earth', colors: ['brown', 'green', 'yellow', 'green'] },
  { id: 'neon', name: 'Neon Cyber', colors: ['cyan', 'pink', 'purple', 'yellow'] },
  { id: 'mono', name: 'Monochrome', colors: ['white', 'gray', 'black', 'gray'] },
  { id: 'trans', name: 'Trans Pride', colors: ['cyan', 'pink', 'white', 'pink', 'cyan'] },
  { id: 'bi', name: 'Bi Pride', colors: ['pink', 'purple', 'blue'] },
  { id: 'pan', name: 'Pan Pride', colors: ['pink', 'yellow', 'cyan'] },
  { id: 'nb', name: 'Nonbinary', colors: ['yellow', 'white', 'purple', 'black'] },
]);

export const TEMPLATES = Object.freeze([
  {
    id: 'profile',
    label: 'Profile showcase',
    group: 'Profiles',
    mode: MODES.PROFILE,
    text: `[center][heading][color=cyan]F-List BBCode Studio[/color][/heading]
[small][color=gray]Strictly F-List-compatible BBCode — 12 official lowercase colors only[/color][/small][/center]
[hr]
[row]
[col=3]
[b][color=pink]Character Overview[/color][/b]
[indent]Write in [b]bold[/b], [i]italics[/i], [u]underline[/u], [s]strike[/s], [sup]superscript[/sup], or [sub]subscript[/sub].
Links render authentically: [url=https://wiki.f-list.net/List_of_BBCode_tags]F-List BBCode Wiki[/url]
Profile mention: [user]Example[/user] [icon]Example[/icon] [eicon]flist[/eicon][/indent]
[/col]
[col=3]
[quote][i]"Every tag here follows CoreBBCodeParser, StandardBBCodeParser, and ChatBBCodeParser rules."[/i][/quote]
[spoiler][color=yellow]Secret plot hook revealed on click![/color][/spoiler]
[/col]
[/row]

[collapse=Writing Preferences & Limits]
[left][b][color=green]Always Open To:[/color][/b] Long-form storytelling, character development, and clean formatting.
[b][color=orange]Noparse Example:[/color][/b] [noparse][color=cyan][b]Shown literally![/b][/color][/noparse][/left]
[/collapse]`,
  },
  {
    id: 'characterSheet',
    label: 'Character sheet',
    group: 'Profiles',
    mode: MODES.PROFILE,
    text: `[center][heading][color=cyan]Character name[/color][/heading][/center]
[hr]
[b]Species:[/b] Species
[b]Age:[/b] Age
[b]Gender:[/b] Gender
[b]Height:[/b] Height
[b]Build:[/b] Build
[b]Orientation:[/b] Orientation
[b]Role:[/b] Role

[b]Appearance[/b]
Write a few lines about how they look.

[b][color=pink]Personality[/color][/b]
Write a few lines about how they act.

[collapse=Backstory]
Write a few lines about where they came from.
[/collapse]

[b][color=gray]OOC notes[/color][/b]
Write a few lines about how you like to play.`,
  },
  {
    id: 'rpPreferences',
    label: 'RP preferences',
    group: 'Profiles',
    mode: MODES.PROFILE,
    text: `[center][heading]Writing style[/heading][/center]
[b]Reply length:[/b] Write a few lines about the length you like.
[b]Point of view:[/b] First, second, or third person.
[b]Tense:[/b] Past or present.

[b]Timezone:[/b] Your timezone
[b]Availability:[/b] Write a few lines about when you are around.

[b]Contact[/b]
Write a few lines about how you like to be contacted.

[b][color=green]Likes[/color][/b]
[indent]• Write a few lines about what you enjoy.[/indent]

[b][color=yellow]Ask first[/color][/b]
[indent]• Write a few lines about what to check before a scene.[/indent]

[b][color=red]Hard limits[/color][/b]
[indent]• Write a few lines about what is off the table.[/indent]`,
  },
  {
    id: 'loreSheet',
    label: 'Lore sheet',
    group: 'Profiles',
    mode: MODES.PROFILE,
    text: `[center][heading][color=orange]The Obsidian Archive[/color][/heading][/center]
[hr]
[justify]Deep beneath the glass spires sits a vault of forgotten star charts. Travelers who cross the threshold leave a token at the lantern post before descending.[/justify]

[collapse=Chapter I — Arrival]
[left][b][color=yellow]Setting Notes[/color][/b]
[indent]• Rain-slicked basalt steps lit by cyan lanterns
• Whispered treaties etched in bronze
• [spoiler]The archivist never sleeps.[/spoiler][/indent][/left]
[/collapse]

[collapse=Chapter II — Hooks & Rumors]
[left][quote]Three ships vanished past the outer buoy, yet their beacons still chime at midnight.[/quote][/left]
[/collapse]`,
  },
  {
    id: 'columns',
    label: 'Two-column card',
    group: 'Profiles',
    mode: MODES.PROFILE,
    text: `[center][big][b][color=pink]Two-Column Profile Card[/color][/b][/big][/center]
[hr]
[row]
[col=3]
[b][color=cyan]Appearance[/color][/b]
[indent]• [b]Height:[/b] 5'10"
• [b]Build:[/b] Lithe & agile
• [b]Eyes:[/b] [color=cyan]Bright cyan[/color]
• [b]Style:[/b] Tailored dark coat[/indent]
[/col]
[col=3]
[b][color=yellow]Personality[/color][/b]
[indent]• Curious, dry-witted, loyal
• Collects antique compasses
• [small][color=gray]Always carries spare tea leaves.[/color][/small][/indent]
[/col]
[/row]
[hr]
[right][small][color=gray]Profile card[/color][/small] by [user]Example[/user][/right]`,
  },
  {
    id: 'artCredits',
    label: 'Art credits',
    group: 'Profiles',
    mode: MODES.PROFILE,
    text: `[center][heading]Art credits[/heading][/center]
[b]Portrait:[/b] Artist name, [url=https://example.com]Artist page[/url]
[b]Full body:[/b] Artist name, [url=https://example.com]Artist page[/url]
[b]Reference:[/b] Artist name, [url=https://example.com]Artist page[/url]`,
  },
  {
    id: 'relationships',
    label: 'Relationships',
    group: 'Profiles',
    mode: MODES.PROFILE,
    text: `[center][heading]Relationships[/heading][/center]
[b]Partner:[/b] [user]Example[/user]
[indent]Write a few lines about how they know each other.[/indent]
[b]Friend:[/b] [user]Example[/user]
[indent]Write a few lines about this bond.[/indent]`,
  },
  {
    id: 'altHub',
    label: 'Character hub',
    group: 'Profiles',
    mode: MODES.PROFILE,
    text: `[center][heading]Characters[/heading][/center]
[icon]Example[/icon] [user]Example[/user]
[indent]Write a few lines about this character.[/indent]
[hr]
[icon]Example[/icon] [user]Example[/user]
[indent]Write a few lines about this character.[/indent]`,
  },
  {
    id: 'updateLog',
    label: 'Update log',
    group: 'Profiles',
    mode: MODES.PROFILE,
    text: `[collapse=Update log]
[b]Latest:[/b] Write a few lines about what changed.
[b]Earlier:[/b] Write a few lines about an older change.
[/collapse]`,
  },
  {
    id: 'fchatAd',
    label: 'F-Chat ad',
    group: 'F-Chat',
    mode: MODES.FCHAT,
    text: `[b][color=cyan]★[/color] [color=pink]Late-Night Sci-Fi & Fantasy Roleplay[/color] [color=cyan]★[/color][/b]
[sub][color=gray]Literate · Multi-paragraph · Story-focused · Friendly OOC[/color][/sub]

Looking for a partner for [b]character-driven plots[/b] with rich atmosphere and banter!
[color=yellow]▸[/color] [b]Settings:[/b] Starport noir, arcane academy, or frontier expedition
[color=yellow]▸[/color] [b]Rooms:[/b] [channel]Story Driven LFRP[/channel] · [session=Starport Lounge]ADH-0123456789abcdef0123[/session]
[color=yellow]▸[/color] [b]Details:[/b] [spoiler][color=green]Drop a whisper with your favorite hook or character concept![/color][/spoiler]

[i]Say hi to [user]Example[/user] or check [url=https://www.f-list.net]my profile[/url]![/i]`,
  },
  {
    id: 'fchatShortAd',
    label: 'Short ad',
    group: 'F-Chat',
    mode: MODES.FCHAT,
    text: '[b][color=cyan]Character name[/color][/b] is looking for a short scene. Say hi to [user]Example[/user].',
  },
  {
    id: 'fchatLookingFor',
    label: 'Looking for',
    group: 'F-Chat',
    mode: MODES.FCHAT,
    text: `[b][color=pink]Looking for[/color][/b]
• A scene with a clear start and end
• Write a few lines about the tone you want
• [user]Example[/user]`,
  },
].map((entry) => Object.freeze(entry)));
