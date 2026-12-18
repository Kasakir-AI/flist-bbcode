import test from 'node:test';
import assert from 'node:assert/strict';
import { MODES, STUDIO_LIMITS } from '../public/js/bbcode/spec.js';
import { decodeShare, encodeShare } from '../public/js/share.js';

const MODES_LIST = Object.values(MODES);

function bytesToBase64Url(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

async function deflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

test('round trips text and mode inside a compressed share fragment', async () => {
  const samples = ['Hello, profile', 'héllo 🌈 café', 'a'.repeat(50000)];
  for (const mode of MODES_LIST) {
    for (const text of samples) {
      const fragment = await encodeShare({ text, mode });
      assert.match(fragment, /^s=1z\./);
      assert.deepEqual(await decodeShare(fragment), { text, mode });
    }
  }
});

test('round trips with the uncompressed fallback when CompressionStream is missing', async () => {
  const saved = globalThis.CompressionStream;
  delete globalThis.CompressionStream;
  try {
    const fragment = await encodeShare({ text: 'plain fallback 🌈', mode: MODES.FCHAT });
    assert.match(fragment, /^s=1u\./);
    assert.equal(fragment.includes(' '), false);
    assert.deepEqual(await decodeShare(fragment), { text: 'plain fallback 🌈', mode: MODES.FCHAT });
  } finally {
    globalThis.CompressionStream = saved;
  }
});

test('rejects a wrong prefix or version', async () => {
  assert.equal(await decodeShare(''), null);
  assert.equal(await decodeShare('share=1z.eJw='), null);
  assert.equal(await decodeShare('s=2z.eJw'), null);
  assert.equal(await decodeShare('s=1x.eJw'), null);
  assert.equal(await decodeShare('s=1z'), null);
});

test('rejects invalid base64url', async () => {
  assert.equal(await decodeShare('s=1z.!!!!'), null);
  assert.equal(await decodeShare('s=1u.A'), null);
  assert.equal(await decodeShare('s=1z.ab+c'), null);
});

test('rejects a fragment longer than 300,000 characters', async () => {
  assert.equal(await decodeShare(`s=1u.${'A'.repeat(300000)}`), null);
});

test('rejects a deflate payload that expands past the studio cap', async () => {
  const bomb = await deflateRaw(new TextEncoder().encode('a'.repeat(10 * 1024 * 1024)));
  const fragment = `s=1z.${bytesToBase64Url(bomb)}`;
  assert.ok(fragment.length < 300000);
  assert.equal(await decodeShare(fragment), null);
});

test('rejects invalid JSON', async () => {
  const fragment = `s=1z.${bytesToBase64Url(await deflateRaw(new TextEncoder().encode('{')))}`;
  assert.equal(await decodeShare(fragment), null);
});

test('rejects a payload whose text is not a string or is too long', async () => {
  const notString = `s=1z.${bytesToBase64Url(await deflateRaw(new TextEncoder().encode('{"t":1,"m":"profile"}')))}`;
  assert.equal(await decodeShare(notString), null);

  const tooLong = 'a'.repeat(STUDIO_LIMITS.editorChars + 1);
  const payload = JSON.stringify({ t: tooLong, m: 'profile' });
  const fragment = `s=1z.${bytesToBase64Url(await deflateRaw(new TextEncoder().encode(payload)))}`;
  assert.equal(await decodeShare(fragment), null);
});

test('rejects a mode outside the studio modes', async () => {
  const payload = JSON.stringify({ t: 'hello', m: 'admin' });
  const fragment = `s=1z.${bytesToBase64Url(await deflateRaw(new TextEncoder().encode(payload)))}`;
  assert.equal(await decodeShare(fragment), null);
});
