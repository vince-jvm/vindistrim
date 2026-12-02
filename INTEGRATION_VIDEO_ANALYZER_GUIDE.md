/**
 * Video Analyzer Integration Guide
 * How to use the production video analyzer in BroadcasterDashboard
 */

// ─────────────────────────────────────────────────────────────────────────────
// INTEGRATION POINT 1: Start Analysis from BroadcasterDashboard
// ─────────────────────────────────────────────────────────────────────────────

import { createVideoProcessor } from '@/lib/video-processor';

function BroadcasterDashboardVideoAnalysisIntegration() {
  const [analysisJobId, setAnalysisJobId] = useState<string | null>(null);
  const { liveMediaStream, liveStreamId } = useAppContext();

  const startLiveVideoAnalysis = async () => {
    if (!liveStreamId) {
      toast({ title: 'Error', description: 'No live stream active' });
      return;
    }

    const processor = createVideoProcessor({
      fps: 10,
      resolution: '1080p',
      detectionModel: 'medium',
      enableTracking: true,
      enableAnalytics: true,
      enableEvents: true,
      enableHeatmaps: true,
    });

    const jobId = `stream-analysis-${liveStreamId}-${Date.now()}`;
    setAnalysisJobId(jobId);

    // Process live stream
    processor.processLiveStream(
      liveStreamId,
      liveMediaStream || 'rtmp://broadcast.local/live',
      undefined, // Continuous
      {
        onProgress: (progress) => {
          console.log(`Analysis Progress: ${progress.progress}%`);
          toast({
            title: 'Analyzing',
            description: `${progress.progress}% - ${progress.framesProcessed} frames`,
          });
        },
        onFrame: (result) => {
          console.log(`Frame ${result.frameIndex}: Detections: ${result.detections.length}`);
        },
      }
    );
  };

  const stopLiveVideoAnalysis = () => {
    setAnalysisJobId(null);
    // Stop processor
  };

  return {
    analysisJobId,
    startLiveVideoAnalysis,
    stopLiveVideoAnalysis,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// INTEGRATION POINT 2: Display Real-Time Analysis Results
// ─────────────────────────────────────────────────────────────────────────────

import { RealtimeAnalyticsViewer } from '@/components/RealtimeAnalyticsViewer';

function BroadcasterDashboardAnalyticsPanel({ analysisJobId }: { analysisJobId: string }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      {/* Live Stream Feed */}
      <div className="space-y-4">
        <h3 className="text-lg font-bold">Live Stream</h3>
        <div className="aspect-video bg-black rounded-lg border border-gray-700" />
      </div>

      {/* Real-Time Analysis */}
      <div className="space-y-4">
        <h3 className="text-lg font-bold">Live Analysis</h3>
        {analysisJobId && (
          <RealtimeAnalyticsViewer jobId={analysisJobId} />
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// INTEGRATION POINT 3: Button in Control Panel
// ─────────────────────────────────────────────────────────────────────────────

// Add to BroadcasterDashboard control buttons:

{analysisJobId ? (
  <button
    onClick={() => stopLiveVideoAnalysis()}
    className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 font-medium"
  >
    <StopCircle className="w-4 h-4" /> Stop Analysis
  </button>
) : (
  <button
    onClick={() => startLiveVideoAnalysis()}
    disabled={!isStreaming || videoAnalyzerEnabled}
    className="flex items-center gap-2 px-4 py-2.5 rounded-lg border font-medium transition-colors text-sm bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:text-emerald-100"
  >
    <Brain className="w-4 h-4" /> Start AI Analysis
  </button>
)}

// ─────────────────────────────────────────────────────────────────────────────
// INTEGRATION POINT 4: Show Analysis Results in Dashboard
// ─────────────────────────────────────────────────────────────────────────────

import { useVideoAnalysis } from '@/hooks/useVideoAnalysis';
import { AnalyticsDashboard } from '@/components/AnalyticsDashboardReal';

function BroadcasterAnalyticsDashboard({ analysisJobId }: { analysisJobId: string }) {
  const { job, result, frames } = useVideoAnalysis(analysisJobId);

  return (
    <div className="space-y-6">
      {/* Live Stats */}
      <div className="grid grid-cols-4 gap-4">
        <StatBox label="Status" value={job?.status || 'idle'} />
        <StatBox label="Progress" value={`${job?.progress || 0}%`} />
        <StatBox label="Frames" value={frames.length.toString()} />
        <StatBox label="Events" value={result?.events.length || '0'} />
      </div>

      {/* Results Dashboard */}
      {job?.status === 'processing' && (
        <div>
          <h3>Live Analysis in Progress...</h3>
          <p>Frames: {frames.length}</p>
          <p>Last Event: {frames[frames.length - 1]?.events?.[0]?.type || 'None'}</p>
        </div>
      )}

      {result && (
        <AnalyticsDashboard jobId={analysisJobId} />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// INTEGRATION POINT 5: Export Analysis Report
// ─────────────────────────────────────────────────────────────────────────────

async function exportAnalysisReport(jobId: string) {
  // Fetch final report
  const { data: report } = await supabase
    .from('video_analysis_reports')
    .select('*')
    .eq('result_id', jobId)
    .single();

  if (!report) return;

  // Create downloadable JSON
  const json = JSON.stringify(report.report, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `analysis-${jobId}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

// ─────────────────────────────────────────────────────────────────────────────
// INTEGRATION POINT 6: Complete BroadcasterDashboard Updates
// ─────────────────────────────────────────────────────────────────────────────

// Add to BroadcasterDashboard component state:

const [videoAnalyzerEnabled, setVideoAnalyzerEnabled] = useState(false);
const [analysisJobId, setAnalysisJobId] = useState<string | null>(null);

// Add to control buttons section:

{/* Video Analysis Toggle */}
<div className="flex items-center gap-2">
  <button
    onClick={() => setVideoAnalyzerEnabled(!videoAnalyzerEnabled)}
    className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border font-medium transition-colors text-sm ${
      videoAnalyzerEnabled
        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
        : 'bg-gray-800 border-gray-700 text-gray-300 hover:text-white'
    }`}
  >
    <Brain className="w-4 h-4" />
    {videoAnalyzerEnabled ? 'Analyzer On' : 'Analyzer Off'}
  </button>

  {videoAnalyzerEnabled && isStreaming && (
    analysisJobId ? (
      <button
        onClick={() => {
          setAnalysisJobId(null);
          toast({ title: 'Analysis Stopped' });
        }}
        className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 font-medium text-sm"
      >
        <Square className="w-4 h-4" /> Stop Analysis
      </button>
    ) : (
      <button
        onClick={async () => {
          const processor = createVideoProcessor({
            fps: 10,
            resolution: '1080p',
            detectionModel: 'medium',
          });

          const jobId = `stream-${liveStreamId}-${Date.now()}`;
          setAnalysisJobId(jobId);

          await processor.processLiveStream(
            liveStreamId || '',
            liveMediaStream || '',
            undefined,
            {
              onProgress: (progress) => {
                console.log(`Analysis: ${progress.progress}%`);
              },
            }
          );
        }}
        className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-medium text-sm"
      >
        <Play className="w-4 h-4" /> Start Analysis
      </button>
    )
  )}
</div>

// Add to main content area:

{analysisJobId && (
  <div className="border-t border-gray-700 pt-6">
    <h3 className="text-lg font-bold mb-4">Live Video Analysis</h3>
    <RealtimeAnalyticsViewer jobId={analysisJobId} />
  </div>
)}

// ─────────────────────────────────────────────────────────────────────────────
// INTEGRATION POINT 7: View Historical Analysis
// ─────────────────────────────────────────────────────────────────────────────

import { useVideoAnalysisJobs } from '@/hooks/useVideoAnalysis';

function PreviousAnalysisPanel() {
  const { jobs } = useVideoAnalysisJobs();
  const completedJobs = jobs.filter(j => j.status === 'done' && j.resultId);

  return (
    <div className="space-y-3">
      <h3 className="text-lg font-bold">Previous Analysis</h3>
      {completedJobs.map(job => (
        <div
          key={job.id}
          className="p-3 bg-gray-800/50 rounded-lg cursor-pointer hover:bg-gray-800"
          onClick={() => {
            // Show analysis dashboard
            console.log('View analysis:', job.resultId);
          }}
        >
          <div className="text-sm font-medium">{new Date(job.createdAt).toLocaleString()}</div>
          <div className="text-xs text-gray-400">
            {job.progress}% - {job.status}
          </div>
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// QUICK INTEGRATION CHECKLIST
// ─────────────────────────────────────────────────────────────────────────────

/**
 * ✅ 1. Import required modules
 *    import { createVideoProcessor } from '@/lib/video-processor';
 *    import { useVideoAnalysis } from '@/hooks/useVideoAnalysis';
 *    import { RealtimeAnalyticsViewer } from '@/components/RealtimeAnalyticsViewer';
 * 
 * ✅ 2. Add state for analysis job tracking
 *    const [analysisJobId, setAnalysisJobId] = useState<string | null>(null);
 * 
 * ✅ 3. Add button to start analysis
 *    Button onClick → startAnalysis() → sets analysisJobId
 * 
 * ✅ 4. Display real-time results
 *    {analysisJobId && <RealtimeAnalyticsViewer jobId={analysisJobId} />}
 * 
 * ✅ 5. Show final results
 *    {result && <AnalyticsDashboard jobId={analysisJobId} />}
 * 
 * ✅ 6. Handle errors
 *    try/catch around processor.processLiveStream()
 * 
 * ✅ 7. Test with sample video
 *    Upload a sports match video and verify analysis works
 */

// ─────────────────────────────────────────────────────────────────────────────
// EXAMPLE: Complete Implementation
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState } from 'react';
import { createVideoProcessor } from '@/lib/video-processor';
import { useVideoAnalysis } from '@/hooks/useVideoAnalysis';
import { RealtimeAnalyticsViewer } from '@/components/RealtimeAnalyticsViewer';
import { AnalyticsDashboard } from '@/components/AnalyticsDashboardReal';

export function BroadcasterWithAnalytics() {
  const [analysisJobId, setAnalysisJobId] = useState<string | null>(null);
  const { job, result, frames } = useVideoAnalysis(analysisJobId);

  const handleStartAnalysis = async (streamId: string) => {
    const processor = createVideoProcessor({
      fps: 10,
      resolution: '1080p',
      detectionModel: 'medium',
      enableTracking: true,
      enableAnalytics: true,
      enableEvents: true,
      enableHeatmaps: true,
    });

    const jobId = `analysis-${Date.now()}`;
    setAnalysisJobId(jobId);

    try {
      await processor.processLiveStream(
        streamId,
        'rtmp://broadcast.local/live',
        undefined,
        {
          onProgress: (progress) => {
            console.log(`Progress: ${progress.progress}%`);
          },
          onFrame: (result) => {
            console.log(`Frame ${result.frameIndex}: ${result.detections.length} detections`);
          },
        }
      );
    } catch (error) {
      console.error('Analysis failed:', error);
      setAnalysisJobId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Control Button */}
      <button
        onClick={() => handleStartAnalysis('stream-123')}
        className="px-4 py-2 bg-emerald-500 text-white rounded-lg font-medium"
      >
        {analysisJobId ? 'Analysis Running...' : 'Start Analysis'}
      </button>

      {/* Live Analysis View */}
      {job?.status === 'processing' && (
        <RealtimeAnalyticsViewer jobId={analysisJobId || ''} />
      )}

      {/* Final Results */}
      {result && (
        <AnalyticsDashboard jobId={analysisJobId || ''} />
      )}
    </div>
  );
}

export default {
  quickStart: 'See integration examples above',
  fullGuide: 'See PRODUCTION_VIDEO_ANALYZER_README.md',
  apiDocs: 'See PRODUCTION_VIDEO_ANALYZER_GUIDE.ts',
};
