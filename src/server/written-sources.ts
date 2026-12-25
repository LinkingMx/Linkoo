import type { Pool } from 'pg';
import { MessageRejectedError } from '../ports/agent.ts';
import { answerChoicesSchema, type AnswerChoices } from '../shared/answer-choices.ts';
import { t } from '../shared/i18n.ts';
import { presentationSchema, presentationText, type Presentation } from '../shared/presentation.ts';
import { coreTurns } from './core-figures.ts';

const label = '[a-z\\d](?:[a-z\\d-]{0,61}[a-z\\d])?';
const tail = '(?::\\d{1,5})?(?:[/?#][^\\s<>"\'`|\\\\^{}\\[\\]]*)?';
const address = new RegExp(
  `(?:https?://([^\\s<>"'\`|\\\\^{}\\[\\]/?#:()]+)|(?<![@\\p{L}\\p{N}_./-])((?:${label}\\.)+[a-z]{2,24}))${tail}`,
  'giu',
);
const markdownLink =
  /!?\[((?:\\.|[^\]\\])*)\]\(\s*<?([^\s<>()]*(?:\([^\s()]*\)[^\s<>()]*)*)>?[^)\n]*\)/g;
const webEndings = /\.(?:mx|com|net|org|io|app|dev|ai|co|us|es|info|biz|cloud|site|online|store)$/;
const sharedEndings = /\.(?:com|gob|org|edu|net|co|gov|ac)\.[a-z]{2}$/;
const reserved =
  /^(?:localhost|127\.0\.0\.1|\[::1\]|(?:.+\.)?example(?:\.(?:com|org|net))?|(?:.+\.)?(?:test|invalid))$/;
const tracking = /^(?:utm_.*|gclid|fbclid|msclkid)$/i;

interface Address {
  start: number;
  end: number;
  host: string;
  key: string;
  bare: boolean;
}

function closed(value: string) {
  let open = 0;
  for (let index = 0; index < value.length; index++) {
    if (value[index] === '(') open++;
    else if (value[index] === ')' && --open < 0) return value.slice(0, index);
  }
  return value;
}

function* addresses(text: string): Generator<Address> {
  for (const match of text.matchAll(address)) {
    const [full, written, plain] = match;
    const raw = closed(full).replace(/[.,;:!?*_~)…]+$/u, '');
    const bare = written === undefined;
    try {
      const url = new URL(bare ? `https://${raw}` : raw);
      const host = url.hostname
        .toLowerCase()
        .replace(/\.$/, '')
        .replace(/^www\./, '');
      const query = [...url.searchParams]
        .filter(([name]) => !tracking.test(name))
        .map((pair) => pair.join('='))
        .sort()
        .join('&');
      let path = url.pathname;
      try {
        path = decodeURIComponent(path);
      } catch {}
      yield {
        start: match.index,
        end: match.index + raw.length,
        host,
        key: `${host}${path.replace(/\/+$/, '')}${query ? `?${query}` : ''}`,
        bare: bare && !/^www\./i.test(plain!) && !raw.includes('/'),
      };
    } catch {}
  }
}

/** A name such as Booking.com is not an address; portal.example.mx is. */
function points({ host, bare }: Address) {
  if (!bare) return true;
  if (!webEndings.test(host)) return false;
  return host.split('.').length > (sharedEndings.test(host) ? 3 : 2);
}

const remembered = new Map<string, Set<string>>();
const maxThreads = 200;
const maxAddresses = 20_000;

function memoryOf(threadId: string) {
  const known = remembered.get(threadId) ?? new Set<string>();
  remembered.delete(threadId);
  remembered.set(threadId, known);
  if (remembered.size > maxThreads) remembered.delete(remembered.keys().next().value!);
  return known;
}

