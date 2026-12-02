/**
 * Video Frame Extractor Service
 * Handles frame extraction from various video sources (RTMP, SRT, WebRTC, uploaded files)
 * Phase 1-2: Stream ingestion and frame extraction
 */

import { supabase } from '@/lib/supabase';

export interface FrameExtractionRequest {
  matchId: string;
  source: 'rtmp' | 'srt' | 'webrtc' | 'upload';
  url?: string;
  fps: number; // 10 for analysis, 25-30 for tracking
  resolution: { width: number; height: number };
  format: 'jpg' | 'png' | 'webp';
  compressionQuality: number; // 0-100
}

export interface ExtractionProgress {
  framesExtracted: number;
  totalFrames: number;
  progress: number; // 0-100
  currentFrame: number;
  fps: number;
  estimatedTimeRemaining: number; // seconds
}

export interface ExtractedFrame {
  frameNumber: number;
  timestamp: number; // milliseconds from start
  data: Blob;
  url?: string; // Storage URL
}

/**
 * Frame Extractor using FFmpeg via WebAssembly or Node.js backend
 */
export class VideoFrameExtractor {
  private matchId: string;
  private config: FrameExtractionRequest;
  private extractedFrames: Map<number, ExtractedFrame> = new Map();
  private progressCallback?: (progress: ExtractionProgress) => void;
  private isExtracting = false;
  private startTime = 0;
  private totalFramesExtracted = 0;

  constructor(config: FrameExtractionRequest) {
    this.matchId = config.matchId;
    this.config = config;
  }

  /**
   * Set progress callback
   */
  onProgress(callback: (progress: ExtractionProgress) => void): void {
    this.progressCallback = callback;
  }

  /**
   * Extract frames from video source
   * For production, this would call a backend service running FFmpeg
   */
  async extractFrames(videoFile?: File, duration?: number): Promise<ExtractedFrame[]> {
    if (this.isExtracting) {
      throw new Error('Frame extraction already in progress');
    }

    this.isExtracting = true;
    this.startTime = Date.now();
    this.totalFramesExtracted = 0;

    try {
      if (this.config.source === 'upload' && videoFile) {
        return await this.extractFromFile(videoFile, duration);
      } else if (this.config.source === 'rtmp' || this.config.source === 'srt') {
        return await this.extractFromStream(this.config.url!, duration);
      } else if (this.config.source === 'webrtc') {
        return await this.extractFromWebRTC(duration);
      }

      throw new Error(`Unsupported source: ${this.config.source}`);
    } finally {
      this.isExtracting = false;
    }
  }

  /**
   * Extract frames from uploaded video file
   */
  private async extractFromFile(file: File, duration?: number): Promise<ExtractedFrame[]> {
    const frames: ExtractedFrame[] = [];
    const video = document.createElement('video');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;

    return new Promise((resolve, reject) => {
      video.onloadedmetadata = async () => {
        try {
          const videoDuration = video.duration;
          const frameDuration = 1000 / this.config.fps; // milliseconds per frame
          const totalFrames = Math.floor(videoDuration * this.config.fps);

          canvas.width = this.config.resolution.width;
          canvas.height = this.config.resolution.height;

          let frameNumber = 0;
          const extractFrame = (time: number) => {
            if (time <= videoDuration) {
              video.currentTime = time;
            } else {
              // Extraction complete
              resolve(frames);
            }
          };

          video.onseeked = async () => {
            try {
              // Draw video frame to canvas
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

              // Convert canvas to blob
              const blob = await new Promise<Blob>((resolve) => {
                canvas.toBlob(
                  (blob) => resolve(blob!),
                  `image/${this.config.format}`,
                  this.config.compressionQuality / 100
                );
              });

              const timestamp = frameNumber / this.config.fps * 1000; // milliseconds

              const frame: ExtractedFrame = {
                frameNumber,
                timestamp,
                data: blob,
              };

              frames.push(frame);
              this.extractedFrames.set(frameNumber, frame);
              this.totalFramesExtracted++;

              // Report progress
              this.reportProgress(frameNumber + 1, totalFrames);

              // Extract next frame
              frameNumber++;
              const nextTime = frameNumber / this.config.fps;
              if (nextTime < videoDuration) {
                extractFrame(nextTime);
              } else {
                resolve(frames);
              }
            } catch (error) {
              reject(error);
            }
          };

          video.onerror = () => {
            reject(new Error('Video loading error'));
          };

          // Start extraction
          extractFrame(0);
        } catch (error) {
          reject(error);
        }
      };

      video.src = URL.createObjectURL(file);
    });
  }

