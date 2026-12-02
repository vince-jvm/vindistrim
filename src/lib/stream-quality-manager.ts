/**
 * Stream Quality Manager
 * Handles adaptive bitrate, network monitoring, and reconnection logic
 */

import {
  ConnectionQuality,
  ConnectionState,
  LocalAudioTrack,
  LocalVideoTrack,
  Room,
} from 'livekit-client';
import type { AudioSenderStats, VideoSenderStats } from 'livekit-client';

export interface StreamQualityMetrics {
  uploadBandwidth: number; // Mbps
  packetLoss: number; // 0-1
  droppedFrames: number;
  rtt: number; // milliseconds
  jitter: number; // milliseconds
  videoQuality: ConnectionQuality;
  audioQuality: ConnectionQuality;
  timestamp: number;
}

export interface BitrateProfile {
  name: string;
  resolution: { width: number; height: number };
  fps: number;
  videoBitrate: number; // kbps
  audioBitrate: number; // kbps
}

export const BITRATE_PROFILES: Record<string, BitrateProfile> = {
  ultra_high: {
    name: '1080p Ultra HD',
    resolution: { width: 1920, height: 1080 },
    fps: 60,
    videoBitrate: 8000,
    audioBitrate: 128,
  },
  high: {
    name: '1080p HD',
    resolution: { width: 1920, height: 1080 },
    fps: 30,
    videoBitrate: 6000,
    audioBitrate: 128,
  },
  standard: {
    name: '720p Standard',
    resolution: { width: 1280, height: 720 },
    fps: 30,
    videoBitrate: 4000,
    audioBitrate: 128,
  },
  low: {
    name: '480p Low',
    resolution: { width: 854, height: 480 },
    fps: 30,
    videoBitrate: 1500,
    audioBitrate: 96,
  },
  very_low: {
    name: '360p Very Low',
    resolution: { width: 640, height: 360 },
    fps: 24,
    videoBitrate: 800,
    audioBitrate: 64,
  },
  audio_only: {
    name: 'Audio Only',
    resolution: { width: 0, height: 0 },
    fps: 0,
    videoBitrate: 0,
    audioBitrate: 64,
  },
};

export interface ReconnectConfig {
  maxRetries: number;
  initialDelayMs: number;
  maxDelayMs: number;
  backoffMultiplier: number;
  keepAliveIntervalMs: number;
  timeoutMs: number;
}

export const DEFAULT_RECONNECT_CONFIG: ReconnectConfig = {
  maxRetries: 20, // Increased from 10 for better resilience
  initialDelayMs: 500, // Start at 500ms
  maxDelayMs: 10000, // Cap at 10s
  backoffMultiplier: 1.5, // More gradual backoff
  keepAliveIntervalMs: 5000, // Keep-alive ping every 5s
  timeoutMs: 15000, // Connection timeout
};

export class StreamQualityManager {
  private room: Room;
  private metrics: StreamQualityMetrics[] = [];
  private currentProfile: BitrateProfile = BITRATE_PROFILES.standard;
  private metricsInterval: ReturnType<typeof setInterval> | null = null;
  private keepAliveInterval: ReturnType<typeof setInterval> | null = null;
  private reconnectConfig: ReconnectConfig;
  private onMetricsChange?: (metrics: StreamQualityMetrics) => void;
  private onProfileChange?: (profile: BitrateProfile) => void;
  private isReconnecting = false;
  private collecting = false;
  private destroyed = false;
  private lastSentSample: { bytes: number; timestamp: number } | null = null;

  constructor(
    room: Room,
    reconnectConfig?: Partial<ReconnectConfig>,
    callbacks?: {
      onMetricsChange?: (metrics: StreamQualityMetrics) => void;
      onProfileChange?: (profile: BitrateProfile) => void;
    },
  ) {
    this.room = room;
    this.reconnectConfig = { ...DEFAULT_RECONNECT_CONFIG, ...reconnectConfig };
    this.onMetricsChange = callbacks?.onMetricsChange;
    this.onProfileChange = callbacks?.onProfileChange;
    this.startMonitoring();
  }

  private startMonitoring(): void {
    // Monitor metrics every 2 seconds
    this.metricsInterval = setInterval(() => {
      void this.collectMetrics().then((collected) => {
        if (collected) this.adaptBitrate();
      });
    }, 2000);

    // Keep-alive ping to detect dead connections
    this.keepAliveInterval = setInterval(() => {
      this.sendKeepAlive();
    }, this.reconnectConfig.keepAliveIntervalMs);
  }

