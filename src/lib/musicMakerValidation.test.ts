import { describe, expect, it } from 'vitest';
import { validateMusicGenerationInput, type MusicGenerationInput } from './musicMakerValidation';

const validInput: MusicGenerationInput = {
  title: 'Market Day Jingle',
  method: 'description',
  genre: 'Afrobeat / Afro-pop',
  mood: 'Celebratory',
  purpose: 'Business promotion',
  language: 'English',
  duration_seconds: 30,
  description: 'A bright, upbeat jingle for a local market.',
  lyrics: '',
  brand_name: '',
  mention_brand: false,
  idempotency_key: 'a54f14a2-4eae-44b5-9944-514d2c9846ce',
};

describe('validateMusicGenerationInput', () => {
  it('accepts a valid generation request', () => {
    expect(validateMusicGenerationInput(validInput)).toBeNull();
  });

  it('requires lyrics for a lyrics request and enforces provider line limits', () => {
    expect(validateMusicGenerationInput({ ...validInput, method: 'lyrics', lyrics: '' })).toMatch(/lyrics/i);
    expect(validateMusicGenerationInput({
      ...validInput,
      method: 'lyrics',
      lyrics: Array.from({ length: 31 }, () => 'line').join('\n'),
    })).toMatch(/30 lines/i);
    expect(validateMusicGenerationInput({
      ...validInput,
      method: 'lyrics',
      lyrics: 'x'.repeat(201),
    })).toMatch(/200 characters per line/i);
  });

  it('rejects oversized titles, descriptions, and unsupported durations', () => {
    expect(validateMusicGenerationInput({ ...validInput, title: 'x'.repeat(121) })).toMatch(/120 characters/i);
    expect(validateMusicGenerationInput({ ...validInput, description: 'x'.repeat(4001) })).toMatch(/4,000 characters/i);
    expect(validateMusicGenerationInput({ ...validInput, duration_seconds: 45 })).toMatch(/30, 60, or 90/i);
  });

  it('requires a business name when vocals must mention the brand', () => {
    expect(validateMusicGenerationInput({ ...validInput, mention_brand: true })).toMatch(/business or campaign name/i);
  });
});
