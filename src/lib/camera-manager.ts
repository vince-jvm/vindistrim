/**
 * Real Multi-Camera Source Manager
 * Supports USB cameras, webcams, phone cameras, capture cards, screen share, and RTMP sources.
 */

export type CameraSourceType = 'webcam' | 'screen' | 'external' | 'phone' | 'usb' | 'rtmp' | 'local-network';

export interface CameraSource {
  id: string;
  label: string;
  type: CameraSourceType;
  stream: MediaStream | null;
  status: 'disconnected' | 'connecting' | 'connected' | 'error';
  deviceId?: string;
  error?: string;
  deviceInfo?: {
    kind: string;
    label: string;
    groupId: string;
    isExternal: boolean;
    isCapture: boolean;
  };
  rtmpInfo?: {
    streamKey: string;
    ingestUrl: string;
    connected: boolean;
    bitrate?: number;
    resolution?: string;
    codec?: string;
  };
  localNetworkInfo?: {
    sessionId: string;
    connected: boolean;
    resolution?: string;
  };
}

export interface DetectedDevice {
  deviceId: string;
  label: string;
  kind: string;
  groupId: string;
  isExternal: boolean;
  isCapture: boolean;
  isMobile: boolean;
  category: 'webcam' | 'usb-camera' | 'capture-card' | 'phone' | 'virtual' | 'unknown';
}

export interface CameraManagerCallbacks {
  onSourcesChanged: (sources: CameraSource[]) => void;
  onActiveSourceChanged: (sourceId: string, stream: MediaStream) => void;
  onError: (sourceId: string, error: string) => void;
}

// Keywords to identify external/USB cameras and capture cards
const EXTERNAL_KEYWORDS = [
  'usb', 'capture', 'cam link', 'hdmi',
  'elgato', 'avermedia', 'blackmagic', 'magewell', 'decklink',
  'gopro', 'veo', 'veo cam', 'obsbot',
  'insta360', 'dji', 'osmo',
  'sony', 'canon', 'nikon', 'panasonic', 'fujifilm',
  'logitech brio', 'razer kiyo', 'brio 4k',
  '4k camera', 'ptz', 'hikvision', 'dahua', 'axis', 'hanwha', 'amcrest',
];
const CAPTURE_KEYWORDS = [
  'capture', 'cam link', 'hdmi',
  'elgato', 'avermedia', 'blackmagic', 'magewell', 'decklink', 'intensity', 'ultrastudio',
];
const PHONE_KEYWORDS = ['iriun', 'droidcam', 'epoccam', 'camo', 'ivcam', 'ndi|hx'];
const VIRTUAL_KEYWORDS = ['obs virtual', 'virtual camera', 'snap camera', 'mmhmm', 'xsplit', 'manycam'];

export function categorizeDevice(label: string): DetectedDevice['category'] {
  const lower = label.toLowerCase();
  if (CAPTURE_KEYWORDS.some(kw => lower.includes(kw))) return 'capture-card';
  if (PHONE_KEYWORDS.some(kw => lower.includes(kw))) return 'phone';
  if (VIRTUAL_KEYWORDS.some(kw => lower.includes(kw))) return 'virtual';
  if (EXTERNAL_KEYWORDS.some(kw => lower.includes(kw))) return 'usb-camera';
  return 'webcam';
}

export function isExternalDevice(label: string): boolean {
  const lower = label.toLowerCase();
  return EXTERNAL_KEYWORDS.some(kw => lower.includes(kw));
}

export function isCaptureDevice(label: string): boolean {
  const lower = label.toLowerCase();
  return CAPTURE_KEYWORDS.some(kw => lower.includes(kw));
}

/**
 * Detect all connected video devices with categorization
 */
export async function detectAllVideoDevices(): Promise<DetectedDevice[]> {
  try {
    // Request permission first to get device labels
    let tempStream: MediaStream | null = null;
    try {
      tempStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    } catch {
      // Try video only
      try {
        tempStream = await navigator.mediaDevices.getUserMedia({ video: true });
      } catch {
        // Can't get permission
      }
    }
    if (tempStream) {
      tempStream.getTracks().forEach(t => t.stop());
    }

    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoInputs = devices.filter(d => d.kind === 'videoinput' && d.deviceId);

    return videoInputs.map(d => {
      const label = d.label || `Camera ${d.deviceId.slice(0, 8)}`;
      const category = categorizeDevice(label);
      return {
        deviceId: d.deviceId,
        label,
        kind: d.kind,
        groupId: d.groupId,
        isExternal: isExternalDevice(label),
        isCapture: isCaptureDevice(label),
        isMobile: PHONE_KEYWORDS.some(kw => label.toLowerCase().includes(kw)),
        category,
      };
    });
  } catch (err) {
    console.error('Error detecting video devices:', err);
    return [];
  }
}

