/**
 * API Route: POST /api/academic/feedback
 * Save user feedback and edits
 */

import { NextApiRequest, NextApiResponse } from 'next';
import { createServerSupabaseClient } from '@supabase/auth-helpers-nextjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabase = createServerSupabaseClient({ req, res });
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { assignmentId, generationId, action, content, satisfied, message } = req.body;

  if (!assignmentId || !generationId || !action) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    // Verify user owns assignment
    const { data: assignment } = await supabase
      .from('academic_assignments')
      .select('id')
      .eq('id', assignmentId)
      .eq('user_id', session.user.id)
      .single();

    if (!assignment) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    if (action === 'edit') {
      // Save user edit
      if (!content) {
        return res.status(400).json({ error: 'Missing content for edit' });
      }

      const { error } = await supabase.from('ai_generations').update({
        user_edited_content: content,
        user_edited_at: new Date().toISOString(),
      });

      if (error) {
        return res.status(500).json({ error: error.message });
      }

      res.status(200).json({ success: true, message: 'Edit saved' });
    } else if (action === 'feedback') {
      // Save feedback
      if (satisfied === undefined || !message) {
        return res.status(400).json({ error: 'Missing satisfied or message' });
      }

      const { error } = await supabase.from('ai_generations').update({
        user_feedback: {
          satisfied,
          message,
          timestamp: new Date().toISOString(),
        },
      });

      if (error) {
        return res.status(500).json({ error: error.message });
      }

      res.status(200).json({ success: true, message: 'Feedback saved' });
    } else if (action === 'version') {
      // Get version history
      const { data: versions, error } = await supabase
        .from('ai_generations')
        .select('*')
        .eq('parent_generation_id', generationId)
        .order('created_at', { ascending: false });

      if (error) {
        return res.status(500).json({ error: error.message });
      }

      res.status(200).json({ success: true, versions: versions || [] });
    } else {
      res.status(400).json({ error: 'Invalid action' });
    }
  } catch (error: any) {
    console.error('Feedback error:', error);
    res.status(500).json({ error: error.message });
  }
}
