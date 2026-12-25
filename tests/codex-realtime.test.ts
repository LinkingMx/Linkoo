import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, test } from 'node:test';
import { createCodexRealtimeVoice } from '../src/providers/codex/realtime.ts';
import type { RealtimeVoiceEvent } from '../src/ports/realtime-voice.ts';

type Message = { id?: number; method?: string; params?: any; result?: any; error?: any };
type Handler = (message: Message, server: FakeServer) => void;

class FakeServer extends EventEmitter {
  stdin = new PassThrough();
  stdout = new PassThrough();
  stderr = new PassThrough();
  received: Message[] = [];
  killed = false;
  spawnArgs: { command: string; args: string[]; options: any } | undefined;

  constructor(private handler: Handler) {
    super();
    let buffer = '';
    this.stdin.on('data', (chunk) => {
      buffer += chunk.toString();
      let index = buffer.indexOf('\n');
      while (index >= 0) {
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 1);
        const message = JSON.parse(line) as Message;
        this.received.push(message);
        if (message.method) this.handler(message, this);
        index = buffer.indexOf('\n');
      }
    });
  }

  send(message: Record<string, unknown>) {
    this.stdout.write(`${JSON.stringify(message)}\n`);
  }
  notify(method: string, params: unknown) {
    this.send({ method, params });
  }
  kill() {
    this.killed = true;
    this.exit(null);
    return true;
  }
  exit(code: number | null) {
    this.emit('exit', code, null);
  }
  methods() {
    return this.received.filter((m) => m.method).map((m) => m.method);
  }
  find(method: string) {
    return this.received.find((m) => m.method === method);
  }
}

const sdpAnswer = 'v=0 answer';

function standard(overrides: Record<string, (message: Message, server: FakeServer) => void> = {}) {
  return (message: Message, server: FakeServer) => {
    const override = overrides[message.method ?? ''];
    if (override) return override(message, server);
    const reply = (result: unknown) => server.send({ id: message.id, result });
    switch (message.method) {
      case 'initialize':
        return reply({ userAgent: 'codex' });
      case 'config/read':
        return reply({ config: { mcp_servers: { docs: { command: 'x' } } } });
      case 'account/read':
        return reply({
          account: { type: 'chatgpt', email: 'owner@example.test', planType: 'plus' },
          requiresOpenaiAuth: true,
        });
      case 'thread/start':
        return reply({ thread: { id: 'thread-1' } });
      case 'thread/realtime/start':
        reply({});
        return server.notify('thread/realtime/sdp', { threadId: 'thread-1', sdp: sdpAnswer });
      default:
        return reply({});
    }
  };
}

let root: string;
let servers: FakeServer[];

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'linkoo-codex-'));
  servers = [];
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function provider(
  handler: Handler,
  extra: Pick<Parameters<typeof createCodexRealtimeVoice>[0], 'sdpTimeoutMs' | 'log'> = {},
) {
  return createCodexRealtimeVoice({
    command: 'codex-test',
    codexHome: join(root, 'home'),
    workRoot: join(root, 'work'),
    env: { PATH: '/bin', OPENAI_API_KEY: 'secret' },
    spawn: ((command: string, args: string[], options: any) => {
      const server = new FakeServer(handler);
      server.spawnArgs = { command, args, options };
      servers.push(server);
      return server;
    }) as any,
    ...extra,
  });
}

function startOptions(overrides: Record<string, unknown> = {}) {
  const events: RealtimeVoiceEvent[] = [];
  return {
    events,
    options: {
      sdpOffer: 'v=0 offer',
      voice: 'tinta' as const,
      instructions: 'Be brief.',
      delegate: async () => 'listo',
      onEvent: (event: RealtimeVoiceEvent) => events.push(event),
      ...overrides,
    },
  };
}

