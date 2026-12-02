/**
 * LiveKit Production-Ready Integration
 * Replaces peer-to-peer WebRTC with LiveKit SFU for:
 * - Scalable broadcasting to thousands of viewers
 * - Built-in TURN/STUN, reconnection, and adaptive bitrate
 * - Multi-participant interactive services
 */

import {
  Room,
  RoomEvent,
  Track,
  LocalTrack,
  RemoteTrack,
  RemoteTrackPublication,
  RemoteParticipant,
  LocalParticipant,
  ConnectionState,
  VideoPresets,
  LocalVideoTrack,
  LocalAudioTrack,
  AudioPresets,
  createLocalTracks,
  VideoPreset,
  VideoCodec,
  ParticipantEvent,
  TrackPublication,
  ConnectionQuality,
  DisconnectReason,
  VideoQuality as LiveKitVideoQuality,
} from 'livekit-client';
import { supabase, SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/supabase';
import { StreamQualityManager, DEFAULT_RECONNECT_CONFIG, calculateReconnectDelay, shouldAttemptReconnect } from '@/lib/stream-quality-manager';
import { VideoEnhancementManager, DEFAULT_ENHANCEMENT_CONFIG } from '@/lib/video-enhancement';

// ─── LiveKit Server URL (fallback if edge function does not return one) ──────
const LIVEKIT_FALLBACK_URL = 'wss://moc-tv-bfhwa7x3.livekit.cloud';

// ─── Token Fetching ─────────────────────────────────────────────────────────

export interface TokenRequest {
  roomName: string;
  identity: string;
  name?: string;
  role: 'broadcaster' | 'viewer' | 'participant' | 'host';
  metadata?: Record<string, any>;
}

export interface TokenResponse {
  token: string;
  url: string;
  roomName: string;
  identity: string;
  role: string;
  success: boolean;
  error?: string;
}

function getEdgeFunctionApiKey() {
  return SUPABASE_ANON_KEY;
}

async function invokeTokenFunction(functionName: string, payload: Record<string, unknown>) {
  return supabase.functions.invoke(functionName, { body: payload });
}

async function directInvokeTokenFunction(
  functionName: string,
  payload: Record<string, unknown>,
  accessToken?: string,
  includeAuthHeader = true,
) {
  const edgeKey = getEdgeFunctionApiKey();
  const authToken = accessToken || edgeKey;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: edgeKey,
  };

  if (includeAuthHeader) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const response = await fetch(`${SUPABASE_URL}/functions/v1/${functionName}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  let responseBody: any = null;
  try {
    responseBody = await response.clone().json();
  } catch {
    try {
      const text = await response.text();
      responseBody = text ? { error: text } : null;
    } catch {
      responseBody = null;
    }
  }

  if (!response.ok) {
    const detail = responseBody?.error || response.statusText || `HTTP ${response.status}`;
    throw new Error(detail);
  }

  return responseBody;
}

async function parseInvokeError(error: unknown, data: unknown): Promise<string> {
  let detail = (data as any)?.error || (error as any)?.message || 'Failed to get LiveKit token';
  const response = (error as any)?.context;
  if (response && typeof response.clone === 'function') {
    try {
      const json = await response.clone().json();
      if (json?.error) detail = json.error;
    } catch {
      try {
        const text = await response.clone().text();
        if (text) detail = text;
      } catch {
        // Keep fallback detail
      }
    }
  }
  return detail;
}

async function safeInvokeTokenFunction(functionName: string, payload: Record<string, unknown>) {
  try {
    return await invokeTokenFunction(functionName, payload);
  } catch (error: any) {
    return { data: null, error };
  }
}

async function safeDirectInvokeTokenFunction(
  functionName: string,
  payload: Record<string, unknown>,
  accessToken?: string,
  includeAuthHeader = true,
) {
  try {
    const data = await directInvokeTokenFunction(functionName, payload, accessToken, includeAuthHeader);
    return { data, error: null as any };
  } catch (error: any) {
    return { data: null, error };
  }
}

export async function getLiveKitToken(req: TokenRequest): Promise<TokenResponse> {
  // Get the current authenticated user to include in the token request
  const { data: { session } } = await supabase.auth.getSession();

  const payload = {
    ...req,
    userId: session?.user?.id,
    userEmail: session?.user?.email,
  };

  // Try primary function name first.
  const primary = await safeInvokeTokenFunction('livekit-token', payload);
  if (!primary.error && primary.data?.success) {
    return primary.data as TokenResponse;
  }

  // Backward-compatibility: some deployments still expose this legacy function.
  const legacy = await safeInvokeTokenFunction('get-livekit-token', payload);
  if (!legacy.error && legacy.data?.success) {
    return legacy.data as TokenResponse;
  }

  // Fallback chain for deployments with mixed JWT verification settings.
  const directWithSessionPrimary = await safeDirectInvokeTokenFunction('livekit-token', payload, session?.access_token, true);
  if (!directWithSessionPrimary.error && directWithSessionPrimary.data?.success) {
    return directWithSessionPrimary.data as TokenResponse;
  }

  const directWithSessionLegacy = await safeDirectInvokeTokenFunction('get-livekit-token', payload, session?.access_token, true);
  if (!directWithSessionLegacy.error && directWithSessionLegacy.data?.success) {
    return directWithSessionLegacy.data as TokenResponse;
  }

  const directNoAuthPrimary = await safeDirectInvokeTokenFunction('livekit-token', payload, undefined, false);
  if (!directNoAuthPrimary.error && directNoAuthPrimary.data?.success) {
    return directNoAuthPrimary.data as TokenResponse;
  }

  const directNoAuthLegacy = await safeDirectInvokeTokenFunction('get-livekit-token', payload, undefined, false);
  if (!directNoAuthLegacy.error && directNoAuthLegacy.data?.success) {
    return directNoAuthLegacy.data as TokenResponse;
  }

  const primaryError = primary.error ? await parseInvokeError(primary.error, primary.data) : null;
  const legacyError = legacy.error ? await parseInvokeError(legacy.error, legacy.data) : null;
  const directSessionPrimaryError = directWithSessionPrimary.error
    ? await parseInvokeError(directWithSessionPrimary.error, directWithSessionPrimary.data)
    : null;
  const directSessionLegacyError = directWithSessionLegacy.error
    ? await parseInvokeError(directWithSessionLegacy.error, directWithSessionLegacy.data)
    : null;
  const directNoAuthPrimaryError = directNoAuthPrimary.error
    ? await parseInvokeError(directNoAuthPrimary.error, directNoAuthPrimary.data)
    : null;
  const directNoAuthLegacyError = directNoAuthLegacy.error
    ? await parseInvokeError(directNoAuthLegacy.error, directNoAuthLegacy.data)
    : null;

  const errors = [
    primaryError,
    legacyError,
    directSessionPrimaryError,
    directSessionLegacyError,
    directNoAuthPrimaryError,
    directNoAuthLegacyError,
  ];
  const requiresAuth = errors.some((msg) => /401|unauthorized|jwt|auth/i.test(msg || ''));
  const isViewerRole = req.role === 'viewer';
  const hasSession = !!session?.access_token;
  const authRequiredMessage = (!isViewerRole && !hasSession && requiresAuth)
    ? 'Streaming as a broadcaster requires sign-in. Please sign in and try again.'
    : null;

  throw new Error(
    authRequiredMessage ||
    primaryError ||
    legacyError ||
    directSessionPrimaryError ||
    directSessionLegacyError ||
    directNoAuthPrimaryError ||
    directNoAuthLegacyError ||
    primary.data?.error ||
    legacy.data?.error ||
    directWithSessionPrimary.data?.error ||
    directWithSessionLegacy.data?.error ||
    directNoAuthPrimary.data?.error ||
    directNoAuthLegacy.data?.error ||
    'Token generation failed',
  );
}

// ─── Room Connection Helpers ────────────────────────────────────────────────

export interface RoomConfig {
  adaptiveStream?: boolean;
  dynacast?: boolean;
  videoCaptureDefaults?: {
    resolution?: { width: number; height: number; frameRate: number };
  };
  publishDefaults?: {
    videoSimulcastLayers?: VideoPreset[];
    videoCodec?: VideoCodec;
  };
}

export function createRoom(config?: RoomConfig): Room {
  return new Room({
    adaptiveStream: config?.adaptiveStream !== false,
    dynacast: config?.dynacast !== false,
    videoCaptureDefaults: config?.videoCaptureDefaults || {
      resolution: VideoPresets.h1080.resolution,
    },
    publishDefaults: config?.publishDefaults || {
      videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360],
      videoCodec: 'vp8',
    },
    disconnectOnPageLeave: true,
    reconnectPolicy: {
      nextRetryDelayInMs: (context) => {
        if (!shouldAttemptReconnect(context.retryCount, DEFAULT_RECONNECT_CONFIG)) return null;
        // Enhanced exponential backoff with jitter for mobile resilience
        return calculateReconnectDelay(
          context.retryCount,
          DEFAULT_RECONNECT_CONFIG
        );
      },
    },
  });
}

export async function connectToRoom(
  room: Room,
  token: string,
  url: string,
): Promise<void> {
  await room.connect(url, token, {
    autoSubscribe: true,
  });
}

// ─── Broadcaster Manager (LiveKit SFU) ──────────────────────────────────────

export interface LiveKitBroadcasterCallbacks {
  onViewerCountChange?: (count: number) => void;
  onConnectionStateChange?: (state: ConnectionState) => void;
  onError?: (error: string) => void;
  onReconnecting?: () => void;
  onReconnected?: () => void;
  onQualityMetrics?: (metrics: any) => void;
  onQualityProfileChange?: (profile: any) => void;
}

export class LiveKitBroadcaster {
  private room: Room;
  private streamId: string;
  private identity: string;
  private callbacks: LiveKitBroadcasterCallbacks;
  private destroyed = false;
  private viewerCountInterval: ReturnType<typeof setInterval> | null = null;
  private qualityManager: StreamQualityManager | null = null;
  private videoEnhancer: VideoEnhancementManager | null = null;
  private reconnectAttempts = 0;
  private lastReconnectTime = 0;
  private streamUpdatePromise: Promise<void> = Promise.resolve();

  constructor(streamId: string, callbacks?: LiveKitBroadcasterCallbacks) {
    this.streamId = streamId;
    this.identity = `broadcaster_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    this.callbacks = callbacks || {};
    this.room = createRoom({
      videoCaptureDefaults: {
        resolution: { width: 1920, height: 1080, frameRate: 30 },
      },
    });
    this.setupRoomListeners();
  }

  private setupRoomListeners() {
    this.room.on(RoomEvent.ParticipantConnected, () => {
      this.updateViewerCount();
    });

    this.room.on(RoomEvent.ParticipantDisconnected, () => {
      this.updateViewerCount();
    });

    this.room.on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
      this.callbacks.onConnectionStateChange?.(state);
      
      if (state === ConnectionState.Connected) {
        this.reconnectAttempts = 0;
        console.log('[LiveKit] Connected - reset reconnect counter');
      }
      
      if (state === ConnectionState.Disconnected && !this.destroyed) {
        this.callbacks.onError?.('Disconnected from LiveKit server');
      }
    });

    this.room.on(RoomEvent.Reconnecting, () => {
      this.reconnectAttempts++;
      this.lastReconnectTime = Date.now();
      this.qualityManager?.setReconnecting(true);
      console.log(`[LiveKit] Reconnecting (attempt ${this.reconnectAttempts})...`);
      this.callbacks.onReconnecting?.();
    });

    this.room.on(RoomEvent.Reconnected, () => {
      this.qualityManager?.setReconnecting(false);
      console.log('[LiveKit] Reconnected successfully');
      this.callbacks.onReconnected?.();
    });

    this.room.on(RoomEvent.ConnectionQualityChanged, (quality, participant) => {
      if (participant.isLocal) {
        console.log('[LiveKit] Local connection quality:', quality);
      }
    });

    this.room.on(RoomEvent.MediaDevicesError, (error) => {
      console.error('[LiveKit] Media device error:', error);
      this.callbacks.onError?.(`Media device error: ${error.message}`);
    });

    this.room.on(RoomEvent.Disconnected, (reason?: DisconnectReason) => {
      if (!this.destroyed) {
        console.warn('[LiveKit] Disconnected, reason:', reason);
      }
    });
  }

  private updateViewerCount() {
    const count = this.room.remoteParticipants.size;
    this.callbacks.onViewerCountChange?.(count);
  }

  async start(localStream: MediaStream): Promise<void> {
    try {
      // Get token for broadcaster role
      const tokenData = await getLiveKitToken({
        roomName: `stream-${this.streamId}`,
        identity: this.identity,
        name: 'Broadcaster',
        role: 'broadcaster',
        metadata: { streamId: this.streamId, role: 'broadcaster' },
      });

      // Connect to room
      const livekitUrl = tokenData.url || LIVEKIT_FALLBACK_URL;
      await connectToRoom(this.room, tokenData.token, livekitUrl);

      // Initialize stream quality manager for monitoring and adaptive bitrate
      this.qualityManager = new StreamQualityManager(this.room, undefined, {
        onMetricsChange: (metrics) => {
          this.callbacks.onQualityMetrics?.(metrics);
        },
        onProfileChange: (profile) => {
          this.callbacks.onQualityProfileChange?.(profile);
        },
      });

      // Initialize video enhancement for low-light, denoise, stabilization
      this.videoEnhancer = new VideoEnhancementManager(undefined, DEFAULT_ENHANCEMENT_CONFIG);

      // Publish local tracks from the existing MediaStream
      const tracks = localStream.getTracks();
      for (const track of tracks) {
        if (track.kind === 'video') {
          const localVideoTrack = new LocalVideoTrack(track, undefined, false);
          await this.room.localParticipant.publishTrack(localVideoTrack, {
            simulcast: true,
            videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360, VideoPresets.h720, VideoPresets.h1080],
            videoCodec: 'vp8',
          });
        } else if (track.kind === 'audio') {
          const localAudioTrack = new LocalAudioTrack(track, undefined, false);
          await this.room.localParticipant.publishTrack(localAudioTrack);
        }
      }

      // Start viewer count polling
      this.viewerCountInterval = setInterval(() => {
        if (!this.destroyed) this.updateViewerCount();
      }, 5000);

      console.log('[LiveKit] Broadcaster started, room:', tokenData.roomName);
      console.log('[LiveKit] Stream quality monitoring enabled');
      console.log('[LiveKit] Video enhancement system initialized');
    } catch (err: any) {
      console.error('[LiveKit] Failed to start broadcasting:', err);
      this.callbacks.onError?.(err.message || 'Failed to start broadcasting');
      throw err;
    }
  }

  async updateStream(newStream: MediaStream): Promise<void> {
    const updateTracks = async () => {
      if (this.destroyed) return;

      const localParticipant = this.room.localParticipant;
      const newTracks = newStream.getTracks();
      const newTrackKinds = new Set(newTracks.map((track) => track.kind));

      for (const publication of localParticipant.trackPublications.values()) {
        if (
          publication.source === Track.Source.ScreenShare ||
          publication.source === Track.Source.ScreenShareAudio
        ) {
          continue;
        }

        const publishedTrack = publication.track;
        if (publishedTrack && newTrackKinds.has(publishedTrack.mediaStreamTrack.kind)) {
          await localParticipant.unpublishTrack(publishedTrack, false);
        }
      }

      for (const newTrack of newTracks) {
        if (newTrack.kind === 'video') {
          const localVideoTrack = new LocalVideoTrack(newTrack, undefined, false);
          await localParticipant.publishTrack(localVideoTrack, {
            simulcast: true,
            videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360, VideoPresets.h720, VideoPresets.h1080],
            videoCodec: 'vp8',
          });
        } else if (newTrack.kind === 'audio') {
          const localAudioTrack = new LocalAudioTrack(newTrack, undefined, false);
          await localParticipant.publishTrack(localAudioTrack);
        }
      }
    };

    const update = this.streamUpdatePromise.then(updateTracks, updateTracks);
    this.streamUpdatePromise = update;
    return update;
  }

  getRoom(): Room {
    return this.room;
  }

  getViewerCount(): number {
    return this.room.remoteParticipants.size;
  }

  getConnectionState(): ConnectionState {
    return this.room.state;
  }

  getQualityManager(): StreamQualityManager | null {
    return this.qualityManager;
  }

  getVideoEnhancer(): VideoEnhancementManager | null {
    return this.videoEnhancer;
  }

  getReconnectAttempts(): number {
    return this.reconnectAttempts;
  }

  async destroy(): Promise<void> {
    this.destroyed = true;
    
    // Clean up quality manager
    if (this.qualityManager) {
      this.qualityManager.destroy();
      this.qualityManager = null;
    }

    // Clean up video enhancer
    if (this.videoEnhancer) {
      this.videoEnhancer.destroy();
      this.videoEnhancer = null;
    }

    if (this.viewerCountInterval) {
      clearInterval(this.viewerCountInterval);
      this.viewerCountInterval = null;
    }

    try {
      await this.room.disconnect(true);
    } catch (err) {
      console.warn('[LiveKit] Error during disconnect:', err);
    }

    this.callbacks.onViewerCountChange?.(0);
    console.log('[LiveKit] Broadcaster destroyed');
  }
}

