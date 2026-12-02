/**
 * Hook for Stream Quality Management
 * Simplifies integration of quality monitoring and enhancement in components
 */

import { useEffect, useState, useRef } from 'react';
import { LiveKitBroadcaster } from '@/lib/livekit';
import { StreamQualityManager, StreamQualityMetrics, BitrateProfile } from '@/lib/stream-quality-manager';
import { VideoEnhancementManager } from '@/lib/video-enhancement';

export interface UseStreamQualityOptions {
  enabled?: boolean;
  metricsInterval?: number;
}

export interface StreamQualityState {
  qualityManager: StreamQualityManager | null;
  videoEnhancer: VideoEnhancementManager | null;
  metrics: StreamQualityMetrics | null;
  currentProfile: BitrateProfile | null;
  healthScore: number;
  isConnected: boolean;
  isReconnecting: boolean;
  reconnectAttempts: number;
}

/**
 * Hook to manage stream quality monitoring and video enhancement
 */
export function useStreamQuality(
  broadcaster: LiveKitBroadcaster | null,
  options?: UseStreamQualityOptions,
): StreamQualityState {
  const [state, setState] = useState<StreamQualityState>({
    qualityManager: null,
    videoEnhancer: null,
    metrics: null,
    currentProfile: null,
    healthScore: 100,
    isConnected: true,
    isReconnecting: false,
    reconnectAttempts: 0,
  });

  const updateIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const enabled = options?.enabled !== false;
  const metricsInterval = options?.metricsInterval || 1000;

  useEffect(() => {
    if (!broadcaster || !enabled) return;

    // Get managers from broadcaster
    const qualityManager = broadcaster.getQualityManager();
    const videoEnhancer = broadcaster.getVideoEnhancer();
    const connectionState = broadcaster.getConnectionState();

    setState((prev) => ({
      ...prev,
      qualityManager,
      videoEnhancer,
      isConnected: connectionState === 'connected',
    }));

    // Set up periodic updates
    if (updateIntervalRef.current) {
      clearInterval(updateIntervalRef.current);
    }

    updateIntervalRef.current = setInterval(() => {
      if (!qualityManager) return;

      const metrics = qualityManager.getMetrics();
      const profile = qualityManager.getCurrentProfile();
      const score = qualityManager.calculateHealthScore();
      const isReconnecting = qualityManager.isCurrentlyReconnecting();

      setState((prev) => ({
        ...prev,
        metrics: metrics || prev.metrics,
        currentProfile: profile || prev.currentProfile,
        healthScore: score,
        isReconnecting,
        reconnectAttempts: broadcaster.getReconnectAttempts(),
        isConnected: broadcaster.getConnectionState() === 'connected',
      }));
    }, metricsInterval);

    return () => {
      if (updateIntervalRef.current) {
        clearInterval(updateIntervalRef.current);
        updateIntervalRef.current = null;
      }
    };
  }, [broadcaster, enabled, metricsInterval]);

  return state;
}

/**
 * Hook to apply video enhancements to a canvas element
 */
export function useVideoEnhancement(
  sourceCanvas: HTMLCanvasElement | null,
  enhancer: VideoEnhancementManager | null,
  enabled: boolean = true,
): {
  processedCanvas: HTMLCanvasElement | null;
  stats: any;
} {
  const [processedCanvas, setProcessedCanvas] = useState<HTMLCanvasElement | null>(null);
  const [stats, setStats] = useState<any>(null);
  const animationFrameRef = useRef<number | null>(null);

  useEffect(() => {
    if (!sourceCanvas || !enhancer || !enabled) return;

    const canvas = document.createElement('canvas');
    setProcessedCanvas(canvas);

    const processFrame = () => {
      try {
        // Process the source canvas with enhancements
        const imageData = enhancer.processFrame(sourceCanvas);

        if (imageData) {
          // Copy processed result to output canvas
          canvas.width = sourceCanvas.width;
          canvas.height = sourceCanvas.height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.putImageData(imageData, 0, 0);
          }

          // Update stats
          const enhancerStats = enhancer.getStats();
          setStats(enhancerStats);
        }
      } catch (err) {
        console.error('[VideoEnhancement] Error processing frame:', err);
      }

      animationFrameRef.current = requestAnimationFrame(processFrame);
    };

    animationFrameRef.current = requestAnimationFrame(processFrame);

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    };
  }, [sourceCanvas, enhancer, enabled]);

  return { processedCanvas, stats };
}

