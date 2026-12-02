/**
 * WebRTC Module - Now powered by LiveKit SFU
 * 
 * This module maintains backward-compatible API surface while using LiveKit
 * for production-grade media distribution with:
 * - Automatic TURN/STUN handling
 * - Reconnection with exponential backoff
 * - Scalable to thousands of viewers
 * - Adaptive bitrate streaming
 */

import { LiveKitBroadcaster, LiveKitViewer, type ViewerVideoQuality } from '@/lib/livekit';

// WebRTC Stats interface (kept for backward compatibility)
export interface WebRTCStats {
  totalBytesSent: number;
  totalBytesReceived: number;
  bitrate: number;
  roundTripTime: number;
  packetsLost: number;
  jitter: number;
  peerCount: number;
  timestamp: number;
}

// Callbacks for BroadcasterPeerManager
export interface BroadcasterPeerCallbacks {
  onPeerCountChange?: (count: number) => void;
  onStatsUpdate?: (stats: WebRTCStats) => void;
  onError?: (error: string) => void;
}

/**
 * BroadcasterPeerManager - Now wraps LiveKit SFU
 * Maintains the same API as before but uses LiveKit under the hood
 */
export class BroadcasterPeerManager {
  private livekitBroadcaster: LiveKitBroadcaster;
  private localStream: MediaStream;
  private callbacks: BroadcasterPeerCallbacks;
  private statsInterval: ReturnType<typeof setInterval> | null = null;

  constructor(streamId: string, stream: MediaStream, callbacks?: BroadcasterPeerCallbacks) {
    this.localStream = stream;
    this.callbacks = callbacks || {};
    
    this.livekitBroadcaster = new LiveKitBroadcaster(streamId, {
      onViewerCountChange: (count) => {
        this.callbacks.onPeerCountChange?.(count);
        // Also generate stats
        const stats: WebRTCStats = {
          totalBytesSent: 0,
          totalBytesReceived: 0,
          bitrate: 0,
          roundTripTime: 0,
          packetsLost: 0,
          jitter: 0,
          peerCount: count,
          timestamp: Date.now(),
        };
        this.callbacks.onStatsUpdate?.(stats);
      },
      onError: (error) => {
        console.error('[BroadcasterPeerManager] LiveKit error:', error);
        this.callbacks.onError?.(error);
      },
      onReconnecting: () => {
        console.log('[BroadcasterPeerManager] Reconnecting to LiveKit...');
      },
      onReconnected: () => {
        console.log('[BroadcasterPeerManager] Reconnected to LiveKit');
      },
    });
  }

  async start(): Promise<void> {
    await this.livekitBroadcaster.start(this.localStream);
    console.log('[BroadcasterPeerManager] LiveKit broadcasting started');
  }

  updateStream(newStream: MediaStream): void {
    this.localStream = newStream;
    this.livekitBroadcaster.updateStream(newStream).catch(err => {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[BroadcasterPeerManager] Failed to update stream:', message);
      this.callbacks.onError?.(`Camera feed could not be published to viewers: ${message}`);
    });
  }

  getPeerCount(): number {
    return this.livekitBroadcaster.getViewerCount();
  }

  async destroy(): Promise<void> {
    if (this.statsInterval) {
      clearInterval(this.statsInterval);
      this.statsInterval = null;
    }
    await this.livekitBroadcaster.destroy();
    this.callbacks.onPeerCountChange?.(0);
    console.log('[BroadcasterPeerManager] Destroyed');
  }
}

// Keep the original BroadcasterManager as an alias for backward compatibility
export const BroadcasterManager = BroadcasterPeerManager;

// Callbacks for ViewerPeerManager
export interface ViewerPeerCallbacks {
  onRemoteStream?: (stream: MediaStream) => void;
  onConnectionStateChange?: (state: string) => void;
  onError?: (error: string) => void;
  onViewerCountChange?: (count: number) => void;
}

/**
 * ViewerPeerManager - Now wraps LiveKit SFU
 * Maintains the same API as before but uses LiveKit under the hood
 */
export class ViewerPeerManager {
  private livekitViewer: LiveKitViewer;
  private callbacks: ViewerPeerCallbacks;

  constructor(streamId: string, callbacks?: ViewerPeerCallbacks) {
    this.callbacks = callbacks || {};
    
    this.livekitViewer = new LiveKitViewer(streamId, {
      onRemoteStream: (stream) => {
        this.callbacks.onRemoteStream?.(stream);
      },
      onConnectionStateChange: (state) => {
        this.callbacks.onConnectionStateChange?.(state);
      },
      onError: (error) => {
        this.callbacks.onError?.(error);
      },
      onViewerCountChange: (count) => {
        this.callbacks.onViewerCountChange?.(count);
      },
      onReconnecting: () => {
        this.callbacks.onConnectionStateChange?.('reconnecting');
      },
      onReconnected: () => {
        this.callbacks.onConnectionStateChange?.('connected');
      },
    });
  }

  async connect(): Promise<void> {
    await this.livekitViewer.connect();
  }

  setVideoQuality(quality: ViewerVideoQuality): void {
    this.livekitViewer.setVideoQuality(quality);
  }

  disconnect(): void {
    this.livekitViewer.disconnect();
  }

  async destroy(): Promise<void> {
    this.disconnect();
  }
}

/**
 * ViewerManager - Legacy alias, also wraps LiveKit
 */
export class ViewerManager {
  private viewer: LiveKitViewer;
  private onStream?: (stream: MediaStream) => void;

  constructor(streamId: string, opts?: { onStream: (s: MediaStream) => void }) {
    this.onStream = opts?.onStream;
    this.viewer = new LiveKitViewer(streamId, {
      onRemoteStream: (stream) => {
        this.onStream?.(stream);
      },
    });
  }

  async connect(): Promise<void> {
    await this.viewer.connect();
  }

  async destroy(): Promise<void> {
    this.viewer.disconnect();
  }
}
