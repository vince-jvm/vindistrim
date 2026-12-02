/**
 * Academic AI - RAG (Retrieval-Augmented Generation) Research Service
 * Searches and retrieves relevant academic sources
 */

import { supabase } from './supabase';

export interface ResearchQuery {
  topics: string[];
  keywords: string[];
  maxSources?: number;
  searchScope?: 'all' | 'open_access' | 'uploaded_only';
}

export interface ResearchSource {
  id: string;
  title: string;
  authors: string[];
  url?: string;
  abstract?: string;
  content?: string;
  relevance: number;
  sourceType: 'url' | 'journal' | 'book' | 'lecture_note' | 'uploaded_pdf';
  publicationYear?: number;
  doi?: string;
  citation: string;
}

export interface ResearchResult {
  query: string;
  sources: ResearchSource[];
  searchTime: number;
  totalResults: number;
}

export class AcademicRAGService {
  /**
   * Search for research sources
   */
  async searchSources(
    assignmentId: string,
    query: ResearchQuery
  ): Promise<ResearchResult> {
    const startTime = Date.now();
    const sources: ResearchSource[] = [];

    try {
      // 1. Search uploaded lecture notes and materials
      const uploadedSources = await this.searchUploadedMaterials(assignmentId, query);
      sources.push(...uploadedSources);

      // 2. Search external sources based on scope
      if (query.searchScope !== 'uploaded_only') {
        const externalSources = await this.searchExternalSources(query);
        sources.push(...externalSources);
      }

      // 3. Rank by relevance
      sources.sort((a, b) => b.relevance - a.relevance);

      // 4. Limit results
      const limited = sources.slice(0, query.maxSources || 10);

      // 5. Store in database for future reference
      for (const source of limited) {
        await this.storeResearchSource(assignmentId, source);
      }

      return {
        query: query.topics.join(', '),
        sources: limited,
        searchTime: Date.now() - startTime,
        totalResults: sources.length,
      };
    } catch (error: any) {
      console.error('Research search error:', error);
      throw error;
    }
  }

  /**
   * Search uploaded course materials and lecture notes
   */
  private async searchUploadedMaterials(
    assignmentId: string,
    query: ResearchQuery
  ): Promise<ResearchSource[]> {
    try {
      // Get uploaded materials for this course
      const { data: materials } = await supabase
        .from('research_sources')
        .select('*')
        .eq('assignment_id', assignmentId)
        .eq('source_type', 'lecture_note');

      if (!materials) return [];

      // Filter by relevance to query
      const relevant = materials
        .map((m: any) => ({
          ...m,
          relevance: this.calculateRelevance(m.source_title + ' ' + m.source_abstract, query),
        }))
        .filter((m: any) => m.relevance > 0.3);

      return relevant.map((m: any) => this.formatSource(m));
    } catch (error) {
      console.error('Error searching uploaded materials:', error);
      return [];
    }
  }

  /**
   * Search external academic sources
   */
  private async searchExternalSources(query: ResearchQuery): Promise<ResearchSource[]> {
    const sources: ResearchSource[] = [];

    try {
      // Search multiple sources
      const searchPromises = [
        this.searchArxiv(query),
        this.searchSemanticScholar(query),
        this.searchOpenAccessBooks(query),
        this.searchGoogleScholar(query),
      ];

      const results = await Promise.allSettled(searchPromises);

      for (const result of results) {
        if (result.status === 'fulfilled') {
          sources.push(...result.value);
        }
      }

      return sources;
    } catch (error) {
      console.error('Error searching external sources:', error);
      return [];
    }
  }

  /**
   * Search arXiv for preprints
   */
  private async searchArxiv(query: ResearchQuery): Promise<ResearchSource[]> {
    // ArXiv API integration
    // Query: https://arxiv.org/api/query?search_query=...
    try {
      const queryStr = query.keywords.join('+OR+');
      const url = `https://export.arxiv.org/api/query?search_query=cat:cs.CL+AND+(${queryStr})&start=0&max_results=5`;

      const response = await fetch(url);
      const xml = await response.text();

      // Parse XML and convert to ResearchSource objects
      const sources = this.parseArxivXML(xml);
      return sources;
    } catch (error) {
      console.error('ArXiv search error:', error);
      return [];
    }
  }

  /**
   * Search Semantic Scholar
   */
  private async searchSemanticScholar(query: ResearchQuery): Promise<ResearchSource[]> {
    // Semantic Scholar API
    try {
      const queryStr = query.keywords.join('+');
      const url = `https://api.semanticscholar.org/graph/v1/paper/search?query=${queryStr}&limit=5&fields=url,title,authors,abstract,year,doi`;

      const response = await fetch(url);
      const data = await response.json();

      return data.data?.map((paper: any) => ({
        id: paper.paperId,
        title: paper.title,
        authors: paper.authors?.map((a: any) => a.name) || [],
        url: paper.url,
        abstract: paper.abstract,
        relevance: 0.8,
        sourceType: 'journal' as const,
        publicationYear: paper.year,
        doi: paper.doi,
        citation: this.formatCitation(paper, 'APA'),
      })) || [];
    } catch (error) {
      console.error('Semantic Scholar error:', error);
      return [];
    }
  }

