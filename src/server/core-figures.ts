import type { Pool } from 'pg';
import { MessageRejectedError } from '../ports/agent.ts';
import { presentationText, type Presentation } from '../shared/presentation.ts';
import { questionWithChoices, type AnswerChoices } from '../shared/answer-choices.ts';
import { t } from '../shared/i18n.ts';
import { jsonObjects } from './json-objects.ts';
import { createReadFigures } from './read-figures.ts';

export interface CoreAccess {
  name: string;
  state: string;
}
export interface CoreMark extends CoreAccess {
  type: 'core_read' | 'core_lost';
  connectionId: string;
  pathId: string;
}

/** Linking an account always needs the owner's own yes, whatever the model or the rules say. */
export function startsCoreLink(action: string, args: unknown) {
  return action === 'CONNECTED_MCP_CALL' && (args as { tool?: unknown })?.tool === 'enlace_iniciar';
}

/** In a chat, how long after the question Core can still be looked up again. */
const lookupsMs = 45_000;

export function coreNotice({ name, state }: CoreAccess) {
  if (state === 'delegacion_revocada')
    return t(
      'Linkoo’s permission in {name} was removed, so it can no longer look anything up there.',
      { name },
    );
  if (state === 'delegacion_vencida')
    return t(
      'Linkoo’s permission in {name} has expired, so it can no longer look anything up there.',
      { name },
    );
}

export async function markCore(pool: Pick<Pool, 'query'>, turnId: string, mark: CoreMark) {
  const { type, name, state, connectionId, pathId } = mark;
  await pool.query(
    `INSERT INTO turn_events(id,turn_id,type,summary,site,detail,created_at)
     VALUES(gen_random_uuid(),$1,$2,$3,$4,$5,clock_timestamp())`,
    [turnId, type, state, name, JSON.stringify({ connectionId, pathId })],
  );
}

const numeral =
  /(?<![\p{L}\d.,])([$€]\s?)?-?(\d{1,3}(?:\.\d{3})+,\d{1,2}|\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?![\d])(\s?%|\s?(?:por ciento|percent|pesos|mxn|usd)(?!\p{L}))?/giu;

function* amounts(text: string) {
  for (const [, currency, digits, unit = ''] of text.matchAll(numeral)) {
    const plain = /^\d+$/.test(digits!);
    const value = Number(
      /^\d{1,3}(?:\.\d{3})+,/.test(digits!)
        ? digits!.replaceAll('.', '').replace(',', '.')
        : digits!.replaceAll(',', ''),
    );
    const written = Boolean(currency || unit || !plain);
    if (written || digits!.length > 4)
      yield { key: /%|cent/i.test(unit) ? `${value}%` : String(value), written };
  }
}

