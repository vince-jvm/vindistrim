/**
 * Academic AI - Generation Service
 * Handles AI-powered content generation with streaming, expansion, and versioning
 */

import { supabase } from './supabase';
import { AcademicRAGService } from './academic-rag-service';

export interface GenerationRequest {
  assignmentId: string;
  sectionName: string;
  prompt: string;
  context?: string;
  parentGenerationId?: string;
  isExpansion?: boolean;
  expansionInstruction?: string;
  sources?: any[];
}

export interface StreamingResponse {
  chunk: string;
  isDone: boolean;
  totalTokens?: number;
}

export interface GeneratedSection {
  id: string;
  sectionName: string;
  content: string;
  wordCount: number;
  version: number;
  citations: any[];
  sources: any[];
  isExpansion: boolean;
}

export class AcademicAIGenerator {
  private ragService: AcademicRAGService;
  private llmModel: 'deepseek' | 'qwen' | 'llama';
  private streamingCallbacks: Map<string, (response: StreamingResponse) => void> = new Map();

  constructor(model: 'deepseek' | 'qwen' | 'llama' = 'qwen') {
    this.ragService = new AcademicRAGService();
    this.llmModel = model;
  }

  /**
   * Generate content for a section with streaming
   */
  async generateSection(
    request: GenerationRequest,
    onStreamChunk?: (chunk: StreamingResponse) => void
  ): Promise<GeneratedSection> {
    const generationId = `gen-${Date.now()}`;

    if (onStreamChunk) {
      this.streamingCallbacks.set(generationId, onStreamChunk);
    }

    try {
      // Fetch context for this assignment
      const { data: context } = await supabase
        .from('assignment_context')
        .select('*')
        .eq('assignment_id', request.assignmentId)
        .single();

      // Build the full prompt with context and sources
      const fullPrompt = this.buildFullPrompt(
        request,
        context,
        request.sources || []
      );

      // Stream generation
      const content = await this.streamGeneration(fullPrompt, generationId);

      // Extract citations from content
      const citations = this.extractCitations(content);

      // Store generation in database
      const stored = await this.storeGeneration(request, content, citations);

      // Create streaming session for this generation
      await supabase.from('streaming_sessions').insert([
        {
          generation_id: stored.id,
          stream_status: 'completed',
          total_tokens: Math.ceil(content.length / 4),
        },
      ]);

      return {
        id: stored.id,
        sectionName: request.sectionName,
        content,
        wordCount: content.split(/\s+/).length,
        version: stored.version,
        citations,
        sources: request.sources || [],
        isExpansion: request.isExpansion || false,
      };
    } finally {
      this.streamingCallbacks.delete(generationId);
    }
  }

  /**
   * Expand existing generation with additional content
   */
  async expandGeneration(
    generationId: string,
    expansionInstruction: string,
    onStreamChunk?: (chunk: StreamingResponse) => void
  ): Promise<GeneratedSection> {
    const newGenerationId = `gen-expand-${Date.now()}`;

    if (onStreamChunk) {
      this.streamingCallbacks.set(newGenerationId, onStreamChunk);
    }

    try {
      // Fetch original generation
      const { data: original } = await supabase
        .from('ai_generations')
        .select('*')
        .eq('id', generationId)
        .single();

      if (!original) {
        throw new Error('Generation not found');
      }

      // Build expansion prompt
      const expansionPrompt = `
You are expanding an existing academic section. Maintain the same tone, style, and academic level.

ORIGINAL SECTION:
${original.content}

EXPANSION INSTRUCTION:
${expansionInstruction}

Please expand the section with the instruction above. Maintain consistency with the existing content.
Do not repeat what's already written. Add new information, examples, or depth to the discussion.
Preserve all citations and references from the original.
`;

      // Stream expansion
      const expandedContent = await this.streamGeneration(expansionPrompt, newGenerationId);

      // Merge with original content
      const mergedContent = `${original.content}\n\n${expandedContent}`;

      // Extract citations
      const citations = this.extractCitations(mergedContent);

      // Store as new version
      const stored = await this.storeGeneration(
        {
          assignmentId: original.assignment_id,
          sectionName: original.section_name,
          prompt: expansionPrompt,
          parentGenerationId: generationId,
          isExpansion: true,
          expansionInstruction,
        },
        expandedContent,
        citations
      );

      return {
        id: stored.id,
        sectionName: original.section_name,
        content: mergedContent,
        wordCount: mergedContent.split(/\s+/).length,
        version: stored.version,
        citations,
        sources: [],
        isExpansion: true,
      };
    } finally {
      this.streamingCallbacks.delete(newGenerationId);
    }
  }