test('spawns app-server with a scoped environment and completes the handshake', async () => {
  const codex = provider(standard());
  await codex.account();
  const [server] = servers;
  assert.equal(server.spawnArgs?.command, 'codex-test');
  assert.deepEqual(server.spawnArgs?.args, ['app-server', '--listen', 'stdio://']);
  assert.equal(server.spawnArgs?.options.cwd, join(root, 'work'));
  assert.equal(server.spawnArgs?.options.env.CODEX_HOME, join(root, 'home'));
  assert.equal(server.spawnArgs?.options.env.HOME, join(root, 'home'));
  assert.equal(server.spawnArgs?.options.env.PATH, '/bin');
  assert.equal(server.spawnArgs?.options.env.OPENAI_API_KEY, undefined);
  assert.deepEqual(server.find('initialize')?.params, {
    clientInfo: { name: 'linkoo', title: null, version: '1' },
    capabilities: { experimentalApi: true, requestAttestation: false },
  });
  assert.deepEqual(server.methods().slice(0, 2), ['initialize', 'initialized']);
  await codex.close();
});

test('maps the Codex account to the live voice account', async () => {
  const codex = provider(standard());
  assert.deepEqual(await codex.account(), {
    state: 'ready',
    email: 'owner@example.test',
    plan: 'plus',
  });
  await codex.close();

  const signedOut = provider(
    standard({ 'account/read': (m, s) => s.send({ id: m.id, result: { account: null } }) }),
  );
  assert.equal((await signedOut.account()).state, 'signed_out');
  await signedOut.close();

  const apiKey = provider(
    standard({
      'account/read': (m, s) => s.send({ id: m.id, result: { account: { type: 'apiKey' } } }),
    }),
  );
  const mapped = await apiKey.account();
  assert.equal(mapped.state, 'unavailable');
  assert.match(mapped.reason ?? '', /ChatGPT/);
  await apiKey.close();
});

test('device code sign-in reports the code until Codex completes it', async () => {
  const codex = provider(
    standard({
      'account/login/start': (m, s) =>
        s.send({
          id: m.id,
          result: {
            loginId: 'login-1',
            verificationUrl: 'https://auth.example.test/d',
            userCode: 'ABCD-1234',
          },
        }),
    }),
  );
  const started = await codex.signIn();
  assert.deepEqual(started, {
    state: 'signing_in',
    verificationUrl: 'https://auth.example.test/d',
    userCode: 'ABCD-1234',
  });
  assert.equal((await codex.account()).state, 'signing_in');
  assert.deepEqual(servers[0].find('account/login/start')?.params, { type: 'chatgptDeviceCode' });
  servers[0].notify('account/login/completed', { loginId: 'login-1', success: true, error: null });
  servers[0].notify('account/updated', {});
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal((await codex.account()).state, 'ready');
  await codex.close();
});

test('cancel sign-in and sign-out reach Codex', async () => {
  const codex = provider(
    standard({
      'account/login/start': (m, s) =>
        s.send({
          id: m.id,
          result: { loginId: 'login-9', verificationUrl: 'https://x.test', userCode: 'Z' },
        }),
    }),
  );
  await codex.signIn();
  await codex.cancelSignIn();
  assert.deepEqual(servers[0].find('account/login/cancel')?.params, { loginId: 'login-9' });
  await codex.signOut();
  assert.ok(servers[0].find('account/logout'));
  await codex.close();
});

test('start opens a locked-down thread and returns the SDP answer', async () => {
  const codex = provider(standard());
  const { options } = startOptions();
  const session = await codex.start(options);
  assert.equal(session.id, 'thread-1');
  assert.equal(session.sdpAnswer, sdpAnswer);
  const thread = servers[0].find('thread/start')?.params;
  assert.equal(thread.ephemeral, true);
  assert.equal(thread.persistSession, false);
  assert.equal(thread.sandbox, 'read-only');
  assert.equal(thread.approvalPolicy, 'never');
  assert.equal(thread.baseInstructions, 'Be brief.');
  assert.equal(thread.config.features.shell_tool, false);
  assert.deepEqual(thread.config.features.code_mode, {
    enabled: false,
    direct_only_tool_namespaces: ['linkoo'],
  });
  assert.deepEqual(thread.config.mcp_servers, { docs: { enabled: false } });
  assert.equal(thread.dynamicTools[0].tools[0].name, 'ask_agent');
  assert.ok(thread.cwd.startsWith(join(root, 'work')));
  const realtime = servers[0].find('thread/realtime/start')?.params;
  assert.deepEqual(realtime.transport, { type: 'webrtc', sdp: 'v=0 offer' });
  assert.equal(realtime.version, 'v3');
  assert.equal(realtime.voice, 'tinta');
  assert.deepEqual(realtime.initialItems, [{ role: 'developer', text: 'Be brief.' }]);
  await session.stop();
  await codex.close();
});

