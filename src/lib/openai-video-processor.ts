/**
 * Video Processing Integration with OpenAI Vision
 * Unified pipeline for academic content and sports analysis
 * 
 * Supports:
 * - Google Drive videos (frame extraction and analysis)
 * - YouTube videos
 * - Facebook videos
 * - Direct URLs
 * - Uploaded video files
 * - Live RTMP streams from streamer dashboard
 */

import { supabase } from './supabase';
import { visionService, VisionAnalysisResult } from './openai-vision-service';

export interface VideoSourceConfig {
  type: 'gdrive' | 'youtube' | 'facebook' | 'url' | 'upload' | 'stream';
  url: string;
  analysisType: 'academic' | 'sports' | 'auto';
  fps?: number; // Frames per second to extract (default: 2)
  maxDuration?: number; // Max seconds to process (default: unlimited)
}

export interface ProcessingJobConfig {
  jobId: string;
  videoSource: VideoSourceConfig;
  onProgress?: (progress: {
    status: 'processing' | 'done' | 'failed';
    progress: number;
    framesProcessed: number;
    totalFrames: number;
    currentFrame?: VisionAnalysisResult;
  }) => void;
  onFrameAnalyzed?: (result: VisionAnalysisResult) => void;
}

export class OpenAIVideoProcessor {
  /**
   * Resolve video URL based on source type
   */
  async resolveVideoUrl(sourceConfig: VideoSourceConfig): Promise<string> {
    switch (sourceConfig.type) {
      case 'gdrive':
        return this.extractGoogleDriveUrl(sourceConfig.url);
      case 'youtube':
        return this.extractYouTubeStreamUrl(sourceConfig.url);
      case 'facebook':
        return this.extractFacebookVideoUrl(sourceConfig.url);
      case 'url':
        return sourceConfig.url;
      case 'upload':
        return sourceConfig.url;
      case 'stream':
        return sourceConfig.url; // RTMP/HLS URL
      default:
        throw new Error(`Unknown source type: ${sourceConfig.type}`);
    }
  }

  /**
   * Extract Google Drive video URL (convert share link to stream)
   */
  private extractGoogleDriveUrl(shareLink: string): string {
    // Convert Google Drive share link to direct download URL
    const fileIdMatch = shareLink.match(/\/d\/([a-zA-Z0-9-_]+)/);
    if (fileIdMatch) {
      const fileId = fileIdMatch[1];
      // Return export URL for video streaming
      return `https://drive.google.com/uc?id=${fileId}&export=download`;
    }
    return shareLink;
  }