  /**
   * Build comprehensive prompt with context and sources
   */
  private buildFullPrompt(
    request: GenerationRequest,
    context: any,
    sources: any[]
  ): string {
    const sourceText = sources
      .map((s) => `- ${s.title} (${s.relevance * 100}% relevant)\n  ${s.abstract}`)
      .join('\n\n');

    return `
You are an academic writing assistant. Generate a well-researched, academically rigorous response.

ASSIGNMENT CONTEXT:
${context?.rubric || 'Standard academic assignment'}

SECTION TO WRITE:
${request.sectionName}

USER INSTRUCTION:
${request.prompt}

RELEVANT RESEARCH SOURCES:
${sourceText || 'No specific sources provided. Use general academic knowledge.'}

REQUIREMENTS:
- Write in academic English with formal tone
- Include citations where appropriate [cite source number]
- Provide clear explanations with examples
- Maintain logical flow and coherence
- Follow academic writing conventions
- Word count: Approximately 300-500 words

Please generate the content now:
`;
  }

  /**
   * Stream generation from LLM with callbacks
   */
  private async streamGeneration(prompt: string, sessionId: string): Promise<string> {
    let fullContent = '';
    let totalTokens = 0;

    try {
      // Call to your LLM service (DeepSeek, Qwen, or Ollama)
      const response = await this.callLLMStreaming(prompt, (chunk, tokens) => {
        fullContent += chunk;
        totalTokens += tokens;

        // Send callback to listeners
        const callback = this.streamingCallbacks.get(sessionId);
        if (callback) {
          callback({
            chunk,
            isDone: false,
            totalTokens,
          });
        }

        // Store chunk in streaming session
        this.updateStreamingChunk(sessionId, chunk);
      });

      // Signal completion
      const callback = this.streamingCallbacks.get(sessionId);
      if (callback) {
        callback({
          chunk: '',
          isDone: true,
          totalTokens,
        });
      }

      return fullContent;
    } catch (error) {
      console.error('LLM streaming error:', error);
      throw error;
    }
  }

  /**
   * Call LLM with streaming support
   */
  private async callLLMStreaming(
    prompt: string,
    onChunk: (chunk: string, tokens: number) => void
  ): Promise<string> {
    // This would integrate with:
    // - DeepSeek API
    // - Qwen (Alibaba Cloud)
    // - Local Ollama instance
    // - Your custom LLM endpoint

    const options = {
      model: this.llmModel,
      prompt,
      stream: true,
      temperature: 0.7,
      max_tokens: 2000,
    };

    try {
      // Example using fetch for streaming
      const response = await fetch('/api/academic/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(options),
      });

      if (!response.body) throw new Error('No response body');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        fullText += chunk;

        // Estimate tokens (rough: 4 chars = 1 token)
        const estimatedTokens = Math.ceil(chunk.length / 4);
        onChunk(chunk, estimatedTokens);
      }

