import type { Pool } from 'pg';
import { events, type ServerEvent } from './events.ts';

export interface TurnSnapshot {
  status: string;
  waitingReason: string | null;
  error: string | null;
  approval?: { title: string | null };
  source?: string;
  channel?: string;
  proactive?: boolean;
  parentTurnId?: string | null;
  tasks?: Array<{ id: string; status: string }>;
  messages: Array<{ id: string; text: string; choices: string[] }>;
}

export type TurnOutcome =
  | { kind: 'final'; text: string; spoken: boolean }
  | { kind: 'approval'; title: string }
  | { kind: 'question'; text: string; choices: string[] }
  | { kind: 'failed'; reason: string }
  | { kind: 'absorbed' }
  | { kind: 'stopped' };

export interface AwaitTurnOptions {
  signal: AbortSignal;
  onProgress?(text: string): void;
}

export type AwaitTurn = (
  ownerId: string,
  turnId: string,
  options: AwaitTurnOptions,
) => Promise<TurnOutcome>;

export type ReadTurn = (turnId: string) => Promise<TurnSnapshot | undefined>;

export function readTurnFromDatabase(pool: Pool, ownerId: string): ReadTurn {
  return async (turnId) => {
    const turn = (
      await pool.query<{
        status: string;
        waiting_reason: string | null;
        error: string | null;
        source: string;
        channel: string;
        proactive: boolean;
        parent_turn_id: string | null;
      }>(
        'SELECT status,waiting_reason,error,source,channel,proactive,parent_turn_id FROM turns WHERE id=$1 AND owner_id=$2',
        [turnId, ownerId],
      )
    ).rows[0];
    if (!turn) return undefined;
    const approval = (
      await pool.query<{ title: string | null }>(
        "SELECT title FROM approvals WHERE owner_id=$1 AND status='pending' AND (turn_id=$2 OR execution_turn_id=$2) ORDER BY created_at DESC LIMIT 1",
        [ownerId, turnId],
      )
    ).rows[0];
    const messages = (
      await pool.query<{ id: string; text: string; answer_choices: unknown }>(
        "SELECT id,text,answer_choices FROM messages WHERE owner_id=$1 AND turn_id=$2 AND role='assistant' AND hidden_at IS NULL AND text<>'' ORDER BY created_at,id",
        [ownerId, turnId],
      )
    ).rows;
    const tasks = (
      await pool.query<{ id: string; status: string }>(
        "SELECT id,status FROM turns WHERE owner_id=$1 AND parent_turn_id=$2 AND source='task' ORDER BY created_at",
        [ownerId, turnId],
      )
    ).rows;
    return {
      status: turn.status,
      source: turn.source,
      channel: turn.channel,
      proactive: turn.proactive,
      parentTurnId: turn.parent_turn_id,
      tasks,
      waitingReason: turn.waiting_reason,
      error: turn.error,
      ...(approval ? { approval: { title: approval.title } } : {}),
      messages: messages.map((message) => ({
        id: message.id,
        text: message.text,
        choices: choiceLabels(message.answer_choices),
      })),
    };
  };
}

function choiceLabels(value: unknown) {
  const options = (value as { options?: unknown } | null)?.options;
  if (!Array.isArray(options)) return [];
  return options
    .map((option) => (option as { label?: unknown } | null)?.label)
    .filter((label): label is string => typeof label === 'string' && label.trim() !== '');
}

export function createTurnAwaiter(read: ReadTurn, pollMs = 1000, settleHoldMs = 2500): AwaitTurn {
  return async (ownerId, turnId, { signal, onProgress }) => {
    let wake = () => {};
    const listener = (event: ServerEvent) => {
      if (event.type === 'turnSettled' && event.ownerId === ownerId && event.turnId === turnId)
        wake();
    };
    events.on('event', listener);
    const spoken = new Set<string>();
    const firstSeen = new Map<string, number>();
    try {
      for (;;) {
        if (signal.aborted) return { kind: 'stopped' };
        const turn = await read(turnId);
        if (!turn) return { kind: 'failed', reason: 'The request is no longer available.' };
        const last = turn.messages.at(-1);
        if (turn.approval || (turn.status === 'waiting' && turn.waitingReason === 'approval'))
          return { kind: 'approval', title: turn.approval?.title ?? '' };
        if (turn.status === 'failed')
          return { kind: 'failed', reason: turn.error ?? 'The request failed.' };
        if (turn.status === 'cancelled') return { kind: 'stopped' };
        if (turn.status === 'waiting')
          return last
            ? { kind: 'question', text: last.text, choices: last.choices }
            : { kind: 'failed', reason: 'The request is waiting for input.' };
        if (turn.status === 'succeeded')
          return last
            ? { kind: 'final', text: last.text, spoken: spoken.has(last.id) }
            : { kind: 'absorbed' };
        for (const message of turn.messages) {
          const since = firstSeen.get(message.id) ?? Date.now();
          firstSeen.set(message.id, since);
          if (spoken.has(message.id)) continue;
          if (message.id === last?.id && Date.now() - since < settleHoldMs) continue;
          spoken.add(message.id);
          onProgress?.(message.text);
        }
        await new Promise<void>((resolve) => {
          const done = () => {
            clearTimeout(timer);
            signal.removeEventListener('abort', done);
            wake = () => {};
            resolve();
          };
          const timer = setTimeout(done, pollMs);
          wake = done;
          signal.addEventListener('abort', done, { once: true });
        });
      }
    } finally {
      events.off('event', listener);
    }
  };
}
