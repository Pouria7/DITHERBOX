export type AboutModalTab = 'overview' | 'donate';

function isEnabledFlag(val: string | null): boolean {
  return val !== null && val.toLowerCase() !== 'false' && val !== '0';
}

/**
 * Resolves URL query/hash deep-links into an AboutModal tab to open on initial load.
 */
export function resolveAboutDeepLink(search: string, hash: string): AboutModalTab | null {
  const params = new URLSearchParams(search);
  const normalizedHash = hash.replace(/^#/, '').trim().toLowerCase();

  if (
    isEnabledFlag(params.get('donate')) ||
    params.get('modal')?.toLowerCase() === 'donate' ||
    params.get('tab')?.toLowerCase() === 'donate' ||
    normalizedHash === 'donate'
  ) {
    return 'donate';
  }

  if (
    isEnabledFlag(params.get('about')) ||
    params.get('modal')?.toLowerCase() === 'about' ||
    normalizedHash === 'about'
  ) {
    return 'overview';
  }

  return null;
}

/**
 * Strips About/Donate deep-link flags from a full URL while preserving unrelated query params and hashes.
 */
export function stripAboutDeepLinkFromUrl(href: string): string {
  const url = new URL(href);
  url.searchParams.delete('donate');
  url.searchParams.delete('about');

  const modalParam = url.searchParams.get('modal')?.toLowerCase();
  if (modalParam === 'donate' || modalParam === 'about') {
    url.searchParams.delete('modal');
  }

  if (url.searchParams.get('tab')?.toLowerCase() === 'donate') {
    url.searchParams.delete('tab');
  }

  const normalizedHash = url.hash.replace(/^#/, '').trim().toLowerCase();
  if (normalizedHash === 'donate' || normalizedHash === 'about') {
    url.hash = '';
  }

  return `${url.pathname}${url.search}${url.hash}`;
}
