import { contextKey } from './i18n.ts';

const quoted = String.raw`'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"|\x60((?:\\.|[^\x60\\$])*)\x60`;
const single = new RegExp(String.raw`(?<![\w.$])t\(\s*(?:${quoted})`, 'g');
const context = new RegExp(String.raw`(?<![\w.$])tc\(\s*(?:${quoted})\s*,\s*(?:${quoted})`, 'g');
const plural = new RegExp(String.raw`(?<![\w.$])tn\(\s*(?:${quoted})\s*,\s*(?:${quoted})`, 'g');

function unescape(value: string) {
  return value.replace(/\\(.)/g, (_match, char: string) => (char === 'n' ? '\n' : char));
}

function pick(match: RegExpExecArray, from: number) {
  return unescape(match[from] ?? match[from + 1] ?? match[from + 2] ?? '');
}

export function translationKeys(source: string) {
  const keys = new Set<string>();
  for (const match of source.matchAll(single)) keys.add(pick(match, 1));
  for (const match of source.matchAll(context))
    keys.add(contextKey(pick(match, 4), pick(match, 1)));
  for (const match of source.matchAll(plural)) {
    keys.add(pick(match, 1));
    keys.add(pick(match, 4));
  }
  return keys;
}