  /**
   * Search Open Access Book sources
   */
  private async searchOpenAccessBooks(query: ResearchQuery): Promise<ResearchSource[]> {
    // Open Library API or similar
    try {
      const queryStr = query.keywords[0];
      const url = `https://openlibrary.org/search.json?title=${queryStr}&limit=5`;

      const response = await fetch(url);
      const data = await response.json();

      return data.docs?.map((book: any) => ({
        id: book.key,
        title: book.title,
        authors: book.author_name || [],
        abstract: book.description,
        relevance: 0.7,
        sourceType: 'book' as const,
        publicationYear: book.first_publish_year,
        citation: `${book.author_name?.[0]}, ${book.first_publish_year}. ${book.title}`,
      })) || [];
    } catch (error) {
      console.error('Open Access Books error:', error);
      return [];
    }
  }

  /**
   * Search Google Scholar (via SerpAPI or similar)
   */
  private async searchGoogleScholar(query: ResearchQuery): Promise<ResearchSource[]> {
    // This would use SerpAPI, Tavily, or similar service
    // which requires API key
    console.log('Google Scholar search would be implemented here');
    return [];
  }

  /**
   * Parse arXiv XML response
   */
  private parseArxivXML(xml: string): ResearchSource[] {
    // Simple XML parsing for arXiv format
    const sources: ResearchSource[] = [];
    const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;

    let match;
    while ((match = entryRegex.exec(xml)) !== null) {
      const entry = match[1];

      const title = entry.match(/<title>(.*?)<\/title>/)?.[1] || '';
      const authors = (entry.match(/<author>([\s\S]*?)<\/author>/g) || []).map(
        (a) => a.match(/<name>(.*?)<\/name>/)?.[1] || ''
      );
      const id = entry.match(/<id>.*?\/(\d+\.\d+)<\/id>/)?.[1] || '';
      const summary = entry.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] || '';

      sources.push({
        id,
        title: title.replace(/<[^>]*>/g, ''),
        authors: authors.filter((a) => a),
        url: `https://arxiv.org/abs/${id}`,
        abstract: summary.replace(/\n/g, ' ').trim(),
        relevance: 0.85,
        sourceType: 'journal',
        citation: `${authors[0]}, ${new Date().getFullYear()}. ${title}`,
      });
    }

    return sources;
  }

  /**
   * Calculate relevance score (0-1)
   */
  private calculateRelevance(text: string, query: ResearchQuery): number {
    let score = 0;
    const lowerText = text.toLowerCase();

    for (const keyword of query.keywords) {
      if (lowerText.includes(keyword.toLowerCase())) {
        score += 0.5 / query.keywords.length;
      }
    }

    for (const topic of query.topics) {
      if (lowerText.includes(topic.toLowerCase())) {
        score += 0.5 / query.topics.length;
      }
    }

    return Math.min(1, score);
  }

  /**
   * Store research source in database
   */
  private async storeResearchSource(assignmentId: string, source: ResearchSource): Promise<void> {
    try {
      await supabase.from('research_sources').insert([
        {
          assignment_id: assignmentId,
          source_type: source.sourceType,
          source_url: source.url,
          source_title: source.title,
          source_authors: source.authors,
          source_abstract: source.abstract,
          publication_year: source.publicationYear,
          relevance_score: source.relevance,
          doi: source.doi,
          retrieved_by: 'search',
          search_query: source.title,
        },
      ]);
    } catch (error) {
      console.error('Error storing research source:', error);
    }
  }

  /**
   * Format source to ResearchSource interface
   */
  private formatSource(data: any): ResearchSource {
    return {
      id: data.id,
      title: data.source_title,
      authors: data.source_authors || [],
      url: data.source_url,
      abstract: data.source_abstract,
      relevance: data.relevance_score || 0.5,
      sourceType: data.source_type,
      publicationYear: data.publication_year,
      doi: data.doi,
      citation: this.formatCitation(data, 'APA'),
    };
  }

  /**
   * Format citation in specified style
   */
  private formatCitation(source: any, style: 'APA' | 'Harvard' | 'MLA' = 'APA'): string {
    const authors = (source.authors || source.source_authors || [])
      .slice(0, 3)
      .join(', ');
    const year = source.year || source.publication_year || new Date().getFullYear();
    const title = source.title || source.source_title || '';

    switch (style) {
      case 'APA':
        return `${authors} (${year}). ${title}.`;
      case 'Harvard':
        return `${authors}, ${year}. ${title}.`;
      case 'MLA':
        return `${authors}. "${title}." ${year}.`;
      default:
        return `${authors} (${year}). ${title}.`;
    }
  }

  /**
   * Create semantic embeddings for sources
   */
  async createEmbeddings(
    assignmentId: string,
    sources: ResearchSource[]
  ): Promise<void> {
    try {
      for (const source of sources) {
        const text = `${source.title} ${source.abstract || ''}`;

        // Get embedding (would call embedding service)
        const embedding = await this.generateEmbedding(text);

        // Store in vector database
        await supabase.from('vector_embeddings').insert([
          {
            content_type: 'research_source',
            source_id: source.id,
            chunk_text: text,
            embedding,
          },
        ]);
      }
    } catch (error) {
      console.error('Error creating embeddings:', error);
    }
  }

  /**
   * Generate semantic embedding for text
   */
  private async generateEmbedding(text: string): Promise<number[]> {
    // This would call an embedding service
    // Placeholder: return dummy embedding
    return new Array(384).fill(0.5);
  }
}

export function createAcademicRAGService(): AcademicRAGService {
  return new AcademicRAGService();
}
