import { supabase } from '@/lib/supabase';
import { localVideoStorage, LocalVideoFile } from '@/lib/localVideoStorage';
import { UnifiedVideoStorage, type VideoMetadata } from '@/lib/unified-video-storage';
import { MAX_VIDEO_UPLOAD_BYTES } from '@/lib/resumable-video-upload';

export interface RecordingState {
  isRecording: boolean;
  isPaused: boolean;
  recordingId: string | null;
  duration: number;
  segmentCount: number;
  totalSize: number;
  status: 'idle' | 'recording' | 'paused' | 'processing' | 'saving_local' | 'uploading_supabase' | 'uploading_gdrive' | 'done' | 'error';
  error: string | null;
  localFileId: string | null;
  localFileUrl: string | null;
  gdriveUrl: string | null;
  gdriveFileId: string | null;
}

export interface RecorderCallbacks {
  onStateChange: (state: RecordingState) => void;
  onSegmentSaved: (segmentIndex: number, fileSize: number) => void;
  onRecordingComplete: (recordingId: string, localFileId: string, localFileUrl: string, playbackUrl?: string | null) => void | Promise<void>;
  onError: (error: string) => void;
}

const SEGMENT_INTERVAL_MS = 10000; // 10 second segments
const MIME_TYPES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];

function getSupportedMimeType(): string {
  for (const mime of MIME_TYPES) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return 'video/webm';
}

