import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVindiStreamServicesDesign, getVisualRequestDetails, parsePosterDesign, renderProfessionalPoster } from './posterRenderer';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('parsePosterDesign', () => {
  it('fills missing poster fields from the user request instead of rejecting the design', () => {
    const design = parsePosterDesign(
      '{"headline":"Open Day","body":"Meet our teachers and explore the campus."}',
      'School Open Day',
      'Vindi Education',
    );

    expect(design.headline).toBe('Open Day');
    expect(design.brandName).toBe('Vindi Education');
    expect(design.artDirection).toContain('School Open Day');
  });

  it('accepts common alternate names for flyer copy fields', () => {
    const design = parsePosterDesign(
      '{"title":"Community Health Fair","eyebrow":"COMMUNITY EVENT","subtitle":"Free screenings","description":"Join us this Saturday.","cta":"Register today","brand":"Health Centre","accentColor":"#173E5A","visualDirection":"Bright, welcoming editorial layout."}',
      'Health Fair',
      'Your Brand',
    );

    expect(design).toEqual(expect.objectContaining({
      headline: 'Community Health Fair',
      eyebrow: 'COMMUNITY EVENT',
      subheadline: 'Free screenings',
      body: 'Join us this Saturday.',
      callToAction: 'Register today',
      brandName: 'Health Centre',
      accentColor: '#173E5A',
      colorMode: 'light',
      layoutStyle: 'event',
      artDirection: 'Bright, welcoming editorial layout.',
    }));
  });

  it('parses feature highlights and event details for rich poster layouts', () => {
    const design = parsePosterDesign(
      '{"headline":"Community Day","layoutStyle":"process","colorMode":"dark","highlights":[{"title":"Explore","detail":"Visit the campus"},{"title":"Meet","description":"Talk with teachers"}],"eventDetails":"Saturday at 10 AM","footer":"example.edu"}',
      'Community Day',
      'School',
    );

    expect(design.highlights).toEqual([
      { title: 'Explore', detail: 'Visit the campus' },
      { title: 'Meet', detail: 'Talk with teachers' },
    ]);
    expect(design).toMatchObject({
      eventDetails: 'Saturday at 10 AM',
      footer: 'example.edu',
      layoutStyle: 'process',
      colorMode: 'dark',
    });
  });

  it('uses only verified VindiStream services in the platform overview flyer', () => {
    const design = createVindiStreamServicesDesign('VindiStream');

    expect(design).toMatchObject({
      headline: 'Shop. Stream. Connect. Learn.',
      brandName: 'VindiStream',
      layoutStyle: 'features',
      colorMode: 'dark',
      callToAction: 'Explore VindiStream',
    });
    expect(design.highlights).toEqual([
      { title: 'Marketplace', detail: 'Products and seller stores' },
      { title: 'Live streaming', detail: 'Channels, schedules and recordings' },
      { title: 'Live chat', detail: 'Interactive audience sessions' },
      { title: 'Education + AI marketing', detail: 'VindiEducation and AI Marketing Studio' },
    ]);
    expect(design.artDirection).toContain('not a stock photograph');
  });

  describe('getVisualRequestDetails', () => {
    it('recognizes an ad design request when the action follows the visual format', () => {
      expect(getVisualRequestDetails('I want to do a visual ad design')).toEqual({
        isVisualRequest: true,
        isAdvertisement: true,
        title: 'Professional Advertisement',
      });
    });

    it('extracts a flyer topic and distinguishes it from an advertisement', () => {
      expect(getVisualRequestDetails('Design a professional flyer for our school open day')).toEqual({
        isVisualRequest: true,
        isAdvertisement: false,
        title: 'our school open day',
      });
    });

    it('recognizes a VindiStream service flyer as a commercial design request', () => {
      expect(getVisualRequestDetails('Design a professional flyer about VindiStream servives')).toEqual({
        isVisualRequest: true,
        isAdvertisement: true,
        title: 'VindiStream servives',
      });
    });

    it('composes a high-contrast type panel, feature tiles, and a distinct call to action', async () => {
      const textCalls: Array<{ text: string; x: number; y: number; maxWidth: number }> = [];
      let font = '10px Arial';
      const context = {
        get font() { return font; },
        set font(value: string) { font = value; },
        fillText: (text: string, x: number, y: number, maxWidth: number) => textCalls.push({ text, x, y, maxWidth }),
        measureText: (text: string) => ({ width: text.length * Number(font.match(/(\d+(?:\.\d+)?)px/)?.[1] || 10) * 0.55 }),
        createLinearGradient: () => ({ addColorStop: vi.fn() }),
        drawImage: vi.fn(),
        fillRect: vi.fn(),
        toBlob: (callback: BlobCallback) => callback(new Blob()),
      };
      const canvas = {
        width: 0,
        height: 0,
        getContext: () => context,
        toBlob: context.toBlob,
      };
      class MockImage {
        naturalWidth = 1024;
        naturalHeight = 1536;
        onload: (() => void) | null = null;
        set src(_value: string) { this.onload?.(); }
      }

      vi.stubGlobal('Image', MockImage);
      vi.stubGlobal('document', { createElement: () => canvas });

      await renderProfessionalPoster('artwork.png', {
        headline: 'A thoughtfully designed headline that needs more than one line',
        eyebrow: 'COMMUNITY EVENT',
        subheadline: 'A supporting message for the event',
        body: 'A concise description that explains the main benefit and gives people useful context.',
        callToAction: 'Register today',
        brandName: 'Community',
        accentColor: '#673ab7',
        colorMode: 'dark',
        layoutStyle: 'features',
        eventDetails: 'Saturday at 10 AM',
        footer: 'community.example',
        highlights: [
          { title: 'Explore', detail: 'Visit the campus' },
          { title: 'Meet', detail: 'Talk with teachers' },
          { title: 'Learn', detail: 'Discover the programs' },
          { title: 'Join', detail: 'Bring the family' },
        ],
      }, 'portrait');

      expect(canvas.width).toBe(1080);
      expect(canvas.height).toBe(1350);
      expect(context.fillRect).toHaveBeenCalled();
      expect(textCalls.length).toBeGreaterThan(0);
      for (const call of textCalls) {
        expect(call.x).toBeGreaterThanOrEqual(0);
        expect(call.y).toBeGreaterThanOrEqual(0);
        expect(call.y).toBeLessThan(canvas.height);
        expect(call.maxWidth).toBeLessThanOrEqual(canvas.width - call.x);
      }
      expect(textCalls.map(({ text }) => text)).toContain('Register today');
      expect(textCalls.map(({ text }) => text)).not.toContain('COMMUNITY EVENT');
    });
  });
});