/**
 * Detect all audio input devices
 */
export async function detectAllAudioDevices(): Promise<{ deviceId: string; label: string }[]> {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter(d => d.kind === 'audioinput' && d.deviceId)
      .map(d => ({
        deviceId: d.deviceId,
        label: d.label || `Microphone ${d.deviceId.slice(0, 8)}`,
      }));
  } catch {
    return [];
  }
}

export class CameraSourceManager {

  private sources: Map<string, CameraSource> = new Map();
  private activeSourceId: string | null = null;
  private callbacks: CameraManagerCallbacks;

  constructor(callbacks: CameraManagerCallbacks) {
    this.callbacks = callbacks;
  }

  /**
   * Get all available physical devices
   */
  async getVideoDevices(): Promise<MediaDeviceInfo[]> {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter(d => d.kind === 'videoinput');
  }

  /**
   * Connect REAL webcam
   */
  async connectWebcam(slotId: string, deviceId?: string): Promise<MediaStream> {
    this.updateSource(slotId, {
      id: slotId,
      label: 'Webcam',
      type: 'webcam',
      stream: null,
      status: 'connecting'
    });

    try {
      const constraints: MediaStreamConstraints = {
        video: deviceId
          ? {
              deviceId: { exact: deviceId },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
              frameRate: { ideal: 30 },
            }
          : {
              facingMode: 'user',
              width: { ideal: 1920 },
              height: { ideal: 1080 },
              frameRate: { ideal: 30 },
            },
        audio: true
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);

      // Get actual device label
      const videoTrack = stream.getVideoTracks()[0];
      const label = videoTrack?.label || 'Webcam';

      this.updateSource(slotId, {
        stream,
        status: 'connected',
        label,
        deviceId,
        error: undefined
      });

      return stream;
    } catch (error: any) {
      this.updateSource(slotId, {
        status: 'error',
        error: error.message
      });
      this.callbacks.onError(slotId, error.message);
      throw error;
    }
  }

