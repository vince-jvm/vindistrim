/**
 * Video Processor Service
 * Handles real-time video processing for live streams and uploads
 * Integrates frame extraction, YOLO detection, tracking, and analytics
 */

import { supabase } from './supabase';
import { VideoFrameExtractor } from './frame-extractor';
import type { FrameDetections } from './detection-tracker';
import { ObjectDetectorAndTracker } from './detection-tracker';
import { AnalyticsEngine, type MatchAnalytics, type PlayerAnalytics } from './analytics-engine';
import { EventDetector } from './event-detector';
import { CoordinateMapper } from './coordinate-mapper';
import { VisualizationService } from './visualization-service';
import { HighlightGenerator } from './highlight-generator';

export interface ProcessingConfig {
  fps: number; // Frames per second to extract
  resolution: string; // '720p' | '1080p' | '1440p'
  detectionModel: 'nano' | 'small' | 'medium' | 'large' | 'xlarge';
  enableTracking: boolean;
  enableAnalytics: boolean;
  enableEvents: boolean;
  enableHeatmaps: boolean;
  enableHighlights: boolean;
  updateIntervalMs: number; // Real-time result update interval
}

export interface ProcessingResult {
  frameIndex: number;
  timestamp: number;
  detections: any[];
  trackedPlayers: any[];
  analytics?: any;
  events?: any[];
  heatmapData?: any;
}

export interface JobProgress {
  jobId: string;
  status: 'queued' | 'processing' | 'done' | 'failed';
  progress: number; // 0-100
  framesProcessed: number;
  totalFrames: number;
  currentMetrics?: any;
  error?: string;
}

const RESOLUTION_DIMENSIONS: Record<string, { width: number; height: number }> = {
  '720p': { width: 1280, height: 720 },
  '1080p': { width: 1920, height: 1080 },
  '1440p': { width: 2560, height: 1440 },
};

export class VideoProcessor {
  private extractor: VideoFrameExtractor;
  private detector: ObjectDetectorAndTracker;
  private analytics: AnalyticsEngine;
  private eventDetector: EventDetector;
  private mapper: CoordinateMapper;
  private visualizer: VisualizationService;
  private highlighter: HighlightGenerator;
  private config: ProcessingConfig;
  private isProcessing: boolean = false;
  private currentJobId: string | null = null;
  private progressCallbacks: Map<string, (progress: JobProgress) => void> = new Map();
  private abortSignal: AbortSignal | null = null;

  constructor(config: Partial<ProcessingConfig> = {}) {
    this.config = {
      fps: 10,
      resolution: '1080p',
      detectionModel: 'medium',
      enableTracking: true,
      enableAnalytics: true,
      enableEvents: true,
      enableHeatmaps: true,
      enableHighlights: true,
      updateIntervalMs: 1000,
      ...config,
    };

    // Initialize all services
    this.extractor = new VideoFrameExtractor({
      matchId: 'pending',
      source: 'upload',
      fps: this.config.fps,
      resolution: RESOLUTION_DIMENSIONS[this.config.resolution] || RESOLUTION_DIMENSIONS['1080p'],
      format: 'jpg',
      compressionQuality: 85,
    });

    this.detector = new ObjectDetectorAndTracker({
      model: this.config.detectionModel,
      updateTracking: this.config.enableTracking,
    });

    this.analytics = new AnalyticsEngine();
    this.eventDetector = new EventDetector();
    this.mapper = new CoordinateMapper();
    this.visualizer = new VisualizationService();
    this.highlighter = new HighlightGenerator();
  }

  /**
   * Process video from a URL or stream source
   */
  async processVideo(
    jobId: string,
    videoSource: string,
    sourceType: 'upload' | 'gdrive' | 'youtube' | 'facebook' | 'url' | 'stream',
    options?: { onProgress?: (progress: JobProgress) => void }
  ): Promise<string> {
    try {
      this.currentJobId = jobId;
      this.isProcessing = true;

      if (options?.onProgress) {
        this.progressCallbacks.set(jobId, options.onProgress);
      }

      // Update job status to processing
      await this.updateJobStatus(jobId, 'processing', 0);

      // Get actual video URL based on source type
      const videoUrl = await this.resolveVideoUrl(videoSource, sourceType);
      if (!videoUrl) {
        throw new Error(`Could not resolve video URL for source: ${sourceType}`);
      }

      // Extract frames from the video
      const frames = await this.extractFramesFromVideo(videoUrl, jobId);
      if (!frames || frames.length === 0) {
        throw new Error('No frames extracted from video');
      }

      // Process frames and collect results
      const analysisResults = await this.processFrames(frames, jobId);

      // Generate final report
      const reportId = await this.generateAnalysisReport(jobId, analysisResults);

      // Update job with success
      await this.updateJobStatus(jobId, 'done', 100, reportId);

      return reportId;
    } catch (error: any) {
      console.error('Video processing failed:', error);
      await this.updateJobStatus(jobId, 'failed', 0, undefined, error.message);
      throw error;
    } finally {
      this.isProcessing = false;
      this.currentJobId = null;
    }
  }

