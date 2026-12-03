import test from 'node:test';
import assert from 'node:assert/strict';
import { MODES, OFFICIAL_COLORS } from '../public/js/bbcode/spec.js';
import { analyzeCompatibility, parseBBCode, stripIncompatibleTags } from '../public/js/bbcode/parser.js';

function findTags(node, out = []) {
  if (node.type === 'element') out.push(node.tag);
  for (const ch of node.children || []) findTags(ch, out);
  return out;
}

test('accepts all 12 official lowercase F-List colors and rejects hex/uppercase/grey', () => {
  assert.equal(OFFICIAL_COLORS.length, 12);
  for (const col of OFFICIAL_COLORS) {
    const res = parseBBCode(`[color=${col}]hello[/color]`, { mode: MODES.PROFILE });
    assert.equal(res.warnings.length, 0, `Expected no warnings for [color=${col}]`);
    assert.equal(res.ast.children[0].tag, 'color');
    assert.equal(res.ast.children[0].color, col);
  }

  for (const bad of ['#ff0000', '#fff', 'Red', 'CYAN', 'grey', 'magenta', 'rgb(255,0,0)']) {
    const res = parseBBCode(`[color=${bad}]hello[/color]`, { mode: MODES.PROFILE });
    assert.ok(res.warnings.some((w) => w.type === 'color'), `Expected color warning for "${bad}"`);
    assert.ok(!findTags(res.ast).includes('color'), `Invalid color "${bad}" must not render as a color element`);
  }
});

test('parses all core tags in both Profile and F-Chat modes cleanly', () => {
  const sample =
    '[b]B[/b] [i]I[/i] [u]U[/u] [s]S[/s] [color=cyan]C[/color] [sup]1[/sup] [sub]2[/sub] ' +
    '[url=https://www.f-list.net]F-List[/url] [spoiler]secret[/spoiler] ' +
    '[noparse][b]raw[/b][/noparse] [user]Example[/user] [icon]Example[/icon] [eicon]flist[/eicon]';

  for (const mode of [MODES.PROFILE, MODES.FCHAT]) {
    const res = parseBBCode(sample, { mode });
    assert.equal(res.warnings.length, 0, `Unexpected warnings in ${mode}: ${JSON.stringify(res.warnings)}`);
    const tags = findTags(res.ast);
    for (const expected of ['b', 'i', 'u', 's', 'color', 'sup', 'sub', 'url', 'spoiler', 'noparse', 'user', 'icon', 'eicon']) {
      assert.ok(tags.includes(expected), `Missing ${expected} in ${mode}`);
    }
  }
});

test('Profile-only tags work in Profile mode and emit mode warnings in F-Chat mode', () => {
  const profileOnly =
    '[heading]Title[/heading][big]Big[/big][small]Small[/small]' +
    '[left]L[/left][center]C[/center][right]R[/right][justify]J[/justify]' +
    '[indent]Ind[/indent][quote]Q[/quote][collapse=Info]Body[/collapse][hr]' +
    '[row][col=1]A[/col][col=2]B[/col][col=3]C[/col][col]D[/col][/row][img=42]Alt[/img]';

  const prof = parseBBCode(profileOnly, { mode: MODES.PROFILE });
  assert.equal(prof.warnings.length, 0, `Profile warnings: ${JSON.stringify(prof.warnings)}`);
  assert.equal(prof.incompatibleTags.length, 0);

  const chat = parseBBCode(profileOnly, { mode: MODES.FCHAT });
  assert.ok(chat.warnings.length > 0);
  for (const tag of ['heading', 'big', 'small', 'left', 'center', 'right', 'justify', 'indent', 'quote', 'collapse', 'hr', 'row', 'col', 'img']) {
    assert.ok(chat.incompatibleTags.includes(tag), `Expected ${tag} to be flagged incompatible in F-Chat mode`);
  }
});

