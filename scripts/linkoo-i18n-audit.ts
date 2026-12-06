import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { contextKey } from '../src/shared/i18n.ts';
import { translationKeys } from '../src/shared/i18n-keys.ts';
import { esMX } from '../src/shared/locales/es-MX/index.ts';

type Finding = { file: string; line: number; text: string; hint?: string };
type Stale = { key: string; suggestion: string | null; score: number };

const root = resolve(fileURLToPath(import.meta.url), '../..');
const brands = [
  'Linkoo',
  'Linking',
  'Nod',
  'n8n',
  'Telegram',
  'WhatsApp',
  'Slack',
  'Gmail',
  'Google',
  'GitHub',
  'OpenAI',
  'Anthropic',
  'Claude',
  'Chrome',
  'Chromium',
  'Docker',
  'Stripe',
  'Notion',
  'Discord',
  'Pi',
  'API',
  'URL',
  'HTML',
  'JSON',
  'CSV',
  'PDF',
  'OAuth',
  'MCP',
  'iOS',
  'macOS',
  'Windows',
  'Linux',
  'Mac',
  'OK',
  'AI',
  'ID',
  'SMS',
  'VPN',
  'SSH',
  'CPU',
  'GB',
  'MB',
  'KB',
];
const brandPattern = new RegExp(`\\b(?:${brands.join('|')})\\b`, 'gi');
const attributes = new Set([
  'aria-label',
  'aria-description',
  'aria-placeholder',
  'title',
  'placeholder',
  'alt',
  'label',
  'description',
]);
const properties = new Set([
  'label',
  'title',
  'description',
  'placeholder',
  'hint',
  'tooltip',
  'subtitle',
  'heading',
]);
const skippedTags = new Set(['code', 'pre', 'kbd', 'style', 'script', 'samp']);
const noticeCall =
  /^(?:toast|notify|showToast|pushToast|addToast|setNotice|setToast|setStatus|setError|setMessage|setFeedback)$/;

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'locales' ? [] : walk(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

function changedLines(ref: string, diffFile?: string) {
  const changed = new Map<string, Set<number> | 'all'>();
  const run = (args: string[]) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
  const diff = diffFile
    ? readFileSync(diffFile, 'utf8')
    : run(['diff', '-U0', '--no-color', ref, '--', 'src']);
  let file = '';
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) {
      file = line.startsWith('+++ b/') ? line.slice(6) : '';
      if (file && !changed.has(file)) changed.set(file, new Set());
      continue;
    }
    const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(line);
    const set = changed.get(file);
    if (!hunk || !set || set === 'all') continue;
    const start = Number(hunk[1]);
    const count = hunk[2] === undefined ? 1 : Number(hunk[2]);
    for (let n = start; n < start + count; n += 1) set.add(n);
  }
  if (!diffFile)
    for (const added of run(['ls-files', '--others', '--exclude-standard', '--', 'src']).split(
      '\n',
    ))
      if (added) changed.set(added, 'all');
  return changed;
}

