import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Loader2, Scissors, X } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';

interface VideoTrimModalProps {
  isOpen: boolean;
  src: string;
  title?: string;
  onClose: () => void;
}

const pickMimeType = () => {
  const options = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];

  for (const type of options) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }

  return 'video/webm';
};

const formatSeconds = (value: number) => {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
};

const sanitizeName = (input: string) => input.replace(/[^a-zA-Z0-9-_]+/g, '-').replace(/-+/g, '-').slice(0, 60);

const VideoTrimModal: React.FC<VideoTrimModalProps> = ({ isOpen, src, title, onClose }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState(0);
  const [startTime, setStartTime] = useState(0);
  const [endTime, setEndTime] = useState(0);
  const [isExporting, setIsExporting] = useState(false);

  const trimmedDuration = useMemo(() => Math.max(0, endTime - startTime), [startTime, endTime]);

  useEffect(() => {
    if (!isOpen) return;
    setDuration(0);
    setStartTime(0);
    setEndTime(0);
  }, [isOpen, src]);

  if (!isOpen) return null;

  const handleLoadedMetadata = () => {
    const d = videoRef.current?.duration || 0;
    if (!Number.isFinite(d) || d <= 0) return;
    setDuration(d);
    setStartTime(0);
    setEndTime(d);
  };

  const previewRange = async () => {
    const video = videoRef.current;
    if (!video) return;

    video.currentTime = startTime;
    await video.play().catch(() => {});

    const handleTimeUpdate = () => {
      if (video.currentTime >= endTime) {
        video.pause();
        video.removeEventListener('timeupdate', handleTimeUpdate);
      }
    };

    video.addEventListener('timeupdate', handleTimeUpdate);
  };

  const exportTrim = async () => {
    const video = videoRef.current;
    if (!video) return;

    if (trimmedDuration < 1) {
      toast({ title: 'Trim Too Short', description: 'Select at least 1 second.', variant: 'destructive' });
      return;
    }

    const capture = (video as any).captureStream as (() => MediaStream) | undefined;
    if (typeof capture !== 'function') {
      toast({ title: 'Trim Not Supported', description: 'This browser cannot export trimmed clips from this source.', variant: 'destructive' });
      return;
    }

    setIsExporting(true);

    try {
      video.pause();
      video.currentTime = startTime;

      await new Promise<void>((resolve) => {
        const done = () => {
          video.removeEventListener('seeked', done);
          resolve();
        };
        video.addEventListener('seeked', done);
      });

      const stream = capture.call(video);
      const mimeType = pickMimeType();
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const stopPromise = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      recorder.start(250);
      video.muted = true;
      await video.play().catch(() => {});

      await new Promise<void>((resolve) => {
        const check = () => {
          if (video.currentTime >= endTime || video.ended) {
            resolve();
            return;
          }
          requestAnimationFrame(check);
        };
        check();
      });

      video.pause();
      recorder.stop();
      await stopPromise;
      stream.getTracks().forEach((track) => track.stop());

      if (chunks.length === 0) {
        throw new Error('No clip data was captured.');
      }

      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const fileName = `${sanitizeName(title || 'trimmed-video')}-${Math.floor(startTime)}-${Math.floor(endTime)}.webm`;

      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);

      toast({ title: 'Trim Exported', description: `Saved ${formatSeconds(trimmedDuration)} clip to your device.` });
    } catch (err: any) {
      toast({ title: 'Trim Failed', description: err?.message || 'Could not export trimmed clip.', variant: 'destructive' });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/85 backdrop-blur-sm p-4 sm:p-6">
      <div className="max-w-4xl mx-auto h-full flex flex-col">
        <div className="flex items-center justify-between mb-4 gap-3">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-white truncate">Trim Video</h3>
            <p className="text-xs text-gray-400 truncate">{title || 'Video clip'}</p>
          </div>
          <button onClick={onClose} className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 rounded-2xl border border-gray-800 bg-gray-950 overflow-hidden flex flex-col">
          <div className="aspect-video bg-black">
            <video
              ref={videoRef}
              src={src}
              controls
              playsInline
              className="w-full h-full object-contain"
              onLoadedMetadata={handleLoadedMetadata}
            />
          </div>

          <div className="p-4 sm:p-5 border-t border-gray-800 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between text-xs text-gray-400 mb-1">
                  <span>Start</span>
                  <span>{formatSeconds(startTime)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, duration - 1)}
                  step={0.1}
                  value={Math.min(startTime, Math.max(0, endTime - 1))}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setStartTime(Math.min(val, Math.max(0, endTime - 1)));
                  }}
                  className="w-full h-1 accent-cyan-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-gray-400 mb-1">
                  <span>End</span>
                  <span>{formatSeconds(endTime)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, duration)}
                  step={0.1}
                  value={Math.max(endTime, startTime + 1)}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setEndTime(Math.max(val, startTime + 1));
                  }}
                  className="w-full h-1 accent-cyan-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-gray-300">Clip length: <span className="text-cyan-400 font-semibold">{formatSeconds(trimmedDuration)}</span></div>

              <div className="flex items-center gap-2">
                <button
                  onClick={previewRange}
                  className="px-3 py-2 rounded-lg bg-gray-800 text-gray-200 text-sm hover:bg-gray-700 transition-colors"
                >
                  Preview Range
                </button>
                <button
                  onClick={exportTrim}
                  disabled={isExporting || trimmedDuration < 1}
                  className="px-3 py-2 rounded-lg bg-cyan-600 text-white text-sm font-semibold hover:bg-cyan-500 disabled:opacity-60 disabled:cursor-not-allowed transition-colors inline-flex items-center gap-2"
                >
                  {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Scissors className="w-4 h-4" />}
                  {isExporting ? 'Exporting...' : 'Trim & Download'}
                </button>
              </div>
            </div>

            <p className="text-[11px] text-gray-500 inline-flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" />
              Trim export saves a local clip file. It does not replace the original video.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VideoTrimModal;
