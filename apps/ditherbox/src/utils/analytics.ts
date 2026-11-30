declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: Record<string, unknown>[];
  }
}

export type AnalyticsParams = Record<string, string | number | boolean>;

export function isLocalHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '0.0.0.0' ||
    hostname === '::1'
  );
}

/**
 * Fires an anonymous analytics event via gtag (GA4) or dataLayer.push (GTM) on production hosts.
 */
export function trackEvent(eventName: string, params?: AnalyticsParams): void {
  if (typeof window === 'undefined') return;
  if (isLocalHost(window.location?.hostname ?? 'localhost')) return;
  try {
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, params ?? {});
      return;
    }
    if (Array.isArray(window.dataLayer)) {
      window.dataLayer.push({
        event: eventName,
        ...(params ?? {}),
      });
    }
  } catch {
    // ignore analytics errors
  }
}
