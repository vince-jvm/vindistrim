import { describe, expect, it } from 'vitest';
import { buildMarketingPrompt, parseMarketingResponse } from './marketingAssistant';

describe('marketing assistant helpers', () => {
  it('builds a detailed prompt for a product campaign', () => {
    const prompt = buildMarketingPrompt({
      productName: 'Handmade Soap',
      productDescription: 'Organic artisan soap with shea butter.',
      price: 'K45',
      goal: 'Launch',
      tone: 'warm and persuasive',
      audience: 'women 25-40',
      notes: 'Feature wellness and gift appeal.',
    });

    expect(prompt).toContain('Handmade Soap');
    expect(prompt).toContain('Return a JSON object');
    expect(prompt).toContain('emailSubject');
  });

  it('parses a JSON response from the assistant', () => {
    const result = parseMarketingResponse(JSON.stringify({
      emailSubject: 'Fresh arrival this week',
      emailBody: 'Take advantage of our new release.',
      socialPost: 'Shop now before it sells out.',
      instagramCaption: 'New drop is live.',
      whatsappMessage: 'Hi! We just launched a new favorite.',
      hashtags: ['#newdrop', '#shoplocal'],
      adCopy: 'Buy today and enjoy limited stock.',
    }));

    expect(result.emailSubject).toBe('Fresh arrival this week');
    expect(result.hashtags).toEqual(['#newdrop', '#shoplocal']);
  });
});
