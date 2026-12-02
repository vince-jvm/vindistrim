import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Scissors, Clock, Loader2, Check, X, Film } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/use-toast';

interface ClipCreatorProps {
  streamId?: string | null;
  recordingId?: string | null;
  mediaStream?: MediaStream | null;
  videoElement?: HTMLVideoElement | null;
  sportType?: string;
  sourceTitle?: string;
}

const CLIP_DURATIONS = [
  { value: 15, label: '15s' },
  { value: 30, label: '30s' },
  { value: 60, label: '60s' },
];

const ClipCreator: React.FC<ClipCreatorProps> = ({
  streamId,
  recordingId,
  mediaStream,
  videoElement,
  sportType = 'football',
  sourceTitle = 'Live Stream',
}) => {
  const [isCapturing, setIsCapturing] = useState(false);
  const [clipDuration, setClipDuration] = useState(30);
  const [showDurationPicker, setShowDurationPicker] = useState(false);
  const [captureProgress, setCaptureProgress] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [clipTitle, setClipTitle] = useState('');
  const [showTitleInput, setShowTitleInput] = useState(false);

  // Buffer to store recent chunks
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const bufferRecorderRef = useRef<MediaRecorder | null>(null);
  const bufferChunksRef = useRef<Blob[]>([]);
  const bufferStartTimeRef = useRef<number>(0);

  // Start continuous buffer recording when stream is available
  useEffect(() => {
    if (!mediaStream || !mediaStream.active) return;

    const startBuffer = () => {
      try {
        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
          ? 'video/webm;codecs=vp9,opus'
          : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
            ? 'video/webm;codecs=vp8,opus'
            : 'video/webm';

        const recorder = new MediaRecorder(mediaStream, {
          mimeType,
          videoBitsPerSecond: 2500000,
        });

        bufferChunksRef.current = [];
        bufferStartTimeRef.current = Date.now();

        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            bufferChunksRef.current.push(e.data);
            // Keep only last 90 seconds of buffer (extra margin)
            const maxChunks = 90; // 1 chunk per second
            if (bufferChunksRef.current.length > maxChunks) {
              bufferChunksRef.current = bufferChunksRef.current.slice(-maxChunks);
            }
          }
        };

        recorder.start(1000); // Capture in 1-second chunks
        bufferRecorderRef.current = recorder;
      } catch (err) {
        console.error('[ClipCreator] Failed to start buffer recorder:', err);
      }
    };

    startBuffer();

    return () => {
      if (bufferRecorderRef.current && bufferRecorderRef.current.state !== 'inactive') {
        try {
          bufferRecorderRef.current.stop();
        } catch (e) {}
      }
      bufferRecorderRef.current = null;
    };
  }, [mediaStream]);

  const handleCreateClip = useCallback(async () => {
    if (isCapturing || isSaving) return;

    // Check if we have buffered data
    if (bufferChunksRef.current.length === 0) {
      toast({
        title: 'No Data Available',
        description: 'Please wait a few seconds for the stream buffer to fill.',
        variant: 'destructive',
      });
      return;
    }

    setIsCapturing(true);
    setCaptureProgress(0);

    try {
      // Take the last N seconds from the buffer
      const chunksNeeded = Math.min(clipDuration, bufferChunksRef.current.length);
      const clipChunks = bufferChunksRef.current.slice(-chunksNeeded);

      // Simulate progress
      const progressInterval = setInterval(() => {
        setCaptureProgress(prev => Math.min(prev + 20, 90));
      }, 200);

      const mimeType = bufferRecorderRef.current?.mimeType || 'video/webm';
      const clipBlob = new Blob(clipChunks, { type: mimeType });

      clearInterval(progressInterval);
      setCaptureProgress(100);

      // Show title input
      setClipTitle(`${sourceTitle} - Clip`);
      setShowTitleInput(true);
      setIsCapturing(false);

      // Store blob temporarily
      chunksRef.current = clipChunks;
    } catch (err: any) {
      console.error('[ClipCreator] Error creating clip:', err);
      toast({
        title: 'Clip Creation Failed',
        description: err.message || 'Failed to capture clip',
        variant: 'destructive',
      });
      setIsCapturing(false);
    }
  }, [clipDuration, isCapturing, isSaving, sourceTitle]);

  const handleSaveClip = async () => {
    if (isSaving || chunksRef.current.length === 0) return;
    setIsSaving(true);

    try {
      const mimeType = bufferRecorderRef.current?.mimeType || 'video/webm';
      const clipBlob = new Blob(chunksRef.current, { type: mimeType });
      const actualDuration = chunksRef.current.length;

      // 1. Create clip record
      const { data: createData, error: createError } = await supabase.functions.invoke('manage-clips', {
        body: {
          action: 'create',
          title: clipTitle || `${sourceTitle} - Clip`,
          duration_seconds: actualDuration,
          source_type: recordingId ? 'recording' : 'stream',
          source_stream_id: streamId || null,
          source_recording_id: recordingId || null,
          sport_type: sportType,
        },
      });

      if (createError) throw createError;
      if (createData?.error) throw new Error(createData.error);

      const clipId = createData?.clip?.id;
      if (!clipId) throw new Error('No clip ID returned');

      // 2. Upload to storage
      const filePath = `clips/${clipId}/clip.webm`;
      const { error: uploadError } = await supabase.storage
        .from('stream-recordings')
        .upload(filePath, clipBlob, {
          contentType: mimeType,
          upsert: true,
        });

      if (uploadError) throw uploadError;

      // 3. Get public URL
      const { data: urlData } = supabase.storage
        .from('stream-recordings')
        .getPublicUrl(filePath);

      const fileUrl = urlData?.publicUrl || '';

      // 4. Finalize clip
      const { error: finalizeError } = await supabase.functions.invoke('manage-clips', {
        body: {
          action: 'finalize',
          clip_id: clipId,
          file_url: fileUrl,
          file_size_bytes: clipBlob.size,
        },
      });

      if (finalizeError) throw finalizeError;

      toast({
        title: 'Clip Saved!',
        description: `"${clipTitle}" (${actualDuration}s) saved to your clips gallery.`,
      });

      setShowTitleInput(false);
      setClipTitle('');
      chunksRef.current = [];
      setCaptureProgress(0);
    } catch (err: any) {
      console.error('[ClipCreator] Error saving clip:', err);
      toast({
        title: 'Save Failed',
        description: err.message || 'Failed to save clip',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelClip = () => {
    setShowTitleInput(false);
    setClipTitle('');
    chunksRef.current = [];
    setCaptureProgress(0);
  };

  if (!mediaStream && !videoElement) return null;

  return (
    <div className="relative">
      {/* Title Input Modal */}
      {showTitleInput && (
        <div className="absolute bottom-full right-0 mb-2 w-72 bg-gray-900 border border-gray-800 rounded-xl shadow-2xl shadow-black/40 p-4 z-30">
          <div className="flex items-center gap-2 mb-3">
            <Film className="w-4 h-4 text-cyan-400" />
            <span className="text-sm font-semibold text-white">Save Clip</span>
          </div>
          <input
            type="text"
            value={clipTitle}
            onChange={(e) => setClipTitle(e.target.value)}
            placeholder="Clip title..."
            className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 mb-3"
            autoFocus
          />
          <div className="text-xs text-gray-500 mb-3">
            Duration: ~{chunksRef.current.length}s | Size: {((new Blob(chunksRef.current).size) / (1024 * 1024)).toFixed(1)} MB
          </div>
          <div className="flex gap-2">
            <button onClick={handleCancelClip}
              className="flex-1 px-3 py-2 rounded-lg bg-gray-800 text-gray-400 text-sm font-medium hover:text-white transition-colors">
              Cancel
            </button>
            <button onClick={handleSaveClip} disabled={isSaving}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-500 text-white text-sm font-semibold hover:bg-cyan-600 transition-colors disabled:opacity-50">
              {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              {isSaving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      )}

      {/* Duration Picker */}
      {showDurationPicker && !showTitleInput && (
        <div className="absolute bottom-full right-0 mb-2 bg-gray-900 border border-gray-800 rounded-xl shadow-2xl shadow-black/40 overflow-hidden z-30">
          <div className="px-3 py-2 border-b border-gray-800/50">
            <span className="text-xs font-semibold text-gray-400">Clip Duration</span>
          </div>
          {CLIP_DURATIONS.map((d) => (
            <button
              key={d.value}
              onClick={() => { setClipDuration(d.value); setShowDurationPicker(false); }}
              className={`w-full px-4 py-2.5 text-left text-sm transition-colors ${
                clipDuration === d.value
                  ? 'bg-cyan-500/10 text-cyan-400'
                  : 'text-gray-400 hover:text-white hover:bg-white/5'
              }`}
            >
              Last {d.label}
            </button>
          ))}
        </div>
      )}

      {/* Main Button */}
      <div className="flex items-center gap-1">
        <button
          onClick={handleCreateClip}
          disabled={isCapturing || isSaving}
          className={`flex items-center gap-2 px-3 py-2 rounded-l-lg text-sm font-medium transition-all ${
            isCapturing
              ? 'bg-amber-500/15 border border-amber-500/30 text-amber-400'
              : 'bg-gray-800 border border-gray-700 text-gray-300 hover:text-white hover:border-cyan-500/50 hover:bg-cyan-500/10'
          } disabled:opacity-50`}
        >
          {isCapturing ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Scissors className="w-4 h-4" />
          )}
          {isCapturing ? 'Capturing...' : 'Create Clip'}
        </button>
        <button
          onClick={() => setShowDurationPicker(!showDurationPicker)}
          className="flex items-center gap-1 px-2 py-2 rounded-r-lg bg-gray-800 border border-l-0 border-gray-700 text-gray-400 hover:text-white text-xs font-mono transition-colors"
        >
          <Clock className="w-3 h-3" />
          {clipDuration}s
        </button>
      </div>

      {/* Progress Bar */}
      {isCapturing && (
        <div className="absolute -bottom-2 left-0 right-0 h-1 rounded-full bg-gray-800 overflow-hidden">
          <div
            className="h-full bg-cyan-400 transition-all duration-200 rounded-full"
            style={{ width: `${captureProgress}%` }}
          />
        </div>
      )}
    </div>
  );
};

export default ClipCreator;