// ─── Viewer Manager (LiveKit SFU) ───────────────────────────────────────────

export interface LiveKitViewerCallbacks {
  onRemoteStream?: (stream: MediaStream) => void;
  onConnectionStateChange?: (state: string) => void;
  onError?: (error: string) => void;
  onReconnecting?: () => void;
  onReconnected?: () => void;
  onViewerCountChange?: (count: number) => void;
}

export type ViewerVideoQuality = 'Auto' | '1080p' | '720p' | '480p' | '360p';

export class LiveKitViewer {
  private room: Room;
  private streamId: string;
  private identity: string;
  private callbacks: LiveKitViewerCallbacks;
  private destroyed = false;
  private remoteStream: MediaStream | null = null;
  private videoPublications = new Set<RemoteTrackPublication>();
  private videoQuality = LiveKitVideoQuality.HIGH;

  constructor(streamId: string, callbacks?: LiveKitViewerCallbacks) {
    this.streamId = streamId;
    this.identity = `viewer_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    this.callbacks = callbacks || {};
    this.room = createRoom();
    this.setupRoomListeners();
  }

  private setupRoomListeners() {
    // Handle incoming tracks from broadcaster
    this.room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack, publication: RemoteTrackPublication, participant: RemoteParticipant) => {
      if (publication.kind === Track.Kind.Video) {
        this.videoPublications.add(publication);
        publication.setVideoQuality(this.videoQuality);
      }
      this.handleTrackSubscribed(track);
    });

    this.room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack, publication: RemoteTrackPublication) => {
      this.videoPublications.delete(publication);
      this.handleTrackUnsubscribed(track);
    });

    this.room.on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
      this.callbacks.onConnectionStateChange?.(state);
    });

    this.room.on(RoomEvent.Reconnecting, () => {
      this.callbacks.onReconnecting?.();
      this.callbacks.onConnectionStateChange?.('reconnecting');
    });

    this.room.on(RoomEvent.Reconnected, () => {
      this.callbacks.onReconnected?.();
      this.callbacks.onConnectionStateChange?.('connected');
    });

    this.room.on(RoomEvent.Disconnected, (reason?: DisconnectReason) => {
      if (!this.destroyed) {
        this.callbacks.onConnectionStateChange?.('disconnected');
        this.callbacks.onError?.('Disconnected from stream');
      }
    });

    this.room.on(RoomEvent.ParticipantConnected, () => {
      this.callbacks.onViewerCountChange?.(this.room.remoteParticipants.size + 1);
    });

    this.room.on(RoomEvent.ParticipantDisconnected, () => {
      this.callbacks.onViewerCountChange?.(this.room.remoteParticipants.size + 1);
    });
  }

  private emitRemoteStream() {
    if (!this.remoteStream) {
      this.remoteStream = new MediaStream();
    }
    this.callbacks.onRemoteStream?.(new MediaStream(this.remoteStream.getTracks()));
  }

  private handleTrackSubscribed(track: RemoteTrack) {
    if (!this.remoteStream) {
      this.remoteStream = new MediaStream();
    }
    const mediaTrack = track.mediaStreamTrack;
    if (mediaTrack && !this.remoteStream.getTracks().includes(mediaTrack)) {
      this.remoteStream.addTrack(mediaTrack);
      this.emitRemoteStream();
    }
  }

  private handleTrackUnsubscribed(track: RemoteTrack) {
    const mediaTrack = track.mediaStreamTrack;
    if (this.remoteStream && mediaTrack && this.remoteStream.getTracks().includes(mediaTrack)) {
      this.remoteStream.removeTrack(mediaTrack);
      this.emitRemoteStream();
    }
  }

  async connect(): Promise<void> {
    try {
      const tokenData = await getLiveKitToken({
        roomName: `stream-${this.streamId}`,
        identity: this.identity,
        name: 'Viewer',
        role: 'viewer',
        metadata: { streamId: this.streamId, role: 'viewer' },
      });

      this.callbacks.onConnectionStateChange?.('connecting');
      const livekitUrl = tokenData.url || LIVEKIT_FALLBACK_URL;
      await connectToRoom(this.room, tokenData.token, livekitUrl);
      this.callbacks.onConnectionStateChange?.('connected');      this.callbacks.onViewerCountChange?.(this.room.remoteParticipants.size + 1);
      // Check if broadcaster already has tracks published
      for (const [, participant] of this.room.remoteParticipants) {
        for (const [, pub] of participant.trackPublications) {
          if (pub.track && pub.isSubscribed) {
            if (pub.kind === Track.Kind.Video) {
              this.videoPublications.add(pub);
              pub.setVideoQuality(this.videoQuality);
            }
            this.handleTrackSubscribed(pub.track as RemoteTrack);
          }
        }
      }

      console.log('[LiveKit] Viewer connected to room:', tokenData.roomName);
    } catch (err: any) {
      const message = err?.message || 'Failed to connect to stream';
      const isExpectedAbort =
        this.destroyed ||
        /abort handler called|aborted|aborterror/i.test(message);

      if (isExpectedAbort) {
        console.debug('[LiveKit] Viewer connect aborted by cleanup/reconnect');
        return;
      }

      console.error('[LiveKit] Viewer connection failed:', err);
      this.callbacks.onError?.(message);
      throw err;
    }
  }

  setVideoQuality(quality: ViewerVideoQuality): void {
    this.videoQuality = quality === '360p'
      ? LiveKitVideoQuality.LOW
      : quality === '480p'
        ? LiveKitVideoQuality.MEDIUM
        : LiveKitVideoQuality.HIGH;

    this.videoPublications.forEach((publication) => {
      publication.setVideoQuality(this.videoQuality);
    });
  }

  disconnect(): void {
    this.destroyed = true;
    try {
      this.room.disconnect(true);
    } catch {}
    this.remoteStream = null;
    this.videoPublications.clear();
    console.log('[LiveKit] Viewer disconnected');
  }

  getRoom(): Room {
    return this.room;
  }

  async destroy(): Promise<void> {
    this.disconnect();
  }
}

// ─── Interactive Service Room (Multi-Participant) ───────────────────────────

// Raw, unprocessed capture: echo cancellation / noise suppression / AGC are meant for
// voice and make music sound thin, pumping, or muted.
const MUSIC_CAPTURE_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
  channelCount: 2,
  sampleRate: 48000,
};

const MUSIC_PUBLISH_OPTIONS = {
  audioPreset: AudioPresets.musicHighQualityStereo,
  dtx: false,
  red: true,
  forceStereo: true,
} as const;

export interface InteractiveParticipant {
  identity: string;
  name: string;
  isMuted: boolean;
  isVideoOff: boolean;
  isLocal: boolean;
  isHost: boolean;
  videoTrack?: RemoteTrack | LocalVideoTrack;
  audioTrack?: RemoteTrack | LocalAudioTrack;
  backgroundMusicTrack?: RemoteTrack | LocalAudioTrack;
  screenShareAudioTrack?: RemoteTrack | LocalAudioTrack;
  connectionQuality: string;
  screenShareTrack?: RemoteTrack | LocalVideoTrack;
}

export interface InteractiveRoomCallbacks {
  onParticipantsChanged?: (participants: InteractiveParticipant[]) => void;
  onConnectionStateChange?: (state: string) => void;
  onError?: (error: string) => void;
  onReconnecting?: () => void;
  onReconnected?: () => void;
  onLocalTrackPublished?: () => void;
}

export class LiveKitInteractiveRoom {
  private room: Room;
  private roomName: string;
  private identity: string;
  private displayName: string;
  private isHost: boolean;
  private callbacks: InteractiveRoomCallbacks;
  private destroyed = false;
  private backgroundMusicTrack: LocalAudioTrack | null = null;
  private displayCaptureStream: MediaStream | null = null;

  constructor(
    roomName: string,
    identity: string,
    displayName: string,
    isHost: boolean,
    callbacks?: InteractiveRoomCallbacks
  ) {
    this.roomName = roomName;
    this.identity = identity;
    this.displayName = displayName;
    this.isHost = isHost;
    this.callbacks = callbacks || {};
    this.room = createRoom({
      videoCaptureDefaults: {
        resolution: { width: 1280, height: 720, frameRate: 30 },
      },
    });
    this.setupListeners();
  }

  private setupListeners() {
    this.room.on(RoomEvent.ParticipantConnected, () => this.emitParticipants());
    this.room.on(RoomEvent.ParticipantDisconnected, () => this.emitParticipants());
    this.room.on(RoomEvent.TrackSubscribed, () => this.emitParticipants());
    this.room.on(RoomEvent.TrackUnsubscribed, () => this.emitParticipants());
    this.room.on(RoomEvent.TrackMuted, () => this.emitParticipants());
    this.room.on(RoomEvent.TrackUnmuted, () => this.emitParticipants());
    this.room.on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
      this.callbacks.onConnectionStateChange?.(state);
    });
    this.room.on(RoomEvent.Reconnecting, () => this.callbacks.onReconnecting?.());
    this.room.on(RoomEvent.Reconnected, () => this.callbacks.onReconnected?.());
    this.room.on(RoomEvent.Disconnected, () => {
      if (!this.destroyed) this.callbacks.onError?.('Disconnected from service');
    });
  }

  private emitParticipants() {
    const participants: InteractiveParticipant[] = [];

    // Local participant
    const local = this.room.localParticipant;
    if (local) {
      let localVideoTrack: LocalVideoTrack | undefined;
      let localAudioTrack: LocalAudioTrack | undefined;
      let backgroundMusicTrack: LocalAudioTrack | undefined;
      let screenShareAudioTrack: LocalAudioTrack | undefined;
      let screenShareTrack: LocalVideoTrack | undefined;
      for (const [, pub] of local.trackPublications) {
        if (pub.track?.kind === Track.Kind.Video && pub.source !== Track.Source.ScreenShare) {
          localVideoTrack = pub.track as LocalVideoTrack;
        }
        if (pub.track?.kind === Track.Kind.Audio && pub.source === Track.Source.ScreenShareAudio) {
          screenShareAudioTrack = pub.track as LocalAudioTrack;
        }
        if (pub.track?.kind === Track.Kind.Audio && pub.source === Track.Source.Microphone) {
          localAudioTrack = pub.track as LocalAudioTrack;
        }
        if (pub.track?.kind === Track.Kind.Audio && pub.source === Track.Source.Unknown) {
          backgroundMusicTrack = pub.track as LocalAudioTrack;
        }
        if (pub.source === Track.Source.ScreenShare && pub.track?.kind === Track.Kind.Video) {
          screenShareTrack = pub.track as LocalVideoTrack;
        }
      }
      participants.push({
        identity: local.identity,
        name: local.name || this.displayName,
        isMuted: localAudioTrack ? localAudioTrack.isMuted : true,
        isVideoOff: localVideoTrack ? localVideoTrack.isMuted : true,
        isLocal: true,
        isHost: this.isHost,
        videoTrack: localVideoTrack,
        audioTrack: localAudioTrack,
        backgroundMusicTrack,
        screenShareAudioTrack,
        screenShareTrack,
        connectionQuality: 'excellent',
      });
    }

    // Remote participants
    for (const [, participant] of this.room.remoteParticipants) {
      let videoTrack: RemoteTrack | undefined;
      let audioTrack: RemoteTrack | undefined;
      let backgroundMusicTrack: RemoteTrack | undefined;
      let screenShareAudioTrack: RemoteTrack | undefined;
      let screenShareTrack: RemoteTrack | undefined;
      let isMuted = true;
      let isVideoOff = true;

      for (const [, pub] of participant.trackPublications) {
        if (pub.track?.kind === Track.Kind.Video && pub.source !== Track.Source.ScreenShare) {
          videoTrack = pub.track as RemoteTrack;
          isVideoOff = pub.isMuted;
        }
        if (pub.track?.kind === Track.Kind.Audio && pub.source === Track.Source.ScreenShareAudio) {
          screenShareAudioTrack = pub.track as RemoteTrack;
        }
        if (pub.track?.kind === Track.Kind.Audio && pub.source === Track.Source.Microphone) {
          audioTrack = pub.track as RemoteTrack;
          isMuted = pub.isMuted;
        }
        if (pub.track?.kind === Track.Kind.Audio && pub.source === Track.Source.Unknown) {
          backgroundMusicTrack = pub.track as RemoteTrack;
        }
        if (pub.source === Track.Source.ScreenShare && pub.track?.kind === Track.Kind.Video) {
          screenShareTrack = pub.track as RemoteTrack;
        }
      }

      let metadata: any = {};
      try { metadata = JSON.parse(participant.metadata || '{}'); } catch {}

      participants.push({
        identity: participant.identity,
        name: participant.name || participant.identity,
        isMuted,
        isVideoOff,
        isLocal: false,
        isHost: metadata.role === 'host',
        videoTrack,
        audioTrack,
        backgroundMusicTrack,
        screenShareAudioTrack,
        screenShareTrack,
        connectionQuality: participant.connectionQuality || 'unknown',
      });
    }

    this.callbacks.onParticipantsChanged?.(participants);
  }

  async connect(): Promise<void> {
    try {
      const tokenData = await getLiveKitToken({
        roomName: this.roomName,
        identity: this.identity,
        name: this.displayName,
        role: this.isHost ? 'host' : 'participant',
        metadata: { role: this.isHost ? 'host' : 'participant', name: this.displayName },
      });

      this.callbacks.onConnectionStateChange?.('connecting');
      const livekitUrl = tokenData.url || LIVEKIT_FALLBACK_URL;
      await connectToRoom(this.room, tokenData.token, livekitUrl);
      this.callbacks.onConnectionStateChange?.('connected');

      console.log('[LiveKit] Interactive room connected:', this.roomName);
    } catch (err: any) {
      this.callbacks.onError?.(err.message || 'Failed to connect to service');
      throw err;
    }
  }

  async publishCamera(videoDeviceId?: string, audioDeviceId?: string): Promise<MediaStream | null> {
    try {
      const tracks = await createLocalTracks({
        audio: audioDeviceId ? { deviceId: { exact: audioDeviceId } } : true,
        video: videoDeviceId
          ? { deviceId: { exact: videoDeviceId }, resolution: VideoPresets.h1080.resolution }
          : { resolution: VideoPresets.h1080.resolution, facingMode: 'user' },
      });

      for (const track of tracks) {
        await this.room.localParticipant.publishTrack(track, {
          simulcast: track.kind === Track.Kind.Video,
          ...(track.kind === Track.Kind.Video && {
            videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360, VideoPresets.h720, VideoPresets.h1080],
          }),
        });
      }

      this.callbacks.onLocalTrackPublished?.();
      this.emitParticipants();

      // Return the media stream for local preview
      const stream = new MediaStream();
      for (const track of tracks) {
        stream.addTrack(track.mediaStreamTrack);
      }
      return stream;
    } catch (err: any) {
      this.callbacks.onError?.(err.message || 'Failed to publish camera');
      return null;
    }
  }

  async publishExistingStream(stream: MediaStream): Promise<void> {
    const tracks = stream.getTracks();
    for (const track of tracks) {
      if (track.kind === 'video') {
        const localVideoTrack = new LocalVideoTrack(track, undefined, false);
        await this.room.localParticipant.publishTrack(localVideoTrack, {
          simulcast: true,
          source: Track.Source.Camera,
        });
      } else if (track.kind === 'audio') {
        const localAudioTrack = new LocalAudioTrack(track, undefined, false);
        await this.room.localParticipant.publishTrack(localAudioTrack, {
          source: Track.Source.Microphone,
        });
      }
    }
    this.callbacks.onLocalTrackPublished?.();
    this.emitParticipants();
  }

  async toggleMic(): Promise<boolean> {
    const local = this.room.localParticipant;
    const enabled = !local.isMicrophoneEnabled;
    await local.setMicrophoneEnabled(enabled);
    this.emitParticipants();
    return enabled;
  }

  async publishBackgroundMusic(track: MediaStreamTrack): Promise<void> {
    if (track.kind !== 'audio' || track.readyState !== 'live') {
      throw new Error('Choose a playable audio file before starting music.');
    }
    if (this.backgroundMusicTrack) {
      await this.stopBackgroundMusic();
    }

    const localTrack = new LocalAudioTrack(track, undefined, false);
    await this.room.localParticipant.publishTrack(localTrack, {
      name: 'background-music',
      source: Track.Source.Unknown,
      ...MUSIC_PUBLISH_OPTIONS,
    });
    this.backgroundMusicTrack = localTrack;
    this.emitParticipants();
  }

  async stopBackgroundMusic(): Promise<void> {
    const track = this.backgroundMusicTrack;
    if (!track) return;

    this.backgroundMusicTrack = null;
    await this.room.localParticipant.unpublishTrack(track, false);
    this.emitParticipants();
  }

  async toggleVideo(): Promise<boolean> {
    const local = this.room.localParticipant;
    const enabled = !local.isCameraEnabled;
    await local.setCameraEnabled(enabled);
    this.emitParticipants();
    return enabled;
  }

  private async setLocalTrackEnabled(kind: 'audio' | 'video', enabled: boolean): Promise<void> {
    const local = this.room.localParticipant;
    if (kind === 'audio') {
      await local.setMicrophoneEnabled(enabled);
    } else {
      await local.setCameraEnabled(enabled);
    }
    this.emitParticipants();
  }

  async handleModerationAction(message: { action?: string; target?: string }): Promise<void> {
    if (!message.action) return;

    switch (message.action) {
      case 'mute-audio':
        await this.setLocalTrackEnabled('audio', false);
        break;
      case 'unmute-audio':
        await this.setLocalTrackEnabled('audio', true);
        break;
      case 'mute-video':
        await this.setLocalTrackEnabled('video', false);
        break;
      case 'unmute-video':
        await this.setLocalTrackEnabled('video', true);
        break;
      default:
        break;
    }
  }

  async setParticipantAudioEnabled(identity: string, enabled: boolean): Promise<void> {
    const encoder = new TextEncoder();
    const data = encoder.encode(JSON.stringify({ type: 'room-moderation', action: enabled ? 'unmute-audio' : 'mute-audio', target: identity }));
    await this.room.localParticipant.publishData(data, { reliable: true });
  }

  async setParticipantVideoEnabled(identity: string, enabled: boolean): Promise<void> {
    const encoder = new TextEncoder();
    const data = encoder.encode(JSON.stringify({ type: 'room-moderation', action: enabled ? 'unmute-video' : 'mute-video', target: identity }));
    await this.room.localParticipant.publishData(data, { reliable: true });
  }

  async publishScreenShare(): Promise<MediaStream | null> {
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: { width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: MUSIC_CAPTURE_CONSTRAINTS,
        systemAudio: 'include',
      } as DisplayMediaStreamOptions);

      for (const track of screenStream.getTracks()) {
        if (track.kind === 'video') {
          const localVideoTrack = new LocalVideoTrack(track, undefined, false);
          await this.room.localParticipant.publishTrack(localVideoTrack, {
            source: Track.Source.ScreenShare,
          });
          track.addEventListener('ended', () => {
            this.room.localParticipant.unpublishTrack(localVideoTrack);
            this.emitParticipants();
          });
        } else if (track.kind === 'audio') {
          await this.publishScreenShareAudioTrack(track, 'screen-share-audio');
        }
      }

      this.emitParticipants();
      return screenStream;
    } catch (err: any) {
      if (err.name !== 'AbortError' && err.name !== 'NotAllowedError') {
        this.callbacks.onError?.(err.message || 'Failed to share screen');
      }
      return null;
    }
  }

  private async publishScreenShareAudioTrack(track: MediaStreamTrack, name: string): Promise<LocalAudioTrack> {
    await this.unpublishScreenShareAudio();
    const localAudioTrack = new LocalAudioTrack(track, undefined, false);
    await this.room.localParticipant.publishTrack(localAudioTrack, {
      name,
      source: Track.Source.ScreenShareAudio,
      ...MUSIC_PUBLISH_OPTIONS,
    });
    return localAudioTrack;
  }

  private async unpublishScreenShareAudio(): Promise<void> {
    const local = this.room.localParticipant;
    for (const [, pub] of Array.from(local.trackPublications)) {
      if (pub.source === Track.Source.ScreenShareAudio && pub.track) {
        await local.unpublishTrack(pub.track as LocalTrack);
      }
    }
  }

  /**
   * Captures the sound playing on the host's computer (any app when sharing the
   * entire screen with "Share system audio", or one browser tab's sound) and
   * publishes it to the room as high-quality stereo audio. Video is not published.
   */
  async publishSystemAudio(onEnded?: () => void): Promise<void> {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      throw new Error('This device or browser cannot capture its own sound. Use Chrome or Edge on a computer.');
    }

    await this.stopSystemAudio();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 1, max: 5 } },
        audio: MUSIC_CAPTURE_CONSTRAINTS,
        systemAudio: 'include',
        selfBrowserSurface: 'exclude',
      } as DisplayMediaStreamOptions);
    } catch (err: any) {
      if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') return;
      throw err;
    }

    const audioTrack = stream.getAudioTracks()[0];
    if (!audioTrack) {
      stream.getTracks().forEach(track => track.stop());
      throw new Error('No sound was shared. Choose "Entire screen" and tick "Share system audio" (or pick a browser tab and tick "Share tab audio").');
    }

    // Video is kept alive but never published: stopping it would end the capture on some browsers.
    this.displayCaptureStream = stream;
    const handleEnded = () => {
      void this.stopSystemAudio().finally(() => onEnded?.());
    };
    audioTrack.addEventListener('ended', handleEnded);
    stream.getVideoTracks().forEach(track => track.addEventListener('ended', handleEnded));

    try {
      await this.publishScreenShareAudioTrack(audioTrack, 'system-audio');
    } catch (err) {
      await this.stopSystemAudio();
      throw err;
    }
    this.emitParticipants();
  }

  async stopSystemAudio(): Promise<void> {
    const stream = this.displayCaptureStream;
    this.displayCaptureStream = null;
    if (!stream) return;
    await this.unpublishScreenShareAudio();
    stream.getTracks().forEach(track => track.stop());
    this.emitParticipants();
  }

  async stopScreenShare(): Promise<void> {
    const local = this.room.localParticipant;
    for (const [, pub] of local.trackPublications) {
      if (pub.source === Track.Source.ScreenShare || (pub.source === Track.Source.ScreenShareAudio && !this.displayCaptureStream)) {
        await local.unpublishTrack(pub.track as LocalTrack);
      }
    }
    this.emitParticipants();
  }

  // Host controls: mute a remote participant
  async muteParticipant(identity: string): Promise<void> {
    await this.setParticipantAudioEnabled(identity, false);
  }

  getRoom(): Room {
    return this.room;
  }

  getParticipantCount(): number {
    return this.room.remoteParticipants.size + 1; // +1 for local
  }

  async disconnect(): Promise<void> {
    this.destroyed = true;
    this.displayCaptureStream?.getTracks().forEach(track => track.stop());
    this.displayCaptureStream = null;
    try {
      await this.room.disconnect(true);
    } catch {}
    console.log('[LiveKit] Interactive room disconnected');
  }
}

// ─── Utility: Attach track to video element ─────────────────────────────────

export function attachTrackToElement(
  track: RemoteTrack | LocalVideoTrack | LocalAudioTrack,
  element: HTMLMediaElement
): void {
  const mediaTrack = track.mediaStreamTrack;
  if (!mediaTrack) return;

  if (!element.srcObject) {
    element.srcObject = new MediaStream([mediaTrack]);
  } else {
    const stream = element.srcObject as MediaStream;
    const existingTrack = stream.getTracks().find(t => t.kind === mediaTrack.kind);
    if (existingTrack) stream.removeTrack(existingTrack);
    stream.addTrack(mediaTrack);
  }
}
