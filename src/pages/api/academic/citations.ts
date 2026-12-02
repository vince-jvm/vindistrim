/**
 * API Routes: GET/POST /api/academic/citations
 * Handle bibliography generation and citation formatting
 */

import { NextApiRequest, NextApiResponse } from 'next';
import { createServerSupabaseClient } from '@supabase/auth-helpers-nextjs';
import { createAcademicSessionManager } from '@/lib/academic-session-manager';
import type { CitationFormat } from '@/lib/citation-manager';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const supabase = createServerSupabaseClient({ req, res });
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { assignmentId, format = 'APA' } = req.query;

  if (!assignmentId) {
    return res.status(400).json({ error: 'Missing assignmentId' });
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

    if (req.method === 'GET') {
      // Get formatted citations
      const { data: citations } = await supabase
        .from('assignment_citations')
        .select('*')
        .eq('assignment_id', assignmentId)
        .eq('citation_format', format);

      const bibliography = (citations || [])
        .map((c: any) => c.formatted_citation)
        .join('\n\n');

      res.status(200).json({
        success: true,
        format,
        citations: citations || [],
        bibliography,
      });
    } else if (req.method === 'POST') {
      // Generate bibliography
      const manager = createAcademicSessionManager();
      const sessionState = await manager.getOrCreateSession(
        assignmentId as string,
        session.user.id
      );

      const bibliography = await manager.generateBibliography(
        sessionState.sessionId,
        format as CitationFormat
      );

      res.status(200).json({
        success: true,
        format,
        bibliography,
      });
    } else {
      res.status(405).json({ error: 'Method not allowed' });
    }
  } catch (error: any) {
    console.error('Citation error:', error);
    res.status(500).json({ error: error.message });
  }
}
