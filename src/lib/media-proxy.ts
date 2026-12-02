/**
 * Media Proxy Utility
 * Handles Google Drive links, CORS issues, and proxies media to reduce server memory usage
 */

export interface GoogleDriveFile {
  fileId: string;
  type: 'image' | 'video';
}

export interface MediaUrlValidationResult {
  valid: boolean;
  message?: string;
  normalizedUrl?: string;
}

/**
 * Extract Google Drive file ID from various URL formats
 */
export function extractGoogleDriveFileId(url: string): string | null {
  if (!url) return null;

  // Format: https://drive.google.com/file/d/[FILE_ID]/view
  const viewMatch = url.match(/\/file\/d\/([a-zA-Z0-9-_]+)/);
  if (viewMatch) return viewMatch[1];

  // Format: https://drive.google.com/open?id=[FILE_ID]
  const openMatch = url.match(/id=([a-zA-Z0-9-_]+)/);
  if (openMatch) return openMatch[1];

  // Format: [FILE_ID] (just the ID)
  if (/^[a-zA-Z0-9-_]+$/.test(url) && url.length > 20) return url;

  return null;
}

/**
 * Convert Google Drive link to direct download URL
 * Uses export to JPEG for images to avoid CORS issues
 */
export function getGoogleDriveDirectUrl(url: string, type: 'image' | 'video' = 'image'): string | null {
  const fileId = extractGoogleDriveFileId(url);
  if (!fileId) return null;

  if (type === 'image') {
    // Export as JPEG to avoid CORS issues with preview
    return `https://drive.google.com/uc?id=${fileId}&export=download`;
  } else {
    // For videos, use the webViewLink with download parameter
    return `https://drive.google.com/uc?id=${fileId}&export=download`;
  }
}

/**
 * Get a Google Drive thumbnail URL (works without CORS issues)
 */
export function getGoogleDriveThumbnail(url: string, size: 'small' | 'medium' | 'large' = 'medium'): string | null {
  const fileId = extractGoogleDriveFileId(url);
  if (!fileId) return null;

  const sizeMap = {
    small: 's220',
    medium: 's400',
    large: 's800',
  };

  return `https://drive-thirdparty.googleusercontent.com/16/type/${sizeMap[size]}/id/${fileId}`;
}

/**
 * Create an img tag src that loads from Google Drive with fallback
 */
export function getGoogleDriveImageUrl(url: string): string | null {
  // Try direct URL first
  return getGoogleDriveDirectUrl(url, 'image');
}

/**
 * Proxy image through a CORS-friendly service if direct access fails
 */
export function getProxiedImageUrl(imageUrl: string): string {
  if (!imageUrl) return '';

  // Check if it's a Google Drive URL
  if (imageUrl.includes('drive.google.com') || imageUrl.includes('drive-thirdparty.googleusercontent.com')) {
    // Use CORS proxy
    return `https://cors-anywhere.herokuapp.com/${imageUrl}`;
  }

  // For other URLs, use a lightweight CORS proxy
  // Using cors.sh which is a reliable CORS proxy
  return `https://cors.sh/${imageUrl}`;
}

/**
 * Alternative: Use data URL approach with blob fetch for better control
 * This is better than proxying as it doesn't expose your traffic to third parties
 */
export async function fetchImageAsBlob(imageUrl: string): Promise<Blob | null> {
  try {
    // Try direct fetch first
    const response = await fetch(imageUrl, {
      headers: {
        'Accept': 'image/*',
      },
      mode: 'cors',
      credentials: 'omit',
    });

    if (response.ok) {
      return await response.blob();
    }

    // If it's a Google Drive URL, try the download version
    if (imageUrl.includes('drive.google.com')) {
      const directUrl = getGoogleDriveDirectUrl(imageUrl, 'image');
      if (directUrl) {
        const retryResponse = await fetch(directUrl, {
          mode: 'cors',
          credentials: 'omit',
        });
        if (retryResponse.ok) {
          return await retryResponse.blob();
        }
      }
    }

    return null;
  } catch (error) {
    console.warn('Failed to fetch image:', error);
    return null;
  }
}

/**
 * Create an object URL from fetched blob (saves server memory)
 */
