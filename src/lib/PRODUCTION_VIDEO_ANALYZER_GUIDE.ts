/**
 * PRODUCTION VIDEO ANALYZER - USAGE GUIDE
 * 
 * This guide explains how to use the production-ready video analyzer
 * that processes real video data and provides real-time analysis results.
 */

// ─────────────────────────────────────────────────────────────────────────────
// 1. BASIC VIDEO ANALYSIS WORKFLOW
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Step 1: User uploads/selects a video
 * Step 2: VideoAnalyzerPanel queues the job
 * Step 3: VideoProcessor extracts frames and processes them
 * Step 4: Results are stored frame-by-frame in the database
 * Step 5: Frontend displays real-time results
 * Step 6: Final report is generated when complete
 */

// ─────────────────────────────────────────────────────────────────────────────
// 2. QUICK START EXAMPLE
// ─────────────────────────────────────────────────────────────────────────────

import { createVideoProcessor } from '@/lib/video-processor';

// Create processor with custom config
const processor = createVideoProcessor({
  fps: 10,                      // Extract 10 frames per second
  resolution: '1080p',           // Process at 1080p
  detectionModel: 'medium',      // Use medium YOLO model
  enableTracking: true,          // Enable player tracking
  enableAnalytics: true,         // Enable metrics calculation
  enableEvents: true,            // Detect events
  enableHeatmaps: true,          // Generate heatmaps
  enableHighlights: true,        // Generate highlight clips
  updateIntervalMs: 1000,        // Update every 1 second
});

// Process uploaded video
const jobId = 'analysis-job-123';
const videoUrl = 'https://storage.supabase.co/videos/match.mp4';

