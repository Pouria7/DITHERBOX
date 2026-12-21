import { WebSocketServer, WebSocket, type RawData } from 'ws';
import {
  DEFAULT_CONNECT_TIMEOUT_MS,
  DEFAULT_RPC_TIMEOUT_MS,
  DEFAULT_WS_MAX_PAYLOAD_BYTES,
  DEFAULT_WS_PORT,
  type McpServerMessage,
  type StudioClientMessage,
} from './protocol';
import { openUrlInBrowser, resolveStudioUrl } from './studioLauncher';

interface ConnectedTab {
  clientId: string;
  socket: WebSocket;
  projectName?: string;
  width?: number;
  height?: number;
  url?: string;
  connectedAt: number;
}

interface PendingRpc {
  id: string;
  clientId: string;
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

interface Waiter {
  resolve: (tab: ConnectedTab) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export interface StudioWsBridgeOptions {
  port?: number;
  host?: string;
  connectTimeoutMs?: number;
  launchCooldownMs?: number;
  maxPayload?: number;
  launchStudio?: (url: string) => void;
}

export interface BridgeCallOptions {
  timeoutMs?: number;
  operationLabel?: string;
}

export interface TabInfo {
  clientId: string;
  active: boolean;
  projectName?: string;
  width?: number;
  height?: number;
  url?: string;
}

export class StudioWsBridge {
  private readonly host: string;
  private readonly requestedPort: number;
  private readonly connectTimeoutMs: number;
  private readonly launchCooldownMs: number;
  private readonly maxPayload: number;
  private readonly launchStudio: (url: string) => void;

  private wss: WebSocketServer | null = null;
  private boundPort: number;
  private readonly tabs = new Map<string, ConnectedTab>();
  private activeClientId: string | null = null;
  private readonly pendingRpcs = new Map<string, PendingRpc>();
  private readonly waiters = new Set<Waiter>();
  private rpcSeq = 0;
  private busyCount = 0;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private lastLaunchAt = 0;
  private closed = false;

  constructor(options: StudioWsBridgeOptions = {}) {
    this.host = options.host ?? '127.0.0.1';
    this.requestedPort = options.port ?? DEFAULT_WS_PORT;
    this.boundPort = this.requestedPort;
    this.connectTimeoutMs = options.connectTimeoutMs ?? DEFAULT_CONNECT_TIMEOUT_MS;
    this.launchCooldownMs = options.launchCooldownMs ?? 5000;
    this.maxPayload = options.maxPayload ?? DEFAULT_WS_MAX_PAYLOAD_BYTES;
    this.launchStudio = options.launchStudio ?? openUrlInBrowser;
  }

  async start(): Promise<number> {
    if (this.wss) return this.boundPort;
    this.closed = false;

    await new Promise<void>((resolve, reject) => {
      const server = new WebSocketServer({
        host: this.host,
        port: this.requestedPort,
        maxPayload: this.maxPayload,
      });

      const onError = (err: Error) => {
        server.off('listening', onListening);
        reject(err);
      };

      const onListening = () => {
        server.off('error', onError);
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          this.boundPort = addr.port;
        }
        this.wss = server;
        this.attachServerListeners(server);
        resolve();
      };

      server.once('error', onError);
      server.once('listening', onListening);
    });

    return this.boundPort;
  }

  getPort(): number {
    return this.boundPort;
  }

  getActiveClientId(): string | null {
    return this.activeClientId;
  }

  getConnectedTabs(): TabInfo[] {
    return Array.from(this.tabs.values()).map((tab) => ({
      clientId: tab.clientId,
      active: tab.clientId === this.activeClientId,
      projectName: tab.projectName,
      width: tab.width,
      height: tab.height,
      url: tab.url,
    }));
  }

  hasActiveClient(): boolean {
    return (
      this.activeClientId !== null &&
      this.tabs.has(this.activeClientId) &&
      this.tabs.get(this.activeClientId)?.socket.readyState === WebSocket.OPEN
    );
  }