  /**
   * Extract frames from RTMP/SRT stream
   * This requires a backend service running FFmpeg
   */
  private async extractFromStream(
    streamUrl: string,
    duration?: number
  ): Promise<ExtractedFrame[]> {
    // Call backend API to extract frames from stream
    const response = await fetch('/api/extract-frames', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        matchId: this.matchId,
        sourceUrl: streamUrl,
        fps: this.config.fps,
        resolution: this.config.resolution,
        format: this.config.format,
        quality: this.config.compressionQuality,
        duration,
      }),
    });

    if (!response.ok) {
      throw new Error(`Frame extraction failed: ${response.statusText}`);
    }

    const data = await response.json();
    return data.frames as ExtractedFrame[];
  }

  /**
   * Extract frames from WebRTC stream
   */
  private async extractFromWebRTC(duration?: number): Promise<ExtractedFrame[]> {
    const frames: ExtractedFrame[] = [];
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;

    canvas.width = this.config.resolution.width;
    canvas.height = this.config.resolution.height;

    // Get media stream
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      const video = document.createElement('video');
      video.srcObject = stream;
      video.play();

      const frameDuration = 1000 / this.config.fps;
      let frameNumber = 0;
      const maxFrames = Math.floor((duration || 60) * this.config.fps); // Default 60 seconds

      await new Promise((resolve) => {
        const extractInterval = setInterval(async () => {
          try {
            if (frameNumber >= maxFrames) {
              clearInterval(extractInterval);
              stream.getTracks().forEach((track) => track.stop());
              resolve(frames);
              return;
            }

            // Draw current frame
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

            // Convert to blob
            const blob = await new Promise<Blob>((resolve) => {
              canvas.toBlob(
                (blob) => resolve(blob!),
                `image/${this.config.format}`,
                this.config.compressionQuality / 100
              );
            });

            const frame: ExtractedFrame = {
              frameNumber,
              timestamp: frameNumber * frameDuration,
              data: blob,
            };

            frames.push(frame);
            this.totalFramesExtracted++;

            this.reportProgress(frameNumber + 1, maxFrames);
            frameNumber++;
          } catch (error) {
            console.error('Frame extraction error:', error);
            clearInterval(extractInterval);
            stream.getTracks().forEach((track) => track.stop());
            resolve(frames);
          }
        }, frameDuration);
      });

      return frames;
    } catch (error) {
      throw new Error(`WebRTC stream access denied: ${error}`);
    }
  }

  /**
   * Upload extracted frames to storage
   */
  async uploadFramesToStorage(frames: ExtractedFrame[]): Promise<ExtractedFrame[]> {
    const uploadedFrames: ExtractedFrame[] = [];

    for (const frame of frames) {
      try {
        const fileName = `matches/${this.matchId}/frames/frame_${String(frame.frameNumber).padStart(6, '0')}.${this.config.format}`;

        const { data, error } = await supabase.storage
          .from('video-frames')
          .upload(fileName, frame.data, {
            cacheControl: '3600',
            upsert: false,
          });

        if (error) throw error;

        // Get public URL
        const { data: urlData } = supabase.storage
          .from('video-frames')
          .getPublicUrl(fileName);

        const uploadedFrame: ExtractedFrame = {
          ...frame,
          url: urlData.publicUrl,
        };

        uploadedFrames.push(uploadedFrame);

        // Store metadata
        await supabase.from('frame_storage').insert({
          match_id: this.matchId,
          frame_number: frame.frameNumber,
          frame_timestamp: frame.timestamp / 1000, // Convert to seconds
          storage_path: fileName,
          storage_format: this.config.format,
          file_size: frame.data.size,
          resolution_width: this.config.resolution.width,
          resolution_height: this.config.resolution.height,
        });
      } catch (error) {
        console.error(`Failed to upload frame ${frame.frameNumber}:`, error);
      }
    }

    return uploadedFrames;
  }

  /**
   * Get extraction progress
   */
  getProgress(): ExtractionProgress {
    const elapsed = (Date.now() - this.startTime) / 1000; // seconds
    const fps = this.totalFramesExtracted / Math.max(elapsed, 0.1);
    const progress = this.totalFramesExtracted;

    return {
      framesExtracted: this.totalFramesExtracted,
      totalFrames: 0, // Would be set during extraction
      progress: Math.min(100, (this.totalFramesExtracted / 300) * 100), // Estimate
      currentFrame: this.totalFramesExtracted,
      fps,
      estimatedTimeRemaining: 0,
    };
  }

  /**
   * Report progress to callback
   */
  private reportProgress(current: number, total: number): void {
    if (!this.progressCallback) return;

    const elapsed = (Date.now() - this.startTime) / 1000; // seconds
    const fps = current / Math.max(elapsed, 0.1);
    const progress = (current / total) * 100;
    const estimatedRemaining = (total - current) / Math.max(fps, 1);

    this.progressCallback({
      framesExtracted: current,
      totalFrames: total,
      progress,
      currentFrame: current,
      fps,
      estimatedTimeRemaining: estimatedRemaining,
    });
  }

  /**
   * Cancel extraction
   */
  cancel(): void {
    this.isExtracting = false;
    this.extractedFrames.clear();
  }

  /**
   * Get extracted frames
   */
  getFrames(): ExtractedFrame[] {
    return Array.from(this.extractedFrames.values());
  }

  /**
   * Get frame by number
   */
  getFrame(frameNumber: number): ExtractedFrame | undefined {
    return this.extractedFrames.get(frameNumber);
  }

  /**
   * Clear all extracted frames
   */
  clear(): void {
    this.extractedFrames.clear();
    this.totalFramesExtracted = 0;
  }
}

/**
 * Factory function to create frame extractor
 */
export function createFrameExtractor(config: FrameExtractionRequest): VideoFrameExtractor {
  return new VideoFrameExtractor(config);
}