  /**
   * Reads WebRTC sender stats from every published local track.
   * Returns false when there is nothing to measure yet (not publishing, or first sample).
   */
  private async collectMetrics(): Promise<boolean> {
    if (this.collecting || this.destroyed) return false;
    const participant = this.room.localParticipant;
    if (!participant || this.room.state !== ConnectionState.Connected) return false;

    this.collecting = true;
    try {
      const senderStats: Array<AudioSenderStats | VideoSenderStats> = [];
      for (const publication of participant.trackPublications.values()) {
        const track = publication.track;
        if (track instanceof LocalVideoTrack) {
          senderStats.push(...(await track.getSenderStats()));
        } else if (track instanceof LocalAudioTrack) {
          const stats = await track.getSenderStats();
          if (stats) senderStats.push(stats);
        }
      }
      if (this.destroyed || senderStats.length === 0) return false;

      let packetLossSum = 0;
      let rttSum = 0;
      let rttCount = 0;
      let jitterSum = 0;
      let jitterCount = 0;
      let totalBytes = 0;
      let latestTimestamp = 0;

      for (const stats of senderStats) {
        const sent = stats.packetsSent ?? 0;
        const lost = stats.packetsLost ?? 0;
        packetLossSum += sent + lost > 0 ? lost / (sent + lost) : 0;
        if (stats.roundTripTime !== undefined) {
          rttSum += stats.roundTripTime;
          rttCount += 1;
        }
        if (stats.jitter !== undefined) {
          jitterSum += stats.jitter;
          jitterCount += 1;
        }
        totalBytes += stats.bytesSent ?? 0;
        latestTimestamp = Math.max(latestTimestamp, stats.timestamp);
      }

      // Bitrate is derived from the bytes sent between two consecutive samples.
      const previous = this.lastSentSample;
      this.lastSentSample = { bytes: totalBytes, timestamp: latestTimestamp };
      let uploadBandwidth = this.metrics[this.metrics.length - 1]?.uploadBandwidth;
      if (previous && latestTimestamp > previous.timestamp && totalBytes >= previous.bytes) {
        const seconds = (latestTimestamp - previous.timestamp) / 1000;
        uploadBandwidth = Math.round((((totalBytes - previous.bytes) * 8) / seconds / 1_000_000) * 100) / 100;
      }
      if (uploadBandwidth === undefined) return false;

      const metrics: StreamQualityMetrics = {
        uploadBandwidth,
        packetLoss: packetLossSum / senderStats.length,
        // Sender stats do not expose dropped frames
        droppedFrames: 0,
        rtt: rttCount ? Math.round((rttSum / rttCount) * 1000) : 0,
        jitter: jitterCount ? Math.round((jitterSum / jitterCount) * 1000) : 0,
        videoQuality: participant.connectionQuality ?? ConnectionQuality.Unknown,
        audioQuality: participant.connectionQuality ?? ConnectionQuality.Unknown,
        timestamp: Date.now(),
      };

      this.metrics.push(metrics);
      if (this.metrics.length > 30) {
        this.metrics.shift(); // Keep last 60 seconds
      }

      this.onMetricsChange?.(metrics);
      return true;
    } catch (error) {
      console.debug('[StreamQuality] Could not read sender stats:', error);
      return false;
    } finally {
      this.collecting = false;
    }
  }

  private adaptBitrate(): void {
    if (this.metrics.length === 0) return;

    const current = this.metrics[this.metrics.length - 1];
    const previous = this.metrics[Math.max(0, this.metrics.length - 6)]; // Last 12s

    // Decision logic based on network conditions
    let newProfile: BitrateProfile | null = null;

    // Severe degradation - switch down
    if (
      current.uploadBandwidth < 0.5 ||
      current.packetLoss > 0.15 ||
      current.rtt > 400 ||
      current.videoQuality === ConnectionQuality.Poor
    ) {
      if (this.currentProfile !== BITRATE_PROFILES.audio_only) {
        newProfile = BITRATE_PROFILES.audio_only;
      }
    }

    // Very poor conditions
    if (
      current.uploadBandwidth < 1 ||
      current.packetLoss > 0.1 ||
      current.rtt > 300 ||
      current.videoQuality === ConnectionQuality.Poor
    ) {
      if (
        this.currentProfile !== BITRATE_PROFILES.very_low &&
        this.currentProfile !== BITRATE_PROFILES.audio_only
      ) {
        newProfile = BITRATE_PROFILES.very_low;
      }
    }

    // Poor conditions
    if (
      current.uploadBandwidth < 2 ||
      current.packetLoss > 0.05 ||
      current.rtt > 200 ||
      current.videoQuality === ConnectionQuality.Poor
    ) {
      if (
        this.currentProfile !== BITRATE_PROFILES.low &&
        this.currentProfile !== BITRATE_PROFILES.very_low &&
        this.currentProfile !== BITRATE_PROFILES.audio_only
      ) {
        newProfile = BITRATE_PROFILES.low;
      }
    }

    // Moderate conditions
    if (current.uploadBandwidth < 3 || current.packetLoss > 0.02 || current.rtt > 150) {
      if (
        this.currentProfile !== BITRATE_PROFILES.standard &&
        this.currentProfile !== BITRATE_PROFILES.low &&
        this.currentProfile !== BITRATE_PROFILES.very_low &&
        this.currentProfile !== BITRATE_PROFILES.audio_only
      ) {
        newProfile = BITRATE_PROFILES.standard;
      }
    }

    // Good recovery - upgrade if sustained
    if (
      current.uploadBandwidth > 5 &&
      current.packetLoss < 0.01 &&
      current.rtt < 100 &&
      previous &&
      previous.uploadBandwidth > 4
    ) {
      if (this.currentProfile === BITRATE_PROFILES.standard || this.currentProfile === BITRATE_PROFILES.low) {
        newProfile = BITRATE_PROFILES.high;
      }
    }

    // Excellent conditions - upgrade to ultra
    if (
      current.uploadBandwidth > 7 &&
      current.packetLoss < 0.005 &&
      current.rtt < 80 &&
      previous &&
      previous.uploadBandwidth > 6
    ) {
      if (
        this.currentProfile === BITRATE_PROFILES.high ||
        this.currentProfile === BITRATE_PROFILES.standard
      ) {
        newProfile = BITRATE_PROFILES.ultra_high;
      }
    }

    if (newProfile && newProfile !== this.currentProfile) {
      this.setProfile(newProfile);
    }
  }

