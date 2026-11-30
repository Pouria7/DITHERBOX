import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PUBLIC_APP_URL,
  DONATION_WALLETS,
  getShareUrl,
  getXShareIntentUrl,
  isPlaceholderAddress,
} from '../community';

describe('community utilities', () => {
  it('builds UTM share URLs using production origin and falls back cleanly on localhost', () => {
    const prodUrl = getShareUrl('export_share', 'organic', 'https://ditherbox.vercel.app');
    const parsedProd = new URL(prodUrl);
    expect(parsedProd.origin).toBe('https://ditherbox.vercel.app');
    expect(parsedProd.searchParams.get('utm_source')).toBe('ditherbox_app');
    expect(parsedProd.searchParams.get('utm_medium')).toBe('export_share');
    expect(parsedProd.searchParams.get('utm_campaign')).toBe('organic');

    const localUrl = getShareUrl('about_share', 'organic', 'http://localhost:5173');
    const parsedLocal = new URL(localUrl);
    expect(localUrl.startsWith(DEFAULT_PUBLIC_APP_URL)).toBe(true);
    expect(parsedLocal.searchParams.get('utm_medium')).toBe('about_share');
  });

  it('builds X share intent URL containing the UTM share URL', () => {
    const intent = new URL(getXShareIntentUrl('x_share', 'https://ditherbox.vercel.app'));
    expect(intent.origin + intent.pathname).toBe('https://twitter.com/intent/tweet');
    const embeddedUrl = intent.searchParams.get('url');
    expect(embeddedUrl).toContain('utm_source=ditherbox_app');
    expect(embeddedUrl).toContain('utm_medium=x_share');
  });

  it('defines BTC, ETH, and USDT wallets and detects placeholder vs real addresses', () => {
    expect(DONATION_WALLETS.map((w) => w.id)).toEqual(['btc', 'eth', 'usdt']);
    for (const wallet of DONATION_WALLETS) {
      expect(isPlaceholderAddress(wallet.address)).toBe(false);
    }
    expect(isPlaceholderAddress('TODO_BTC_DONATION_ADDRESS')).toBe(true);
    expect(isPlaceholderAddress('   ')).toBe(true);
    expect(isPlaceholderAddress('bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh')).toBe(false);
    expect(isPlaceholderAddress('0x742d35Cc6634C0532925a3b844Bc454e4438f44e')).toBe(false);
  });
});
