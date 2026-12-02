/**
 * Real-time Analytics Dashboard Component
 * Displays live analysis results with real data from video processing pipeline
 */

import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useVideoAnalysis, useVideoAnalysisJobs } from '@/hooks/useVideoAnalysis';
import { RealtimeAnalyticsViewer } from './RealtimeAnalyticsViewer';
import { 
  Card, CardContent, CardDescription, CardHeader, CardTitle 
} from '@/components/ui/card';
import { 
  Tabs, TabsContent, TabsList, TabsTrigger 
} from '@/components/ui/tabs';
import { 
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, HeatMapGrid
} from 'recharts';
import { 
  Users, Activity, Target, TrendingUp, Clock, AlertTriangle, CheckCircle, XCircle, Loader2
} from 'lucide-react';

interface AnalyticsDashboardProps {
  jobId?: string;
  reportId?: string;
}

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({ jobId, reportId }) => {
  const [selectedReport, setSelectedReport] = useState<string | null>(reportId || null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Fetch job info if jobId provided
  const { job, result, frames, loading, error } = useVideoAnalysis(jobId || null);

  // Fetch all analysis jobs
  const { jobs } = useVideoAnalysisJobs();

  // If reportId provided, fetch directly
  const [reportData, setReportData] = React.useState<any>(null);
  React.useEffect(() => {
    if (selectedReport && !result) {
      supabase
        .from('video_analysis_reports')
        .select('*')
        .eq('id', selectedReport)
        .single()
        .then(({ data }) => {
          if (data) setReportData(data.report);
        });
    }
  }, [selectedReport, result]);

  const data = result || reportData;

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <h1 className="text-3xl font-bold text-white">Video Analysis Dashboard</h1>
        <p className="text-gray-400">Real-time processing and analysis results</p>
      </div>

      {/* Job Selection */}
      {!jobId && (
        <div className="space-y-3">
          <label className="text-sm font-medium text-gray-300">Select Analysis Job</label>
          <select
            value={selectedReport || ''}
            onChange={(e) => setSelectedReport(e.target.value)}
            className="w-full px-4 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white"
          >
            <option value="">-- Select a completed job --</option>
            {jobs
              .filter((j) => j.status === 'done' && j.resultId)
              .map((j) => (
                <option key={j.id} value={j.resultId}>
                  {new Date(j.updatedAt).toLocaleString()} - {j.videoId.slice(0, 8)}...
                </option>
              ))}
          </select>
        </div>
      )}

      {/* Live Processing View */}
      {jobId && job && job.status === 'processing' && (
        <div className="space-y-4">
          <Card className="border-cyan-500/30 bg-cyan-500/5">
            <CardHeader>
              <CardTitle className="text-cyan-300">Live Processing</CardTitle>
            </CardHeader>
            <CardContent>
              <RealtimeAnalyticsViewer jobId={jobId} />
            </CardContent>
          </Card>
        </div>
      )}

      {/* Status Display */}
      {job && (
        <div className="grid grid-cols-4 gap-4">
          <StatusCard
            label="Status"
            value={job.status.toUpperCase()}
            icon={
              job.status === 'processing' ? (
                <Loader2 className="w-5 h-5 animate-spin text-yellow-400" />
              ) : job.status === 'done' ? (
                <CheckCircle className="w-5 h-5 text-green-400" />
              ) : (
                <XCircle className="w-5 h-5 text-red-400" />
              )
            }
          />
          <StatusCard
            label="Progress"
            value={`${job.progress || 0}%`}
            icon={<Activity className="w-5 h-5 text-cyan-400" />}
          />
          <StatusCard
            label="Frames Processed"
            value={frames.length.toString()}
            icon={<Target className="w-5 h-5 text-emerald-400" />}
          />
          <StatusCard
            label="Duration"
            value={
              data?.duration
                ? `${Math.round(data.duration)}s`
                : frames.length > 0
                ? `${(frames[frames.length - 1].timestamp).toFixed(1)}s`
                : '-'
            }
            icon={<Clock className="w-5 h-5 text-amber-400" />}
          />
        </div>
      )}

      {/* Error Display */}
      {job?.error && (
        <Card className="border-red-500/30 bg-red-500/5">
          <CardHeader>
            <CardTitle className="text-red-300 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" /> Processing Error
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-red-200">{job.error}</p>
          </CardContent>
        </Card>
      )}

      {/* Analysis Results */}
      {data && (
        <Tabs defaultValue="overview" className="w-full">
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="players">Players</TabsTrigger>
            <TabsTrigger value="events">Events</TabsTrigger>
            <TabsTrigger value="heatmaps">Heatmaps</TabsTrigger>
            <TabsTrigger value="highlights">Highlights</TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle>Summary</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-400">Total Frames:</span>
                    <span className="font-medium text-white">{data.totalFrames || 0}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Duration:</span>
                    <span className="font-medium text-white">{(data.duration || 0).toFixed(1)}s</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Avg FPS:</span>
                    <span className="font-medium text-white">
                      {data.duration ? (data.totalFrames / data.duration).toFixed(1) : 0}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Total Events:</span>
                    <span className="font-medium text-white">{data.events?.length || 0}</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Detection Stats</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-400">Total Detections:</span>
                    <span className="font-medium text-white">
                      {data.detectionStats?.totalDetections || 0}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Avg per Frame:</span>
                    <span className="font-medium text-white">
                      {data.detectionStats?.averageDetectionsPerFrame?.toFixed(1) || 0}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Players Tracked:</span>
                    <span className="font-medium text-white">
                      {data.playerMetrics?.length || 0}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Players Tab */}
          <TabsContent value="players" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Player Metrics</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {data.playerMetrics?.map((player: any, idx: number) => (
                    <div key={idx} className="p-3 bg-gray-800/50 rounded-lg">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-medium text-white">
                          Player #{player.trackId || idx + 1}
                        </span>
                        <span className="text-xs px-2 py-1 rounded bg-cyan-500/20 text-cyan-300">
                          {player.team || 'Unknown'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-sm text-gray-400">
                        <div>
                          Distance: <span className="text-white">{(player.distanceCovered || 0).toFixed(1)}m</span>
                        </div>
                        <div>
                          Speed: <span className="text-white">{(player.maxSpeed || 0).toFixed(1)}m/s</span>
                        </div>
                        <div>
                          Sprints: <span className="text-white">{player.sprintCount || 0}</span>
                        </div>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-gray-400 sm:grid-cols-5">
                        {[
                          ['Technical', player.technicalScore ?? player.technical_score],
                          ['Tactical', player.tacticalScore ?? player.tactical_score],
                          ['Physical', player.physicalScore ?? player.physical_score],
                          ['Mental', player.mentalScore ?? player.mental_score],
                          ['DNA score', player.dnaScore ?? player.dna_score],
                        ].map(([label, score]) => (
                          <div key={String(label)}>
                            {label}: <span className="text-white">
                              {typeof score === 'number' && Number.isFinite(score) ? `${score.toFixed(1)}/10` : 'Not scored'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Events Tab */}
          <TabsContent value="events" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Detected Events</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {data.events?.map((event: any, idx: number) => (
                    <div key={idx} className="p-3 bg-gray-800/50 rounded-lg flex items-center justify-between">
                      <div>
                        <span className="font-medium text-white capitalize">{event.type}</span>
                        <span className="ml-2 text-xs text-gray-400">
                          @ {event.timestamp?.toFixed(2) || '?'}s
                        </span>
                      </div>
                      <span className="text-xs px-2 py-1 rounded bg-emerald-500/20 text-emerald-300">
                        {(event.confidence * 100).toFixed(0)}% confidence
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Heatmaps Tab */}
          <TabsContent value="heatmaps" className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              {data.heatmaps?.movement && (
                <Card>
                  <CardHeader>
                    <CardTitle>Movement Heatmap</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="bg-gray-800 p-4 rounded-lg">
                      <HeatmapVisualization data={data.heatmaps.movement} />
                    </div>
                  </CardContent>
                </Card>
              )}
              {data.heatmaps?.attacking && (
                <Card>
                  <CardHeader>
                    <CardTitle>Attacking Heatmap</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="bg-gray-800 p-4 rounded-lg">
                      <HeatmapVisualization data={data.heatmaps.attacking} />
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>

          {/* Highlights Tab */}
          <TabsContent value="highlights" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Generated Highlights</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {data.highlights?.map((clip: any, idx: number) => (
                    <div key={idx} className="p-3 bg-gray-800/50 rounded-lg">
                      <div className="font-medium text-white">
                        {clip.eventType?.toUpperCase() || 'Highlight'} #{idx + 1}
                      </div>
                      <div className="text-sm text-gray-400 mt-1">
                        {clip.startFrame || 0} - {clip.endFrame || 0} frames
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      {/* No Data State */}
      {!data && !loading && !job && (
        <Card>
          <CardHeader>
            <CardTitle>No Analysis Data</CardTitle>
            <CardDescription>
              Upload or select a video to begin analysis. Results will appear here when processing completes.
            </CardDescription>
          </CardHeader>
        </Card>
      )}
    </div>
  );
};

/**
 * Status Card Component
 */
interface StatusCardProps {
  label: string;
  value: string;
  icon: React.ReactNode;
}

const StatusCard: React.FC<StatusCardProps> = ({ label, value, icon }) => (
  <Card className="bg-gray-800/50">
    <CardContent className="pt-6 space-y-2">
      <div className="flex items-center gap-2 text-gray-400">{icon}</div>
      <div className="text-sm text-gray-400">{label}</div>
      <div className="text-2xl font-bold text-white">{value}</div>
    </CardContent>
  </Card>
);

/**
 * Heatmap Visualization Component
 */
interface HeatmapVisualizationProps {
  data: any;
}

const HeatmapVisualization: React.FC<HeatmapVisualizationProps> = ({ data }) => {
  if (!data || !data.grid) {
    return <div className="text-gray-500 text-sm">No heatmap data available</div>;
  }

  return (
    <div
      className="aspect-video bg-gray-900 rounded relative overflow-hidden"
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${data.grid[0]?.length || 14}, 1fr)`,
        gap: '1px',
      }}
    >
      {data.grid.flat().map((cell: number, idx: number) => {
        // Convert intensity (0-1) to HSL color
        const hue = (1 - cell) * 240; // Blue (cool) to Red (hot)
        const saturation = cell * 100;
        const lightness = 50 - cell * 40;
        return (
          <div
            key={idx}
            className="aspect-square rounded-sm"
            style={{
              backgroundColor: `hsl(${hue}, ${saturation}%, ${lightness}%)`,
              opacity: 0.8,
            }}
          />
        );
      })}
    </div>
  );
};
