/**
 * Real-time Analytics Viewer
 * Displays live video analysis results with real-time updates
 */

import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { RefreshCw, Play, Pause, Activity, Zap, Users, Target, TrendingUp } from 'lucide-react';

interface RealtimeAnalyticsProps {
  jobId: string;
  onComplete?: (reportId: string) => void;
}

interface FrameData {
  frameIndex: number;
  timestamp: number;
  detections: any[];
  tracked_players: any[];
  analytics: any;
  events: any[];
}

interface ProcessingStats {
  totalFrames: number;
  processedFrames: number;
  progress: number;
  fps: number;
  averageDetectionsPerFrame: number;
  totalPlayers: number;
  totalEvents: number;
}

export const RealtimeAnalyticsViewer: React.FC<RealtimeAnalyticsProps> = ({ jobId, onComplete }) => {
  const [frameData, setFrameData] = useState<FrameData | null>(null);
  const [stats, setStats] = useState<ProcessingStats>({
    totalFrames: 0,
    processedFrames: 0,
    progress: 0,
    fps: 0,
    averageDetectionsPerFrame: 0,
    totalPlayers: 0,
    totalEvents: 0,
  });
  const [jobStatus, setJobStatus] = useState<'processing' | 'done' | 'failed'>('processing');
  const [isLive, setIsLive] = useState(true);
  const subscriptionRef = useRef<any>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameBufferRef = useRef<FrameData[]>([]);
  const statsRef = useRef<ProcessingStats>(stats);

  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);

  // Subscribe to real-time frame updates
  useEffect(() => {
    if (!jobId) return;

    // Subscribe to frame_storage table for this job
    subscriptionRef.current = supabase
      .channel(`frame_analysis:${jobId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'frame_storage',
          filter: `job_id=eq.${jobId}`,
        },
        (payload) => {
          const newFrame: FrameData = {
            frameIndex: payload.new.frame_index,
            timestamp: payload.new.timestamp,
            detections: payload.new.detections || [],
            tracked_players: payload.new.tracked_players || [],
            analytics: payload.new.analytics || {},
            events: payload.new.events || [],
          };

          frameBufferRef.current.push(newFrame);
          if (isLive) {
            setFrameData(newFrame);
            updateStats(newFrame);
          }
        }
      )
      .subscribe();

    // Subscribe to job status updates
    subscriptionRef.current = supabase
      .channel(`job_status:${jobId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'video_analysis_jobs',
          filter: `id=eq.${jobId}`,
        },
        (payload) => {
          const status = payload.new.status;
          setJobStatus(status);

          if (status === 'done' && payload.new.result_id) {
            onComplete?.(payload.new.result_id);
          }
        }
      )
      .subscribe();

    return () => {
      if (subscriptionRef.current) {
        subscriptionRef.current.unsubscribe();
      }
    };
  }, [jobId, isLive, onComplete]);

  // Update stats from frame data
  const updateStats = (frame: FrameData) => {
    setStats((prev) => {
      const newStats = { ...prev };
      newStats.processedFrames = frame.frameIndex + 1;
      newStats.totalPlayers = frame.tracked_players?.length || 0;
      newStats.totalEvents += frame.events?.length || 0;

      if (newStats.processedFrames > 0) {
        const totalDetections = frameBufferRef.current.reduce(
          (sum, f) => sum + (f.detections?.length || 0),
          0
        );
        newStats.averageDetectionsPerFrame =
          Math.round((totalDetections / newStats.processedFrames) * 10) / 10;
      }

      return newStats;
    });
  };

  // Render detections on canvas
  useEffect(() => {
    if (!frameData || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear canvas
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw detections
    frameData.detections.forEach((detection) => {
      const { bbox, class_name, confidence } = detection;
      if (!bbox) return;

      const [x1, y1, x2, y2] = bbox;
      const width = x2 - x1;
      const height = y2 - y1;

      // Color based on class
      const colors: Record<string, string> = {
        player: '#22c55e',
        ball: '#ef4444',
        referee: '#3b82f6',
        goalpost: '#f59e0b',
      };
      const color = colors[class_name] || '#ffffff';

      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.strokeRect(x1, y1, width, height);

      // Draw label
      ctx.fillStyle = color;
      ctx.font = '12px monospace';
      ctx.fillText(`${class_name} (${(confidence * 100).toFixed(0)}%)`, x1, y1 - 5);
    });

    // Draw tracked players
    frameData.tracked_players.forEach((player) => {
      const { bbox, track_id } = player;
      if (!bbox) return;

      const [x1, y1, x2, y2] = bbox;
      ctx.strokeStyle = '#00ff00';
      ctx.lineWidth = 3;
      ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);

      ctx.fillStyle = '#00ff00';
      ctx.font = 'bold 14px monospace';
      ctx.fillText(`T#${track_id}`, x1, y1 - 10);
    });
  }, [frameData]);

  return (
    <div className="w-full space-y-6 bg-gray-900 rounded-lg p-6 border border-gray-800">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`w-3 h-3 rounded-full ${jobStatus === 'processing' ? 'bg-yellow-500 animate-pulse' : jobStatus === 'done' ? 'bg-green-500' : 'bg-red-500'}`} />
          <span className="text-sm font-medium text-gray-300 capitalize">
            {jobStatus === 'processing' ? 'Processing...' : jobStatus === 'done' ? 'Completed' : 'Failed'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsLive(!isLive)}
            className={`flex items-center gap-2 px-3 py-1 rounded text-sm ${isLive ? 'bg-cyan-500/20 text-cyan-300' : 'bg-gray-800 text-gray-300'}`}
          >
            {isLive ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            {isLive ? 'Live' : 'Paused'}
          </button>
          <button className="flex items-center gap-2 px-3 py-1 rounded text-sm bg-gray-800 text-gray-300 hover:text-white">
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>
      </div>

      {/* Main Canvas Display */}
      <div className="relative bg-black rounded-lg overflow-hidden border border-gray-700">
        <canvas
          ref={canvasRef}
          width={1280}
          height={720}
          className="w-full aspect-video bg-black"
        />
        <div className="absolute top-4 left-4 bg-black/70 px-3 py-2 rounded text-sm text-gray-300">
          Frame {frameData?.frameIndex || 0} @ {frameData?.timestamp?.toFixed(2) || 0}s
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-4 gap-4">
        <StatCard
          icon={<Activity className="w-5 h-5" />}
          label="Processed"
          value={`${stats.processedFrames} / ${stats.totalFrames}`}
          color="cyan"
        />
        <StatCard
          icon={<Target className="w-5 h-5" />}
          label="Avg Detections"
          value={stats.averageDetectionsPerFrame.toString()}
          color="emerald"
        />
        <StatCard
          icon={<Users className="w-5 h-5" />}
          label="Players Tracked"
          value={stats.totalPlayers.toString()}
          color="blue"
        />
        <StatCard
          icon={<Zap className="w-5 h-5" />}
          label="Events Detected"
          value={stats.totalEvents.toString()}
          color="amber"
        />
      </div>

      {/* Progress Bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="text-gray-400">Progress</span>
          <span className="font-medium text-gray-300">{stats.progress || 0}%</span>
        </div>
        <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
          <div
            className="bg-gradient-to-r from-cyan-500 to-emerald-500 h-full transition-all"
            style={{
              width: `${Math.min(100, ((stats.processedFrames / Math.max(1, stats.totalFrames)) * 100) || 0)}%`,
            }}
          />
        </div>
      </div>

      {/* Frame Data Display */}
      {frameData && (
        <div className="space-y-3 bg-gray-800/50 rounded-lg p-4 text-sm">
          <h4 className="font-medium text-gray-200 flex items-center gap-2">
            <TrendingUp className="w-4 h-4" /> Current Frame Analytics
          </h4>
          <div className="grid grid-cols-2 gap-3 text-gray-400">
            <div>
              <span className="text-gray-500">Detections:</span>
              <span className="ml-2 text-white font-medium">{frameData.detections.length}</span>
            </div>
            <div>
              <span className="text-gray-500">Events:</span>
              <span className="ml-2 text-white font-medium">{frameData.events.length}</span>
            </div>
            <div>
              <span className="text-gray-500">Tracked Players:</span>
              <span className="ml-2 text-white font-medium">{frameData.tracked_players.length}</span>
            </div>
            <div>
              <span className="text-gray-500">Timestamp:</span>
              <span className="ml-2 text-white font-medium">{frameData.timestamp.toFixed(2)}s</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface StatCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  color: 'cyan' | 'emerald' | 'blue' | 'amber';
}

const StatCard: React.FC<StatCardProps> = ({ icon, label, value, color }) => {
  const colorClasses = {
    cyan: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30',
    emerald: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
    blue: 'bg-blue-500/10 text-blue-300 border-blue-500/30',
    amber: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
  };

  return (
    <div className={`p-4 rounded-lg border ${colorClasses[color]}`}>
      <div className="flex items-center gap-2 mb-2">{icon}</div>
      <div className="text-sm text-gray-400">{label}</div>
      <div className="text-2xl font-bold">{value}</div>
    </div>
  );
};
