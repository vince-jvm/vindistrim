/**
 * Production Video Analyzer - Barrel Export
 * 
 * This file exports all components and utilities for the production video analyzer
 * which processes real video data with real-time analysis.
 */

// Video Processing Service
export {
  VideoProcessor,
  createVideoProcessor,
  type ProcessingConfig,
  type ProcessingResult,
  type JobProgress,
} from './video-processor';

// Analysis Hooks
export {
  useVideoAnalysis,
  useVideoAnalysisJobs,
  type AnalysisJob,
  type AnalysisResult,
  type FrameResult,
} from '@/hooks/useVideoAnalysis';

// React Components
export { AnalyticsDashboard } from '@/components/AnalyticsDashboardReal';
export { RealtimeAnalyticsViewer } from '@/components/RealtimeAnalyticsViewer';

/**
 * QUICK START
 * 
 * 1. Import processor and create instance
 *    import { createVideoProcessor } from '@/lib/video-analyzer-index';
 * 
 * 2. Process video
 *    const processor = createVideoProcessor({ fps: 10 });
 *    await processor.processVideo(jobId, videoUrl, 'upload');
 * 
 * 3. Display results
 *    import { AnalyticsDashboard } from '@/lib/video-analyzer-index';
 *    <AnalyticsDashboard jobId={jobId} />
 */
