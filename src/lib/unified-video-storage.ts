import { supabase } from '@/lib/supabase';
import { uploadVideoResumable } from '@/lib/resumable-video-upload';

/**
 * Unified Video Storage Service
 * Consolidates all video uploads (user uploads, stream recordings, etc.) to a single bucket
 * with organized structure and metadata tracking
 */

export interface VideoMetadata {
  title: string;
  description?: string;
  duration?: number; // seconds
  resolution?: string; // '1080p', '720p', etc.
  fileSize: number; // bytes
  mimeType: string;
  sport_type?: string;
  venue?: string;
  uploadedBy: string; // user_id
  uploadedAt: Date;
  source: 'user_upload' | 'stream_recording' | 'rtmp_stream' | 'live_broadcast';
  streamId?: string; // if from stream
  channelId?: string;
  isProcessed?: boolean;
}

export interface VideoRecord {
  id: string;
  userId: string;
  fileName: string;
  storagePath: string;
  publicUrl: string;
  metadata: VideoMetadata;
  createdAt: Date;
  updatedAt: Date;
}

const BUCKET_NAME = 'channel-videos'; // Single unified bucket
const STORAGE_VERSION = '2.0'; // For future migrations

const SOURCES: VideoMetadata['source'][] = ['user_upload', 'stream_recording', 'rtmp_stream', 'live_broadcast'];

// Works for rows with or without the optional media-metadata columns.
function resolveStoragePath(row: any): string {
  if (row.storage_path) return row.storage_path;
  const url: string = row.video_url || '';
  const marker = `/${BUCKET_NAME}/`;
  const index = url.indexOf(marker);
  return index >= 0 ? decodeURIComponent(url.slice(index + marker.length).split('?')[0]) : '';
}

function resolveSource(storagePath: string): VideoMetadata['source'] {
  const segment = storagePath.split('/')[2];
  return SOURCES.find((source) => source === segment) || 'user_upload';
}

function rowToRecord(row: any): VideoRecord {
  const storagePath = resolveStoragePath(row);
  return {
    id: row.id,
    userId: row.user_id,
    fileName: storagePath.split('/').pop() || '',
    storagePath,
    publicUrl: row.video_url || '',
    metadata: {
      title: row.title,
      description: row.description || undefined,
      duration: row.duration || undefined,
      fileSize: row.file_size_bytes || 0,
      mimeType: row.mime_type || 'video/mp4',
      uploadedBy: row.user_id,
      uploadedAt: new Date(row.uploaded_at || row.created_at),
      source: resolveSource(storagePath),
      isProcessed: true,
    },
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at || row.created_at),
  };
}

export class UnifiedVideoStorage {
  /**
   * Generate organized storage path
   * Format: videos/{userId}/{source}/{YYYY-MM-DD}/{fileName}
   */
  private static generateStoragePath(
    userId: string,
    source: VideoMetadata['source'],
    fileName: string
  ): string {
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    return `videos/${userId}/${source}/${today}/${fileName}`;
  }

