import { MODES, STUDIO_LIMITS } from './bbcode/spec.js';

const MAX_FRAGMENT = 300000;
const MAX_BYTES = STUDIO_LIMITS.editorChars * 4;
const MODES_LIST = Object.values(MODES);

function bytesToBase64Url(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function base64UrlToBytes(value) {
  if (!/^[A-Za-z0-9_-]*$/.test(value) || value.length % 4 === 1) return null;
  const padded = value + '='.repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded.replaceAll('-', '+').replaceAll('_', '/'));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function inflateRawCapped(bytes, cap) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > cap) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    await reader.cancel().catch(() => {});
    return null;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export async function encodeShare({ text, mode }) {
  const json = new TextEncoder().encode(JSON.stringify({ t: text, m: mode }));
  if (typeof globalThis.CompressionStream !== 'function') {
    return `s=1u.${bytesToBase64Url(json)}`;
  }
  return `s=1z.${bytesToBase64Url(await deflateRaw(json))}`;
}

export async function decodeShare(fragment) {
  try {
    if (typeof fragment !== 'string') return null;
    const body = fragment.startsWith('#') ? fragment.slice(1) : fragment;
    if (body.length > MAX_FRAGMENT) return null;
    const match = /^s=1([zu])\.([\s\S]*)$/.exec(body);
    if (!match) return null;
    const encoded = base64UrlToBytes(match[2]);
    if (!encoded) return null;
    const raw = match[1] === 'z' ? await inflateRawCapped(encoded, MAX_BYTES) : encoded;
    if (!raw || raw.byteLength > MAX_BYTES) return null;
    const payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
    if (typeof payload.t !== 'string' || payload.t.length > STUDIO_LIMITS.editorChars) return null;
    if (!MODES_LIST.includes(payload.m)) return null;
    return { text: payload.t, mode: payload.m };
  } catch {
    return null;
  }
}