const day = 1440;
const wrap = (minutes: number) => ((minutes % day) + day) % day;
const zone = (offset: number) => {
  if (!offset) return 'UTC';
  const size = Math.abs(offset);
  const minutes = size % 60 ? `:${String(size % 60).padStart(2, '0')}` : '';
  return `UTC${offset < 0 ? '-' : '+'}${Math.floor(size / 60)}${minutes}`;
};
const offsetOf = (sign?: string, hours = '0', minutes = '0') =>
  (sign === '+' ? 1 : -1) * (Number(hours) * 60 + Number(minutes)) || 0;
const instant =
  /(?<!\d)(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d{1,9})?)?(?:Z|([+-])(\d{2}):?(\d{2}))(?!\d)/g;
const labelled =
  /(?<![\p{L}\d:.,])([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?(\s?[ap]\.?\s?m\b\.?)?([^\n:;.!?]{0,40}?)(?<!\p{L})(UTC|GMT|Z)(?:\s?([+\-−])\s?(\d{1,2})(?::?([0-5]\d))?)?(?![\p{L}\d])/giu;
const unlabelled =
  /(?<![\d/-])(?:(\d{4})-(\d{2})-(\d{2})|(\d{2})\/(\d{2})\/(\d{4}))[T ,]{1,2}(\d{2}):(\d{2})(?!\d|:\d{2}(?:\.\d+)?(?:Z|[+-]\d)|\s?(?:Z|[+-]\d|[ap]\.?\s?m\b|\(?(?:UTC|GMT)))/giu;
const labelEnd = /(?:UTC|GMT|Z)(?:\s?[+\-−]\s?\d{1,2}(?::?[0-5]\d)?)?$/iu;

function clock(hour: string, minute: string, half?: string) {
  let hours = Number(hour);
  if (half && hours <= 12) hours = (hours % 12) + (/p/i.test(half) ? 12 : 0);
  return hours * 60 + Number(minute);
}

/** The zone they all share; with two different ones nobody knows which was meant. */
function only(items: Array<{ offset: number }>) {
  const offsets = new Set(items.map(({ offset }) => offset));
  return offsets.size === 1 ? [...offsets][0] : undefined;
}

/** Minutes ahead of UTC of a zone at one moment. */
function offsetAt(timeZone: string, at: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    })
      .formatToParts(at)
      .map(({ type, value }) => [type, Number(value)]),
  );
  const local = Date.UTC(parts.year!, parts.month! - 1, parts.day, parts.hour, parts.minute);
  return Math.round((local - Math.floor(at.getTime() / 60_000) * 60_000) / 60_000);
}

// These tools carry the model's own words back, so nothing in them counts as read.
const echoes = new Set([
  'ask_user',
  'create_audio',
  'delegate',
  'react_to_message',
  'send_message',
  'share_file',
  'task',
]);
const visits = new Set(['browser_run', 'fetch_content', 'get_search_content', 'source_check']);
const outside = new Set([
  'apps',
  'browser',
  'files',
  'flights',
  'proactive_issue',
  'read_source',
  'web_search',
]);

