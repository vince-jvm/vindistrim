import { describe, expect, it } from 'vitest';
import {
  buildVindiStreamInternalContext,
  getVindiStreamBrandName,
  searchVindiStreamFeatures,
} from './vindiStreamKnowledge';

const branding = {
  appName: 'Vindi Stream',
  tagline: 'Shop · Chat · Stream · Learn',
  description: 'A global marketplace and digital services platform.',
};

describe('VindiStream internal knowledge', () => {
  it('retrieves relevant feature notes for a product question', () => {
    const features = searchVindiStreamFeatures('How do I browse marketplace product categories and use a wishlist?');

    expect(features[0].name).toBe('Marketplace and seller stores');
  });

  it('provides configured brand, theme, and broad product context for VindiStream questions', () => {
    const context = buildVindiStreamInternalContext('What features does VindiStream offer?', branding, 'dark');

    expect(context).toContain('Configured brand name: Vindi Stream.');
    expect(context).toContain(branding.tagline);
    expect(context).toContain('Current VindiEducation appearance setting: dark.');
    expect(context).toContain('Marketplace and seller stores');
    expect(context).toContain('VindiEducation');
    expect(context).toContain('AI Marketing Studio');
  });

  it('does not inject VindiStream facts into unrelated requests', () => {
    expect(buildVindiStreamInternalContext('Explain photosynthesis.', branding, 'light')).toBe('');
  });

  it('uses the configured VindiStream name and the VindiEducation product name for designs', () => {
    expect(getVindiStreamBrandName('Create a VindiStream flyer', branding)).toBe('Vindi Stream');
    expect(getVindiStreamBrandName('Create a VindiEducation poster', branding)).toBe('VindiEducation');
    expect(getVindiStreamBrandName('Create a school flyer', branding)).toBeUndefined();
  });
});
