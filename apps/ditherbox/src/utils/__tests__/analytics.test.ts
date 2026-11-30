import { afterEach, describe, expect, it, vi } from 'vitest';
import { isLocalHost, trackEvent } from '../analytics';

describe('analytics', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = originalWindow;
    }
  });

  it('safely no-ops when window or gtag is unavailable or on localhost', () => {
    expect(() => trackEvent('export_artwork', { mode: 'still' })).not.toThrow();

    const spy = vi.fn();
    (globalThis as Record<string, unknown>).window = {
      location: { hostname: 'localhost' },
      gtag: spy,
    };
    trackEvent('export_artwork', { mode: 'still' });
    expect(spy).not.toHaveBeenCalled();
    expect(isLocalHost('127.0.0.1')).toBe(true);
    expect(isLocalHost('myditherbox.vercel.app')).toBe(false);
  });

  it('forwards anonymous events to window.gtag on production host', () => {
    const spy = vi.fn();
    (globalThis as Record<string, unknown>).window = {
      location: { hostname: 'myditherbox.vercel.app' },
      gtag: spy,
    };

    trackEvent('export_artwork', { mode: 'web', package: 'html', use_cdn: true });
    expect(spy).toHaveBeenCalledWith('event', 'export_artwork', {
      mode: 'web',
      package: 'html',
      use_cdn: true,
    });
  });
});
