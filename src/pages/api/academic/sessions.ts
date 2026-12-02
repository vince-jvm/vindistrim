/**
 * API Route: GET/POST /api/academic/sessions
 * Handle session management and data retrieval
 */

import { NextApiRequest, NextApiResponse } from 'next';
import { createServerSupabaseClient } from '@supabase/auth-helpers-nextjs';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const supabase = createServerSupabaseClient({ req, res });
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const userId = session.user.id;

  if (req.method === 'GET') {
    // Get all sessions for user
    const { assignmentId } = req.query;

    try {
      let query = supabase
        .from('academic_ai_sessions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (assignmentId) {
        query = query.eq('assignment_id', assignmentId);
      }

      const { data: sessions, error } = await query;

      if (error) {
        return res.status(500).json({ error: error.message });
      }

      // Get conversation history for each session
      const sessionsWithMessages = await Promise.all(
        (sessions || []).map(async (s: any) => {
          const { data: messages } = await supabase
            .from('session_messages')
            .select('*')
            .eq('session_id', s.id)
            .order('created_at', { ascending: true })
            .limit(50);

          return {
            ...s,
            messages: messages || [],
          };
        })
      );

      res.status(200).json({
        success: true,
        sessions: sessionsWithMessages,
        total: sessionsWithMessages.length,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  } else if (req.method === 'POST') {
    // Create new session or end session
    const { action, sessionId, assignmentId } = req.body;

    try {
      if (action === 'end' && sessionId) {
        // End session
        const { error } = await supabase
          .from('academic_ai_sessions')
          .update({
            is_active: false,
            ended_at: new Date().toISOString(),
          })
          .eq('id', sessionId)
          .eq('user_id', userId);

        if (error) {
          return res.status(500).json({ error: error.message });
        }

        res.status(200).json({ success: true, message: 'Session ended' });
      } else {
        res.status(400).json({ error: 'Invalid action' });
      }
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  } else if (req.method === 'DELETE') {
    // Delete session
    const { sessionId } = req.query;

    try {
      // Verify user owns session
      const { data: sess } = await supabase
        .from('academic_ai_sessions')
        .select('user_id')
        .eq('id', sessionId)
        .single();

      if (sess?.user_id !== userId) {
        return res.status(403).json({ error: 'Forbidden' });
      }

      // Delete session messages and session
      await supabase.from('session_messages').delete().eq('session_id', sessionId);
      await supabase.from('academic_ai_sessions').delete().eq('id', sessionId);

      res.status(200).json({ success: true, message: 'Session deleted' });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  } else {
    res.status(405).json({ error: 'Method not allowed' });
  }
}
