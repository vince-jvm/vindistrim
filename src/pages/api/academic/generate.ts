/**
 * API Route: POST /api/academic/generate
 * Generate content with streaming support
 */

import { NextApiRequest, NextApiResponse } from 'next';
import { createServerSupabaseClient } from '@supabase/auth-helpers-nextjs';
import { createAcademicSessionManager } from '@/lib/academic-session-manager';
import { fetchWithTimeout } from '@/lib/utils';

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

  const { assignmentId, sectionName, prompt, model = 'qwen', streaming = true } = req.body;

  if (!assignmentId || !sectionName || !prompt) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    // Initialize session manager
    const manager = createAcademicSessionManager(model);
    const sessionState = await manager.getOrCreateSession(assignmentId, session.user.id);

    // Set up streaming headers if requested
    if (streaming) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('Access-Control-Allow-Origin', '*');
    }

    // Generate content with streaming
    await manager.generateContent(
      sessionState.sessionId,
      sectionName,
      prompt,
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
      // Non-streaming response
      const generations = await manager.getGeneratedContent(sessionState.sessionId);
      res.status(200).json({
        success: true,
        sessionId: sessionState.sessionId,
        generations,
      });
    }
  } catch (error: any) {
    console.error('Generation error:', error);

    if (streaming) {
      res.write(`data: ${JSON.stringify({ error: error.message, isDone: true })}\n\n`);
      res.end();
    } else {
      res.status(500).json({ error: error.message });
    }
  }
}
