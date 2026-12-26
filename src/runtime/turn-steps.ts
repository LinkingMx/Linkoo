import type { AgentEvent } from '../ports/agent.ts';

/** One step of a turn. Steps can overlap: a tool may start while the model is still writing. */
export interface TurnStep {
  step: 'prepare' | 'model' | 'tool' | 'reply';
  /** A model or tool identifier, never what was asked or answered. */
  name?: string;
  /** Milliseconds since the turn started. */
  at: number;
  ms: number;
  /** For a model step, how long it took to start answering. */
  firstMs?: number;
  inputTokens?: number;
  outputTokens?: number;
  status?: string;
  /** The model is correcting an answer that failed a check. */
  correction?: true;
  /** The step belongs to a subagent. */
  child?: true;
  /** The call was made by code the model wrote, so its time is also in the step of that code. */
  nested?: true;
}

export interface TurnSteps {
  status: 'succeeded' | 'waiting' | 'failed' | 'cancelled';
  ms: number;
  corrections: number;
  steps: TurnStep[];
  /** Steps past the limit of the list. */
  omitted?: number;
}

const maxSteps = 200;
const identifier = (value: string) => value.replace(/[^\w.:/-]/g, '_').slice(0, 80);

/** A call to a connected app says which of its tools it asked for, when that is a plain tool name. */
export function toolStepName(name: string, params: unknown) {
  if (name !== 'apps') return name;
  const { action, args } = (params ?? {}) as { action?: unknown; args?: { tool?: unknown } };
  const called = action === 'CONNECTED_MCP_CALL' ? args?.tool : action;
  return typeof called === 'string' && /^\w{1,64}$/.test(called) ? `apps/${called}` : name;
}

/** Times the steps of one turn. It keeps names, durations and results, never text, inputs or outputs. */
export function turnSteps(now: () => number = () => performance.now()) {
  const started = now();
  const steps: TurnStep[] = [];
  let omitted = 0;
  let corrections = 0;
  let correcting = false;
  const add = (from: number, step: Omit<TurnStep, 'at' | 'ms'>) => {
    if (steps.length >= maxSteps) {
      omitted++;
      return;
    }
    steps.push({ ...step, at: Math.round(from - started), ms: Math.round(now() - from) });
  };
  /** Follows the model requests of one session, the main one or a subagent's. */
  const model = (child = false) => {
    let from: number | undefined;
    let first: number | undefined;
    let usage: Pick<TurnStep, 'name' | 'inputTokens' | 'outputTokens'> = {};
    const begin = () => {
      from = now();
      first = undefined;
      usage = {};
    };
    const end = (status?: string) => {
      if (from === undefined) return;
      add(from, {
        step: 'model',
        ...usage,
        ...(first === undefined ? {} : { firstMs: Math.round(first - from) }),
        ...(status ? { status } : {}),
        ...(correcting && !child ? { correction: true as const } : {}),
        ...(child ? { child: true as const } : {}),
      });
      from = undefined;
    };
    return {
      event: (event: AgentEvent) => {
        if (event.type === 'turn_start') begin();
        if (event.type === 'message_start' && from !== undefined) first ??= now();
        if (event.type === 'model_usage')
          usage = {
            name: identifier(`${event.provider}/${event.model}`),
            inputTokens: event.inputTokens + event.cacheReadTokens + event.cacheWriteTokens,
            outputTokens: event.outputTokens,
          };
        // A message in several parts ends each part without a status; only the last one has it.
        if (event.type === 'message_end' && event.status) end(event.status);
      },
      /** Closes a request that was cut before it answered. */
      cut: () => end('cancelled'),
    };
  };
  return {
    model,
    prepared: () => add(started, { step: 'prepare' }),
    tool: (
      name: string,
      ms: number,
      status: string,
      origin: Pick<TurnStep, 'child' | 'nested'> = {},
    ) => add(now() - ms, { step: 'tool', name: identifier(name), status, ...origin }),
    /** Runs a delivery, with the checks of the answer, and names the check that sent it back. */
    reply: async <T>(deliver: () => Promise<T>, reason: (error: unknown) => string) => {
      const from = now();
      try {
        const result = await deliver();
        add(from, { step: 'reply', status: 'succeeded' });
        return result;
      } catch (error) {
        add(from, { step: 'reply', status: identifier(reason(error)) });
        throw error;
      }
    },
    correcting: (active: boolean) => {
      if (active) corrections++;
      correcting = active;
    },
    finish: (status: TurnSteps['status']): TurnSteps => ({
      status,
      ms: Math.round(now() - started),
      corrections,
      steps,
      ...(omitted ? { omitted } : {}),
    }),
  };
}