await processor.processVideo(
  jobId,
  videoUrl,
  'upload', // or 'gdrive', 'youtube', 'facebook', 'url'
  {
    onProgress: (progress) => {
      console.log(`Progress: ${progress.progress}%`);
      console.log(`Frames: ${progress.framesProcessed}/${progress.totalFrames}`);
    },
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// 3. LIVE STREAM PROCESSING
// ─────────────────────────────────────────────────────────────────────────────

// Process live RTMP stream
await processor.processLiveStream(
  'stream-123',
  'rtmp://broadcast-server.local/live/stream',
  300, // Duration in seconds
  {
    onProgress: (progress) => {
      console.log(`Live: ${progress.progress}%`);
    },
    onFrame: (result) => {
      // Process each frame result in real-time
      console.log(`Frame ${result.frameIndex}: ${result.detections.length} detections`);
    },
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// 4. FETCHING RESULTS IN REACT COMPONENTS
// ─────────────────────────────────────────────────────────────────────────────

import { useVideoAnalysis } from '@/hooks/useVideoAnalysis';

function AnalysisView({ jobId }: { jobId: string }) {
  const { job, result, frames, loading, error } = useVideoAnalysis(jobId);

  if (loading) return <div>Loading...</div>;
  if (error) return <div>Error: {error}</div>;

  return (
    <div>
      {/* Live processing view */}
      {job?.status === 'processing' && (
        <div>
          <p>Progress: {job.progress}%</p>
          <p>Frames: {frames.length}</p>
        </div>
      )}

      {/* Completed results */}
      {result && (
        <div>
          <h2>Analysis Complete!</h2>
          <p>Total Frames: {result.totalFrames}</p>
          <p>Duration: {result.duration}s</p>
          <p>Events Detected: {result.events.length}</p>
          <p>Players Tracked: {result.playerMetrics.length}</p>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. REAL-TIME ANALYTICS VIEWER
// ─────────────────────────────────────────────────────────────────────────────

import { RealtimeAnalyticsViewer } from '@/components/RealtimeAnalyticsViewer';

function LiveAnalyticsPage({ jobId }: { jobId: string }) {
  return (
    <RealtimeAnalyticsViewer
      jobId={jobId}
      onComplete={(reportId) => {
        console.log('Analysis complete! Report:', reportId);
      }}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. ACCESSING FRAME-LEVEL DATA
// ─────────────────────────────────────────────────────────────────────────────

import { supabase } from '@/lib/supabase';

// Fetch specific frame data
const { data: frame, error } = await supabase
  .from('frame_storage')
  .select('*')
  .eq('job_id', jobId)
  .eq('frame_index', 50)
  .single();

if (frame) {
  console.log('Detections:', frame.detections);
  console.log('Tracked Players:', frame.tracked_players);
  console.log('Events:', frame.events);
  console.log('Analytics:', frame.analytics);
}

// Fetch all frames for a job
const { data: allFrames } = await supabase
  .from('frame_storage')
  .select('*')
  .eq('job_id', jobId)
  .order('frame_index', { ascending: true });

// ─────────────────────────────────────────────────────────────────────────────
// 7. QUERYING ANALYSIS RESULTS
// ─────────────────────────────────────────────────────────────────────────────

// Get analysis report
const { data: report } = await supabase
  .from('video_analysis_reports')
  .select('*')
  .eq('id', reportId)
  .single();

// Access report data
const {
  totalFrames,
  duration,
  teamMetrics,
  playerMetrics,
  events,
  heatmaps,
  highlights,
  detectionStats,
} = report.report;

console.log('Team Formation:', teamMetrics.formation);
console.log('Total Goals:', events.filter(e => e.type === 'goal').length);
console.log('Pressing Intensity:', teamMetrics.pressingIntensity);

// ─────────────────────────────────────────────────────────────────────────────
// 8. DETECTING EVENTS IN REAL-TIME
// ─────────────────────────────────────────────────────────────────────────────

import { useVideoAnalysis } from '@/hooks/useVideoAnalysis';

function EventMonitor({ jobId }: { jobId: string }) {
  const { frames } = useVideoAnalysis(jobId);

  // Extract events from frames
  const allEvents = frames.flatMap(f => f.events || []);

  const goalEvents = allEvents.filter(e => e.type === 'goal');
  const shotEvents = allEvents.filter(e => e.type === 'shot');
  const cornerEvents = allEvents.filter(e => e.type === 'corner');

  return (
    <div>
      <p>Goals: {goalEvents.length}</p>
      <p>Shots: {shotEvents.length}</p>
      <p>Corners: {cornerEvents.length}</p>

      {/* Display events with timestamp */}
      {allEvents.map((event, idx) => (
        <div key={idx}>
          <span>{event.type.toUpperCase()}</span>
          <span>@ {event.timestamp.toFixed(2)}s</span>
          <span>{(event.confidence * 100).toFixed(0)}%</span>
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 9. REAL-TIME PLAYER TRACKING
// ─────────────────────────────────────────────────────────────────────────────

function PlayerTracker({ jobId }: { jobId: string }) {
  const { frames } = useVideoAnalysis(jobId);

  // Get latest frame
  const latestFrame = frames[frames.length - 1];

  if (!latestFrame) return null;

  return (
    <div>
      {latestFrame.trackedPlayers?.map((player) => (
        <div key={player.track_id}>
          <p>Player #{player.track_id}</p>
          <p>Position: {player.bbox.join(',')}</p>
          <p>Team: {player.team}</p>
          <p>Speed: {player.speed?.toFixed(2)} m/s</p>
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 10. HEATMAP VISUALIZATION
// ─────────────────────────────────────────────────────────────────────────────

function HeatmapDisplay({ jobId }: { jobId: string }) {
  const [heatmap, setHeatmap] = React.useState(null);

  React.useEffect(() => {
    // Fetch final heatmap from report
    supabase
      .from('video_analysis_reports')
      .select('report->heatmaps')
      .eq('result_id', jobId)
      .single()
      .then(({ data }) => {
        if (data) setHeatmap(data.report.heatmaps);
      });
  }, [jobId]);

  if (!heatmap) return null;

  const { movement, attacking } = heatmap;

  return (
    <div className="grid grid-cols-2">
      <div>
        <h3>Movement Heatmap</h3>
        <HeatmapGrid data={movement.grid} />
      </div>
      <div>
        <h3>Attacking Heatmap</h3>
        <HeatmapGrid data={attacking.grid} />
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 11. CONFIGURATION OPTIONS
// ─────────────────────────────────────────────────────────────────────────────

interface ProcessingConfig {
  fps: number; // 5-30, lower = faster, higher = more accurate
  resolution: string; // '720p' | '1080p' | '1440p'
  detectionModel: string; // 'nano' | 'small' | 'medium' | 'large' | 'xlarge'
  enableTracking: boolean; // Enable persistent player tracking
  enableAnalytics: boolean; // Calculate player metrics
  enableEvents: boolean; // Detect match events
  enableHeatmaps: boolean; // Generate heatmaps
  enableHighlights: boolean; // Generate highlight clips
  updateIntervalMs: number; // Real-time update frequency
}

// Fast processing (MVP)
const fastConfig = {
  fps: 5,
  resolution: '720p',
  detectionModel: 'nano',
  enableTracking: true,
  enableAnalytics: true,
  enableEvents: false,
  enableHeatmaps: false,
  enableHighlights: false,
  updateIntervalMs: 2000,
};

// Balanced processing
const balancedConfig = {
  fps: 10,
  resolution: '1080p',
  detectionModel: 'medium',
  enableTracking: true,
  enableAnalytics: true,
  enableEvents: true,
  enableHeatmaps: true,
  enableHighlights: true,
  updateIntervalMs: 1000,
};

// High quality processing (resource intensive)
const highQualityConfig = {
  fps: 30,
  resolution: '1440p',
  detectionModel: 'xlarge',
  enableTracking: true,
  enableAnalytics: true,
  enableEvents: true,
  enableHeatmaps: true,
  enableHighlights: true,
  updateIntervalMs: 500,
};

// ─────────────────────────────────────────────────────────────────────────────
// 12. COMPLETE EXAMPLE INTEGRATION
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState } from 'react';
import { createVideoProcessor } from '@/lib/video-processor';
import { useVideoAnalysis } from '@/hooks/useVideoAnalysis';

export function CompleteVideoAnalysisExample() {
  const [jobId, setJobId] = useState<string>('');
  const { job, result, frames, loading } = useVideoAnalysis(jobId);

  const handleAnalyzeVideo = async (videoUrl: string) => {
    const processor = createVideoProcessor({ fps: 10, detectionModel: 'medium' });
    const newJobId = `job-${Date.now()}`;
    setJobId(newJobId);

    try {
      const reportId = await processor.processVideo(newJobId, videoUrl, 'upload', {
        onProgress: (progress) => {
          console.log(`${progress.progress}% - Frame ${progress.framesProcessed}/${progress.totalFrames}`);
        },
      });
      console.log('Analysis complete! Report:', reportId);
    } catch (error) {
      console.error('Analysis failed:', error);
    }
  };

  if (!jobId) {
    return (
      <div>
        <button onClick={() => handleAnalyzeVideo('https://...')}>Start Analysis</button>
      </div>
    );
  }

  if (loading) {
    return <div>Loading analysis...</div>;
  }

  return (
    <div>
      <div>
        <h2>Job Status: {job?.status}</h2>
        <div>Progress: {job?.progress}%</div>
        <div>Frames Processed: {frames.length}</div>
      </div>

      {result && (
        <div>
          <h2>Analysis Results</h2>
          <p>Total Frames: {result.totalFrames}</p>
          <p>Duration: {result.duration.toFixed(1)}s</p>
          <p>Events: {result.events.length}</p>
          <p>Players: {result.playerMetrics.length}</p>

          {/* Display player stats */}
          <div>
            <h3>Player Statistics</h3>
            {result.playerMetrics.map((player, idx) => (
              <div key={idx}>
                <p>Player #{player.trackId}</p>
                <p>Distance: {player.distanceCovered}m</p>
                <p>Max Speed: {player.maxSpeed}m/s</p>
                <p>Sprints: {player.sprintCount}</p>
              </div>
            ))}
          </div>

          {/* Display events */}
          <div>
            <h3>Detected Events</h3>
            {result.events.map((event, idx) => (
              <div key={idx}>
                <span>{event.type.toUpperCase()}</span>
                <span>@ {event.timestamp.toFixed(2)}s</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 13. ERROR HANDLING
// ─────────────────────────────────────────────────────────────────────────────

try {
  await processor.processVideo(jobId, videoUrl, 'upload');
} catch (error: any) {
  if (error.message.includes('Could not resolve video URL')) {
    console.error('Invalid video source');
  } else if (error.message.includes('No frames extracted')) {
    console.error('Could not extract frames from video');
  } else if (error.message.includes('detected')) {
    console.error('Detection service error');
  } else {
    console.error('Unknown error:', error);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 14. MIGRATION FROM DEMO DATA
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The old AnalyticsDashboard component used hardcoded demo data.
 * The new AnalyticsDashboardReal component uses real data from database.
 * 
 * Old (Demo):
 * import { AnalyticsDashboard } from '@/components/AnalyticsDashboard';
 * <AnalyticsDashboard matchId="demo" data={mockData} />
 * 
 * New (Production):
 * import { AnalyticsDashboard } from '@/components/AnalyticsDashboardReal';
 * <AnalyticsDashboard jobId="analysis-job-123" />
 */

export default {
  ProcessingConfig: 'Configure fps, resolution, model, features',
  VideoProcessor: 'Process videos with real detection/tracking/analytics',
  useVideoAnalysis: 'Hook to fetch real-time job and result data',
  RealtimeAnalyticsViewer: 'Display live processing with frame visualizations',
  AnalyticsDashboardReal: 'Production dashboard with real analysis results',
};
