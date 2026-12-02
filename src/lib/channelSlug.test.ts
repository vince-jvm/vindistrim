import { describe, expect, it } from 'vitest';
import { normalizeChannelSlug } from './channelSlug';

describe('normalizeChannelSlug', () => {
  it('creates a URL-safe slug from a custom channel URL', () => {
    expect(normalizeChannelSlug('  My Church & TV!  ')).toBe('my-church-tv');
  });

  it('returns an empty slug when the input contains no URL-safe characters', () => {
    expect(normalizeChannelSlug('!!!')).toBe('');
  });
});
