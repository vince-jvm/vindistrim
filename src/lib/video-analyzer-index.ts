/**
 * VindiStream Video Analyzer - Main Exports
 * Complete video analysis module barrel export
 * 
 * Usage:
 * import { 
 *   createVideoAnalyzer,
 *   createFrameExtractor,
 *   createDetectorAndTracker,
 *   // ... etc
 * } from '@/lib/video-analyzer-index';
 */

// Main analyzer
export {
  VindiStreamVideoAnalyzer,
  createVideoAnalyzer,
  type StreamInputConfig,
  type FrameExtractionConfig,
  type DetectionConfig,
  type DetectionResult,
  type DetectedObject,
  type TrackedPlayer,
  type PitchCalibration,
  type FieldCoordinates,
  type PlayerMetrics,
  type TeamMetrics,
  type MatchMetrics,
  type FootballEvent,
  type BallTrack,
  type ProcessingTask,
  type GPUServerConfig,
  type GPUJobConfig,
  type Heatmap,
  type ReplaySegment,
  type AnalyticsDashboardData,
  DEFAULT_ENHANCEMENT_CONFIG,
  GOAL_DETECTION_RULES,
} from '@/lib/video-analyzer';

// Frame extraction
export {
  VideoFrameExtractor,
  createFrameExtractor,
  type FrameExtractionRequest,
  type ExtractionProgress,
  type ExtractedFrame,
} from '@/lib/frame-extractor';

// Detection & Tracking
export {
  ObjectDetectorAndTracker,
  createDetectorAndTracker,
  type Detection,
  type BoundingBox,
  type FrameDetections,
  type TrackingState,
} from '@/lib/detection-tracker';

// Analytics
export {
  AnalyticsEngine,
  createAnalyticsEngine,
  type PlayerAnalytics,
  type TeamAnalytics,
  type MatchAnalytics,
  type BallStats,
} from '@/lib/analytics-engine';

// Event Detection
export {
  EventDetector,
  createEventDetector,
  type FootballEvent,
  type BallTrajectory,
  type EventDetectionConfig,
  DEFAULT_EVENT_CONFIG,
} from '@/lib/event-detector';

// Coordinate Mapping
export {
  HomographyTransform,
  CoordinateMapper,
  createCoordinateMapper,
  type PitchCorner,
  type PitchCalibration,
  type FieldCoordinates,
  type PixelCoordinates,
} from '@/lib/coordinate-mapper';

// Visualization
export {
  HeatmapGenerator,
  TacticalVisualizer,
  createHeatmapGenerator,
  createTacticalVisualizer,
  type Heatmap,
  type PassingMap,
  type FormationVisualization,
  type TacticalAnalysis,
} from '@/lib/visualization-service';

// Highlight Generation
export {
  HighlightGenerator,
  createHighlightGenerator,
  type HighlightClip,
  type HighlightReel,
} from '@/lib/highlight-generator';

// Production Video Processor (Real-time analysis)
export {
  VideoProcessor,
  createVideoProcessor,
  type ProcessingConfig,
  type ProcessingResult,
  type JobProgress,
} from '@/lib/video-processor';

// Production Dashboard Components
export { AnalyticsDashboard as AnalyticsDashboardDemo } from '@/components/AnalyticsDashboard';
export { AnalyticsDashboard as AnalyticsDashboardProduction } from '@/components/AnalyticsDashboardReal';
export { RealtimeAnalyticsViewer } from '@/components/RealtimeAnalyticsViewer';