  /**
   * Connect USB / External Camera (capture card, DSLR, GoPro, etc.)
   */
  async connectUSBCamera(slotId: string, deviceId: string, audioDeviceId?: string): Promise<MediaStream> {
    this.updateSource(slotId, {
      id: slotId,
      label: 'USB Camera',
      type: 'usb',
      stream: null,
      status: 'connecting'
    });

    try {
      const constraints: MediaStreamConstraints = {
        video: {
          deviceId: { exact: deviceId },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: 30 }
        },
        audio: audioDeviceId
          ? { deviceId: { exact: audioDeviceId } }
          : true
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);

      // Get actual device label
      const videoTrack = stream.getVideoTracks()[0];
      const label = videoTrack?.label || 'USB Camera';
      const category = categorizeDevice(label);

      this.updateSource(slotId, {
        stream,
        status: 'connected',
        label,
        type: category === 'capture-card' ? 'external' : 'usb',
        deviceId,
        error: undefined,
        deviceInfo: {
          kind: 'videoinput',
          label,
          groupId: '',
          isExternal: isExternalDevice(label),
          isCapture: isCaptureDevice(label),
        }
      });

      return stream;
    } catch (error: any) {
      this.updateSource(slotId, {
        status: 'error',
        error: error.message
      });
      this.callbacks.onError(slotId, error.message);
      throw error;
    }
  }

  /**
   * Connect REAL screen share
   */
  async connectScreenShare(slotId: string): Promise<MediaStream> {
    this.updateSource(slotId, {
      id: slotId,
      label: 'Screen Share',
      type: 'screen',
      stream: null,
      status: 'connecting'
    });

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true
      });

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        this.disconnectSource(slotId);
      });

      this.updateSource(slotId, {
        stream,
        status: 'connected',
        error: undefined
      });

      return stream;
    } catch (error: any) {
      this.updateSource(slotId, {
        status: 'error',
        error: error.message
      });
      this.callbacks.onError(slotId, error.message);
      throw error;
    }
  }

  /**
   * Register an RTMP source (no local stream - handled by ingest server)
   */
  registerRTMPSource(slotId: string, streamKey: string, ingestUrl: string): void {
    this.updateSource(slotId, {
      id: slotId,
      label: 'RTMP Camera',
      type: 'rtmp',
      stream: null,
      status: 'connecting',
      rtmpInfo: {
        streamKey,
        ingestUrl,
        connected: false,
      }
    });
  }

  /**
   * Update RTMP connection status
   */
  updateRTMPStatus(slotId: string, connected: boolean, info?: { bitrate?: number; resolution?: string; codec?: string }): void {
    const source = this.sources.get(slotId);
    if (!source || source.type !== 'rtmp') return;

    this.updateSource(slotId, {
      status: connected ? 'connected' : 'disconnected',
      rtmpInfo: {
        ...source.rtmpInfo!,
        connected,
        ...(info || {}),
      }
    });
  }

  /**
   * Register a local-network (LAN WebRTC) camera source
   */
  registerLocalNetworkSource(slotId: string, sessionId: string): void {
    this.updateSource(slotId, {
      id: slotId,
      label: 'Local Network Camera',
      type: 'local-network',
      stream: null,
      status: 'connecting',
      localNetworkInfo: {
        sessionId,
        connected: false,
      }
    });
  }

  /**
   * Update local-network camera connection status and attach received stream
   */
  updateLocalNetworkStatus(slotId: string, connected: boolean, stream?: MediaStream | null, info?: { resolution?: string }): void {
    const source = this.sources.get(slotId);
    if (!source || source.type !== 'local-network') return;

    const update: Partial<CameraSource> = {
      status: connected ? 'connected' : 'disconnected',
      localNetworkInfo: {
        ...source.localNetworkInfo!,
        connected,
        ...(info || {}),
      }
    };
    if (stream !== undefined) update.stream = stream;
    this.updateSource(slotId, update);

    if (connected && stream) {
      this.activeSourceId = slotId;
      this.callbacks.onActiveSourceChanged(slotId, stream);
      this.notifySources();
    }
  }

  /**
   * Switch active source
   */
  switchToSource(slotId: string): MediaStream | null {
    const source = this.sources.get(slotId);
    if (!source) return null;

    // For RTMP sources or unconnected local-network sources, no local stream
    if ((source.type === 'rtmp' || source.type === 'local-network') && !source.stream && source.status === 'connected') {
      this.activeSourceId = slotId;
      this.notifySources();
      return null;
    }

    if (!source.stream) return null;

    this.activeSourceId = slotId;
    this.callbacks.onActiveSourceChanged(slotId, source.stream);
    this.notifySources();

    return source.stream;
  }

  /**
   * Disconnect source
   */
  disconnectSource(slotId: string): void {
    const source = this.sources.get(slotId);
    if (!source) return;

    if (source.stream) {
      source.stream.getTracks().forEach(track => track.stop());
    }

    this.sources.delete(slotId);

    if (this.activeSourceId === slotId) {
      this.activeSourceId = null;
    }

    this.notifySources();
  }

  /**
   * Get active stream
   */
  getActiveStream(): MediaStream | null {
    if (!this.activeSourceId) return null;
    return this.sources.get(this.activeSourceId)?.stream || null;
  }

  /**
   * Get all sources
   */
  getSources(): CameraSource[] {
    return Array.from(this.sources.values());
  }

  /**
   * Clean up everything
   */
  destroy(): void {
    this.sources.forEach(source => {
      source.stream?.getTracks().forEach(track => track.stop());
    });

    this.sources.clear();
    this.activeSourceId = null;
  }

  /**
   * Set the primary stream (initial camera source in slot-1)
   */
  setPrimaryStream(stream: MediaStream, sourceType: CameraSourceType = 'webcam'): void {
    const slotId = 'slot-1';
    const videoTrack = stream.getVideoTracks()[0];
    const label = videoTrack?.label || (sourceType === 'screen' ? 'Screen Share' : sourceType === 'phone' ? 'Phone Camera' : 'Primary Camera');

    this.updateSource(slotId, {
      id: slotId,
      label,
      type: sourceType,
      stream,
      status: 'connected',
      deviceInfo: videoTrack ? {
        kind: 'videoinput',
        label,
        groupId: '',
        isExternal: isExternalDevice(label),
        isCapture: isCaptureDevice(label),
      } : undefined,
    });
    this.activeSourceId = slotId;
    this.notifySources();
  }

  private updateSource(slotId: string, updates: Partial<CameraSource>): void {
    const existing = this.sources.get(slotId);

    const updated: CameraSource = {
      id: slotId,
      label: 'Camera',
      type: 'webcam',
      stream: null,
      status: 'disconnected',
      ...existing,
      ...updates
    };

    this.sources.set(slotId, updated);
    this.notifySources();
  }

  private notifySources(): void {
    this.callbacks.onSourcesChanged(this.getSources());
  }
}