  /**
   * Generate unique file name
   */
  private static generateFileName(
    title: string,
    mimeType: string,
    timestamp = Date.now()
  ): string {
    const ext = mimeType.includes('mp4') ? 'mp4' : mimeType.includes('webm') ? 'webm' : 'bin';
    const sanitized = title
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/, '')
      .substring(0, 50);
    return `${sanitized}_${timestamp}.${ext}`;
  }

  /**
   * Upload video from blob/file
   * Handles both user uploads and stream recordings
   */
  static async uploadVideo(
    blob: Blob,
    metadata: VideoMetadata,
    customFileName?: string,
    onProgress?: (fraction: number) => void,
  ): Promise<VideoRecord> {
    try {
      // Validate inputs
      if (!metadata.uploadedBy) throw new Error('uploadedBy (userId) is required');
      if (blob.size === 0) throw new Error('Video file is empty');
      if (!metadata.mimeType) throw new Error('mimeType is required');

      // Generate file name
      const fileName = customFileName || UnifiedVideoStorage.generateFileName(
        metadata.title || 'video',
        metadata.mimeType
      );

      // Generate storage path
      const storagePath = UnifiedVideoStorage.generateStoragePath(
        metadata.uploadedBy,
        metadata.source,
        fileName
      );

      // Upload to Supabase Storage
      await uploadVideoResumable(BUCKET_NAME, storagePath, blob, {
        contentType: metadata.mimeType,
        onProgress,
      });

      // Get public URL
      const { data: urlData } = supabase.storage
        .from(BUCKET_NAME)
        .getPublicUrl(storagePath);

      const publicUrl = urlData?.publicUrl || '';

      // Create database record for metadata tracking. Only columns that exist on channel_videos are written;
      // the recording source is encoded in storage_path (videos/{userId}/{source}/...).
      const coreRow = {
        channel_id: metadata.channelId ?? null,
        user_id: metadata.uploadedBy,
        title: metadata.title,
        description: metadata.description ?? null,
        video_url: publicUrl,
        category: 'general',
        duration: Math.round(metadata.duration || 0),
        uploaded_by: metadata.source === 'stream_recording' ? 'Stream Recorder' : null,
      };
      let { data: dbData, error: dbError } = await supabase
        .from('channel_videos')
        .insert([{
          ...coreRow,
          storage_path: storagePath,
          file_size_bytes: blob.size,
          mime_type: metadata.mimeType,
          upload_status: 'ready',
          uploaded_at: new Date().toISOString(),
        }])
        .select()
        .single();

      // Databases without the media-metadata columns still accept the core row.
      if (dbError && /column|schema cache/i.test(dbError.message)) {
        ({ data: dbData, error: dbError } = await supabase
          .from('channel_videos')
          .insert([coreRow])
          .select()
          .single());
      }

      if (dbError) {
        console.warn('[UnifiedVideoStorage] DB record creation failed:', dbError);
        // Storage succeeded but metadata tracking failed - still return success
        // The video is safe in Supabase Storage
      }

      return {
        id: dbData?.id || `local_${Date.now()}`,
        userId: metadata.uploadedBy,
        fileName,
        storagePath,
        publicUrl,
        metadata,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    } catch (err: any) {
      console.error('[UnifiedVideoStorage] Upload failed:', err);
      throw new Error(`Video upload failed: ${err.message}`);
    }
  }

  /**
   * Upload video from URL (for external sources)
   */
  static async uploadVideoFromUrl(
    videoUrl: string,
    metadata: VideoMetadata,
    customFileName?: string
  ): Promise<VideoRecord> {
    try {
      const response = await fetch(videoUrl);
      if (!response.ok) throw new Error(`Failed to fetch video: ${response.statusText}`);

      const blob = await response.blob();
      return UnifiedVideoStorage.uploadVideo(blob, metadata, customFileName);
    } catch (err: any) {
      console.error('[UnifiedVideoStorage] URL upload failed:', err);
      throw new Error(`URL upload failed: ${err.message}`);
    }
  }

  /**
   * Get video metadata from database
   */
  static async getVideoMetadata(videoId: string): Promise<VideoRecord | null> {
    try {
      const { data, error } = await supabase
        .from('channel_videos')
        .select('*')
        .eq('id', videoId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null; // Not found
        throw error;
      }

      return rowToRecord(data);
    } catch (err: any) {
      console.error('[UnifiedVideoStorage] Get metadata failed:', err);
      return null;
    }
  }

  /**
   * List user's videos
   */
  static async listUserVideos(
    userId: string,
    options?: {
      limit?: number;
      offset?: number;
      source?: VideoMetadata['source'];
    }
  ): Promise<VideoRecord[]> {
    try {
      const { data, error } = await supabase
        .from('channel_videos')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(options?.source ? 200 : (options?.offset || 0) + (options?.limit || 1000));

      if (error) throw error;

      // The source lives in storage_path, so it is filtered here rather than in SQL.
      let records = (data || []).map(rowToRecord);
      if (options?.source) {
        records = records.filter((record) => record.metadata.source === options.source);
      }
      const start = options?.offset || 0;
      return records.slice(start, options?.limit ? start + options.limit : undefined);
    } catch (err: any) {
      console.error('[UnifiedVideoStorage] List videos failed:', err);
      return [];
    }
  }

  /**
   * Delete video (from storage and database)
   */
  static async deleteVideo(videoId: string, userId: string): Promise<boolean> {
    try {
      // Get video record
      const video = await UnifiedVideoStorage.getVideoMetadata(videoId);
      if (!video) return false;

      // Verify ownership
      if (video.userId !== userId) {
        throw new Error('Unauthorized: Cannot delete another user\'s video');
      }

      // Delete from storage
      const { error: storageError } = await supabase.storage
        .from(BUCKET_NAME)
        .remove([video.storagePath]);

      if (storageError) console.warn('[UnifiedVideoStorage] Storage deletion issue:', storageError);

      // Delete from database
      const { error: dbError } = await supabase
        .from('channel_videos')
        .delete()
        .eq('id', videoId)
        .eq('user_id', userId);

      if (dbError) throw dbError;

      return true;
    } catch (err: any) {
      console.error('[UnifiedVideoStorage] Delete failed:', err);
      return false;
    }
  }

  /**
   * Get storage usage for user
   */
  static async getUserStorageUsage(userId: string): Promise<{
    totalBytes: number;
    videoCount: number;
    breakdown: Record<string, { count: number; bytes: number }>;
  }> {
    try {
      const { data, error } = await supabase
        .from('channel_videos')
        .select('*')
        .eq('user_id', userId);

      if (error) throw error;

      const breakdown: Record<string, { count: number; bytes: number }> = {};
      let totalBytes = 0;

      (data || []).map(rowToRecord).forEach((video) => {
        const source = video.metadata.source;
        if (!breakdown[source]) {
          breakdown[source] = { count: 0, bytes: 0 };
        }
        breakdown[source].count++;
        breakdown[source].bytes += video.metadata.fileSize || 0;
        totalBytes += video.metadata.fileSize || 0;
      });

      return {
        totalBytes,
        videoCount: data?.length || 0,
        breakdown,
      };
    } catch (err: any) {
      console.error('[UnifiedVideoStorage] Storage usage query failed:', err);
      return {
        totalBytes: 0,
        videoCount: 0,
        breakdown: {},
      };
    }
  }

  /**
   * Update video metadata (title, description, etc.)
   */
  static async updateVideoMetadata(
    videoId: string,
    userId: string,
    updates: Partial<Pick<VideoMetadata, 'title' | 'description'>>
  ): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('channel_videos')
        .update({
          ...(updates.title && { title: updates.title }),
          ...(updates.description && { description: updates.description }),
          updated_at: new Date().toISOString(),
        })
        .eq('id', videoId)
        .eq('user_id', userId);

      if (error) throw error;
      return true;
    } catch (err: any) {
      console.error('[UnifiedVideoStorage] Update metadata failed:', err);
      return false;
    }
  }

  /**
   * Mark video as processed (e.g., after analysis)
   */
  static async markAsProcessed(videoId: string): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('channel_videos')
        .update({
          upload_status: 'ready',
          updated_at: new Date().toISOString(),
        })
        .eq('id', videoId);

      if (error) throw error;
      return true;
    } catch (err: any) {
      console.error('[UnifiedVideoStorage] Mark processed failed:', err);
      return false;
    }
  }

  /**
   * Get video download URL (public or signed)
   */
  static async getVideoDownloadUrl(
    videoId: string,
    userId: string,
    expiresIn: number = 3600 // 1 hour default
  ): Promise<string | null> {
    try {
      const video = await UnifiedVideoStorage.getVideoMetadata(videoId);
      if (!video || video.userId !== userId) return null;

      const { data, error } = await supabase.storage
        .from(BUCKET_NAME)
        .createSignedUrl(video.storagePath, expiresIn);

      if (error) throw error;
      return data?.signedUrl || null;
    } catch (err: any) {
      console.error('[UnifiedVideoStorage] Get download URL failed:', err);
      return null;
    }
  }

  /**
   * Bulk upload videos
   */
  static async bulkUploadVideos(
    videos: Array<{
      blob: Blob;
      metadata: VideoMetadata;
      customFileName?: string;
    }>
  ): Promise<(VideoRecord | Error)[]> {
    return Promise.all(
      videos.map((video) =>
        UnifiedVideoStorage.uploadVideo(video.blob, video.metadata, video.customFileName).catch(
          (err) => err
        )
      )
    );
  }

  /**
   * Get bucket statistics
   */
  static async getBucketStatistics(): Promise<{
    totalVideos: number;
    totalBytes: number;
    averageSize: number;
    oldestVideo: Date | null;
    newestVideo: Date | null;
  }> {
    try {
      const { data, error } = await supabase
        .from('channel_videos')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const videos = data || [];
      const totalVideos = videos.length;
      const totalBytes = videos.reduce((sum, v) => sum + (v.file_size_bytes || 0), 0);

      return {
        totalVideos,
        totalBytes,
        averageSize: totalVideos > 0 ? totalBytes / totalVideos : 0,
        oldestVideo: videos.length > 0 ? new Date(videos[videos.length - 1].created_at) : null,
        newestVideo: videos.length > 0 ? new Date(videos[0].created_at) : null,
      };
    } catch (err: any) {
      console.error('[UnifiedVideoStorage] Statistics failed:', err);
      return {
        totalVideos: 0,
        totalBytes: 0,
        averageSize: 0,
        oldestVideo: null,
        newestVideo: null,
      };
    }
  }
}
