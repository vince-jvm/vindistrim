import { supabase } from '@/lib/supabase';

export interface RtmpStreamStatus {
  success: boolean;
  connected: boolean;
  status?: 'waiting' | 'connected' | 'disconnected';
  resolution?: string | null;
  video_codec?: string | null;
  audio_codec?: string | null;
  bitrate?: number | null;
  frame_rate?: number | null;
  encoder_name?: string | null;
  connected_at?: string | null;
  disconnected_at?: string | null;
  message?: string;
}

export async function getRtmpStatus(streamKey: string): Promise<RtmpStreamStatus> {
  const normalizedKey = streamKey.trim();
  if (!normalizedKey || normalizedKey.length > 128) throw new Error('A valid RTMP stream key is required.');
  const { data, error } = await supabase.functions.invoke('rtmp-verify', {
    body: { action: 'status', stream_key: normalizedKey },
  });
  if (error) throw new Error(error.message || 'RTMP status could not be loaded.');
  if (!data?.success) throw new Error(data?.error || 'RTMP status could not be loaded.');
  return data as RtmpStreamStatus;
}