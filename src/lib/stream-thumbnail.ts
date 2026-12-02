import { supabase } from '@/lib/supabase';

export const STREAM_THUMBNAIL_MAX_SIZE = 10 * 1024 * 1024;

const imageExtensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export function getStreamThumbnailValidationError(file: File): string | null {
  if (!imageExtensions[file.type]) {
    return 'Choose a JPEG, PNG, or WebP image.';
  }
  if (file.size > STREAM_THUMBNAIL_MAX_SIZE) {
    return 'The image must be smaller than 10 MB.';
  }
  return null;
}

async function uploadImageAsset(file: File, userId: string, folder: string): Promise<string> {
  const validationError = getStreamThumbnailValidationError(file);
  if (validationError) throw new Error(validationError);
  if (!userId) throw new Error('Sign in before uploading a stream image.');

  const extension = imageExtensions[file.type];
  const randomSuffix = Math.random().toString(36).slice(2, 10);
  const storagePath = `${userId}/${folder}/${Date.now()}-${randomSuffix}.${extension}`;
  const { data, error } = await supabase.storage
    .from('channel-video')
    .upload(storagePath, file, {
      contentType: file.type,
      cacheControl: '3600',
      upsert: false,
    });

  if (error) throw error;

  return supabase.storage.from('channel-video').getPublicUrl(data.path).data.publicUrl;
}

export function uploadStreamThumbnail(file: File, userId: string): Promise<string> {
  return uploadImageAsset(file, userId, 'stream-thumbnails');
}

export function uploadRoomImage(file: File, userId: string): Promise<string> {
  return uploadImageAsset(file, userId, 'room-images');
}
