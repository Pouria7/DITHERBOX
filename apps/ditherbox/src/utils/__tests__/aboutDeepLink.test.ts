import { describe, expect, it } from 'vitest';
import { resolveAboutDeepLink, stripAboutDeepLinkFromUrl } from '../aboutDeepLink';

describe('aboutDeepLink', () => {
  it('resolves donate deep-links from query params and hash', () => {
    expect(resolveAboutDeepLink('?donate', '')).toBe('donate');
    expect(resolveAboutDeepLink('?donate=1', '')).toBe('donate');
    expect(resolveAboutDeepLink('?modal=donate', '')).toBe('donate');
    expect(resolveAboutDeepLink('?tab=donate', '')).toBe('donate');
    expect(resolveAboutDeepLink('', '#donate')).toBe('donate');
  });

  it('ignores disabled donate flags and unrelated params', () => {
    expect(resolveAboutDeepLink('?donate=false', '')).toBeNull();
    expect(resolveAboutDeepLink('?donate=0', '')).toBeNull();
    expect(resolveAboutDeepLink('', '')).toBeNull();
    expect(resolveAboutDeepLink('?mcpPort=41937&utm_source=github', '#foo')).toBeNull();
  });

  it('resolves overview tab from about deep-links', () => {
    expect(resolveAboutDeepLink('?about', '')).toBe('overview');
    expect(resolveAboutDeepLink('?modal=about', '')).toBe('overview');
    expect(resolveAboutDeepLink('', '#about')).toBe('overview');
  });

  it('strips donate/about params and hash while preserving unrelated query params and hashes', () => {
    expect(
      stripAboutDeepLinkFromUrl(
        'https://myditherbox.vercel.app/?mcpPort=41937&donate=1&utm_source=github#donate'
      )
    ).toBe('/?mcpPort=41937&utm_source=github');

    expect(
      stripAboutDeepLinkFromUrl(
        'https://myditherbox.vercel.app/?modal=donate&tab=donate&about=1#section'
      )
    ).toBe('/#section');

    expect(
      stripAboutDeepLinkFromUrl('https://myditherbox.vercel.app/?modal=about#about')
    ).toBe('/');
  });
});