      return fullText;
    } catch (error) {
      console.error('LLM call error:', error);
      throw error;
    }
  }

  /**
   * Store generation in database
   */
  private async storeGeneration(
    request: GenerationRequest,
    content: string,
    citations: any[]
  ): Promise<any> {
    try {
      // Get version number
      const { data: existing } = await supabase
        .from('ai_generations')
        .select('version')
        .eq('assignment_id', request.assignmentId)
        .eq('section_name', request.sectionName)
        .order('version', { ascending: false })
        .limit(1);

      const nextVersion = ((existing?.[0]?.version) || 0) + 1;

      const { data, error } = await supabase
        .from('ai_generations')
        .insert([
          {
            assignment_id: request.assignmentId,
            section_name: request.sectionName,
            content,
            content_word_count: content.split(/\s+/).length,
            prompt_used: request.prompt,
            model_used: this.llmModel,
            version: nextVersion,
            parent_generation_id: request.parentGenerationId,
            is_expansion: request.isExpansion || false,
            expansion_instruction: request.expansionInstruction,
            sources_used: request.sources || [],
            citations_count: citations.length,
          },
        ])
        .select()
        .single();

      if (error) throw error;

      // Store citations
      for (const citation of citations) {
        await supabase.from('assignment_citations').insert([
          {
            assignment_id: request.assignmentId,
            generation_id: data.id,
            source_id: citation.sourceId,
            citation_format: 'APA',
            formatted_citation: citation.formatted,
            in_text_citation: citation.inText,
          },
        ]);
      }

      return data;
    } catch (error) {
      console.error('Error storing generation:', error);
      throw error;
    }
  }

  /**
   * Extract citations from generated content
   */
  private extractCitations(content: string): any[] {
    const citations: any[] = [];
    const citationPattern = /\[cite (\d+)\]/g;

    let match;
    while ((match = citationPattern.exec(content)) !== null) {
      citations.push({
        sourceId: match[1],
        inText: match[0],
        formatted: `Source ${match[1]}`,
      });
    }

    return citations;
  }

  /**
   * Update streaming chunk in database
   */
  private async updateStreamingChunk(sessionId: string, chunk: string): Promise<void> {
    try {
      await supabase
        .from('streaming_sessions')
        .update({
          last_chunk: chunk,
          last_chunk_at: new Date().toISOString(),
        })
        .eq('id', sessionId);
    } catch (error) {
      console.error('Error updating streaming chunk:', error);
    }
  }

  /**
   * Get all generations for an assignment
   */
  async getGenerations(assignmentId: string): Promise<GeneratedSection[]> {
    try {
      const { data } = await supabase
        .from('ai_generations')
        .select('*')
        .eq('assignment_id', assignmentId)
        .order('section_order', { ascending: true });

      return (data || []).map((g) => ({
        id: g.id,
        sectionName: g.section_name,
        content: g.content,
        wordCount: g.content_word_count,
        version: g.version,
        citations: [],
        sources: g.sources_used,
        isExpansion: g.is_expansion,
      }));
    } catch (error) {
      console.error('Error fetching generations:', error);
      return [];
    }
  }

  /**
   * Get generation history
   */
  async getGenerationHistory(generationId: string): Promise<any[]> {
    try {
      const { data } = await supabase
        .from('ai_generations')
        .select('*')
        .or(`id.eq.${generationId},parent_generation_id.eq.${generationId}`)
        .order('created_at', { ascending: true });

      return data || [];
    } catch (error) {
      console.error('Error fetching generation history:', error);
      return [];
    }
  }

  /**
   * Save user feedback on generation
   */
  async saveFeedback(
    generationId: string,
    satisfied: boolean,
    feedback?: string
  ): Promise<void> {
    try {
      await supabase
        .from('ai_generations')
        .update({
          user_satisfied: satisfied,
          feedback,
        })
        .eq('id', generationId);
    } catch (error) {
      console.error('Error saving feedback:', error);
    }
  }

  /**
   * Apply user edits to generation
   */
  async applyEdits(generationId: string, editedContent: string): Promise<void> {
    try {
      await supabase
        .from('ai_generations')
        .update({
          user_edits: editedContent,
          content: editedContent,
        })
        .eq('id', generationId);
    } catch (error) {
      console.error('Error applying edits:', error);
    }
  }
}

export function createAcademicAIGenerator(
  model?: 'deepseek' | 'qwen' | 'llama'
): AcademicAIGenerator {
  return new AcademicAIGenerator(model);
}
