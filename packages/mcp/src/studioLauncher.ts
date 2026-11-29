import { spawn } from 'node:child_process';
import { DEFAULT_WS_PORT } from './protocol';

// TODO: Replace DEFAULT_STUDIO_URL with the deployed production DITHERBOX website URL once hosted.
export const DEFAULT_STUDIO_URL = 'http://localhost:5173';

export function resolveStudioUrl(wsPort: number): string {
  const raw = process.env.DITHERBOX_STUDIO_URL?.trim() || DEFAULT_STUDIO_URL;
  if (wsPort === DEFAULT_WS_PORT) {
    return raw;
  }
  try {
    const url = new URL(raw);
    url.searchParams.set('mcpPort', String(wsPort));
    return url.toString();
  } catch {
    const sep = raw.includes('?') ? '&' : '?';
    return `${raw}${sep}mcpPort=${wsPort}`;
  }
}

export function openUrlInBrowser(url: string): void {
  const platform = process.platform;
  if (platform === 'win32') {
    const child = spawn('cmd', ['/c', 'start', '', url], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();
    return;
  }
  if (platform === 'darwin') {
    const child = spawn('open', [url], {
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
    return;
  }
  const child = spawn('xdg-open', [url], {
    detached: true,
    stdio: 'ignore',
  });
  child.unref();
}
