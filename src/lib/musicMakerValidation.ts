export const MUSIC_METHODS = ['description', 'lyrics', 'instrumental'] as const;
export const MUSIC_GENRES = [
  'Afrobeat / Afro-pop',
  'Zambian-inspired contemporary pop',
  'Gospel',
  'Hip-hop',
  'R&B',
  'Dance / electronic',
  'Corporate / inspirational',
  'Instrumental',
  'Other',
] as const;
export const MUSIC_MOODS = [
  'Energetic',
  'Inspirational',
  'Happy',
  'Emotional',
  'Professional',
  'Relaxed',
  'Celebratory',
] as const;
export const MUSIC_PURPOSES = [
  'Business promotion',
  'Product advertisement',
  'Brand jingle',
  'Social media content',
  'Background music for a video advert',
  'General music',
] as const;
export const MUSIC_LANGUAGES = ['English', 'Bemba', 'Nyanja', 'Tonga', 'Other'] as const;
export const MUSIC_DURATIONS = [30, 60, 90] as const;

export interface MusicGenerationInput {
  title: string;
  method: (typeof MUSIC_METHODS)[number];
  genre: string;
  mood: (typeof MUSIC_MOODS)[number];
  purpose: (typeof MUSIC_PURPOSES)[number];
  language: string;
  duration_seconds: number;
  description: string;
  lyrics: string;
  brand_name: string;
  mention_brand: boolean;
  idempotency_key: string;
}

export function validateMusicGenerationInput(input: MusicGenerationInput): string | null {
  if (!input.title.trim() || input.title.trim().length > 120) return 'Track title is required and must be 120 characters or fewer.';
  if (!MUSIC_METHODS.includes(input.method)) return 'Choose a supported music creation method.';
  if (!input.genre.trim() || input.genre.length > 100) return 'Choose a genre or enter a genre of 100 characters or fewer.';
  if (!MUSIC_MOODS.includes(input.mood)) return 'Choose a supported mood.';
  if (!MUSIC_PURPOSES.includes(input.purpose)) return 'Choose a supported purpose.';
  if (!input.language.trim() || input.language.length > 60) return 'Choose a language or enter a language of 60 characters or fewer.';
  if (!MUSIC_DURATIONS.some((duration) => duration === input.duration_seconds)) return 'Choose a supported duration: 30, 60, or 90 seconds.';
  if (input.method === 'lyrics') {
    const lines = input.lyrics.split(/\r?\n/);
    if (!input.lyrics.trim()) return 'Enter lyrics before generating a song.';
    if (input.lyrics.length > 6000 || lines.length > 30 || lines.some((line) => line.length > 200)) {
      return 'Lyrics must be 6,000 characters or fewer, with at most 30 lines and 200 characters per line.';
    }
  } else if (!input.description.trim() || input.description.length > 4000) {
    return 'Enter a music description of 4,000 characters or fewer.';
  }
  if (input.brand_name.length > 100) return 'Business or campaign name must be 100 characters or fewer.';
  if (input.mention_brand && !input.brand_name.trim()) return 'Enter a business or campaign name before asking the vocals to mention it.';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.idempotency_key)) {
    return 'The request key is invalid. Please try again.';
  }
  return null;
}