  setProfile(profile: BitrateProfile): void {
    if (profile === this.currentProfile) return;

    this.currentProfile = profile;

    // LiveKit applies encoder limits when a track is published, so switching profile only
    // records the decision and notifies listeners.
    this.onProfileChange?.(profile);
    console.log('[StreamQuality] Switched to profile:', profile.name);
  }

  private sendKeepAlive(): void {
    // Send periodic keep-alive to detect dead connections
    if (this.room.state === 'connected') {
      // LiveKit automatically sends keep-alives, but we can add additional monitoring
      console.debug('[StreamQuality] Keep-alive check: connection stable');
    }
  }

  getMetrics(): StreamQualityMetrics | null {
    return this.metrics[this.metrics.length - 1] || null;
  }

  getCurrentProfile(): BitrateProfile {
    return this.currentProfile;
  }

  getRecentMetrics(seconds: number = 10): StreamQualityMetrics[] {
    const now = Date.now();
    return this.metrics.filter((m) => now - m.timestamp <= seconds * 1000);
  }

  calculateAverageMetrics(metrics: StreamQualityMetrics[]): Partial<StreamQualityMetrics> {
    if (metrics.length === 0) return {};
    return {
      uploadBandwidth: metrics.reduce((sum, m) => sum + m.uploadBandwidth, 0) / metrics.length,
      packetLoss: metrics.reduce((sum, m) => sum + m.packetLoss, 0) / metrics.length,
      droppedFrames: metrics.reduce((sum, m) => sum + m.droppedFrames, 0) / metrics.length,
      rtt: metrics.reduce((sum, m) => sum + m.rtt, 0) / metrics.length,
      jitter: metrics.reduce((sum, m) => sum + m.jitter, 0) / metrics.length,
    };
  }

  calculateHealthScore(): number {
    const metrics = this.getMetrics();
    if (!metrics) return 100;

    let score = 100;

    // Bandwidth (0-100)
    if (metrics.uploadBandwidth < 1) score -= 50;
    else if (metrics.uploadBandwidth < 2) score -= 30;
    else if (metrics.uploadBandwidth < 3) score -= 15;
    else if (metrics.uploadBandwidth < 5) score -= 5;

    // Packet loss (0-100)
    if (metrics.packetLoss > 0.1) score -= 30;
    else if (metrics.packetLoss > 0.05) score -= 20;
    else if (metrics.packetLoss > 0.01) score -= 10;

    // RTT (0-100)
    if (metrics.rtt > 300) score -= 20;
    else if (metrics.rtt > 200) score -= 10;
    else if (metrics.rtt > 100) score -= 5;

    return Math.max(0, Math.min(100, score));
  }

  destroy(): void {
    this.destroyed = true;
    if (this.metricsInterval) clearInterval(this.metricsInterval);
    if (this.keepAliveInterval) clearInterval(this.keepAliveInterval);
    this.metrics = [];
  }

  getReconnectConfig(): ReconnectConfig {
    return this.reconnectConfig;
  }

  setReconnecting(isReconnecting: boolean): void {
    this.isReconnecting = isReconnecting;
  }

  isCurrentlyReconnecting(): boolean {
    return this.isReconnecting;
  }
}

/**
 * Calculate next reconnect delay using exponential backoff with jitter
 */
export function calculateReconnectDelay(
  attemptNumber: number,
  config: ReconnectConfig,
): number {
  // Exponential backoff with jitter
  const exponentialDelay = Math.min(
    config.initialDelayMs * Math.pow(config.backoffMultiplier, attemptNumber),
    config.maxDelayMs,
  );

  // Add random jitter (±10%)
  const jitter = exponentialDelay * 0.1 * (Math.random() * 2 - 1);
  return Math.max(100, Math.round(exponentialDelay + jitter));
}

/**
 * Determine if a reconnection attempt should be made
 */
export function shouldAttemptReconnect(
  attemptNumber: number,
  config: ReconnectConfig,
  lastErrorTime?: number,
): boolean {
  if (attemptNumber >= config.maxRetries) {
    return false;
  }

  // Don't attempt if we're reconnecting too frequently (rate limiting)
  if (lastErrorTime && Date.now() - lastErrorTime < 100) {
    return false;
  }

  return true;
}