  /**
   * Process video stream in real-time
   */
  async processLiveStream(
    streamId: string,
    rtmpUrl: string,
    durationSeconds?: number,
    options?: { onProgress?: (progress: JobProgress) => void; onFrame?: (result: ProcessingResult) => void }
  ): Promise<void> {
    try {
      this.isProcessing = true;

      // Create a streaming analysis job in the database
      const { data: jobRecord, error: jobError } = await supabase
        .from('video_analysis_jobs')
        .insert([{
          stream_id: streamId,
          video_source: rtmpUrl,
          source_type: 'stream',
          mode: 'analysis',
          status: 'processing',
        }])
        .select()
        .single();

      if (jobError) throw jobError;

      const dbJobId = jobRecord.id;
      this.currentJobId = dbJobId;
      if (options?.onProgress) this.progressCallbacks.set(dbJobId, options.onProgress);

      this.extractor = new VideoFrameExtractor({
        matchId: streamId,
        source: 'rtmp',
        url: rtmpUrl,
        fps: this.config.fps,
        resolution: RESOLUTION_DIMENSIONS[this.config.resolution] || RESOLUTION_DIMENSIONS['1080p'],
        format: 'jpg',
        compressionQuality: 85,
      });
      const extractedFrames = await this.extractor.extractFrames(undefined, durationSeconds);
      if (extractedFrames.length === 0) throw new Error('No frames extracted from the live stream');
      await this.processFrames(
        extractedFrames.map((frame) => frame.data),
        dbJobId,
        options?.onFrame,
      );

      // Generate final report
      await this.generateStreamAnalysisReport(dbJobId, streamId);

      // Update job status to done
      await this.updateJobStatus(dbJobId, 'done', 100);
    } catch (error: any) {
      console.error('Live stream processing failed:', error);
      if (this.currentJobId) {
        await this.updateJobStatus(this.currentJobId, 'failed', 0, undefined, error.message);
      }
      throw error;
    } finally {
      this.isProcessing = false;
      this.currentJobId = null;
    }
  }

  /**
   * Process extracted frames
   */
  private async processFrames(
    frames: Blob[],
    jobId: string,
    onFrame?: (result: ProcessingResult) => void,
  ): Promise<ProcessingResult[]> {
    const results: ProcessingResult[] = [];
    const totalFrames = frames.length;

    for (let i = 0; i < frames.length; i++) {
      try {
        // Convert blob to image data
        const frameData = await this.blobToImageData(frames[i]);

        // Run detection
        const frameDetections = await this.detector.detectFrame(
          frameData,
          i,
          (i / this.config.fps) * 1000,
        );

        // Run analytics
        this.analytics.processFrame(frameDetections);

        // Detect events
        const events = this.eventDetector.processFrame(frameDetections);

        // Generate heatmaps if enabled
        let heatmapData;
        if (this.config.enableHeatmaps) {
          heatmapData = this.visualizer.generateMovementHeatmap(
            {
              matchId: jobId,
              frameHistory: [frameDetections],
            }
          );
        }

        const result: ProcessingResult = {
          frameIndex: i,
          timestamp: i / this.config.fps, // Convert frame index to seconds
          detections: frameDetections.detections,
          trackedPlayers: this.detector.getTrackedObjects(),
          analytics: Array.from(this.analytics.getMatchAnalytics().players.values()),
          events,
          heatmapData,
        };

        results.push(result);
        onFrame?.(result);

        // Store frame result
        await this.storeFrameResult(jobId, result);

        // Update progress
        const progress = Math.round(((i + 1) / totalFrames) * 100);
        await this.updateJobStatus(jobId, 'processing', progress);

        if (this.progressCallbacks.has(jobId)) {
          this.progressCallbacks.get(jobId)!({
            jobId,
            status: 'processing',
            progress,
            framesProcessed: i + 1,
            totalFrames,
            currentMetrics: Array.from(this.analytics.getMatchAnalytics().players.values()),
          });
        }
      } catch (frameError) {
        const message = frameError instanceof Error ? frameError.message : String(frameError);
        throw new Error(`Failed to process video frame ${i}: ${message}`);
      }
    }

    if (results.length === 0) {
      throw new Error('No video frames could be processed.');
    }

    return results;
  }