export async function createImageObjectUrl(imageUrl: string): Promise<string | null> {
  try {
    const blob = await fetchImageAsBlob(imageUrl);
    if (blob) {
      return URL.createObjectURL(blob);
    }
    return null;
  } catch (error) {
    console.error('Failed to create object URL:', error);
    return null;
  }
}

/**
 * Check if a URL is a Google Drive link
 */
export function isGoogleDriveUrl(url: string): boolean {
  return /drive\.google\.com|drive-thirdparty\.googleusercontent\.com/.test(url);
}

/**
 * Get optimized video URL for Google Drive
 * Returns a preview or optimized stream URL
 */
export function getGoogleDriveVideoUrl(url: string): string | null {
  const fileId = extractGoogleDriveFileId(url);
  if (!fileId) return null;

  // For video previews, we can use the webViewLink
  // This creates an embed URL that can be used in iframes
  return `https://drive.google.com/file/d/${fileId}/preview`;
}

/**
 * Create an iframe embed URL for Google Drive videos/documents
 */
export function getGoogleDriveEmbedUrl(url: string): string | null {
  const fileId = extractGoogleDriveFileId(url);
  if (!fileId) return null;

  return `https://drive.google.com/file/d/${fileId}/preview`;
}

/**
 * For image posts, get the best URL based on whether it's Google Drive
 */
export function getOptimizedImageUrl(imageUrl: string): string {
  if (!imageUrl) return '';

  if (isGoogleDriveUrl(imageUrl)) {
    // Use thumbnail URL which doesn't have CORS issues
    const thumbnail = getGoogleDriveThumbnail(imageUrl, 'large');
    return thumbnail || imageUrl;
  }

  // Return original URL for non-Google Drive images
  return imageUrl;
}

/**
 * Get video stream URL (handles different sources)
 */
export function getOptimizedVideoUrl(videoUrl: string): string | { src: string; type: string }[] | null {
  if (!videoUrl) return null;

  if (isGoogleDriveUrl(videoUrl)) {
    // For Google Drive videos, return the preview URL
    // The browser can attempt to play this
    return getGoogleDriveVideoUrl(videoUrl) || videoUrl;
  }

  // For HLS/MP4/WebM, return as-is
  return videoUrl;
}

export function validateMediaUrl(url: string, type: 'image' | 'video' | 'any' = 'any'): MediaUrlValidationResult {
  const trimmed = url.trim();
  if (!trimmed) return { valid: true, normalizedUrl: '' };

  if (isGoogleDriveUrl(trimmed)) {
    const fileId = extractGoogleDriveFileId(trimmed);
    if (!fileId) {
      return {
        valid: false,
        message: 'Google Drive link is invalid. Use a share link like https://drive.google.com/file/d/<id>/view',
      };
    }

    if (type === 'image') {
      return { valid: true, normalizedUrl: getGoogleDriveThumbnail(trimmed, 'large') || trimmed };
    }
    if (type === 'video') {
      return { valid: true, normalizedUrl: getGoogleDriveVideoUrl(trimmed) || trimmed };
    }
    return { valid: true, normalizedUrl: trimmed };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, message: 'Please enter a valid URL.' };
  }

  if (!/^https?:$/.test(parsed.protocol)) {
    return { valid: false, message: 'Only http/https URLs are supported.' };
  }

  if (type === 'image') {
    // Image hosts often omit the file extension or use signed/query URLs.
    // The browser preview is the authoritative check for the response MIME type.
  }

  if (type === 'video') {
    const looksLikeVideo = /\.(mp4|webm|mov|m3u8|mkv|avi)(\?|$)/i.test(parsed.pathname + parsed.search)
      || /youtube\.com|youtu\.be|vimeo\.com|dailymotion\.com|dai\.ly/i.test(parsed.hostname);
    if (!looksLikeVideo) {
      return {
        valid: false,
        message: 'Video URL should point to a playable video file or supported video platform link.',
      };
    }
  }

  return { valid: true, normalizedUrl: trimmed };
}

/**
 * Utility to clean up object URLs to prevent memory leaks
 */
export function revokeObjectUrl(url: string): void {
  if (url && url.startsWith('blob:')) {
    URL.revokeObjectURL(url);
  }
}