test('start rejects when no SDP answer arrives in time', async () => {
  const codex = provider(
    standard({ 'thread/realtime/start': (m, s) => s.send({ id: m.id, result: {} }) }),
    { sdpTimeoutMs: 30 },
  );
  await assert.rejects(codex.start(startOptions().options), /did not answer the WebRTC offer/);
  assert.ok(servers[0].find('thread/realtime/stop'));
  assert.deepEqual(await readdir(join(root, 'work')), []);
  await codex.close();
});

test('start surfaces a realtime error that arrives before the SDP', async () => {
  const codex = provider(
    standard({
      'thread/realtime/start': (m, s) => {
        s.send({ id: m.id, result: {} });
        s.notify('thread/realtime/error', {
          threadId: 'thread-1',
          message: 'unexpected status 404 Not Found: realtime websocket handshake failed',
        });
      },
    }),
  );
  await assert.rejects(codex.start(startOptions().options), /404 Not Found/);
  await codex.close();
});

test('start refuses an oversized offer without contacting Codex', async () => {
  const codex = provider(standard());
  await assert.rejects(
    codex.start(startOptions({ sdpOffer: 'a'.repeat(64 * 1024 + 1) }).options),
    /64 KB/,
  );
  assert.equal(servers.length, 0);
});

test('delegation sends the verbatim handoff words and replies with the answer', async () => {
  const codex = provider(standard());
  const seen: { callId: string; request: string; signal: AbortSignal }[] = [];
  const { options, events } = startOptions({
    delegate: async (delegation: any) => {
      seen.push(delegation);
      return 'Son las tres.';
    },
  });
  const session = await codex.start(options);
  const server = servers[0];
  server.notify('thread/realtime/itemAdded', {
    threadId: 'thread-1',
    item: { type: 'handoff_request', input_transcript: 'qué hora es' },
  });
  server.send({
    id: 77,
    method: 'item/tool/call',
    params: {
      threadId: 'thread-1',
      turnId: 't',
      callId: 'call-1',
      namespace: 'linkoo',
      tool: 'ask_agent',
      arguments: { request: 'paraphrase' },
    },
  });
  await waitFor(() => server.received.some((m) => m.id === 77));
  assert.equal(seen[0].request, 'qué hora es');
  assert.equal(seen[0].callId, 'call-1');
  assert.deepEqual(server.received.find((m) => m.id === 77)?.result, {
    contentItems: [{ type: 'inputText', text: 'Son las tres.' }],
    success: true,
  });
  server.notify('thread/realtime/transcript/done', {
    threadId: 'thread-1',
    role: 'user',
    text: 'hola',
  });
  await waitFor(() => events.length > 0);
  assert.deepEqual(events[0], { type: 'transcript', role: 'user', text: 'hola', final: true });
  await session.stop();
  assert.equal(seen[0].signal.aborted, true);
  await codex.close();
});

test('delegation without a handoff uses the tool argument and reports failures', async () => {
  const codex = provider(standard());
  const requests: string[] = [];
  const { options } = startOptions({
    delegate: async ({ request }: any) => {
      requests.push(request);
      throw new Error('agent down');
    },
  });
  await codex.start(options);
  const server = servers[0];
  server.send({
    id: 5,
    method: 'item/tool/call',
    params: {
      threadId: 'thread-1',
      callId: 'c',
      namespace: 'linkoo',
      tool: 'ask_agent',
      arguments: { request: 'abre el correo' },
    },
  });
  await waitFor(() => server.received.some((m) => m.id === 5));
  assert.deepEqual(requests, ['abre el correo']);
  assert.deepEqual(server.received.find((m) => m.id === 5)?.result, {
    contentItems: [{ type: 'inputText', text: 'No pude completar eso.' }],
    success: false,
  });
  await codex.close();
});