export class StreamRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private allChunks: Blob[] = [];
  private segmentIndex = 0;
  private startTime = 0;
  private pausedAt = 0;
  private pausedDurationMs = 0;
  private durationTimer: ReturnType<typeof setInterval> | null = null;
  private uploadQueue: Promise<void> = Promise.resolve();
  private stopCompletion: Promise<void> | null = null;
  private resolveStopCompletion: (() => void) | null = null;
  private captureStopCompletion: Promise<void> | null = null;
  private resolveCaptureStopCompletion: (() => void) | null = null;
  private totalRecordedBytes = 0;
  private sizeLimitReached = false;
  private mimeType: string;
  
  public state: RecordingState = {
    isRecording: false,
    isPaused: false,
    recordingId: null,
    duration: 0,
    segmentCount: 0,
    totalSize: 0,
    status: 'idle',
    error: null,
    localFileId: null,
    localFileUrl: null,
    gdriveUrl: null,
    gdriveFileId: null,
  };

  constructor(
    private stream: MediaStream,
    private streamId: string,
    private metadata: {
      title: string;
      description?: string;
      sport_type?: string;
      resolution?: string;
      venue?: string;
      userId?: string;
      channelId?: string;
    },
    private callbacks: RecorderCallbacks
  ) {
    this.mimeType = getSupportedMimeType();
  }

  private updateState(updates: Partial<RecordingState>) {
    this.state = { ...this.state, ...updates };
    this.callbacks.onStateChange(this.state);
  }

  private getElapsedMs(): number {
    if (!this.startTime) return 0;
    return Math.max(0, (this.pausedAt || Date.now()) - this.startTime - this.pausedDurationMs);
  }

  async start(): Promise<void> {
    try {
      const recordingId = `local_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;

      // Initialize MediaRecorder
      this.mediaRecorder = new MediaRecorder(this.stream, {
        mimeType: this.mimeType,
        videoBitsPerSecond: 2500000,
      });

      this.recordedChunks = [];
      this.allChunks = [];
      this.segmentIndex = 0;
      this.totalRecordedBytes = 0;
      this.sizeLimitReached = false;
      this.stopCompletion = null;
      this.captureStopCompletion = null;
      this.startTime = Date.now();
      this.pausedAt = 0;
      this.pausedDurationMs = 0;

      this.mediaRecorder.ondataavailable = (event) => {
        if (!event.data || event.data.size === 0 || this.sizeLimitReached) return;
        if (this.totalRecordedBytes + event.data.size > MAX_VIDEO_UPLOAD_BYTES) {
          this.sizeLimitReached = true;
          this.callbacks.onError("Recording reached Supabase's 2 GB file limit and was stopped. The captured portion will be saved as a replay.");
          void this.stop();
          return;
        }

        this.recordedChunks.push(event.data);
        this.allChunks.push(event.data);
        this.totalRecordedBytes += event.data.size;
        this.updateState({ totalSize: this.totalRecordedBytes });
      };

      this.mediaRecorder.onstop = () => {
        const completion = this.handleRecorderStop();
        this.stopCompletion ??= completion;
        this.resolveCaptureStopCompletion?.();
        void completion.finally(() => this.resolveStopCompletion?.());
      };

      this.mediaRecorder.onerror = (event: any) => {
        console.error('MediaRecorder error:', event);
        this.updateState({ status: 'error', error: 'Recording error occurred' });
        this.callbacks.onError('Recording error occurred');
      };

      this.mediaRecorder.start(SEGMENT_INTERVAL_MS);

      this.durationTimer = setInterval(() => {
        const elapsed = Math.floor(this.getElapsedMs() / 1000);
        this.updateState({ duration: elapsed });
        if (this.recordedChunks.length > 0) {
          this.saveSegment();
        }
      }, SEGMENT_INTERVAL_MS);

      this.updateState({
        isRecording: true,
        isPaused: false,
        recordingId,
        duration: 0,
        segmentCount: 0,
        totalSize: 0,
        status: 'recording',
        error: null,
        localFileId: null,
        localFileUrl: null,
        gdriveUrl: null,
        gdriveFileId: null,
      });

      console.log('[Recorder] Started recording, ID:', recordingId, 'MIME:', this.mimeType);
    } catch (err: any) {
      console.error('[Recorder] Start error:', err);
      this.updateState({ status: 'error', error: err.message });
      this.callbacks.onError(err.message);
      throw err;
    }
  }


  private async saveSegment(): Promise<void> {
    if (this.recordedChunks.length === 0 || !this.state.recordingId) return;

    const chunks = [...this.recordedChunks];
    this.recordedChunks = [];
    const segIdx = this.segmentIndex++;
    const blob = new Blob(chunks, { type: this.mimeType });

    try {
      // For now, we'll accumulate segments and save the full video at the end
      // In a more advanced implementation, we could save segments individually
      console.log(`[Recorder] Segment ${segIdx} recorded (${(blob.size / 1024).toFixed(1)} KB)`);

      this.callbacks.onSegmentSaved(segIdx, blob.size);
    } catch (err) {
      console.error('[Recorder] Segment processing error:', err);
    }
  }

  pause(): void {
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      this.mediaRecorder.pause();
      this.pausedAt = Date.now();
      this.updateState({ isPaused: true, status: 'paused' });
      console.log('[Recorder] Paused');
    }
  }

  resume(): void {
    if (this.mediaRecorder && this.mediaRecorder.state === 'paused') {
      this.pausedDurationMs += Date.now() - this.pausedAt;
      this.pausedAt = 0;
      this.mediaRecorder.resume();
      this.updateState({ isPaused: false, status: 'recording' });
      console.log('[Recorder] Resumed');
    }
  }

  stopCapture(): Promise<void> {
    if (this.captureStopCompletion) return this.captureStopCompletion;
    if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
      return this.stopCompletion ?? Promise.resolve();
    }

    this.captureStopCompletion = new Promise((resolve) => {
      this.resolveCaptureStopCompletion = resolve;
    });
    this.stopCompletion = new Promise((resolve) => {
      this.resolveStopCompletion = resolve;
    });

    // Clear duration timer
    if (this.durationTimer) {
      clearInterval(this.durationTimer);
      this.durationTimer = null;
    }

    const duration = Math.floor(this.getElapsedMs() / 1000);
    this.updateState({ status: 'processing', duration });

    // Stop the recorder - this triggers onstop
    this.mediaRecorder.stop();
    return this.captureStopCompletion;
  }

  async stop(): Promise<void> {
    const captureCompletion = this.stopCapture();
    return this.stopCompletion ?? captureCompletion;
  }

  private async handleRecorderStop(): Promise<void> {
    try {
      const durationSeconds = Math.floor(this.getElapsedMs() / 1000);

      // Create the full recording file from all chunks
      const fullBlob = new Blob(this.allChunks, { type: this.mimeType });
      if (fullBlob.size === 0) throw new Error('The stream ended before any video could be recorded.');

      const extension = this.mimeType.includes('mp4') ? 'mp4' : 'webm';
      const localVideoId = `rec_${this.streamId}_${Date.now()}`;
      const fileName = `${this.streamId}_${Date.now()}.${extension}`;

      let localUrl = URL.createObjectURL(fullBlob);
      try {
        await localVideoStorage.saveVideo({
          id: localVideoId,
          filename: fileName,
          blob: fullBlob,
          size: fullBlob.size,
          mimeType: this.mimeType,
          createdAt: new Date(),
          metadata: {
            title: this.metadata.title || `Recording ${this.state.recordingId}`,
            description: this.metadata.description,
            sportType: this.metadata.sport_type,
            duration: durationSeconds,
            resolution: this.metadata.resolution,
            venue: this.metadata.venue,
            channelId: this.metadata.channelId,
            userId: this.metadata.userId,
          },
        });

        const savedVideo = await localVideoStorage.getVideo(localVideoId);
        if (savedVideo) localUrl = localVideoStorage.createVideoUrl(savedVideo);
      } catch (localError) {
        console.warn('[Recorder] Local copy could not be saved; continuing with Supabase upload:', localError);
      }

      this.updateState({
        isRecording: false,
        isPaused: false,
        duration: durationSeconds,
        status: 'processing',
        totalSize: fullBlob.size,
        localFileId: localVideoId,
        localFileUrl: localUrl,
      });

      // Upload recording to unified storage (channel-videos bucket)
      let uploadedPlaybackUrl: string | null = null;
      try {
        this.updateState({ status: 'uploading_supabase' });
        // Get current user for upload
        const { data: userData } = await supabase.auth.getUser();
        const userId = userData?.user?.id;

        if (userId) {
          const videoMetadata: VideoMetadata = {
            title: this.metadata.title || `Recording ${this.state.recordingId}`,
            description: this.metadata.description,
            duration: durationSeconds,
            resolution: this.metadata.resolution || '1080p',
            fileSize: fullBlob.size,
            mimeType: this.mimeType,
            sport_type: this.metadata.sport_type,
            venue: this.metadata.venue,
            uploadedBy: userId,
            uploadedAt: new Date(),
            source: 'stream_recording',
            streamId: this.streamId,
            channelId: this.metadata.channelId,
            isProcessed: false,
          };

          const uploadRecord = await UnifiedVideoStorage.uploadVideo(fullBlob, videoMetadata);
          uploadedPlaybackUrl = uploadRecord.publicUrl;

          console.log('[Recorder] Uploaded to unified storage:', uploadRecord.id);
        } else {
          const message = 'Recording saved locally, but you must sign in to upload it to Supabase.';
          console.warn('[Recorder]', message);
          this.callbacks.onError(message);
        }
      } catch (uploadErr: any) {
        console.warn('[Recorder] Unified storage upload failed, using local playback only:', uploadErr?.message || uploadErr);
        this.callbacks.onError(`Recording saved locally, but the Supabase upload failed: ${uploadErr?.message || 'Unknown upload error'}`);
      }

      if (this.state.recordingId) {
        await this.callbacks.onRecordingComplete(this.state.recordingId, localVideoId, localUrl, uploadedPlaybackUrl);
      }

      this.updateState({
        isRecording: false,
        isPaused: false,
        status: uploadedPlaybackUrl ? 'done' : 'error',
        error: uploadedPlaybackUrl ? null : 'Recording was saved locally, but no Supabase replay is available.',
      });
      console.log(`[Recorder] Recording saved locally: ${localVideoId} (${(fullBlob.size / 1024 / 1024).toFixed(2)} MB)`);
    } catch (err: any) {
      console.error('[Recorder] Local save error:', err);
      this.updateState({ status: 'error', error: err.message });
      this.callbacks.onError(err.message);
    } finally {
      this.cleanup();
    }
  }

  private cleanup(): void {
    this.mediaRecorder = null;
    this.recordedChunks = [];
    this.allChunks = [];
    if (this.durationTimer) {
      clearInterval(this.durationTimer);
      this.durationTimer = null;
    }
  }

  destroy(): void {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {}
    }
    this.cleanup();
  }

  getState(): RecordingState {
    return { ...this.state };
  }
}
