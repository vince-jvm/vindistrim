import { createClient } from '@supabase/supabase-js';
import type { NextApiRequest, NextApiResponse } from 'next';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
);

interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * API Route: /api/videos/storage/stats
 * GET: Get user's storage usage statistics
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  // Get user from auth header
  const authHeader = req.headers.authorization;
  const token = authHeader?.replace('Bearer ', '');

  if (!token) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  try {
    // Verify token
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return res.status(401).json({ success: false, error: 'Invalid token' });
    }

    // Get storage statistics for user
    const { data: videos, error } = await supabase
      .from('channel_videos')
      .select('file_size, source, created_at')
      .eq('user_id', user.id);

    if (error) throw error;

    // Calculate statistics
    const stats = calculateStorageStats(videos || []);

    return res.status(200).json({
      success: true,
      data: {
        userId: user.id,
        ...stats,
      },
    });
  } catch (err: any) {
    console.error('[API /videos/storage/stats] Error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

interface VideoRecord {
  file_size: number;
  source: string;
  created_at: string;
}

function calculateStorageStats(videos: VideoRecord[]) {
  const stats = {
    totalVideos: videos.length,
    totalBytes: 0,
    totalGB: 0,
    averageSize: 0,
    breakdown: {} as Record<
      string,
      {
        count: number;
        bytes: number;
        gb: number;
        percentage: number;
      }
    >,
    oldestVideo: null as string | null,
    newestVideo: null as string | null,
  };

  if (videos.length === 0) {
    return stats;
  }

  // Calculate totals and breakdown
  videos.forEach((video) => {
    stats.totalBytes += video.file_size || 0;

    const source = video.source || 'unknown';
    if (!stats.breakdown[source]) {
      stats.breakdown[source] = {
        count: 0,
        bytes: 0,
        gb: 0,
        percentage: 0,
      };
    }
    stats.breakdown[source].count++;
    stats.breakdown[source].bytes += video.file_size || 0;
  });

  // Convert to GB
  stats.totalGB = parseFloat((stats.totalBytes / (1024 ** 3)).toFixed(2));
  stats.averageSize = stats.totalBytes / videos.length;

  // Calculate percentages and GB for each source
  Object.keys(stats.breakdown).forEach((source) => {
    stats.breakdown[source].gb = parseFloat(
      (stats.breakdown[source].bytes / (1024 ** 3)).toFixed(2)
    );
    stats.breakdown[source].percentage = parseFloat(
      (((stats.breakdown[source].bytes / stats.totalBytes) * 100) || 0).toFixed(2)
    );
  });

  // Find oldest and newest
  const sorted = [...videos].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
  stats.oldestVideo = sorted[0]?.created_at || null;
  stats.newestVideo = sorted[sorted.length - 1]?.created_at || null;

  return stats;
}