function looksEnglish(value: string) {
  const text = value.replace(brandPattern, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
  if (/^\s*(?:https?:|\/|\.|#|mailto:|data:)/i.test(value)) return false;
  if (!/\s/.test(value.trim()) && /[_:\d]/.test(value)) return false;
  if (/^[\w./:@#%-]+$/.test(value.trim()) && !/^[A-Z][a-z]+$/.test(value.trim())) return false;
  if (
    /[{}]|=>|\bclassName\b|^\s*[\w-]+(?:\s+[\w-]+)*\s*$/.test(value) &&
    !/[A-Z]/.test(value[0] ?? '')
  )
    return false;
  return /[A-Za-z]{2,}/.test(text);
}

function stringValue(node: ts.Node | undefined): string | null {
  if (!node) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isJsxExpression(node)) return stringValue(node.expression);
  if (ts.isParenthesizedExpression(node)) return stringValue(node.expression);
  if (ts.isTemplateExpression(node))
    return node.head.text + node.templateSpans.map((span) => `{}${span.literal.text}`).join('');
  return null;
}

function calleeName(node: ts.CallExpression) {
  const expression = node.expression;
  if (ts.isIdentifier(expression)) return expression.text;
  if (ts.isPropertyAccessExpression(expression)) return expression.name.text;
  return '';
}

function tagName(node: ts.Node): string {
  for (let cursor: ts.Node | undefined = node; cursor; cursor = cursor.parent) {
    if (ts.isJsxElement(cursor)) return cursor.openingElement.tagName.getText();
  }
  return '';
}

function scan(file: string, source: string) {
  const web = file.startsWith('src/web/');
  const server = file.startsWith('src/server/');
  const sourceFile = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const missing: Finding[] = [];
  const unwrapped: Finding[] = [];
  const serverErrors: Finding[] = [];
  const lineOf = (node: ts.Node) =>
    sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
  const flag = (list: Finding[], node: ts.Node, text: string, hint?: string) =>
    list.push({ file, line: lineOf(node), text: text.replace(/\s+/g, ' ').trim(), hint });

  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const name = node.expression.text;
      const args = node.arguments.map((arg) => stringValue(arg));
      const keys: string[] = [];
      if (name === 't' && args[0] !== null && args[0] !== undefined) keys.push(args[0]);
      if (name === 'tc' && args[0] != null && args[1] != null)
        keys.push(contextKey(args[1], args[0]));
      if (name === 'tn') for (const value of args.slice(0, 2)) if (value != null) keys.push(value);
      for (const key of keys) if (!(key in esMX)) flag(missing, node, key);
    }
    if (web) {
      if (ts.isJsxText(node)) {
        const text = node.text.replace(/\s+/g, ' ').trim();
        if (
          text &&
          !skippedTags.has(tagName(node)) &&
          looksEnglish(text) &&
          /[A-Za-z]{2,}/.test(text.replace(brandPattern, ' '))
        )
          flag(unwrapped, node, text, 'jsx-text');
      }
      if (ts.isJsxAttribute(node) && attributes.has(node.name.getText())) {
        const value = stringValue(node.initializer);
        if (value !== null && looksEnglish(value))
          flag(unwrapped, node, value, `attr ${node.name.getText()}`);
      }
      if (ts.isPropertyAssignment(node) && properties.has(node.name.getText())) {
        const value = stringValue(node.initializer);
        if (value !== null && /^[A-Z]/.test(value) && /\s/.test(value) && looksEnglish(value))
          flag(unwrapped, node, value, `prop ${node.name.getText()}`);
      }
      if (ts.isCallExpression(node) && noticeCall.test(calleeName(node))) {
        const value = stringValue(node.arguments[0]);
        if (
          value &&
          looksEnglish(value) &&
          /[A-Za-z]{3,}\s+[A-Za-z]{2,}|^[A-Z][a-z]{3,}/.test(value)
        )
          flag(unwrapped, node, value, `notice ${calleeName(node)}`);
      }
    }
    if (server && ts.isPropertyAssignment(node) && node.name.getText() === 'error') {
      const value = stringValue(node.initializer);
      if (value && /\s/.test(value.trim()) && /[A-Za-z]{3,}/.test(value))
        flag(serverErrors, node, value, 'error reply');
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return { missing, unwrapped, serverErrors };
}

function bigrams(text: string) {
  const clean = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const grams = new Map<string, number>();
  for (let i = 0; i < clean.length - 1; i += 1) {
    const gram = clean.slice(i, i + 2);
    grams.set(gram, (grams.get(gram) ?? 0) + 1);
  }
  return grams;
}

function similarity(a: Map<string, number>, b: Map<string, number>) {
  let shared = 0;
  let totalA = 0;
  let totalB = 0;
  for (const count of a.values()) totalA += count;
  for (const count of b.values()) totalB += count;
  for (const [gram, count] of a) shared += Math.min(count, b.get(gram) ?? 0);
  return totalA + totalB === 0 ? 0 : (2 * shared) / (totalA + totalB);
}

function displayKey(key: string) {
  const split = key.indexOf('\u0004');
  return split < 0 ? key : `${key.slice(split + 1)} [${key.slice(0, split)}]`;
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const strict = args.includes('--strict');
  const sinceAt = args.indexOf('--since');
  const since = sinceAt >= 0 ? args[sinceAt + 1] : undefined;
  if (sinceAt >= 0 && (!since || since.startsWith('--'))) {
    console.error('--since needs a git ref');
    process.exit(2);
  }
  const diffAt = args.indexOf('--diff');
  const diffFile = diffAt >= 0 ? args[diffAt + 1] : undefined;
  const changed = since ? changedLines(since, diffFile) : null;
  const inScope = (finding: Finding) => {
    if (!changed) return true;
    const lines = changed.get(finding.file);
    return lines === 'all' || (lines?.has(finding.line) ?? false);
  };

  const used = new Set<string>();
  const missing: Finding[] = [];
  const unwrapped: Finding[] = [];
  const serverErrors: Finding[] = [];
  for (const path of walk(join(root, 'src'))) {
    const file = relative(root, path);
    const source = readFileSync(path, 'utf8');
    for (const key of translationKeys(source)) used.add(key);
    const found = scan(file, source);
    missing.push(...found.missing);
    unwrapped.push(...found.unwrapped);
    serverErrors.push(...found.serverErrors);
  }

  const untranslated = [...used].filter((key) => !(key in esMX));
  const candidates = untranslated.map((key) => ({ key, grams: bigrams(displayKey(key)) }));
  const stale: Stale[] = Object.keys(esMX)
    .filter((key) => !used.has(key))
    .map((key) => {
      const grams = bigrams(displayKey(key));
      let best: { key: string; score: number } | null = null;
      for (const candidate of candidates) {
        const score = similarity(grams, candidate.grams);
        if (!best || score > best.score) best = { key: candidate.key, score };
      }
      const close = best && best.score >= 0.5;
      return {
        key: displayKey(key),
        suggestion: close && best ? displayKey(best.key) : null,
        score: close && best ? Math.round(best.score * 100) / 100 : 0,
      };
    })
    .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));

  const report = {
    since: since ?? null,
    missing: missing.filter(inScope),
    stale,
    unwrapped: unwrapped.filter(inScope),
    serverErrors: serverErrors.filter(inScope),
  };

  if (json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    const section = (title: string, list: Finding[]) => {
      console.log(`\n== ${title} (${list.length}) ==`);
      const byFile = new Map<string, Finding[]>();
      for (const item of list) byFile.set(item.file, [...(byFile.get(item.file) ?? []), item]);
      for (const [file, items] of [...byFile].sort()) {
        console.log(file);
        for (const item of items.sort((a, b) => a.line - b.line))
          console.log(
            `  ${item.file}:${item.line}  ${item.hint ? `[${item.hint}] ` : ''}${item.text}`,
          );
      }
    };
    console.log(`Linkoo i18n audit${since ? ` (lines changed since ${since})` : ' (whole tree)'}`);
    section('(a) wrapped keys missing a Spanish translation', report.missing);
    console.log(`\n== (b) stale catalog keys, unused in src (${stale.length}) ==`);
    for (const item of stale.slice(0, 200))
      console.log(
        `  ${item.key}${item.suggestion ? `\n      -> closest current key (${item.score}): ${item.suggestion}` : ''}`,
      );
    if (stale.length > 200) console.log(`  ... ${stale.length - 200} more (use --json)`);
    section('(c) likely unwrapped visible English in src/web', report.unwrapped);
    section('(d) unwrapped error strings in src/server replies', report.serverErrors);
    console.log(
      `\nSummary: missing=${report.missing.length} stale=${stale.length} unwrapped=${report.unwrapped.length} serverErrors=${report.serverErrors.length}`,
    );
  }
  if (strict && report.missing.length > 0) process.exit(1);
}

main();
