import { esMX } from './locales/es-MX/index.ts';

export type TranslationVars = Record<string, string | number>;

const catalogs: Record<string, Record<string, string>> = { 'es-MX': esMX, es: esMX };

function detectLocale() {
  const scope = globalThis as {
    document?: { documentElement?: { lang?: string } };
    process?: { env?: Record<string, string | undefined> };
  };
  return scope.document?.documentElement?.lang || scope.process?.env?.NOD_LOCALE || 'en';
}

let current = detectLocale();

export function locale() {
  return current;
}

export function setLocale(value: string) {
  current = value || 'en';
}

export function interfaceLanguage() {
  return catalog() ? 'Mexican Spanish' : 'English';
}

export function listed(names: string[]) {
  return names.length > 1
    ? t('{names} and {last}', { names: names.slice(0, -1).join(', '), last: names.at(-1)! })
    : (names[0] ?? '');
}

export function contextKey(text: string, context: string) {
  return `${context}\u0004${text}`;
}

function catalog() {
  return catalogs[current] ?? catalogs[current.split('-')[0]!];
}

function lookup(key: string) {
  return catalog()?.[key];
}

function fill(text: string, vars?: TranslationVars) {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

export function t(text: string, vars?: TranslationVars) {
  return fill(lookup(text) ?? text, vars);
}

export function tc(context: string, text: string, vars?: TranslationVars) {
  return fill(lookup(contextKey(text, context)) ?? lookup(text) ?? text, vars);
}

export function tn(one: string, other: string, count: number, vars?: TranslationVars) {
  return t(count === 1 ? one : other, { count, ...vars });
}