/**
 * Hook to monitor network quality and trigger adaptive bitrate changes
 */
export function useNetworkQualityMonitoring(
  qualityManager: StreamQualityManager | null,
  onQualityChange?: (metrics: StreamQualityMetrics) => void,
) {
  const [qualityLevel, setQualityLevel] = useState<'excellent' | 'good' | 'fair' | 'poor' | 'critical'>(
    'good',
  );

  useEffect(() => {
    if (!qualityManager) return;

    const interval = setInterval(() => {
      const metrics = qualityManager.getMetrics();
      if (!metrics) return;

      let level: 'excellent' | 'good' | 'fair' | 'poor' | 'critical' = 'good';

      if (metrics.uploadBandwidth > 5 && metrics.packetLoss < 0.01) {
        level = 'excellent';
      } else if (metrics.uploadBandwidth > 3 && metrics.packetLoss < 0.02) {
        level = 'good';
      } else if (metrics.uploadBandwidth > 1.5 || metrics.packetLoss < 0.05) {
        level = 'fair';
      } else if (metrics.uploadBandwidth > 0.8) {
        level = 'poor';
      } else {
        level = 'critical';
      }

      if (level !== qualityLevel) {
        setQualityLevel(level);
      }

      onQualityChange?.(metrics);
    }, 2000);

    return () => clearInterval(interval);
  }, [qualityManager, qualityLevel, onQualityChange]);

  return qualityLevel;
}

/**
 * Hook to handle reconnection logic and UI updates
 */
export function useReconnectionHandler(
  broadcaster: LiveKitBroadcaster | null,
  onReconnecting?: () => void,
  onReconnected?: () => void,
) {
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [attemptCount, setAttemptCount] = useState(0);
  const prevCallbacksRef = useRef({ onReconnecting, onReconnected });

  useEffect(() => {
    prevCallbacksRef.current = { onReconnecting, onReconnected };
  }, [onReconnecting, onReconnected]);

  useEffect(() => {
    if (!broadcaster) return;

    const room = broadcaster.getRoom();

    const handleReconnecting = () => {
      setIsReconnecting(true);
      setAttemptCount((prev) => prev + 1);
      prevCallbacksRef.current.onReconnecting?.();
    };

    const handleReconnected = () => {
      setIsReconnecting(false);
      setAttemptCount(0);
      prevCallbacksRef.current.onReconnected?.();
    };

    room.on('reconnecting', handleReconnecting);
    room.on('reconnected', handleReconnected);

    return () => {
      room.off('reconnecting', handleReconnecting);
      room.off('reconnected', handleReconnected);
    };
  }, [broadcaster]);

  return { isReconnecting, attemptCount };
}

/**
 * Hook for automatic video enhancement based on lighting conditions
 */
export function useAutoLightingAdjustment(
  enhancer: VideoEnhancementManager | null,
  sourceCanvas: HTMLCanvasElement | null,
  enabled: boolean = true,
) {
  useEffect(() => {
    if (!enhancer || !sourceCanvas || !enabled) return;

    const interval = setInterval(() => {
      try {
        const ctx = sourceCanvas.getContext('2d');
        if (!ctx) return;

        // Sample the center region for lighting detection
        const x = Math.floor(sourceCanvas.width / 2);
        const y = Math.floor(sourceCanvas.height / 2);
        const sampleSize = Math.min(sourceCanvas.width, sourceCanvas.height) / 4;

        const imageData = ctx.getImageData(x - sampleSize / 2, y - sampleSize / 2, sampleSize, sampleSize);
        const data = imageData.data;

        // Calculate average luminance
        let totalLuma = 0;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          totalLuma += 0.299 * r + 0.587 * g + 0.114 * b;
        }

        const averageLuma = totalLuma / (data.length / 4);
        enhancer.autoAdjustForLighting(averageLuma);
      } catch (err) {
        // Canvas might be null during cleanup
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [enhancer, sourceCanvas, enabled]);
}