const money =
  /(?<![\p{L}\d.,/#_-])(?<mark>(?:MXN|USD|EUR|MX|US)?\s?[$€]\s?[-−]?|(?:MXN|USD|EUR)\s?[-−]?)?(?<digits>\d[\d.,]*\d)(?![\d/])(?<unit>\s?(?:mxn|usd|eur|€|m\.?n\.?|(?:mil(?:es)? |mill[oó]n(?:es)? )?(?:de )?(?:pesos?|d[oó]lar(?:es)?|euros?|dollars?))(?!\p{L}))?/giu;
const grouped =
  /^(?:\d+(?:\.\d+)?|\d+,\d{1,2}|\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?)$/;

/** Amounts whose thousands cannot be grouped that way, such as «$3,3450.00»: nobody can tell which figure they stand for. */
function malformed(text: string) {
  const found: string[] = [];
  for (const { groups } of text.replace(/[*_`~]/g, '').matchAll(money)) {
    const { mark, digits = '', unit } = groups!;
    const amount =
      mark ||
      (/,/.test(digits) && /\d{3}/.test(digits) && (unit || /^[\d,]+\.\d{2}$/.test(digits)));
    if (amount && !grouped.test(digits)) found.push(digits);
  }
  return found;
}

const numberWords =
  /(?<!\p{L})(?:dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieci\p{L}+|veint\p{L}+|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|\p{L}*cient[oa]s|quinient[oa]s|mil|mill[oó]n(?:es)?|mitad|medi[oa]|terci[oa]s?|tercera|cuart[oa]s?|quint[oa]s?|doble|triple|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\p{L}+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|half|thirds?|quarters?|fifths?|double|twice|triple)(?!\p{L})/giu;

function masked(text: string) {
  const hidden = '[…]';
  return text
    .replace(/(?:[$€]\s?)?\d(?:[\d.,]*\d)?(?:\s?%)?/g, hidden)
    .replace(numberWords, hidden);
}

function withoutFigures(text: string) {
  return `${masked(text)}\n[Figures from this earlier reading are withheld. Call that connected account again in this turn before giving any figure from it.]`;
}

export async function coreTurns(pool: Pick<Pool, 'query'>, turnIds: unknown[]) {
  const ids = [...new Set(turnIds.filter((id): id is string => typeof id === 'string'))];
  if (!ids.length) return new Set<string>();
  const { rows } = await pool.query<{ turn_id: string }>(
    "SELECT DISTINCT turn_id FROM turn_events WHERE turn_id=ANY($1::uuid[]) AND type='core_read'",
    [ids],
  );
  return new Set(rows.map((row) => row.turn_id));
}

export async function withholdHistory<
  Row extends { role: string; text: string; turn_id?: string | null },
>(pool: Pick<Pool, 'query'>, rows: Row[]) {
  const read = await coreTurns(
    pool,
    rows.map((row) => (row.role === 'assistant' ? row.turn_id : undefined)),
  );
  return rows.map((row) =>
    row.role === 'assistant' && read.has(row.turn_id ?? '')
      ? { ...row, text: withoutFigures(row.text) }
      : row,
  );
}

export async function createCoreGuard(options: {
  pool: Pick<Pool, 'query'>;
  ownerId: string;
  threadId: string;
  turnId: string;
  sessionId: string;
  background: boolean;
  access?: (connectionId: string, pathId: string) => Promise<CoreAccess | undefined>;
}) {
  const { pool, ownerId, threadId, turnId } = options;
  const { rows: marks } = await pool.query<{
    turn_id: string;
    session_id: string;
    site: string;
    detail: string;
    created_at: Date;
  }>(
    `SELECT e.turn_id,u.session_id,e.site,e.detail,e.created_at
     FROM turn_events e JOIN turns u ON u.id=e.turn_id
     WHERE e.type='core_read' AND u.owner_id=$1 AND u.thread_id=$2 AND u.id<>$3
     ORDER BY e.created_at,e.id`,
    [ownerId, threadId, turnId],
  );
  const read = new Set(marks.map((mark) => mark.turn_id));
  const tasks = new Set(
    marks.length
      ? (
          await pool.query<{ task_id: string }>(
            'SELECT DISTINCT task_id FROM turns WHERE id=ANY($1::uuid[]) AND task_id IS NOT NULL',
            [[...read]],
          )
        ).rows.map((row) => row.task_id)
      : [],
  );
  const last = marks.at(-1);
  const stale = new Set<string>();
  const heard = new Set<string>();
  const figures = createReadFigures(threadId);
  const hear = (text?: string | null) => {
    figures.learn(text ?? '');
    for (const { key } of amounts(text ?? '')) heard.add(key);
    for (const digits of malformed(text ?? '')) heard.add(digits);
  };
  let spoken: Array<{ role: string; text: string; created_at: Date }> | undefined;
  const listen = async () => {
    const { rows } = await pool.query<{
      role: string;
      text: string;
      audio_caption: string | null;
      presentation: Presentation | null;
      turn_id: string | null;
      created_at: Date;
    }>(
      `SELECT role,text,audio_caption,presentation,turn_id,created_at FROM messages
       WHERE owner_id=$1 AND thread_id=$2 ORDER BY created_at DESC LIMIT 1000`,
      [ownerId, threadId],
    );
    spoken = rows;
    for (const row of rows)
      if (row.role === 'user') {
        hear(row.text);
        hear(row.audio_caption);
      } else {
        const said = whole(row.text, row.presentation);
        figures.learn(said);
        if (read.has(row.turn_id ?? '')) for (const { key } of amounts(said)) stale.add(key);
      }
  };
  if (last) await listen();

  let now: { type: string; name: string; state: string; detail: string } | undefined;
  let probed: Promise<CoreAccess | undefined> | undefined;
  let earlier: CoreAccess | undefined;
  let told = false;
  const warned = new Set<string>();
  /** Connections whose accounting system did not answer in time in this turn. */
  const late = new Set<string>();
  const drafts = new Map<string, string>();
  const refresh = async () => {
    now = (
      await pool.query<{ type: string; name: string; state: string; detail: string }>(
        `SELECT type,site AS name,summary AS state,detail FROM turn_events
         WHERE turn_id=$1 AND type IN ('core_read','core_lost') ORDER BY created_at DESC LIMIT 1`,
        [turnId],
      )
    ).rows[0];
    if (now && !spoken) await listen();
  };
  const probe = () =>
    (probed ??= (async () => {
      if (!last || !options.access) return undefined;
      const { connectionId, pathId } = JSON.parse(last.detail);
      return options.access(connectionId, pathId).catch(() => undefined);
    })());
  const notice = () => {
    const access = now?.type === 'core_lost' ? now : now ? undefined : earlier;
    return access && coreNotice(access);
  };
  const due = () => {
    const text = notice();
    if (!text || told) return undefined;
    const known = spoken?.some(
      (row) =>
        row.role === 'assistant' &&
        row.created_at > (last?.created_at ?? 0) &&
        row.text.includes(text),
    );
    return now || (!known && !options.background) ? text : undefined;
  };
  const garbled = (text: string) =>
    Boolean(now ?? last) && malformed(text).some((digits) => !heard.has(digits));
  const fault = (text: string) => {
    if (garbled(text)) return 'malformed_figure';
    if (now?.type !== 'core_read') {
      if (now && text.search(numberWords) >= 0) return 'stale_figure';
      for (const { key, written } of amounts(text))
        if (!heard.has(key) && (stale.has(key) || (now && written))) return 'stale_figure';
    }
    if ((now ?? last) && figures.unread(text).length) return 'unread_figure';
  };
  const blocked = (text: string) => Boolean(fault(text));
  await refresh();

  return {
    restart: marks.findLast((mark) => mark.session_id === options.sessionId)?.turn_id,
    refresh,
    hear,
    ask(text?: string | null) {
      late.clear();
      hear(text);
      figures.ask(text ?? '');
    },
    learn: figures.learn,
    picture: figures.picture,
    onRead: figures.read,
    /** The accounting system took all the time Core gives it: another try in this turn waits as long for nothing. */
    answered(action: string, args: unknown, result: unknown) {
      const { connectionId } = (args ?? {}) as { connectionId?: unknown };
      if (action !== 'CONNECTED_MCP_CALL' || typeof connectionId !== 'string') return;
      const text = JSON.stringify(result) ?? '';
      if (!text.includes('tiempo_agotado')) return;
      for (const { estado, motivo } of jsonObjects(text))
        if (estado === 'no_disponible' && motivo === 'tiempo_agotado') late.add(connectionId);
    },
    /** Core already answered, and the person has waited enough: what is still missing is said, not searched for. */
    enough(askedAt: number, action: string, args: unknown) {
      const { tool, connectionId } = (args ?? {}) as { tool?: unknown; connectionId?: unknown };
      const looks =
        action === 'CONNECTED_MCP_CALL' &&
        !/^(?:accion|enlace)_|_(?:proponer|anotar)$/.test(String(tool));
      if (looks && late.has(connectionId as string))
        throw Object.assign(
          new Error(
            'Not run: the accounting system behind this connection just ran out of time, and it would again. Do not look anything else up there for this answer: reply now that the figure could not be obtained because the system took too long, give no amount for it, keep what was already read, and offer to try again later.',
          ),
          { notRun: true },
        );
      if (now?.type !== 'core_read' || Date.now() - askedAt < lookupsMs) return;
      if (!looks || JSON.parse(now.detail).connectionId !== connectionId) return;
      throw Object.assign(
        new Error(
          `Not run: the person has been waiting for ${lookupsMs / 1000} seconds. Do not look anything else up in ${now.name} for this answer: reply now with what was already read, and say what is missing.`,
        ),
        { notRun: true },
      );
    },
    blocked,
    sample: (text: string) => (blocked(text) ? masked(text) : text),
    async look(turnIds: unknown[]) {
      if (turnIds.some((id) => read.has(id as string))) earlier = await probe();
    },
    withhold(row: Record<string, any>): any {
      if (row.role !== 'assistant' || !read.has(row.turnId) || !row.text) return row;
      const lost = earlier && coreNotice(earlier);
      return {
        ...row,
        text: lost ? `[This answer is withheld. ${lost}]` : withoutFigures(row.text),
      };
    },
    withholdTasks<Value>(value: Value): Value {
      if (!tasks.size || !value || typeof value !== 'object') return value;
      if (Array.isArray(value)) return value.map((item) => this.withholdTasks(item)) as Value;
      const own = tasks.has((value as { id?: string }).id ?? '');
      return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [
          key,
          ['task', 'tasks'].includes(key)
            ? this.withholdTasks(item)
            : own && ['now', 'result', 'question'].includes(key) && typeof item === 'string'
              ? withoutFigures(item)
              : item,
        ]),
      ) as Value;
    },
    /** What has not been checked yet stays out of the live preview. */
    previews(streamId: string, text: string) {
      const draft = (drafts.get(streamId) ?? '') + text;
      drafts.set(streamId, draft);
      if (garbled(draft.replace(/[\d.,]+$/, ''))) return false;
      if ((now ?? last) && !figures.clear(draft)) return false;
      if (now) return now.type === 'core_read';
      return !stale.size || !/\d/.test(text);
    },
    announce() {
      const text = due();
      told ||= Boolean(text);
      return text;
    },
    async review(
      text: string,
      presentation?: Presentation,
      { retry = false, choices }: { retry?: boolean; choices?: AnswerChoices } = {},
    ): Promise<{ text: string; presentation?: Presentation; blocked?: boolean }> {
      await refresh();
      const body = whole(text, presentation);
      const full = choices ? questionWithChoices(body, choices) : body;
      if (!full.trim()) return { text, presentation };
      const reason = fault(full);
      if (reason) {
        if (!now && reason !== 'unread_figure') earlier = await probe();
        const lost = notice();
        if (lost) {
          told = true;
          return { text: lost, blocked: true };
        }
        const name = now?.name ?? last?.site ?? '';
        if (retry && !warned.has(reason)) {
          warned.add(reason);
          throw new MessageRejectedError(
            reason,
            {
              malformed_figure: `Not sent: ${malformed(full).join(', ')} is not a possible amount, because thousands go in groups of three digits. Copy the amount again exactly as ${name} gave it and keep the rest of the answer. If this turn has no reading of it, look it up in ${name} first.`,
              stale_figure: `Not sent: this answer repeats a figure read from ${name} in an earlier turn. Look it up in ${name} again now and answer from that reading. If that is not possible, say so without any figure.`,
              unread_figure: `Not sent: nothing read in this conversation gives ${figures.unread(full).join(', ')}. Copy each amount digit by digit from the reading. A sum, a difference, a product, an average or a percentage is fine if it is exact and what it comes from is written in the same answer: the amounts and the number that multiplies or divides them, or the percentage. Otherwise answer without that amount, and do not mention this check.`,
            }[reason],
          );
        }
        return {
          text: {
            malformed_figure: t(
              'An amount in my answer came out badly written, so I left the answer out rather than give you a wrong figure. Should I look it up again in {name}?',
              { name },
            ),
            stale_figure: t(
              'That figure came from an earlier lookup in {name}, so it has to be looked up again. Should I do it now?',
              { name },
            ),
            unread_figure: t(
              'An amount in my answer does not appear in anything I read, so I left the answer out rather than give you a wrong figure. Should I look it up again in {name}?',
              { name },
            ),
          }[reason],
          blocked: true,
        };
      }
      const lost = due();
      if (!lost) return { text, presentation };
      told = true;
      return {
        text: full.includes(lost) ? text : [lost, text].filter(Boolean).join('\n\n'),
        presentation,
      };
    },
  };
}

function whole(text: string, presentation?: Presentation | null) {
  return [text, presentation ? presentationText(presentation) : ''].filter(Boolean).join('\n\n');
}
