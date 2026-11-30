import { REPO_URL } from './demos';

export const GITHUB_STAR_URL = REPO_URL;
export const GITHUB_FEEDBACK_URL = 'https://github.com/Pouria7/DITHERBOX/issues/new';

// TODO: Update DEFAULT_PUBLIC_APP_URL with the live *.vercel.app URL once deployed in Phase 3.
export const DEFAULT_PUBLIC_APP_URL = 'https://github.com/Pouria7/DITHERBOX';

export type ShareMedium = 'export_share' | 'about_share' | 'x_share';

export interface DonationWallet {
  id: 'btc' | 'eth' | 'usdt';
  symbol: string;
  name: string;
  network: string;
  address: string;
}

export const DONATION_WALLETS: DonationWallet[] = [
  {
    id: 'btc',
    symbol: 'BTC',
    name: 'Bitcoin',
    network: 'Native SegWit (BTC)',
    address: 'bc1qv82vc5tyrxtkqu6qyrfc9743u3wzxngk9f7nk9',
  },
  {
    id: 'eth',
    symbol: 'ETH',
    name: 'Ethereum',
    network: 'ERC-20 (ETH)',
    address: '0x165b5F7016a19079dc3DE36956157082A8D5284A',
  },
  {
    id: 'usdt',
    symbol: 'USDT',
    name: 'Tether / BNB',
    network: 'BEP-20 (BSC) · ERC-20 (ETH)',
    address: '0x165b5F7016a19079dc3DE36956157082A8D5284A',
  },
];

export function isPlaceholderAddress(address: string): boolean {
  const trimmed = address.trim();
  return !trimmed || trimmed.startsWith('TODO_');
}

function isLocalOrigin(origin: string): boolean {
  try {
    const u = new URL(origin);
    return (
      u.hostname === 'localhost' ||
      u.hostname === '127.0.0.1' ||
      u.hostname === '0.0.0.0' ||
      u.hostname === '::1'
    );
  } catch {
    return true;
  }
}

export function getShareUrl(
  medium: ShareMedium,
  campaign = 'organic',
  currentOrigin?: string
): string {
  const candidateOrigin =
    currentOrigin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  const base =
    candidateOrigin && !isLocalOrigin(candidateOrigin)
      ? candidateOrigin
      : DEFAULT_PUBLIC_APP_URL;

  const url = new URL(base);
  url.searchParams.set('utm_source', 'ditherbox_app');
  url.searchParams.set('utm_medium', medium);
  url.searchParams.set('utm_campaign', campaign);
  return url.toString();
}

export function getXShareIntentUrl(
  medium: ShareMedium = 'x_share',
  currentOrigin?: string
): string {
  const shareUrl = getShareUrl(medium, 'organic', currentOrigin);
  const text =
    'Built with DITHERBOX — a free local-first WebGL2 dithering, risograph & shader studio';
  const intent = new URL('https://twitter.com/intent/tweet');
  intent.searchParams.set('text', text);
  intent.searchParams.set('url', shareUrl);
  return intent.toString();
}

export async function shareDitherbox(
  medium: ShareMedium
): Promise<'shared' | 'copied' | 'failed'> {
  const url = getShareUrl(medium);
  const title = 'DITHERBOX — WebGL2 Dithering & Shader Studio';
  const text = 'Check out DITHERBOX — a free local-first WebGL2 dithering & shader studio:';

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'failed';
      }
      // Fall through to clipboard fallback if Web Share throws NotAllowedError/etc.
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      return 'copied';
    } catch {
      return 'failed';
    }
  }

  return 'failed';
}