  /**
   * Extract frames from video source
   */
  private async extractFramesFromVideo(videoUrl: string, jobId: string): Promise<Blob[]> {
    const response = await fetch(videoUrl);
    if (!response.ok) {
      throw new Error(`Could not download video for analysis: ${response.status} ${response.statusText}`);
    }

    const videoBlob = await response.blob();
    const videoFile = new File([videoBlob], `analysis-${jobId}.mp4`, {
      type: videoBlob.type || 'video/mp4',
    });
    const extractedFrames = await this.extractor.extractFrames(videoFile);
    return extractedFrames.map((frame) => frame.data);
  }

  /**
   * Resolve video URL from different sources
   */
  private async resolveVideoUrl(source: string, sourceType: string): Promise<string | null> {
    try {
      switch (sourceType) {
        case 'upload': {
          // Already a Supabase storage URL
          return source;
        }
        case 'gdrive': {
          // Convert Google Drive share link to direct download
          const fileId = source.match(/[\\?&]id=([^&]+)/)?.[1];
          if (fileId) {
            return `https://drive.google.com/uc?export=download&id=${fileId}`;
          }
          break;
        }
        case 'youtube': {
          // YouTube videos would need special handling (yt-dlp, etc.)
          // For MVP, return the source as-is
          return source;
        }
        case 'facebook': {
          // Facebook videos would need API access
          return source;
        }
        case 'url':
        case 'stream': {
          // Direct URL or RTMP stream
          return source;
        }
      }
    } catch (error) {
      console.error('Error resolving video URL:', error);
    }

    return null;
  }

  /**
   * Store frame-level results in database
   */
  private async storeFrameResult(jobId: string, result: ProcessingResult): Promise<void> {
    try {
      // Store in a frame_analysis table or within the job record
      // This allows real-time querying of results
      const { error } = await supabase.from('frame_storage').insert([{
        job_id: jobId,
        frame_index: result.frameIndex,
        timestamp: result.timestamp,
        detections: result.detections,
        tracked_players: result.trackedPlayers,
        analytics: result.analytics,
        events: result.events,
      }]);

      if (error) {
        console.warn('Could not store frame result:', error);
      }
    } catch (error) {
      console.warn('Frame storage error:', error);
    }
  }

  /**
   * Generate complete analysis report
   */
  private async generateAnalysisReport(jobId: string, results: ProcessingResult[]): Promise<string> {
    let matchId: string | null = null;
    try {
      const analytics = this.analytics.getMatchAnalytics();
      const playerMetrics = Array.from(analytics.players.values());

      // Generate heatmaps
      const movementHeatmap = this.visualizer.generateMovementHeatmap(
        {
          matchId: jobId,
          frameHistory: this.toFrameHistory(results),
        }
      );
      const attackingHeatmap = this.visualizer.generateAttackingHeatmap(
        {
          matchId: jobId,
          frameHistory: this.toFrameHistory(results),
        }
      );

      // Collect all events
      const allEvents = results
        .flatMap((r) => r.events || [])
        .sort((a, b) => a.timestamp - b.timestamp);

      // Generate highlights
      const bestClips = this.highlighter.selectBestClips(allEvents);

      // Compile report
      const report = {
        generatedAt: new Date().toISOString(),
        summary: `Analysis of ${results.length} frames completed successfully`,
        totalFrames: results.length,
        duration: (results.length / this.config.fps),
        teamMetrics: { home: analytics.home, away: analytics.away },
        playerMetrics,
        events: allEvents,
        heatmaps: {
          movement: movementHeatmap,
          attacking: attackingHeatmap,
        },
        highlights: bestClips,
        detectionStats: {
          totalDetections: results.reduce((sum, r) => sum + r.detections.length, 0),
          averageDetectionsPerFrame: Math.round(
            results.reduce((sum, r) => sum + r.detections.length, 0) / results.length
          ),
        },
      };

      const { data: job, error: jobError } = await supabase
        .from('video_analysis_jobs')
        .select('video_id,stream_id')
        .eq('id', jobId)
        .single();
      if (jobError) throw jobError;

      matchId = job.stream_id || job.video_id || jobId;
      await this.persistPlayerMetrics(matchId, analytics, results.length);

      // Store report in database
      const { data, error } = await supabase
        .from('video_analysis_reports')
        .insert([{
          video_id: job.video_id,
          report,
          summary: report.summary,
        }])
        .select()
        .single();

      if (error) throw error;

      return data.id;
    } catch (error) {
      console.error('Report generation failed:', error);
      if (matchId) await this.markPlayerAnalysisFailed(matchId);
      throw error;
    }
  }

