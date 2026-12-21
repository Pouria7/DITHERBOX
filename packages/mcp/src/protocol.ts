export const DEFAULT_WS_PORT = 41937;
export const DEFAULT_CONNECT_TIMEOUT_MS = 20_000;
export const DEFAULT_RPC_TIMEOUT_MS = 30_000;
export const DEFAULT_WS_MAX_PAYLOAD_BYTES = 64 * 1024 * 1024; // 64 MB

export interface HelloMessage {
  type: 'hello';
  clientId: string;
  projectName?: string;
  width?: number;
  height?: number;
  url?: string;
}

export interface ClaimActiveMessage {
  type: 'claim_active';
  clientId: string;
}

export interface RpcResultMessage {
  type: 'rpc_result';
  id: string;
  ok: boolean;
  result?: unknown;
  error?: string;
}

export type StudioClientMessage = HelloMessage | ClaimActiveMessage | RpcResultMessage;

export interface RoleMessage {
  type: 'role';
  active: boolean;
  clientId: string;
  activeClientId: string | null;
  totalTabs: number;
}

export interface BusyMessage {
  type: 'busy';
  busy: boolean;
  operation?: string;
}

export interface RpcRequestMessage {
  type: 'rpc';
  id: string;
  method: string;
  params?: Record<string, unknown>;
}

export type McpServerMessage = RoleMessage | BusyMessage | RpcRequestMessage;
