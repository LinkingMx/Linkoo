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

export function contextKey(text: string, context: string) {
  return `${context}\u0004${text}`;
}

function lookup(key: string) {
  const catalog = catalogs[current] ?? catalogs[current.split('-')[0]!];
  return catalog?.[key];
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
