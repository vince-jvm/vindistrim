import { useState, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { UnifiedVideoStorage, type VideoMetadata, type VideoRecord } from '@/lib/unified-video-storage';

export interface UseVideoUploadOptions {
  onSuccess?: (record: VideoRecord) => void;
  onError?: (error: Error) => void;
  onProgress?: (progress: { loaded: number; total: number; percentage: number }) => void;
}

export interface VideoUploadState {
  isUploading: boolean;
  progress: number; // 0-100
  error: Error | null;
  uploadedVideo: VideoRecord | null;
}

/**
 * Hook for uploading videos to unified storage
 * Handles both file uploads and URL-based uploads
 */
export function useVideoUpload(options?: UseVideoUploadOptions) {
  const { user } = useAuth();
  const [state, setState] = useState<VideoUploadState>({
    isUploading: false,
    progress: 0,
    error: null,
    uploadedVideo: null,
  });

  /**
   * Upload video from File or Blob
   */
  const uploadVideoBlob = useCallback(
    async (
      blob: Blob,
      metadata: Omit<VideoMetadata, 'uploadedBy' | 'uploadedAt' | 'fileSize'>,
      customFileName?: string
    ) => {
      if (!user?.id) {
        const error = new Error('User must be authenticated to upload videos');
        setState((s) => ({ ...s, error }));
        options?.onError?.(error);
        return null;
      }

      setState((s) => ({ ...s, isUploading: true, error: null, progress: 0 }));

      try {
        const fullMetadata: VideoMetadata = {
          ...metadata,
          uploadedBy: user.id,
          uploadedAt: new Date(),
          fileSize: blob.size,
        };

        const record = await UnifiedVideoStorage.uploadVideo(
          blob,
          fullMetadata,
          customFileName,
          (fraction) => setState((s) => ({ ...s, progress: Math.round(fraction * 100) })),
        );
        setState((s) => ({
          ...s,
          isUploading: false,
          progress: 100,
          uploadedVideo: record,
          error: null,
        }));

        options?.onSuccess?.(record);
        return record;
      } catch (err: any) {
        const error = err instanceof Error ? err : new Error(String(err));
        setState((s) => ({
          ...s,
          isUploading: false,
          error,
          progress: 0,
        }));
        options?.onError?.(error);
        return null;
      }
    },
    [user?.id, options]
  );

  /**
   * Upload video from File input
   */
  const uploadVideoFile = useCallback(
    async (
      file: File,
      metadata: Omit<VideoMetadata, 'uploadedBy' | 'uploadedAt' | 'fileSize' | 'mimeType'>,
      customFileName?: string
    ) => {
      return uploadVideoBlob(
        file,
        {
          ...metadata,
          mimeType: file.type || 'video/mp4',
        },
        customFileName || file.name
      );
    },
    [uploadVideoBlob]
  );

  /**
   * Upload video from URL
   */
  const uploadVideoUrl = useCallback(
    async (
      videoUrl: string,
      metadata: Omit<VideoMetadata, 'uploadedBy' | 'uploadedAt' | 'fileSize'>,
      customFileName?: string
    ) => {
      if (!user?.id) {
        const error = new Error('User must be authenticated to upload videos');
        setState((s) => ({ ...s, error }));
        options?.onError?.(error);
        return null;
      }

      setState((s) => ({ ...s, isUploading: true, error: null, progress: 50 }));

      try {
        const fullMetadata: VideoMetadata = {
          ...metadata,
          uploadedBy: user.id,
          uploadedAt: new Date(),
          fileSize: 0, // Will be updated after fetch
        };

        const record = await UnifiedVideoStorage.uploadVideoFromUrl(videoUrl, fullMetadata, customFileName);

        setState((s) => ({
          ...s,
          isUploading: false,
          progress: 100,
          uploadedVideo: record,
          error: null,
        }));

        options?.onSuccess?.(record);
        return record;
      } catch (err: any) {
        const error = err instanceof Error ? err : new Error(String(err));
        setState((s) => ({
          ...s,
          isUploading: false,
          error,
          progress: 0,
        }));
        options?.onError?.(error);
        return null;
      }
    },
    [user?.id, options]
  );

  /**
   * Reset upload state
   */
  const resetUpload = useCallback(() => {
    setState({
      isUploading: false,
      progress: 0,
      error: null,
      uploadedVideo: null,
    });
  }, []);

  return {
    ...state,
    uploadVideoBlob,
    uploadVideoFile,
    uploadVideoUrl,
    resetUpload,
  };
}

/**
 * Hook for managing video library (listing, deleting, etc.)
 */
export function useVideoLibrary(userId: string | undefined) {
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  /**
   * Load user's videos
   */
  const loadVideos = useCallback(
    async (options?: {
      limit?: number;
      offset?: number;
      source?: VideoMetadata['source'];
    }) => {
      if (!userId) return;

      setIsLoading(true);
      setError(null);

      try {
        const records = await UnifiedVideoStorage.listUserVideos(userId, options);
        setVideos(records);
      } catch (err: any) {
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);
        setVideos([]);
      } finally {
        setIsLoading(false);
      }
    },
    [userId]
  );

  /**
   * Delete a video
   */
  const deleteVideo = useCallback(
    async (videoId: string) => {
      if (!userId) return false;

      try {
        const success = await UnifiedVideoStorage.deleteVideo(videoId, userId);
        if (success) {
          setVideos((prev) => prev.filter((v) => v.id !== videoId));
        }
        return success;
      } catch (err: any) {
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);
        return false;
      }
    },
    [userId]
  );

  /**
   * Update video metadata
   */
  const updateVideoMetadata = useCallback(
    async (
      videoId: string,
      updates: Partial<Pick<VideoMetadata, 'title' | 'description'>>
    ) => {
      if (!userId) return false;

      try {
        const success = await UnifiedVideoStorage.updateVideoMetadata(videoId, userId, updates);
        if (success) {
          setVideos((prev) =>
            prev.map((v) =>
              v.id === videoId
                ? {
                    ...v,
                    metadata: { ...v.metadata, ...updates },
                    updatedAt: new Date(),
                  }
                : v
            )
          );
        }
        return success;
      } catch (err: any) {
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);
        return false;
      }
    },
    [userId]
  );

  /**
   * Get storage usage for user
   */
  const getStorageUsage = useCallback(async () => {
    if (!userId) return null;

    try {
      return await UnifiedVideoStorage.getUserStorageUsage(userId);
    } catch (err: any) {
      const error = err instanceof Error ? err : new Error(String(err));
      setError(error);
      return null;
    }
  }, [userId]);

  return {
    videos,
    isLoading,
    error,
    loadVideos,
    deleteVideo,
    updateVideoMetadata,
    getStorageUsage,
  };
}
