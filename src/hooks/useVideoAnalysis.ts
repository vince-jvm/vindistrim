/**
 * useVideoAnalysis Hook
 * Manages video analysis job lifecycle and real-time result fetching
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';

export interface AnalysisJob {
  id: string;
  videoId: string;
  status: 'queued' | 'processing' | 'done' | 'failed';
  progress: number;
  resultId?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AnalysisResult {
  id: string;
  jobId: string;
  generatedAt: string;
  summary: string;
  totalFrames: number;
  duration: number;
  teamMetrics: any;
  playerMetrics: any;
  events: any[];
  heatmaps: any;
  highlights: any[];
  detectionStats: any;
}

export interface FrameResult {
  frameIndex: number;
  timestamp: number;
  detections: any[];
  trackedPlayers: any[];
  analytics?: any;
  events?: any[];
}

export function useVideoAnalysis(jobId: string | null) {
  const [job, setJob] = useState<AnalysisJob | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [frames, setFrames] = useState<FrameResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const subscriptionRef = useRef<any>(null);

  // Fetch job status
  const fetchJob = useCallback(async () => {
    if (!jobId) return;
    try {
      setLoading(true);
      const { data, error: err } = await supabase
        .from('video_analysis_jobs')
        .select('*')
        .eq('id', jobId)
        .single();

      if (err) throw err;

      setJob({
        id: data.id,
        videoId: data.video_id,
        status: data.status,
        progress: data.progress,
        resultId: data.result_id,
        error: data.error_text,
        createdAt: data.created_at,
        updatedAt: data.updated_at,
      });

      setError(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  // Fetch analysis result
  const fetchResult = useCallback(async (resultId: string) => {
    try {
      const { data, error: err } = await supabase
        .from('video_analysis_reports')
        .select('*')
        .eq('id', resultId)
        .single();

      if (err) throw err;

      setResult({
        id: data.id,
        jobId: jobId || '',
        generatedAt: data.created_at,
        summary: data.summary,
        totalFrames: data.report.totalFrames,
        duration: data.report.duration,
        teamMetrics: data.report.teamMetrics,
        playerMetrics: data.report.playerMetrics,
        events: data.report.events,
        heatmaps: data.report.heatmaps,
        highlights: data.report.highlights,
        detectionStats: data.report.detectionStats,
      });
    } catch (err: any) {
      console.warn('Could not fetch result:', err);
    }
  }, [jobId]);

  useEffect(() => {
    if (job?.status === 'done' && job.resultId) {
      void fetchResult(job.resultId);
    }
  }, [job?.status, job?.resultId, fetchResult]);

  // Fetch all frames for job
  const fetchFrames = useCallback(async () => {
    if (!jobId) return;
    try {
      const { data, error: err } = await supabase
        .from('frame_storage')
        .select('*')
        .eq('job_id', jobId)
        .order('frame_index', { ascending: true });

      if (err) throw err;

      setFrames(
        data.map((f) => ({
          frameIndex: f.frame_index,
          timestamp: f.timestamp,
          detections: f.detections || [],
          trackedPlayers: f.tracked_players || [],
          analytics: f.analytics,
          events: f.events,
        }))
      );
    } catch (err: any) {
      console.warn('Could not fetch frames:', err);
    }
  }, [jobId]);

  // Subscribe to real-time updates
  useEffect(() => {
    if (!jobId) return;

    // Initial fetch
    fetchJob();

    // Subscribe to job status changes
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
          const updated = payload.new;
          setJob({
            id: updated.id,
            videoId: updated.video_id,
            status: updated.status,
            progress: updated.progress,
            resultId: updated.result_id,
            error: updated.error_text,
            createdAt: updated.created_at,
            updatedAt: updated.updated_at,
          });

        }
      )
      .subscribe();

    // Subscribe to new frames
    subscriptionRef.current = supabase
      .channel(`frames:${jobId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'frame_storage',
          filter: `job_id=eq.${jobId}`,
        },
        (payload) => {
          const newFrame = {
            frameIndex: payload.new.frame_index,
            timestamp: payload.new.timestamp,
            detections: payload.new.detections || [],
            trackedPlayers: payload.new.tracked_players || [],
            analytics: payload.new.analytics,
            events: payload.new.events,
          };
          setFrames((prev) => [...prev, newFrame].sort((a, b) => a.frameIndex - b.frameIndex));
        }
      )
      .subscribe();

    return () => {
      if (subscriptionRef.current) {
        subscriptionRef.current.unsubscribe();
      }
    };
  }, [jobId, fetchJob, fetchResult]);

  return {
    job,
    result,
    frames,
    loading,
    error,
    refetch: fetchJob,
    fetchFrames,
  };
}

/**
 * Hook to list all analysis jobs
 */
export function useVideoAnalysisJobs() {
  const [jobs, setJobs] = useState<AnalysisJob[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchJobs = useCallback(async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('video_analysis_jobs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;

      setJobs(
        data.map((d) => ({
          id: d.id,
          videoId: d.video_id,
          status: d.status,
          progress: d.progress,
          resultId: d.result_id,
          error: d.error_text,
          createdAt: d.created_at,
          updatedAt: d.updated_at,
        }))
      );
    } catch (err) {
      console.error('Failed to fetch jobs:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchJobs();

    // Subscribe to new jobs
    const subscription = supabase
      .channel('analysis_jobs')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'video_analysis_jobs',
        },
        () => fetchJobs()
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [fetchJobs]);

  return { jobs, loading, refetch: fetchJobs };
}