  private attachServerListeners(server: WebSocketServer): void {
    server.on('connection', (socket) => {
      let registeredId: string | null = null;

      socket.on('message', (raw) => {
        const msg = this.parseMessage(raw);
        if (!msg) return;

        if (msg.type === 'hello') {
          const clientId = String(msg.clientId || `tab-${Date.now()}`);
          registeredId = clientId;
          const prev = this.tabs.get(clientId);
          if (prev && prev.socket !== socket) {
            try {
              prev.socket.close();
            } catch {
              // ignore close error
            }
          }

          const tab: ConnectedTab = {
            clientId,
            socket,
            projectName: msg.projectName,
            width: msg.width,
            height: msg.height,
            url: msg.url,
            connectedAt: Date.now(),
          };
          this.tabs.set(clientId, tab);

          if (!this.activeClientId || !this.tabs.has(this.activeClientId)) {
            this.activeClientId = clientId;
          }

          this.broadcastRoles();

          if (this.busyCount > 0 && clientId === this.activeClientId) {
            this.sendToTab(tab, { type: 'busy', busy: true });
          }

          this.resolveWaiters();
          return;
        }

        if (msg.type === 'claim_active') {
          const claimId = registeredId ?? msg.clientId;
          if (claimId && this.tabs.has(claimId) && claimId !== this.activeClientId) {
            const oldActive = this.activeClientId ? this.tabs.get(this.activeClientId) : undefined;
            if (oldActive && this.busyCount > 0) {
              this.sendToTab(oldActive, { type: 'busy', busy: false });
            }
            this.activeClientId = claimId;
            this.broadcastRoles();
            const nextActive = this.tabs.get(claimId);
            if (nextActive && this.busyCount > 0) {
              this.sendToTab(nextActive, { type: 'busy', busy: true });
            }
          }
          return;
        }

        if (msg.type === 'rpc_result' && typeof msg.id === 'string') {
          const pending = this.pendingRpcs.get(msg.id);
          if (!pending) return;
          this.pendingRpcs.delete(msg.id);
          clearTimeout(pending.timer);
          if (msg.ok) {
            pending.resolve(msg.result);
          } else {
            pending.reject(new Error(msg.error || 'Studio RPC failed.'));
          }
        }
      });

      socket.on('close', () => {
        if (!registeredId) return;
        const current = this.tabs.get(registeredId);
        if (current && current.socket !== socket) return;

        this.tabs.delete(registeredId);

        for (const [rpcId, pending] of this.pendingRpcs.entries()) {
          if (pending.clientId === registeredId) {
            clearTimeout(pending.timer);
            this.pendingRpcs.delete(rpcId);
            pending.reject(new Error(`Active Studio tab "${registeredId}" disconnected during RPC.`));
          }
        }

        if (this.activeClientId === registeredId) {
          const nextTab = this.tabs.values().next().value as ConnectedTab | undefined;
          this.activeClientId = nextTab?.clientId ?? null;
          if (nextTab && this.busyCount > 0) {
            this.sendToTab(nextTab, { type: 'busy', busy: true });
          }
        }

        this.broadcastRoles();
      });

      socket.on('error', (err) => {
        console.error('[ditherbox-mcp] WebSocket client error:', err.message);
      });
    });

    server.on('error', (err) => {
      console.error('[ditherbox-mcp] WebSocket server error:', err.message);
    });
  }

