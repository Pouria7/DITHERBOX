import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import {
  createDitherboxMcpServer,
  DEFAULT_STUDIO_URL,
  fillGradientPatchSchema,
  fillGradientSchema,
  fillTypeSchema,
  getEffectsCatalog,
  getGeneratorsCatalog,
  getPalettesCatalog,
  resolveStudioUrl,
  StudioWsBridge,
  type McpServerMessage,
} from '../index';

interface TestClient {
  clientId: string;
  ws: WebSocket;
  messages: McpServerMessage[];
  waitFor: (
    predicate: (msg: McpServerMessage) => boolean,
    fromIndex?: number,
    timeoutMs?: number
  ) => Promise<McpServerMessage>;
  sendJson: (payload: Record<string, unknown>) => void;
  close: () => Promise<void>;
}

async function connectTestClient(
  port: number,
  clientId: string,
  rpcHandler?: (method: string, params: Record<string, unknown>) => unknown
): Promise<TestClient> {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  const messages: McpServerMessage[] = [];
  const waiters: Array<{
    predicate: (msg: McpServerMessage) => boolean;
    resolve: (msg: McpServerMessage) => void;
  }> = [];

  ws.on('message', (raw) => {
    const msg = JSON.parse(raw.toString('utf8')) as McpServerMessage;
    messages.push(msg);

    for (let i = waiters.length - 1; i >= 0; i--) {
      const w = waiters[i]!;
      if (w.predicate(msg)) {
        waiters.splice(i, 1);
        w.resolve(msg);
      }
    }

    if (msg.type === 'rpc' && rpcHandler) {
      Promise.resolve(rpcHandler(msg.method, msg.params ?? {}))
        .then((result) => {
          ws.send(JSON.stringify({ type: 'rpc_result', id: msg.id, ok: true, result }));
        })
        .catch((err) => {
          ws.send(
            JSON.stringify({
              type: 'rpc_result',
              id: msg.id,
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            })
          );
        });
    }
  });

  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });

  ws.send(JSON.stringify({ type: 'hello', clientId, projectName: 'Test Poster' }));

  return {
    clientId,
    ws,
    messages,
    waitFor(predicate, fromIndex = 0, timeoutMs = 2000) {
      const existing = messages.slice(fromIndex).find(predicate);
      if (existing) return Promise.resolve(existing);
      return new Promise<McpServerMessage>((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error(`Timed out waiting for WS message on ${clientId}`));
        }, timeoutMs);
        waiters.push({
          predicate,
          resolve: (m) => {
            clearTimeout(timer);
            resolve(m);
          },
        });
      });
    },
    sendJson(payload) {
      ws.send(JSON.stringify(payload));
    },
    async close() {
      if (ws.readyState === WebSocket.CLOSED) return;
      await new Promise<void>((resolve) => {
        ws.once('close', () => resolve());
        ws.close();
      });
    },
  };
}