  /**
   * Extract YouTube video stream URL
   */
  private extractYouTubeStreamUrl(url: string): string {
    // For production, use a service like yt-dlp or youtube-dl backend
    // This extracts video ID and returns streamable format
    const videoIdMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9-_]+)/);
    if (videoIdMatch) {
      const videoId = videoIdMatch[1];
      // Return HLS stream URL (requires backend processing with yt-dlp)
      return `https://www.youtube.com/watch?v=${videoId}`;
    }
    return url;
  }

  /**
   * Extract Facebook video URL
   */
  private extractFacebookVideoUrl(url: string): string {
    // Facebook videos require special handling
    // Return the URL as-is (requires backend processing)
    return url;
  }

  /**
   * Process video with OpenAI Vision frame-by-frame
   */
  async processVideo(config: ProcessingJobConfig): Promise<void> {
    const { jobId, videoSource, onProgress, onFrameAnalyzed } = config;

    try {
      // Resolve actual video URL
      const videoUrl = await this.resolveVideoUrl(videoSource);

      // Update job status
      await supabase
        .from('video_analysis_jobs')
        .update({ status: 'processing' })
        .eq('id', jobId);

      // Extract frames from video
      const frames = await this.extractFrames(videoUrl, videoSource);

      // Get optimal frame sampling strategy
      const framesToProcess = visionService.getFrameSamplingStrategy(
        frames.length,
        this.estimateDuration(frames)
      );

      // Process selected frames with OpenAI Vision
      let processedCount = 0;
      const results: VisionAnalysisResult[] = [];

      for (const frameIndex of framesToProcess) {
        if (frameIndex >= frames.length) break;

        try {
          const frameData = frames[frameIndex];
          const result = await visionService.analyzeFrameAuto(frameData.base64);
          result.frameIndex = frameIndex;
          result.timestamp = frameData.timestamp;

          results.push(result);
          processedCount++;

          // Emit frame analyzed event
          if (onFrameAnalyzed) {
            onFrameAnalyzed(result);
          }

          // Store frame result in database
          await this.storeFrameResult(jobId, result);

          // Update progress
          const progress = Math.round((processedCount / framesToProcess.length) * 100);
          if (onProgress) {
            onProgress({
              status: 'processing',
              progress,
              framesProcessed: processedCount,
              totalFrames: framesToProcess.length,
              currentFrame: result,
            });
          }

          // Update job status
          await supabase
            .from('video_analysis_jobs')
            .update({ progress, updated_at: new Date().toISOString() })
            .eq('id', jobId);
        } catch (frameError) {
          console.error(`Error processing frame ${frameIndex}:`, frameError);
        }
      }

      // Generate final report
      const reportId = await this.generateReport(jobId, results, videoSource);

      // Mark job as complete
      await supabase
        .from('video_analysis_jobs')
        .update({
          status: 'done',
          progress: 100,
          result_id: reportId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', jobId);

      if (onProgress) {
        onProgress({
          status: 'done',
          progress: 100,
          framesProcessed: processedCount,
          totalFrames: framesToProcess.length,
        });
      }
    } catch (error: any) {
      console.error('Video processing failed:', error);

      // Mark job as failed
      await supabase
        .from('video_analysis_jobs')
        .update({
          status: 'failed',
          error_text: error.message,
          updated_at: new Date().toISOString(),
        })
        .eq('id', jobId);

      if (onProgress) {
        onProgress({
          status: 'failed',
          progress: 0,
          framesProcessed: 0,
          totalFrames: 0,
        });
      }

      throw error;
    }
  }

  /**
   * Extract frames from video (stub - would use ffmpeg or similar)
   */
  private async extractFrames(
    videoUrl: string,
    sourceConfig: VideoSourceConfig
  ): Promise<Array<{ base64: string; timestamp: number }>> {
    // This would typically use ffmpeg or browser canvas to extract frames
    // For now, return mock implementation
    console.log(`Extracting frames from ${sourceConfig.type}: ${videoUrl}`);

    // In production, this would:
    // 1. Download or stream the video
    // 2. Extract frames at specified FPS
    // 3. Convert frames to base64 for Vision API
    // 4. Handle large videos efficiently (not loading entire video into memory)

    return [];
  }

  /**
   * Store frame analysis result in database
   */
  private async storeFrameResult(jobId: string, result: VisionAnalysisResult): Promise<void> {
    const { error } = await supabase
      .from('frame_storage')
      .insert([
        {
          job_id: jobId,
          frame_index: result.frameIndex,
          timestamp: result.timestamp,
          detections: result.analysis.sports?.detectedObjects || [],
          tracked_players: result.analysis.sports?.playerMetrics || [],
          events: result.analysis.sports?.events || [],
          analytics: {
            academic: result.analysis.academic,
            sports: result.analysis.sports,
            general: result.analysis.general,
          },
        },
      ]);

    if (error) {
      console.error('Failed to store frame result:', error);
    }
  }

  /**
   * Generate final analysis report
   */
  private async generateReport(
    jobId: string,
    results: VisionAnalysisResult[],
    videoSource: VideoSourceConfig
  ): Promise<string> {
    // Aggregate results into final report
    const academicResults = results
      .map(r => r.analysis.academic)
      .filter(Boolean);
    const sportsResults = results
      .map(r => r.analysis.sports)
      .filter(Boolean);

    const report = {
      totalFrames: results.length,
      duration: results.length > 0 ? results[results.length - 1].timestamp / 1000 : 0,
      analysisType: videoSource.analysisType,
      sourceType: videoSource.type,
      academic: {
        contentTypes: [...new Set(academicResults.map(r => r.contentType))],
        extractedConcepts: academicResults
          .flatMap(r => r.concepts || [])
          .filter((v, i, a) => a.indexOf(v) === i),
        keyPoints: academicResults.flatMap(r => r.keyPoints || []),
        suggestedQuestions: academicResults.flatMap(r => r.questions || []),
      },
      sports: {
        detectedSports: [...new Set(sportsResults.map(r => r.sportType))],
        totalPlayerDetections: sportsResults.reduce(
          (sum, r) => sum + (r.playerMetrics?.length || 0),
          0
        ),
        totalEventsDetected: sportsResults.reduce((sum, r) => sum + (r.events?.length || 0), 0),
        averageIntensity: this.calculateAverageIntensity(sportsResults),
        formations: [...new Set(sportsResults.map(r => r.formation).filter(Boolean))],
      },
      confidence: results.reduce((sum, r) => sum + r.confidence, 0) / results.length,
    };

    // Store report in database
    const { data, error } = await supabase
      .from('video_analysis_reports')
      .insert([
        {
          video_id: null,
          report,
          summary: this.generateReportSummary(report),
        },
      ])
      .select()
      .single();

    if (error) {
      console.error('Failed to store report:', error);
      throw error;
    }

    return data.id;
  }

  /**
   * Generate text summary of report
   */
  private generateReportSummary(report: any): string {
    const lines = [
      `Video Analysis Report - ${report.analysisType} mode`,
      `Total frames analyzed: ${report.totalFrames}`,
      `Duration: ${report.duration.toFixed(1)}s`,
    ];

    if (report.academic.extractedConcepts.length > 0) {
      lines.push(`Academic concepts: ${report.academic.extractedConcepts.join(', ')}`);
    }

    if (report.sports.totalPlayerDetections > 0) {
      lines.push(`Players detected: ${report.sports.totalPlayerDetections}`);
      lines.push(`Events detected: ${report.sports.totalEventsDetected}`);
      lines.push(`Average intensity: ${report.sports.averageIntensity}`);
    }

    return lines.join('\n');
  }

  /**
   * Calculate average intensity from sports results
   */
  private calculateAverageIntensity(results: any[]): string {
    const intensityValues = { low: 1, medium: 2, high: 3, 'very high': 4 };
    const avg =
      results.reduce((sum, r) => sum + (intensityValues[r.intensity] || 2), 0) / results.length;

    if (avg < 1.5) return 'low';
    if (avg < 2.5) return 'medium';
    if (avg < 3.5) return 'high';
    return 'very high';
  }

  /**
   * Estimate video duration from frames
   */
  private estimateDuration(frames: Array<{ timestamp: number }>): number {
    if (frames.length === 0) return 0;
    return frames[frames.length - 1].timestamp / 1000; // Convert ms to seconds
  }
}

export const videoProcessor = new OpenAIVideoProcessor();
