/**
 * API Route: POST /api/academic/expand
 * Expand existing generated content
 */

import { NextApiRequest, NextApiResponse } from 'next';
import { createServerSupabaseClient } from '@supabase/auth-helpers-nextjs';
import { createAcademicSessionManager } from '@/lib/academic-session-manager';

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

  const { assignmentId, generationId, instruction, model = 'qwen', streaming = true } = req.body;

  if (!assignmentId || !generationId || !instruction) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    // Verify user owns this assignment
    const { data: assignment } = await supabase
      .from('academic_assignments')
      .select('id')
      .eq('id', assignmentId)
      .eq('user_id', session.user.id)
      .single();

    if (!assignment) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Initialize manager
    const manager = createAcademicSessionManager(model);
    const sessionState = await manager.getOrCreateSession(assignmentId, session.user.id);

    // Set up streaming
    if (streaming) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
    }

    // Expand content
    await manager.expandSection(
      sessionState.sessionId,
      generationId,
      instruction,
      streaming
        ? (chunk) => {
            res.write(`data: ${JSON.stringify({ chunk, isDone: false })}\n\n`);
          }
        : undefined
    );

    if (streaming) {
      res.write(`data: ${JSON.stringify({ isDone: true })}\n\n`);
      res.end();
    } else {
      res.status(200).json({ success: true, message: 'Content expanded' });
    }
  } catch (error: any) {
    console.error('Expansion error:', error);

    if (streaming) {
      res.write(`data: ${JSON.stringify({ error: error.message, isDone: true })}\n\n`);
      res.end();
    } else {
      res.status(500).json({ error: error.message });
    }
  }
}
