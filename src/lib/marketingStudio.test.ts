import { describe, expect, it } from 'vitest';
import { buildTemplateMarketingCopy } from './marketingStudio';

describe('Marketing Studio template copy', () => {
  it('includes the supplied product, price, description and contact', () => {
    const result = buildTemplateMarketingCopy({
      businessName: 'Naledi Kitchen', productName: 'Chilli sauce', price: 'P 85',
      description: 'Small-batch smoky sauce', contact: '+267 700 0000',
    });

    expect(result.headline).toContain('Naledi Kitchen');
    expect(result.caption).toContain('Chilli sauce for P 85');
    expect(result.whatsapp).toContain('WhatsApp +267 700 0000');
  });

  it('provides useful defaults without claiming to be AI output', () => {
    const result = buildTemplateMarketingCopy({});

    expect(result.headline).toBe('A good find from your local business');
    expect(result.caption).toContain('our latest offer');
    expect(result.slogan).toBe('Good things, made nearby.');
  });
});