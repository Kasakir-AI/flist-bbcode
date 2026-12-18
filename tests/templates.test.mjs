import test from 'node:test';
import assert from 'node:assert/strict';
import { FLIST_LIMITS, MODES, TEMPLATES } from '../public/js/bbcode/spec.js';
import { parseBBCode } from '../public/js/bbcode/parser.js';
import { measureFChatLimits } from '../public/js/bbcode/rainbow.js';

const EXPECTED_IDS = [
  'profile',
  'fchatAd',
  'loreSheet',
  'columns',
  'characterSheet',
  'rpPreferences',
  'fchatShortAd',
  'fchatLookingFor',
  'artCredits',
  'relationships',
  'altHub',
  'updateLog',
];

test('every template parses with zero warnings in its own mode', () => {
  for (const tpl of TEMPLATES) {
    const parsed = parseBBCode(tpl.text, { mode: tpl.mode });
    const detail = parsed.warnings.map((warning) => warning.message).join(' | ');
    assert.equal(parsed.warnings.length, 0, `${tpl.id}: ${detail}`);
  }
});

test('F-Chat templates use fchat mode and fit the message byte limit', () => {
  const fchat = TEMPLATES.filter((tpl) => tpl.group === 'F-Chat');
  assert.deepEqual(
    fchat.map((tpl) => tpl.id),
    ['fchatAd', 'fchatShortAd', 'fchatLookingFor'],
  );
  for (const tpl of fchat) {
    assert.equal(tpl.mode, MODES.FCHAT);
    const { bytes } = measureFChatLimits(tpl.text);
    assert.ok(bytes <= FLIST_LIMITS.fchat, `${tpl.id} is ${bytes} bytes`);
  }
});

test('template ids are unique and every label is set', () => {
  const ids = TEMPLATES.map((tpl) => tpl.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of EXPECTED_IDS) assert.ok(ids.includes(id), id);
  for (const tpl of TEMPLATES) {
    assert.equal(tpl.group === 'Profiles' || tpl.group === 'F-Chat', true, tpl.id);
    assert.equal(typeof tpl.label, 'string');
    assert.ok(tpl.label.trim().length > 0, tpl.id);
  }
});
