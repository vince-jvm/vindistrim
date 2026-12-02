/**
 * API Route: POST /api/academic/research
 * Search for research sources
 */

import { NextApiRequest, NextApiResponse } from 'next';
import { createServerSupabaseClient } from '@supabase/auth-helpers-nextjs';
import { createAcademicRAGService } from '@/lib/academic-rag-service';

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

  const { assignmentId, query, maxSources = 5, searchScope = 'all' } = req.body;

  if (!assignmentId || !query) {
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

    // Search sources
    const ragService = createAcademicRAGService();
    const results = await ragService.searchSources(assignmentId, {
      topics: [query],
      keywords: query.split(/\s+/).slice(0, 5),
      maxSources,
      searchScope: searchScope as any,
    });

    // Store sources in database
    for (const source of results.sources) {
      await supabase.from('research_sources').insert([
        {
          assignment_id: assignmentId,
          source_type: source.sourceType,
          source_title: source.title,
          source_authors: source.authors,
          source_url: source.url,
          source_abstract: source.abstract,
          relevance_score: source.relevance,
          publication_year: source.publicationYear,
          doi: source.doi,
        },
      ]);
    }

    res.status(200).json({
      success: true,
      query,
      sources: results.sources,
      totalFound: results.sources.length,
    });
  } catch (error: any) {
    console.error('Research error:', error);
    res.status(500).json({ error: error.message });
  }
}
