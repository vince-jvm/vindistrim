import React, { useState, useRef, useEffect } from 'react';
import { X, Film, ArrowUpCircle, Link as LinkIcon, UploadCloud, Loader2 } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { supabase } from '@/lib/supabase';
import { createVideoProcessor } from '@/lib/video-processor';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  liveStreamId?: string | null;
}

const VideoAnalyzerPanel: React.FC<Props> = ({ isOpen, onClose, liveStreamId }) => {
  const [sourceType, setSourceType] = useState<'gdrive' | 'youtube' | 'facebook' | 'url' | 'upload'>('gdrive');
  const [sourceUrl, setSourceUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'analysis' | 'transcription'>('analysis');
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setSourceUrl(''); setFile(null); setLoading(false);
    }
  }, [isOpen]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    setFile(e.target.files[0]);
  };

  const uploadLocalFile = async (): Promise<string | null> => {
    if (!file) return null;
    const fileName = `${Date.now()}_${file.name}`;
    try {
      const { data, error } = await supabase.storage.from('videos').upload(fileName, file, { upsert: false });
      if (error) throw error;
      const publicUrl = supabase.storage.from('videos').getPublicUrl(data.path).publicURL;
      return publicUrl;
    } catch (err: any) {
      toast({ title: 'Upload failed', description: err.message || 'Could not upload file' });
      return null;
    }
  };

  const handleSubmit = async () => {
    if (!sourceUrl && sourceType !== 'upload' && !file) { 
      toast({ title: 'Provide source', description: 'Enter a link or upload a file' }); 
      return; 
    }
    setLoading(true);
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error('Sign in before starting video analysis.');

      let finalUrl = sourceUrl;
      let videoId: string | null = null;

      // Upload file if needed
      if (sourceType === 'upload' && file) {
        const uploaded = await uploadLocalFile();
        if (!uploaded) throw new Error('Upload failed');
        finalUrl = uploaded;
      }

      // Create video record
      const { data: videoData, error: videoError } = await supabase
        .from('videos')
        .insert([{ 
          user_id: authData.user.id,
          source_type: sourceType, 
          source_url: finalUrl,
          stream_id: liveStreamId || null,
          title: sourceType === 'upload' ? file?.name : sourceUrl,
        }])
        .select()
        .single();

      if (videoError) throw videoError;
      videoId = videoData.id;

      // Create analysis job
      const { data: jobData, error: jobError } = await supabase
        .from('video_analysis_jobs')
        .insert([{
          video_id: videoId,
          video_source: finalUrl,
          source_type: sourceType,
          mode,
          status: 'queued',
          stream_id: liveStreamId || null,
        }])
        .select()
        .single();

      if (jobError) throw jobError;

      // Start processing with real video processor
      const processor = createVideoProcessor({
        fps: 10,
        resolution: '1080p',
        detectionModel: 'medium',
        enableTracking: true,
        enableAnalytics: true,
        enableEvents: true,
        enableHeatmaps: true,
        enableHighlights: true,
      });

      // Start async processing
      processor.processVideo(
        jobData.id,
        finalUrl,
        sourceType as any,
        {
          onProgress: (progress) => {
            console.log(`Processing: ${progress.progress}% (${progress.framesProcessed}/${progress.totalFrames} frames)`);
          },
        }
      ).catch((error) => {
        console.error('Processing error:', error);
        toast({ 
          title: 'Processing Error', 
          description: error.message || 'Failed to process video',
          variant: 'destructive'
        });
      });

      toast({ 
        title: 'Analysis Started', 
        description: 'Your video is being processed. Check the Video Analysis reports page for results.' 
      });
      onClose();
    } catch (err: any) {
      console.error('Failed to start analysis', err);
      toast({ 
        title: 'Error', 
        description: err.message || 'Failed to start analysis', 
        variant: 'destructive' 
      });
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-2xl bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-cyan-500/10 flex items-center justify-center"><Film className="w-5 h-5 text-cyan-300" /></div>
            <h3 className="text-lg font-bold text-white">Video Analyzer</h3>
          </div>
          <button onClick={onClose} className="p-1 text-gray-500 hover:text-white"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-center gap-3">
            <label className="text-sm text-gray-400">Source</label>
            <select value={sourceType} onChange={(e) => setSourceType(e.target.value as any)} className="px-3 py-2 rounded bg-gray-800 text-white">
              <option value="gdrive">Google Drive</option>
              <option value="youtube">YouTube</option>
              <option value="facebook">Facebook</option>
              <option value="url">Direct URL</option>
              <option value="upload">Upload File</option>
            </select>
          </div>

          {sourceType === 'upload' ? (
            <div className="space-y-2">
              <input ref={inputRef} type="file" accept="video/*" onChange={handleFileChange} className="text-sm text-gray-400" />
              {file && <div className="text-xs text-gray-300">Selected: {file.name}</div>}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <input placeholder="Paste video link (drive/youtube/facebook)" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} className="flex-1 px-3 py-2 rounded bg-gray-800 text-white" />
              <button onClick={() => { if (sourceUrl.trim()) { navigator.clipboard.writeText(sourceUrl); toast({ title: 'Copied' }); } }} className="p-2 rounded bg-gray-800 text-gray-300"><LinkIcon className="w-4 h-4" /></button>
            </div>
          )}

          <div className="flex items-center gap-3">
            <label className="text-sm text-gray-400">Mode</label>
            <div className="flex gap-2">
              <button onClick={() => setMode('analysis')} className={`px-3 py-2 rounded ${mode === 'analysis' ? 'bg-cyan-500 text-white' : 'bg-gray-800 text-gray-300'}`}>Analysis</button>
              <button onClick={() => setMode('transcription')} className={`px-3 py-2 rounded ${mode === 'transcription' ? 'bg-cyan-500 text-white' : 'bg-gray-800 text-gray-300'}`}>Transcription</button>
            </div>
          </div>

          <div className="text-xs text-gray-400">You can analyze a stream recording or upload a local video. Results will appear in the Video Analysis reports page once processing completes.</div>
        </div>

        <div className="px-6 py-4 border-t border-gray-800/50 flex items-center gap-3">
          <button onClick={handleSubmit} disabled={loading} className="flex items-center gap-2 px-4 py-2 rounded bg-emerald-500 text-white font-medium">
            <ArrowUpCircle className="w-4 h-4" /> {loading ? 'Queueing…' : 'Start Analysis'}
          </button>
          <button onClick={onClose} className="px-4 py-2 rounded bg-gray-800 text-gray-300">Cancel</button>
        </div>
      </div>
    </div>
  );
};

export default VideoAnalyzerPanel;