  private parseMessage(raw: RawData): StudioClientMessage | null {
    try {
      const text = typeof raw === 'string' ? raw : raw.toString('utf8');
      const parsed = JSON.parse(text) as StudioClientMessage;
      if (!parsed || typeof parsed !== 'object' || typeof parsed.type !== 'string') {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  private sendToTab(tab: ConnectedTab, msg: McpServerMessage): void {
    if (tab.socket.readyState === WebSocket.OPEN) {
      tab.socket.send(JSON.stringify(msg));
    }
  }

  private broadcastRoles(): void {
    const totalTabs = this.tabs.size;
    for (const tab of this.tabs.values()) {
      this.sendToTab(tab, {
        type: 'role',
        active: tab.clientId === this.activeClientId,
        clientId: tab.clientId,
        activeClientId: this.activeClientId,
        totalTabs,
      });
    }
  }

  private resolveWaiters(): void {
    if (!this.hasActiveClient()) return;
    const active = this.tabs.get(this.activeClientId!)!;
    for (const waiter of Array.from(this.waiters)) {
      clearTimeout(waiter.timer);
      this.waiters.delete(waiter);
      waiter.resolve(active);
    }
  }

  async ensureActiveClient(autoOpen = true): Promise<ConnectedTab> {
    if (this.closed) {
      throw new Error('StudioWsBridge is closed.');
    }

    if (this.hasActiveClient()) {
      return this.tabs.get(this.activeClientId!)!;
    }

    if (!autoOpen) {
      throw new Error('No DITHERBOX Studio browser tab is currently connected.');
    }

    const studioUrl = resolveStudioUrl(this.boundPort);
    const now = Date.now();
    if (now - this.lastLaunchAt >= this.launchCooldownMs) {
      this.lastLaunchAt = now;
      try {
        this.launchStudio(studioUrl);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(`Failed to open DITHERBOX Studio at ${studioUrl}: ${msg}`);
      }
    }

    return new Promise<ConnectedTab>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters.delete(waiter);
        reject(
          new Error(
            `Timed out waiting ${this.connectTimeoutMs}ms for DITHERBOX Studio (${studioUrl}) to connect via ws://127.0.0.1:${this.boundPort}. Make sure the DITHERBOX app server is running.`
          )
        );
      }, this.connectTimeoutMs);

      const waiter: Waiter = { resolve, reject, timer };
      this.waiters.add(waiter);
    });
  }

  async call<T = unknown>(
    method: string,
    params: Record<string, unknown> = {},
    options: BridgeCallOptions = {}
  ): Promise<T> {
    const tab = await this.ensureActiveClient(true);

    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }

    this.busyCount++;
    const label = options.operationLabel ?? method;
    this.sendToTab(tab, { type: 'busy', busy: true, operation: label });

    const timeoutMs = options.timeoutMs ?? DEFAULT_RPC_TIMEOUT_MS;
    const id = `rpc-${++this.rpcSeq}-${Date.now().toString(36)}`;

    try {
      return await new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
          this.pendingRpcs.delete(id);
          reject(new Error(`RPC "${method}" timed out after ${timeoutMs}ms.`));
        }, timeoutMs);

        this.pendingRpcs.set(id, {
          id,
          clientId: tab.clientId,
          resolve: (val) => resolve(val as T),
          reject,
          timer,
        });

        this.sendToTab(tab, {
          type: 'rpc',
          id,
          method,
          params,
        });
      });
    } finally {
      this.busyCount = Math.max(0, this.busyCount - 1);
      if (this.busyCount === 0) {
        this.idleTimer = setTimeout(() => {
          this.idleTimer = null;
          if (this.busyCount === 0 && this.activeClientId) {
            const activeTab = this.tabs.get(this.activeClientId);
            if (activeTab) {
              this.sendToTab(activeTab, { type: 'busy', busy: false });
            }
          }
        }, 250);
      }
    }
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;

    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }

    for (const waiter of this.waiters) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error('StudioWsBridge closed.'));
    }
    this.waiters.clear();

    for (const pending of this.pendingRpcs.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error('StudioWsBridge closed.'));
    }
    this.pendingRpcs.clear();

    for (const tab of this.tabs.values()) {
      try {
        tab.socket.close();
      } catch {
        // ignore close error
      }
    }
    this.tabs.clear();
    this.activeClientId = null;

    if (this.wss) {
      const server = this.wss;
      this.wss = null;
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    }
  }
}