test('F-Chat-only [channel] and [session] work in F-Chat mode and warn in Profile mode', () => {
  const input = '[channel]Frontpage[/channel] and [session=Lounge]ADH-12345[/session]';

  const chat = parseBBCode(input, { mode: MODES.FCHAT });
  assert.equal(chat.warnings.length, 0);
  assert.deepEqual(findTags(chat.ast), ['channel', 'session']);

  const prof = parseBBCode(input, { mode: MODES.PROFILE });
  assert.deepEqual(prof.incompatibleTags.sort(), ['channel', 'session']);
  assert.ok(prof.warnings.every((w) => w.type === 'mode'));
});

test('URL parsing handles explicit URLs, www. upgrade, bare URL auto-linking, and rejects bad/javascript URLs', () => {
  const good = parseBBCode('[url=www.example.com]Ex[/url] and https://kasakir.dev/docs');
  assert.equal(good.warnings.length, 0);
  const urls = good.ast.children.filter((n) => n.tag === 'url');
  assert.equal(urls.length, 2);
  assert.equal(urls[0].href, 'https://www.example.com');
  assert.equal(urls[0].domain, 'example.com');
  assert.equal(urls[1].href, 'https://kasakir.dev/docs');

  // Bare URL inside [noparse] stays verbatim.
  const np = parseBBCode('[noparse]https://kasakir.dev[/noparse]');
  assert.equal(np.warnings.length, 0);
  assert.equal(np.ast.children[0].tag, 'noparse');
  assert.equal(np.ast.children[0].children[0].value, 'https://kasakir.dev');

  // Invalid / javascript URLs fail safely.
  const bad = parseBBCode('[url=javascript:alert(1)]Click[/url]');
  assert.ok(bad.warnings.some((w) => w.type === 'url'));
  assert.equal(bad.ast.children[0].invalid, true);
  assert.ok(bad.ast.children[0].display.startsWith('[BAD URL]'));
});

test('flags non-F-List foreign BBCode tags and parameter mistakes', () => {
  const res = parseBBCode('[size=20]Hi[/size] [font=Arial]Text[/font] [quote=Alice]Hi[/quote] [collapse]NoTitle[/collapse] [img=https://x.com/a.png]x[/img]');
  assert.ok(res.warnings.some((w) => w.type === 'foreign' && w.tag === 'size'));
  assert.ok(res.warnings.some((w) => w.type === 'foreign' && w.tag === 'font'));
  assert.ok(res.warnings.some((w) => w.type === 'param' && w.tag === 'quote'));
  assert.ok(res.warnings.some((w) => w.type === 'param' && w.tag === 'collapse'));
  assert.ok(res.warnings.some((w) => w.type === 'param' && w.tag === 'img'));
});

test('stripIncompatibleTags strips mode-incompatible tags while keeping prose and preserving [noparse]', () => {
  const input =
    '[center][heading][color=cyan]Hello[/color][/heading][/center]\n' +
    '[hr]\n' +
    '[collapse=About][big][b]World[/b][/big][/collapse]\n' +
    '[img=99]caption[/img]\n' +
    '[noparse][big]Keep literal example[/big][/noparse]';

  const strippedForChat = stripIncompatibleTags(input, MODES.FCHAT);
  assert.ok(strippedForChat.includes('[color=cyan]Hello[/color]'));
  assert.ok(strippedForChat.includes('[b]World[/b]'));
  assert.ok(strippedForChat.includes('[noparse][big]Keep literal example[/big][/noparse]'));
  assert.ok(!strippedForChat.includes('[img=99]'));
  assert.ok(!strippedForChat.includes('[hr]'));

  const compat = analyzeCompatibility(strippedForChat, MODES.FCHAT);
  assert.equal(compat.hasIncompatibleTags, false);
  assert.equal(compat.isClean, true);

  const chatInput = '[b]Join [channel]Frontpage[/channel] or [session=Starport]ADH-abc[/session][/b]';
  const strippedForProfile = stripIncompatibleTags(chatInput, MODES.PROFILE);
  assert.equal(strippedForProfile, '[b]Join Frontpage or Starport[/b]');
  assert.equal(analyzeCompatibility(strippedForProfile, MODES.PROFILE).isClean, true);
});
