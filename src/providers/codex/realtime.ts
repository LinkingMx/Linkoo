import { spawn as nodeSpawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import {
  RealtimeVoiceError,
  type RealtimeVoiceEvent,
  type RealtimeVoiceProvider,
  type RealtimeVoiceSession,
  type RealtimeVoiceStartOptions,
} from '../../ports/realtime-voice.ts';
import type { VoiceLiveAccount } from '../../shared/voice-live.ts';
import { createAppServer, RpcError } from './app-server.ts';

const maxSdpBytes = 64 * 1024;
const sdpTimeoutMs = 20_000;
const delegationFailure = 'No pude completar eso.';
const methodNotFound = -32601;

const disabledFeatures = [
  'shell_tool',
  'unified_exec',
  'apply_patch_freeform',
  'apps',
  'plugins',
  'hooks',
  'codex_hooks',
  'multi_agent',
  'js_repl',
  'browser_use',
  'computer_use',
  'image_generation',
  'memories',
  'memory_tool',
  'view_image',
  'code_mode_host',
  'in_app_browser',
  'in_app_local_automation',
  'remote_plugin',
  'collab',
  'multi_agent_v2',
  'goals',
  'tool_search',
  'tool_suggest',
  'search_tool',
  'sleep_tool',
  'web_search',
  'standalone_web_search',
];

const dynamicTools = [
  {
    type: 'namespace',
    name: 'linkoo',
    description: 'Linkoo, the assistant that does the real work.',
    tools: [
      {
        type: 'function',
        name: 'ask_agent',
        description: 'Send the user request, verbatim, to Linkoo and get the answer to read aloud.',
        inputSchema: {
          type: 'object',
          properties: { request: { type: 'string' } },
          required: ['request'],
          additionalProperties: false,
        },
      },
    ],
  },
];

interface Live {
  threadId: string;
  directory: string;
  options: RealtimeVoiceStartOptions;
  abort: AbortController;
  handoff?: string;
  answered: boolean;
  stopped: boolean;
  sdp: { promise: Promise<string>; resolve(value: string): void; reject(error: Error): void };
  timer?: NodeJS.Timeout;
}

function deferred() {
  let resolve!: (value: string) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<string>((a, b) => {
    resolve = a;
    reject = b;
  });
  promise.catch(() => {});
  return { promise, resolve, reject };
}

function reasonOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function threadConfig(mcpServers: string[]) {
  return {
    web_search: 'disabled',
    agents: { enabled: false },
    features: {
      ...Object.fromEntries(disabledFeatures.map((name) => [name, false])),
      code_mode: { enabled: false, direct_only_tool_namespaces: ['linkoo'] },
    },
    ...(mcpServers.length
      ? {
          mcp_servers: Object.fromEntries(mcpServers.map((name) => [name, { enabled: false }])),
        }
      : {}),
  };
}

export function createCodexRealtimeVoice(options: {
  command?: string;
  codexHome: string;
  workRoot: string;
  env?: Record<string, string | undefined>;
  spawn?: typeof nodeSpawn;
  log?: (event: string, detail?: Record<string, unknown>) => void;
  sdpTimeoutMs?: number;
}): RealtimeVoiceProvider {
  const log = options.log ?? (() => {});
  const sessions = new Map<string, Live>();
  let login: { loginId: string; verificationUrl: string; userCode: string } | undefined;
  let loginError: string | undefined;
  let mcpServers: Promise<string[]> | undefined;

  function emit(live: Live, event: RealtimeVoiceEvent) {
    try {
      live.options.onEvent(event);
    } catch (error) {
      log('listener_failed', { threadId: live.threadId, reason: reasonOf(error) });
    }
  }

  async function finish(live: Live, notify: boolean) {
    if (live.stopped) return;
    live.stopped = true;
    clearTimeout(live.timer);
    live.abort.abort();
    live.sdp.reject(new RealtimeVoiceError('Live voice call ended before it connected.'));
    sessions.delete(live.threadId);
    if (notify && server.running()) {
      try {
        await server.request('thread/realtime/stop', { threadId: live.threadId });
      } catch (error) {
        log('stop_failed', { threadId: live.threadId, reason: reasonOf(error) });
      }
    }
    await rm(live.directory, { recursive: true, force: true }).catch(() => {});
  }

  async function delegate(params: any) {
    const live = typeof params?.threadId === 'string' ? sessions.get(params.threadId) : undefined;
    if (!live || params.namespace !== 'linkoo' || params.tool !== 'ask_agent') {
      throw new RpcError(
        `Unsupported tool ${String(params?.namespace)}.${String(params?.tool)}.`,
        methodNotFound,
      );
    }
    const asked = typeof params.arguments?.request === 'string' ? params.arguments.request : '';
    const request = live.handoff?.trim() || asked.trim();
    live.handoff = undefined;
    const callId = String(params.callId ?? '');
    log('delegate', { threadId: live.threadId });
    try {
      if (!request) throw new Error('The request was empty.');
      const text = await live.options.delegate({ callId, request, signal: live.abort.signal });
      return { contentItems: [{ type: 'inputText', text }], success: true };
    } catch (error) {
      log('delegate_failed', { threadId: live.threadId, reason: reasonOf(error) });
      return { contentItems: [{ type: 'inputText', text: delegationFailure }], success: false };
    }
  }

  function notification(method: string, params: any) {
    if (method === 'account/login/completed') {
      if (login && (!params?.loginId || params.loginId === login.loginId)) {
        login = undefined;
        loginError =
          params?.success === false ? String(params.error ?? 'Sign-in failed.') : undefined;
      }
      return;
    }
    if (method === 'account/updated') {
      login = undefined;
      return;
    }
    const live = typeof params?.threadId === 'string' ? sessions.get(params.threadId) : undefined;
    if (!live) return;
    switch (method) {
      case 'thread/realtime/sdp':
        if (typeof params.sdp === 'string') {
          clearTimeout(live.timer);
          live.answered = true;
          live.sdp.resolve(params.sdp);
        }
        break;
      case 'thread/realtime/transcript/delta':
        emit(live, {
          type: 'transcript',
          role: params.role === 'user' ? 'user' : 'assistant',
          text: String(params.delta ?? ''),
          final: false,
        });
        break;
      case 'thread/realtime/transcript/done':
        emit(live, {
          type: 'transcript',
          role: params.role === 'user' ? 'user' : 'assistant',
          text: String(params.text ?? ''),
          final: true,
        });
        break;
      case 'thread/realtime/itemAdded':
        if (
          params.item?.type === 'handoff_request' &&
          typeof params.item.input_transcript === 'string'
        ) {
          live.handoff = params.item.input_transcript;
        }
        break;
      case 'thread/realtime/error': {
        const message = String(params.message ?? 'Codex realtime reported an error.');
        log('realtime_error', { threadId: live.threadId, reason: message });
        live.sdp.reject(new RealtimeVoiceError(message));
        if (live.answered) emit(live, { type: 'error', message });
        break;
      }
      case 'thread/realtime/closed': {
        const reason = String(params.reason ?? 'closed');
        live.sdp.reject(new RealtimeVoiceError(`Codex realtime closed: ${reason}`));
        if (live.answered) emit(live, { type: 'closed', reason });
        void finish(live, false);
        break;
      }
    }
  }

  const server = createAppServer({
    command: options.command ?? 'codex',
    codexHome: options.codexHome,
    workRoot: options.workRoot,
    env: options.env ?? process.env,
    spawn: options.spawn ?? nodeSpawn,
    log,
    onNotification: notification,
    onRequest: async (method, params) => {
      if (method === 'item/tool/call') return delegate(params);
      throw new RpcError(`Unsupported request ${method}.`, methodNotFound);
    },
    onExit(reason) {
      mcpServers = undefined;
      login = undefined;
      for (const live of [...sessions.values()]) {
        emit(live, { type: 'closed', reason });
        void finish(live, false);
      }
    },
  });

  function disabledMcpServers() {
    mcpServers ??= server
      .request('config/read', { includeLayers: false })
      .then((result) => Object.keys(result?.config?.mcp_servers ?? {}))
      .catch((error) => {
        mcpServers = undefined;
        log('config_read_failed', { reason: reasonOf(error) });
        return [];
      });
    return mcpServers;
  }

  function signingIn(): VoiceLiveAccount {
    return {
      state: 'signing_in',
      verificationUrl: login?.verificationUrl,
      userCode: login?.userCode,
    };
  }

  async function account(signal?: AbortSignal): Promise<VoiceLiveAccount> {
    if (login) return signingIn();
    try {
      const result = await server.request('account/read', {}, signal);
      const current = result?.account;
      if (current?.type === 'chatgpt') {
        return { state: 'ready', email: current.email, plan: current.planType };
      }
      if (current?.type === 'apiKey') {
        return {
          state: 'unavailable',
          reason: 'Live voice needs a ChatGPT login; an API key is not enough.',
        };
      }
      return { state: 'signed_out', ...(loginError ? { reason: loginError } : {}) };
    } catch (error) {
      if (signal?.aborted) throw error;
      return { state: 'unavailable', reason: reasonOf(error) };
    }
  }

  async function start(startOptions: RealtimeVoiceStartOptions): Promise<RealtimeVoiceSession> {
    if (Buffer.byteLength(startOptions.sdpOffer) > maxSdpBytes) {
      throw new RealtimeVoiceError('The WebRTC offer is larger than 64 KB.', 400);
    }
    const disabled = await disabledMcpServers();
    const directory = await mkdtemp(join(options.workRoot, 'call-'));
    let live: Live | undefined;
    try {
      const started = await server.request(
        'thread/start',
        {
          cwd: directory,
          ephemeral: true,
          persistSession: false,
          sandbox: 'read-only',
          approvalPolicy: 'never',
          baseInstructions: startOptions.instructions,
          config: threadConfig(disabled),
          dynamicTools,
        },
        startOptions.signal,
      );
      const threadId = started?.thread?.id;
      if (typeof threadId !== 'string' || !threadId) {
        throw new RealtimeVoiceError('Codex thread/start did not return a thread id.');
      }
      const current: Live = {
        threadId,
        directory,
        options: startOptions,
        abort: new AbortController(),
        answered: false,
        stopped: false,
        sdp: deferred(),
      };
      live = current;
      sessions.set(threadId, current);
      const limit = options.sdpTimeoutMs ?? sdpTimeoutMs;
      current.timer = setTimeout(() => {
        current.sdp.reject(
          new RealtimeVoiceError(
            `Codex realtime did not answer the WebRTC offer within ${Math.round(limit / 1000)} seconds.`,
            504,
          ),
        );
      }, limit);
      startOptions.signal?.addEventListener(
        'abort',
        () => current.sdp.reject(new RealtimeVoiceError('Live voice start was cancelled.', 499)),
        { once: true },
      );
      await server.request(
        'thread/realtime/start',
        {
          threadId,
          outputModality: 'audio',
          transport: { type: 'webrtc', sdp: startOptions.sdpOffer },
          version: 'v3',
          includeStartupContext: false,
          delegationAckFiller: false,
          initialItems: [{ role: 'developer', text: startOptions.instructions }],
          voice: startOptions.voice,
        },
        startOptions.signal,
      );
      const sdpAnswer = await current.sdp.promise;
      log('started', { threadId });
      return {
        id: threadId,
        sdpAnswer,
        async speak(text) {
          if (current.stopped) throw new RealtimeVoiceError('The live voice call has ended.', 409);
          await server.request('thread/realtime/appendSpeech', { threadId, text });
        },
        stop: () => finish(current, true),
      };
    } catch (error) {
      if (live) await finish(live, true);
      else await rm(directory, { recursive: true, force: true }).catch(() => {});
      throw error;
    }
  }

  return {
    id: 'codex',
    available: () => server.available(),
    account,
    async signIn(signal) {
      if (login) return signingIn();
      loginError = undefined;
      const result = await server.request(
        'account/login/start',
        { type: 'chatgptDeviceCode' },
        signal,
      );
      if (
        typeof result?.loginId !== 'string' ||
        typeof result.verificationUrl !== 'string' ||
        typeof result.userCode !== 'string'
      ) {
        throw new RealtimeVoiceError('Codex did not return a device code.');
      }
      login = {
        loginId: result.loginId,
        verificationUrl: result.verificationUrl,
        userCode: result.userCode,
      };
      return signingIn();
    },
    async cancelSignIn() {
      const current = login;
      login = undefined;
      if (current) await server.request('account/login/cancel', { loginId: current.loginId });
    },
    async signOut() {
      login = undefined;
      await server.request('account/logout', {});
    },
    start,
    async close() {
      await Promise.all([...sessions.values()].map((live) => finish(live, true)));
      server.close();
    },
  };
}
