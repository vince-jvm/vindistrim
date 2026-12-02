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
 * API Route: /api/videos/[id]
 * Handles individual video operations:
 * - GET: Get video details
 * - PATCH: Update video metadata
 * - DELETE: Delete video
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
  const videoId = req.query.id as string;

  if (!videoId) {
    return res.status(400).json({ success: false, error: 'Video ID is required' });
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

    if (req.method === 'GET') {
      return handleGetVideo(res, user.id, videoId);
    } else if (req.method === 'PATCH') {
      return handleUpdateVideo(res, user.id, videoId, req.body);
    } else if (req.method === 'DELETE') {
      return handleDeleteVideo(res, user.id, videoId);
    } else {
      return res.status(405).json({ success: false, error: 'Method not allowed' });
    }
  } catch (err: any) {
    console.error('[API /videos/:id] Error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * GET /api/videos/[id]
 * Get detailed video information
 */
async function handleGetVideo(res: NextApiResponse<ApiResponse>, userId: string, videoId: string) {
  try {
    const { data: video, error } = await supabase
      .from('channel_videos')
      .select('*')
      .eq('id', videoId)
      .eq('user_id', userId)
      .single();

    if (error || !video) {
      return res.status(404).json({ success: false, error: 'Video not found' });
    }

    return res.status(200).json({ success: true, data: video });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * PATCH /api/videos/[id]
 * Update video metadata (title, description)
 */
async function handleUpdateVideo(
  res: NextApiResponse<ApiResponse>,
  userId: string,
  videoId: string,
  body: any
) {
  try {
    const { title, description } = body;

    if (!title && !description) {
      return res.status(400).json({
        success: false,
        error: 'At least one field (title or description) is required',
      });
    }

    const updates: any = { updated_at: new Date().toISOString() };
    if (title) updates.title = title;
    if (description) updates.description = description;

    const { data: video, error } = await supabase
      .from('channel_videos')
      .update(updates)
      .eq('id', videoId)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) throw error;
    if (!video) {
      return res.status(404).json({ success: false, error: 'Video not found' });
    }

    return res.status(200).json({ success: true, data: video });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * DELETE /api/videos/[id]
 * Delete a video permanently
 */
async function handleDeleteVideo(
  res: NextApiResponse<ApiResponse>,
  userId: string,
  videoId: string
) {
  try {
    // Get video to check ownership and get storage path
    const { data: video, error: checkError } = await supabase
      .from('channel_videos')
      .select('storage_path, user_id')
      .eq('id', videoId)
      .single();

    if (checkError || !video) {
      return res.status(404).json({ success: false, error: 'Video not found' });
    }

    if (video.user_id !== userId) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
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