/** Keeps the web addresses and time zones of an answer to what this conversation really read. */
export function createWrittenSources({
  threadId,
  timeZone,
  origin,
}: {
  threadId: string;
  timeZone?: string;
  origin?: string;
}) {
  const known = memoryOf(threadId);
  const typed = new Set<string>();
  const instants = new Map<string, { utc: number; offset: number; local?: number }>();
  const stated = new Map<string, { utc: number; offset: number }>();
  const drafts = new Map<string, string>();
  let pictured = false;
  let warned = false;

  const learn = (value: unknown, except?: Set<string>) => {
    const text = (typeof value === 'string' ? value : (JSON.stringify(value) ?? ''))
      .replaceAll('\\/', '/')
      .replace(/&amp;|\\u0026/g, '&')
      .replace(/\\[nrt]/g, ' ');
    for (const { host, key } of addresses(text)) {
      if (except?.has(key)) continue;
      const path = key.slice(host.length).split('?', 1)[0]!;
      for (let end = path.length; end > 0; end = path.lastIndexOf('/', end - 1))
        known.add(host + path.slice(0, end));
      known.add(host);
      known.add(key);
    }
    for (const old of known) {
      if (known.size <= maxAddresses) break;
      known.delete(old);
    }
    const moments: number[] = [];
    for (const [written, date, hour, minute, sign, hours, minutes] of text.matchAll(instant)) {
      const at = new Date(written.replace(' ', 'T').replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
      if (!Number.isFinite(at.getTime()) || !date) continue;
      moments.push(Math.floor(at.getTime() / 60_000));
      const offset = offsetOf(sign, hours, minutes);
      const utc = wrap(clock(hour!, minute!) - offset);
      const local = timeZone ? offsetAt(timeZone, at) : undefined;
      instants.set(`${utc} ${offset} ${local}`, { utc, offset, local });
    }
    const state = (at: number, offset: number) => {
      const utc = wrap(at - offset);
      stated.set(`${utc} ${offset}`, { utc, offset });
    };
    for (const [, hour, minute, half, , , sign, hours, minutes] of text.matchAll(labelled))
      state(clock(hour!, minute!, half), offsetOf(sign, hours, minutes));
    // One reading may give the same moment twice: as a local time without a zone and as data with one.
    for (const [, y1, m1, d1, d2, m2, y2, hour, minute] of text.matchAll(unlabelled)) {
      const local =
        Date.UTC(+(y1 ?? y2)!, +(m1 ?? m2)! - 1, +(d1 ?? d2)!, +hour!, +minute!) / 60_000;
      const offsets = new Set(
        moments
          .map((at) => local - at)
          .filter((offset) => offset % 30 === 0 && offset >= -720 && offset <= 840),
      );
      if (offsets.size === 1) state(clock(hour!, minute!), [...offsets][0]!);
    }
  };
  learn(new Date().toISOString());
  if (origin) learn(origin);

  const unread = (text: string) =>
    pictured
      ? []
      : [...addresses(text)].filter(
          (item) => points(item) && !reserved.test(item.host) && !known.has(item.key),
        );
  const withoutLinks = (text: string) => {
    if (!unread(text).length) return text;
    let kept = text.replace(markdownLink, (link, words: string, target: string) =>
      unread(target).length ? words : link,
    );
    for (const { start, end } of unread(kept).reverse())
      kept = `${kept.slice(0, start)}${t('(link left out: it was not checked)')}${kept.slice(end)}`;
    return kept.replace(/<(\([^<>\n]*\))>/g, '$1');
  };
  const withZones = (text: string) =>
    text.replace(
      labelled,
      (whole, hour, minute, half = '', between: string, _name, sign, hours, minutes) => {
        const at = clock(hour, minute, half);
        const utc = wrap(at - offsetOf(sign, hours, minutes));
        const read = [...instants.values()];
        const said = [...stated.values()];
        if ([...said, ...read].some((item) => item.utc === utc)) return whole;
        const own = read.find((item) => wrap(item.utc + (item.local ?? NaN)) === at);
        const source = read.find((item) => wrap(item.utc + item.offset) === at);
        const right =
          own?.local ??
          source?.offset ??
          only(said.filter((item) => wrap(item.utc + item.offset) === at)) ??
          (read.some((item) => item.utc === at) ? 0 : undefined);
        if (right === undefined) return whole;
        return `${whole.slice(0, whole.search(labelEnd))}${half || between ? '' : ' '}${zone(right)}`;
      },
    );
  const clean = (text: string) => withZones(withoutLinks(text));
  const cleanCard = (value: unknown): unknown => {
    if (typeof value === 'string') return clean(value);
    if (Array.isArray(value)) return value.map(cleanCard).filter((item) => item !== undefined);
    if (!value || typeof value !== 'object') return value;
    const entries: Array<[string, unknown]> = [];
    for (const [key, item] of Object.entries(value)) {
      if (/url$|^href$/i.test(key) && typeof item === 'string') {
        if (!unread(item).length) entries.push([key, item]);
        else if ('label' in value || 'sourceLabel' in value) return undefined;
      } else {
        const kept = cleanCard(item);
        if (kept !== undefined) entries.push([key, kept]);
      }
    }
    return Object.fromEntries(entries);
  };

  return {
    learn,
    /** The owner sent pictures or files: an address may be in them and cannot be compared. */
    picture() {
      pictured = true;
    },
    read(tool: string, params: unknown, text: string) {
      if (echoes.has(tool)) return;
      const input = (params ?? {}) as { action?: unknown };
      if (tool === 'memory' && input.action === 'history_search') return;
      if (visits.has(tool) || (tool === 'browser' && input.action === 'open')) return learn(text);
      const own = new Set(
        [...addresses((JSON.stringify(params) ?? '').replace(/\\[nrt]/g, ' '))]
          .map(({ key }) => key)
          .filter((key) => !known.has(key)),
      );
      for (const key of own) typed.add(key);
      learn(text, outside.has(tool) || tool.startsWith('mcp__') ? own : typed);
    },
    clean,
    /** Whether the live text may be shown; a link still being written passes while it can match. */
    previews(streamId: string, chunk: string) {
      const text = (drafts.get(streamId) ?? '') + chunk;
      drafts.set(streamId, text);
      const pending = unread(text).filter(
        ({ end, key }) =>
          /[^.,;:!?*_~)…]/u.test(text.slice(end)) ||
          ![...known].some((address) => address.startsWith(key)),
      );
      return !pending.length && withZones(text) === text;
    },
    review(
      text: string,
      presentation?: Presentation,
      { retry = false, choices }: { retry?: boolean; choices?: AnswerChoices } = {},
    ): { text: string; presentation?: Presentation; choices?: AnswerChoices } {
      const card = presentation ? JSON.stringify(presentation) : '';
      const found = unread([text, card, choices ? JSON.stringify(choices) : ''].join('\n'));
      if (found.length && retry && !warned) {
        warned = true;
        throw new MessageRejectedError(
          'unread_link',
          'Not sent: this answer gives a web address that no lookup, message or setting contained. Open or look up the address now and use it as read, or answer without it and say that you do not have the link. Never guess an address.',
        );
      }
      const cleaned = presentation && presentationSchema.safeParse(cleanCard(presentation));
      return {
        text: clean(
          cleaned && !cleaned.success
            ? [text, presentationText(presentation!)].filter(Boolean).join('\n\n')
            : text,
        ),
        presentation: cleaned?.success ? cleaned.data : undefined,
        choices: choices && (answerChoicesSchema.safeParse(cleanCard(choices)).data ?? choices),
      };
    },
  };
}

/** Addresses already said here count, except in answers that came from a Core reading. */
export async function spokenAddresses(
  pool: Pick<Pool, 'query'>,
  ownerId: string,
  threadId: string,
) {
  const { rows } = await pool.query<{ role: string; text: string; turn_id: string | null }>(
    `SELECT role,concat_ws(' ',text,audio_caption,presentation::text) AS text,turn_id FROM messages
     WHERE owner_id=$1 AND thread_id=$2 AND hidden_at IS NULL
       AND concat_ws(' ',text,audio_caption,presentation::text) ~* '(https?://|[a-z0-9]\\.[a-z]{2,})'
     ORDER BY created_at DESC LIMIT 1000`,
    [ownerId, threadId],
  );
  const read = await coreTurns(
    pool,
    rows.map((row) => (row.role === 'assistant' ? row.turn_id : undefined)),
  );
  return rows
    .filter((row) => row.role === 'user' || !read.has(row.turn_id ?? ''))
    .map((row) => row.text);
}