describe('StudioWsBridge & ditherbox-mcp', () => {
  const bridges: StudioWsBridge[] = [];
  const clients: TestClient[] = [];

  afterEach(async () => {
    await Promise.all(clients.splice(0).map((c) => c.close()));
    await Promise.all(bridges.splice(0).map((b) => b.close()));
  });

  it('enforces single active tab and demotes extra tabs to standby', async () => {
    const bridge = new StudioWsBridge({ port: 0 });
    bridges.push(bridge);
    const port = await bridge.start();

    const tab1 = await connectTestClient(port, 'tab-1');
    const tab2 = await connectTestClient(port, 'tab-2');
    clients.push(tab1, tab2);

    const role1 = await tab1.waitFor((m) => m.type === 'role' && m.totalTabs === 2);
    const role2 = await tab2.waitFor((m) => m.type === 'role' && m.totalTabs === 2);

    expect(role1).toMatchObject({ type: 'role', active: true, clientId: 'tab-1', totalTabs: 2 });
    expect(role2).toMatchObject({ type: 'role', active: false, clientId: 'tab-2', totalTabs: 2 });
    expect(bridge.getActiveClientId()).toBe('tab-1');
  });

  it('promotes standby tab on active disconnect and supports claim_active', async () => {
    const bridge = new StudioWsBridge({ port: 0 });
    bridges.push(bridge);
    const port = await bridge.start();

    const tab1 = await connectTestClient(port, 'tab-1');
    const tab2 = await connectTestClient(port, 'tab-2');
    clients.push(tab1, tab2);

    await tab2.waitFor((m) => m.type === 'role' && m.totalTabs === 2);

    // Explicit claim by tab-2
    tab2.sendJson({ type: 'claim_active', clientId: 'tab-2' });
    await tab2.waitFor((m) => m.type === 'role' && m.active === true);
    await tab1.waitFor((m) => m.type === 'role' && m.active === false && m.activeClientId === 'tab-2');
    expect(bridge.getActiveClientId()).toBe('tab-2');

    // Close active tab-2 -> tab-1 should be promoted automatically
    const afterIdx = tab1.messages.length;
    await tab2.close();
    const promoted = await tab1.waitFor(
      (m) => m.type === 'role' && m.active === true && m.totalTabs === 1,
      afterIdx
    );
    expect(promoted).toMatchObject({ active: true, totalTabs: 1 });
    expect(bridge.getActiveClientId()).toBe('tab-1');
  });

  it('sends busy overlay signals only to active tab during RPC execution', async () => {
    const bridge = new StudioWsBridge({ port: 0 });
    bridges.push(bridge);
    const port = await bridge.start();

    const tab1 = await connectTestClient(port, 'tab-1', (method, params) => ({
      echoMethod: method,
      params,
    }));
    const tab2 = await connectTestClient(port, 'tab-2');
    clients.push(tab1, tab2);

    await tab2.waitFor((m) => m.type === 'role' && m.totalTabs === 2);

    const res = await bridge.call<{ echoMethod: string }>('get_status', { check: true }, {
      operationLabel: 'get_studio_status',
    });
    expect(res.echoMethod).toBe('get_status');

    await tab1.waitFor((m) => m.type === 'busy' && m.busy === true);
    await tab1.waitFor((m) => m.type === 'busy' && m.busy === false);

    const tab2BusyMsgs = tab2.messages.filter((m) => m.type === 'busy');
    expect(tab2BusyMsgs).toHaveLength(0);
  });

  it('auto-opens Studio once when no tab is connected and resolves once connected', async () => {
    const launchedUrls: string[] = [];
    let port = 0;

    const bridge = new StudioWsBridge({
      port: 0,
      connectTimeoutMs: 3000,
      launchStudio: (url) => {
        launchedUrls.push(url);
        setTimeout(() => {
          void connectTestClient(port, 'auto-tab', () => ({ ok: true })).then((c) => {
            clients.push(c);
          });
        }, 40);
      },
    });
    bridges.push(bridge);
    port = await bridge.start();

    const result = await bridge.call<{ ok: boolean }>('ping_test');
    expect(result).toEqual({ ok: true });
    expect(launchedUrls).toHaveLength(1);
    expect(launchedUrls[0]).toContain(`mcpPort=${port}`);
    expect(resolveStudioUrl(41937)).toBe(DEFAULT_STUDIO_URL);
  });

  it('exposes engine catalogs cleanly and constructs McpServer', () => {
    const effects = getEffectsCatalog('dither');
    expect(effects.total).toBeGreaterThan(0);
    expect(effects.effects.some((e) => e.id === 'bayer-dither')).toBe(true);

    const generators = getGeneratorsCatalog();
    expect(generators.total).toBeGreaterThan(10);

    const palettes = getPalettesCatalog();
    expect(palettes.palettes.length).toBeGreaterThan(0);
    expect(palettes.blendModes.length).toBeGreaterThan(10);

    const bridge = new StudioWsBridge({ port: 0, launchStudio: vi.fn() });
    bridges.push(bridge);
    const server = createDitherboxMcpServer(bridge);
    expect(server).toBeDefined();
  });

  it('validates fillType and fillGradient schemas for add_layer and update_layer', () => {
    expect(fillTypeSchema.parse('solid')).toBe('solid');
    expect(fillTypeSchema.parse('gradient')).toBe('gradient');
    expect(() => fillTypeSchema.parse('pattern')).toThrow();

    const parsedFull = fillGradientSchema.parse({
      kind: 'radial',
      stops: [
        { pos: 0, color: '#111111' },
        { pos: 1, color: '#FF5CC8' },
      ],
      center: { x: 0.5, y: 0.4 },
      radius: 0.75,
    });
    expect(parsedFull.kind).toBe('radial');
    expect(parsedFull.stops).toHaveLength(2);

    const parsedPatch = fillGradientPatchSchema.parse({ angle: 45 });
    expect(parsedPatch.angle).toBe(45);

    expect(() =>
      fillGradientSchema.parse({
        kind: 'linear',
        stops: [{ pos: 0, color: '#111111' }],
      })
    ).toThrow();
    expect(() =>
      fillGradientPatchSchema.parse({
        stops: [
          { pos: 1.5, color: '#111111' },
          { pos: 1, color: '#FFFFFF' },
        ],
      })
    ).toThrow();
  });
});