test('a handoff is delegated once and never repeats on a later tool call', async () => {
  const failures: unknown[] = [];
  const codex = provider(standard(), {
    log: (event, detail) => {
      if (event === 'delegate_failed') failures.push(detail?.reason);
    },
  });
  const requests: string[] = [];
  const { options } = startOptions({
    delegate: async ({ request }: any) => {
      requests.push(request);
      return 'listo';
    },
  });
  await codex.start(options);
  const server = servers[0];
  const handoff = (text: string) =>
    server.notify('thread/realtime/itemAdded', {
      threadId: 'thread-1',
      item: { type: 'handoff_request', input_transcript: text },
    });
  let id = 100;
  const ask = async (request?: string) => {
    const call = (id += 1);
    server.send({
      id: call,
      method: 'item/tool/call',
      params: {
        threadId: 'thread-1',
        callId: `call-${call}`,
        namespace: 'linkoo',
        tool: 'ask_agent',
        arguments: request === undefined ? {} : { request },
      },
    });
    await waitFor(() => server.received.some((m) => m.id === call));
    return server.received.find((m) => m.id === call)?.result.success;
  };
  handoff('qué hora es');
  assert.equal(await ask('paraphrase'), true);
  assert.equal(await ask('abre el correo'), true);
  assert.equal(await ask(), false);
  assert.equal(await ask('  '), false);
  handoff('petición sin usar');
  handoff('');
  assert.equal(await ask('lee mi agenda'), true);
  handoff('  ');
  assert.equal(await ask(), false);
  handoff('qué hora es');
  assert.equal(await ask(), true);
  assert.deepEqual(requests, ['qué hora es', 'abre el correo', 'lee mi agenda', 'qué hora es']);
  assert.deepEqual(failures, Array(3).fill('The request was empty.'));
  await codex.close();
});

test('unknown tools and server requests get method-not-found', async () => {
  const codex = provider(standard());
  await codex.start(startOptions().options);
  const server = servers[0];
  server.send({
    id: 9001,
    method: 'item/tool/call',
    params: {
      threadId: 'thread-1',
      callId: 'c',
      namespace: 'other',
      tool: 'ask_agent',
      arguments: {},
    },
  });
  server.send({ id: 9002, method: 'item/commandExecution/requestApproval', params: {} });
  await waitFor(() => server.received.some((m) => m.id === 9002));
  await waitFor(() => server.received.some((m) => m.id === 9001));
  assert.equal(server.received.find((m) => m.id === 9001)?.error.code, -32601);
  assert.equal(server.received.find((m) => m.id === 9002)?.error.code, -32601);
  await codex.close();
});

test('speak appends speech and stop is idempotent', async () => {
  const codex = provider(standard());
  const session = await codex.start(startOptions().options);
  await session.speak('Hola mundo');
  assert.deepEqual(servers[0].find('thread/realtime/appendSpeech')?.params, {
    threadId: 'thread-1',
    text: 'Hola mundo',
  });
  await session.stop();
  await session.stop();
  assert.equal(servers[0].methods().filter((m) => m === 'thread/realtime/stop').length, 1);
  await assert.rejects(session.speak('otra vez'), /ended/);
  await codex.close();
});

test('a closed notification ends the session and reports it', async () => {
  const codex = provider(standard());
  const { options, events } = startOptions();
  await codex.start(options);
  servers[0].notify('thread/realtime/closed', { threadId: 'thread-1', reason: 'hangup' });
  await waitFor(() => events.length > 0);
  assert.deepEqual(events[0], { type: 'closed', reason: 'hangup' });
  await codex.close();
});

test('process exit rejects pending requests and the next call restarts it', async () => {
  let reads = 0;
  const codex = provider(
    standard({
      'account/read': (m, s) => {
        if (reads++ === 0) setImmediate(() => s.exit(1));
        else s.send({ id: m.id, result: { account: null } });
      },
    }),
  );
  const first = await codex.account();
  assert.equal(first.state, 'unavailable');
  assert.match(first.reason ?? '', /exited \(1\)/);
  assert.equal((await codex.account()).state, 'signed_out');
  assert.equal(servers.length, 2);
  await codex.close();
});

test('a live call is closed when the process dies', async () => {
  const codex = provider(standard());
  const { options, events } = startOptions();
  await codex.start(options);
  servers[0].exit(137);
  await waitFor(() => events.length > 0);
  assert.equal(events[0].type, 'closed');
  await codex.account();
  assert.equal(servers.length, 2);
  await codex.close();
});

async function waitFor(check: () => boolean) {
  for (let i = 0; i < 200; i += 1) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.fail('Timed out waiting for condition.');
}
