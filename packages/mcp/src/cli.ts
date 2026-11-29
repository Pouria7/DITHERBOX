#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { DEFAULT_CONNECT_TIMEOUT_MS, DEFAULT_WS_PORT } from './protocol';
import { createDitherboxMcpServer } from './server';
import { StudioWsBridge } from './wsBridge';

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

async function main(): Promise<void> {
  const port = parsePositiveInt(process.env.DITHERBOX_WS_PORT, DEFAULT_WS_PORT);
  const connectTimeoutMs = parsePositiveInt(
    process.env.DITHERBOX_CONNECT_TIMEOUT_MS,
    DEFAULT_CONNECT_TIMEOUT_MS
  );

  const bridge = new StudioWsBridge({ port, connectTimeoutMs });
  const boundPort = await bridge.start();
  console.error(`[ditherbox-mcp] WebSocket bridge listening on ws://127.0.0.1:${boundPort}`);

  const server = createDitherboxMcpServer(bridge);
  const transport = new StdioServerTransport();

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    await Promise.allSettled([server.close(), bridge.close()]);
    process.exit(0);
  };

  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());

  await server.connect(transport);
}

main().catch((err) => {
  console.error('[ditherbox-mcp] Fatal startup error:', err);
  process.exit(1);
});
