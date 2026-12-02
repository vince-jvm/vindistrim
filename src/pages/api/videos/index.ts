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
 * API Route: /api/videos
 * Handles video operations:
 * - GET: List user's videos
 * - POST: Create video metadata (for external sources)
 * - DELETE: Delete video
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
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

    if (req.method === 'GET') {
      return handleGetVideos(res, user.id, req.query);
    } else if (req.method === 'POST') {
      return handleCreateVideo(res, user.id, req.body);
    } else if (req.method === 'DELETE') {
      return handleDeleteVideo(res, user.id, req.query);
    } else {
      return res.status(405).json({ success: false, error: 'Method not allowed' });
    }
  } catch (err: any) {
    console.error('[API /videos] Error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * GET /api/videos?limit=10&offset=0&source=stream_recording
 * List user's videos with optional filtering
 */
async function handleGetVideos(
  res: NextApiResponse<ApiResponse>,
  userId: string,
  query: any
) {
  try {
    const limit = Math.min(parseInt(query.limit || '20'), 100);
    const offset = parseInt(query.offset || '0');
    const source = query.source; // Optional filter: user_upload, stream_recording, rtmp_stream, live_broadcast

    let queryBuilder = supabase
      .from('channel_videos')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (source) {
      queryBuilder = queryBuilder.eq('source', source);
    }

    queryBuilder = queryBuilder.range(offset, offset + limit - 1);

    const { data: videos, error } = await queryBuilder;

    if (error) throw error;

    return res.status(200).json({
      success: true,
      data: {
        videos: videos || [],
        total: (videos || []).length,
        limit,
        offset,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * POST /api/videos
 * Create video metadata for externally stored videos
 * Useful for linking to videos hosted elsewhere (YouTube, Vimeo, etc.)
 */
async function handleCreateVideo(res: NextApiResponse<ApiResponse>, userId: string, body: any) {
  try {
    const {
      title,
      description,
      duration,
      resolution,
      public_url,
      sport_type,
      venue,
      source = 'user_upload',
      stream_id,
    } = body;

    if (!title || !public_url) {
      return res.status(400).json({ success: false, error: 'title and public_url are required' });
    }

    const { data: video, error } = await supabase
      .from('channel_videos')
      .insert([
        {
          user_id: userId,
          title,
          description,
          duration,
          resolution,
          public_url,
          storage_path: public_url, // For external URLs
          file_size: 0,
          mime_type: 'video/external',
          sport_type,
          venue,
          source,
          stream_id,
          is_processed: false,
        },
      ])
      .select()
      .single();

    if (error) throw error;

    return res.status(201).json({
      success: true,
      data: video,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * DELETE /api/videos?id=video_id
 * Delete a video (storage + metadata)
 */
async function handleDeleteVideo(res: NextApiResponse<ApiResponse>, userId: string, query: any) {
  try {
    const videoId = query.id;

    if (!videoId) {
      return res.status(400).json({ success: false, error: 'video id is required' });
    }

    // Verify ownership
    const { data: video, error: checkError } = await supabase
      .from('channel_videos')
      .select('*')
      .eq('id', videoId)
      .eq('user_id', userId)
      .single();

    if (checkError || !video) {
      return res.status(404).json({ success: false, error: 'Video not found or unauthorized' });
    }

    // Delete from storage if it's a local file
    if (video.storage_path && !video.storage_path.startsWith('http')) {
      const { error: storageError } = await supabase.storage
        .from('channel-videos')
        .remove([video.storage_path]);

      if (storageError) {
        console.warn('[API] Storage deletion warning:', storageError);
      }
    }

    // Delete from database
    const { error: dbError } = await supabase
      .from('channel_videos')
      .delete()
      .eq('id', videoId)
      .eq('user_id', userId);

    if (dbError) throw dbError;

    return res.status(200).json({
      success: true,
      data: { deleted: true, videoId },
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
}