  /**
   * Generate stream analysis report
   */
  private async generateStreamAnalysisReport(jobId: string, streamId: string): Promise<void> {
    try {
      const analytics = this.analytics.getMatchAnalytics();
      const playerMetrics = Array.from(analytics.players.values());
      // Similar to generateAnalysisReport but for live streams
      const report = {
        generatedAt: new Date().toISOString(),
        streamId,
        playerMetrics,
        teamMetrics: { home: analytics.home, away: analytics.away },
      };

      await this.persistPlayerMetrics(streamId, analytics, this.analytics.getFrameCount());

      const { error } = await supabase
        .from('video_analysis_reports')
        .insert([{ report, video_id: null, summary: 'Stream Analysis Report' }]);
      if (error) throw error;
    } catch (error) {
      console.error('Stream report generation failed:', error);
      await this.markPlayerAnalysisFailed(streamId);
      throw error;
    }
  }

  private toFrameHistory(results: ProcessingResult[]): FrameDetections[] {
    return results.map((result) => ({
      frameNumber: result.frameIndex,
      timestamp: result.timestamp * 1000,
      frameWidth: 1920,
      frameHeight: 1080,
      detections: result.detections as FrameDetections['detections'],
      processingTimeMs: 0,
    }));
  }

  private async persistPlayerMetrics(
    matchId: string,
    analytics: MatchAnalytics,
    totalFrames: number,
  ): Promise<void> {
    const now = new Date().toISOString();
    const { error: matchError } = await supabase
      .from('match_analytics')
      .upsert({
        match_id: matchId,
        home_team_id: null,
        away_team_id: null,
        home_team_metrics: analytics.home,
        away_team_metrics: analytics.away,
        total_frames: totalFrames,
        analysis_status: 'processing',
        analyzed_at: now,
        updated_at: now,
      }, { onConflict: 'match_id' });
    if (matchError) throw matchError;

    const rows = Array.from(analytics.players.values()).map((player: PlayerAnalytics) => ({
      match_id: matchId,
      track_id: player.trackId,
      distance_covered: player.distanceCovered,
      max_speed: player.maxSpeed,
      avg_speed: player.avgSpeed,
      sprint_count: player.sprintCount,
      sprint_distance: player.sprintDistance,
      acceleration: player.maxAcceleration,
      decelerations: player.decelerationCount,
      touches: player.ballTouches,
      high_intensity_events: player.sprintCount,
      recovery_periods: 0,
      physical_score: player.physicalScore ?? null,
      technical_score: player.technicalScore ?? null,
      tactical_score: player.tacticalScore ?? null,
      mental_score: player.mentalScore ?? null,
      dna_score: player.dnaScore ?? null,
      profile_stats: player,
    }));

    if (rows.length === 0) {
      throw new Error('Analysis completed without tracked player metrics.');
    }

    const { error: playersError } = await supabase
      .from('player_metrics')
      .upsert(rows, { onConflict: 'match_id,track_id' });
    if (playersError) throw playersError;

    const { error: completionError } = await supabase
      .from('match_analytics')
      .update({ analysis_status: 'completed', updated_at: new Date().toISOString() })
      .eq('match_id', matchId);
    if (completionError) throw completionError;
  }

  private async markPlayerAnalysisFailed(matchId: string): Promise<void> {
    const { error } = await supabase
      .from('match_analytics')
      .update({ analysis_status: 'failed', updated_at: new Date().toISOString() })
      .eq('match_id', matchId);
    if (error) {
      console.error('Could not mark player analysis as failed:', error);
    }
  }

  /**
   * Update job status in database
   */
  private async updateJobStatus(
    jobId: string,
    status: 'queued' | 'processing' | 'done' | 'failed',
    progress: number,
    resultId?: string,
    error?: string
  ): Promise<void> {
    try {
      const { error } = await supabase
        .from('video_analysis_jobs')
        .update({
          status,
          progress,
          result_id: resultId,
          error_text: error,
          updated_at: new Date().toISOString(),
        })
        .eq('id', jobId);
      if (error) throw error;
    } catch (error) {
      console.error('Could not update video analysis job status:', error);
      throw error;
    }
  }

  /**
   * Convert blob to image data
   */
  private async blobToImageData(blob: Blob): Promise<ImageData> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Could not get canvas context'));
            return;
          }
          ctx.drawImage(img, 0, 0);
          resolve(ctx.getImageData(0, 0, img.width, img.height));
        };
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = reader.result as string;
      };
      reader.onerror = () => reject(new Error('File read failed'));
      reader.readAsDataURL(blob);
    });
  }

  /**
   * Abort current processing
   */
  abort(): void {
    this.isProcessing = false;
  }

  /**
   * Get current processing status
   */
  isCurrentlyProcessing(): boolean {
    return this.isProcessing;
  }
}

// Factory function
export function createVideoProcessor(config?: Partial<ProcessingConfig>): VideoProcessor {
  return new VideoProcessor(config);
}
