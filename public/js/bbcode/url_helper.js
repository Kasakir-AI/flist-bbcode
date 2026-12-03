// Shared URL helper to avoid circular imports between parser.js and builder.js.

import { URL_REGEX } from './spec.js';

export const URL_REGEX_CHECK = URL_REGEX;

export function fixUrl(url) {
  let out = String(url || '').trim();
  if (/^www\./i.test(out)) {
    out = `https://${out}`;
  }
  return out.replace(/ /g, '%20');
}
