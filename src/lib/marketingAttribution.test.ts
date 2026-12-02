import { describe, expect, it } from 'vitest';
import { parseMarketingAttribution } from './marketingAttribution';

describe('marketing attribution', () => {
  it('parses and bounds campaign tags while keeping only the referrer host', () => {
    const attribution = parseMarketingAttribution(
      '?utm_source=facebook&utm_medium=social&utm_campaign=spring%20launch&utm_content=video',
      'https://partner.example/article?email=private@example.com',
    );

    expect(attribution).toEqual({
      source: 'facebook',
      medium: 'social',
      campaign: 'spring launch',
      content: 'video',
      referrer: 'partner.example',
    });
    expect(JSON.stringify(attribution)).not.toContain('private@example.com');
  });

  it('ignores empty, malformed and untracked query parameters', () => {
    expect(parseMarketingAttribution('?utm_source=&password=secret', 'not a URL')).toEqual({});
  });

  it('removes control characters from campaign labels', () => {
    expect(parseMarketingAttribution('?utm_campaign=launch%00summer', null).campaign).toBe('launchsummer');
  });

  it('limits arbitrary campaign labels to 100 characters', () => {
    const attribution = parseMarketingAttribution(`?utm_campaign=${'x'.repeat(140)}`, null);
    expect(attribution.campaign).toHaveLength(100);
  });
});
