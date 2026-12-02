/**
 * Academic AI - Session Manager
 * Manages student sessions with persistent context and conversation history
 */

import { supabase } from './supabase';
import { AcademicAIGenerator } from './academic-ai-generator';
import { AcademicRAGService, ResearchQuery } from './academic-rag-service';
import { CitationManager, CitationFormat } from './citation-manager';
import { DocumentProcessor } from './academic-document-processor';

export interface SessionState {
  sessionId: string;
  assignmentId: string;
  userId: string;
  isActive: boolean;
  conversationHistory: Array<{
    role: 'user' | 'assistant';
    content: string;
    timestamp: Date;
  }>;
  generatedSections: Record<string, any>;
  researchSources: any[];
  citations: Record<string, any>;
  memory: {
    tokens: number;
    context: string;
  };
}

export class AcademicSessionManager {
  private sessions: Map<string, SessionState> = new Map();
  private generator: AcademicAIGenerator;
  private ragService: AcademicRAGService;
  private citationManager: CitationManager;
  private documentProcessor: DocumentProcessor;
  private activeModel: 'deepseek' | 'qwen' | 'llama' = 'qwen';

  constructor(model?: 'deepseek' | 'qwen' | 'llama') {
    if (model) this.activeModel = model;
    this.generator = new AcademicAIGenerator(this.activeModel);
    this.ragService = new AcademicRAGService();
    this.citationManager = new CitationManager();
    this.documentProcessor = new DocumentProcessor();
  }

  /**
   * Create or load session
   */
  async getOrCreateSession(assignmentId: string, userId: string): Promise<SessionState> {
    // Check if session exists in database
    const { data: existing } = await supabase
      .from('academic_ai_sessions')
      .select('*')
      .eq('assignment_id', assignmentId)
      .eq('user_id', userId)
      .eq('is_active', true)
      .single();

    if (existing) {
      return this.loadSession(existing.id);
    }

    // Create new session
    return this.createNewSession(assignmentId, userId);
  }

  /**
   * Create new session
   */
  private async createNewSession(assignmentId: string, userId: string): Promise<SessionState> {
    const { data } = await supabase
      .from('academic_ai_sessions')
      .insert([
        {
          user_id: userId,
          assignment_id: assignmentId,
          is_active: true,
          session_context: {},
          total_messages: 0,
          total_generations: 0,
          total_expansions: 0,
        },
      ])
      .select()
      .single();

    const sessionState: SessionState = {
      sessionId: data.id,
      assignmentId,
      userId,
      isActive: true,
      conversationHistory: [],
      generatedSections: {},
      researchSources: [],
      citations: {},
      memory: {
        tokens: 0,
        context: '',
      },
    };

    this.sessions.set(data.id, sessionState);
    return sessionState;
  }

  /**
   * Load existing session
   */
  private async loadSession(sessionId: string): Promise<SessionState> {
    if (this.sessions.has(sessionId)) {
      return this.sessions.get(sessionId)!;
    }

    // Load from database
    const { data: session } = await supabase
      .from('academic_ai_sessions')
      .select('*')
      .eq('id', sessionId)
      .single();

    const { data: messages } = await supabase
      .from('session_messages')
      .select('*')
      .eq('session_id', sessionId)
      .order('created_at');

    const { data: generations } = await supabase
      .from('ai_generations')
      .select('*')
      .eq('assignment_id', session.assignment_id);

    const state: SessionState = {
      sessionId,
      assignmentId: session.assignment_id,
      userId: session.user_id,
      isActive: session.is_active,
      conversationHistory: (messages || []).map((m: any) => ({
        role: m.role,
        content: m.content,
        timestamp: new Date(m.created_at),
      })),
      generatedSections: (generations || []).reduce((acc: any, g: any) => {
        acc[g.section_name] = g;
        return acc;
      }, {}),
      researchSources: [],
      citations: {},
      memory: {
        tokens: 0,
        context: session.session_context || {},
      },
    };

    this.sessions.set(sessionId, state);
    return state;
  }

  /**
   * Add user message to session
   */
  async addUserMessage(sessionId: string, message: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error('Session not found');

    session.conversationHistory.push({
      role: 'user',
      content: message,
      timestamp: new Date(),
    });

    // Store in database
    await supabase.from('session_messages').insert([
      {
        session_id: sessionId,
        role: 'user',
        message_type: 'text',
        content: message,
      },
    ]);

    // Update session
    await supabase
      .from('academic_ai_sessions')
      .update({
        total_messages: session.conversationHistory.length,
        last_activity_at: new Date().toISOString(),
      })
      .eq('id', sessionId);
  }

  /**
   * Generate content for section
   */
  async generateContent(
    sessionId: string,
    sectionName: string,
    userPrompt: string,
    onStreamChunk?: (chunk: string) => void
  ): Promise<any> {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error('Session not found');

    try {
      // Research relevant sources
      const sources = await this.ragService.searchSources(session.assignmentId, {
        topics: [sectionName],
        keywords: userPrompt.split(/\s+/).slice(0, 5),
        maxSources: 5,
      });

      // Generate content
      const generation = await this.generator.generateSection(
        {
          assignmentId: session.assignmentId,
          sectionName,
          prompt: userPrompt,
          sources: sources.sources,
        },
        onStreamChunk
          ? (response) => {
              if (!response.isDone) onStreamChunk(response.chunk);
            }
          : undefined
      );

      // Store generated section
      session.generatedSections[sectionName] = generation;
      session.researchSources.push(...sources.sources);

      // Store sources used
      for (const source of sources.sources) {
        await supabase
          .from('research_sources')
          .insert([
            {
              assignment_id: session.assignmentId,
              generation_id: generation.id,
              source_type: source.sourceType,
              source_title: source.title,
              source_authors: source.authors,
              source_url: source.url,
              source_abstract: source.abstract,
              relevance_score: source.relevance,
              publication_year: source.publicationYear,
              doi: source.doi,
            },
          ])
          .single();
      }

      // Add assistant message
      session.conversationHistory.push({
        role: 'assistant',
        content: generation.content,
        timestamp: new Date(),
      });

      // Store in database
      await supabase.from('session_messages').insert([
        {
          session_id: sessionId,
          role: 'assistant',
          content: generation.content,
          associated_generation_id: generation.id,
        },
      ]);

      // Update session
      await supabase
        .from('academic_ai_sessions')
        .update({
          total_generations: Object.keys(session.generatedSections).length,
          total_messages: session.conversationHistory.length,
        })
        .eq('id', sessionId);

      return generation;
    } catch (error) {
      console.error('Error generating content:', error);
      throw error;
    }
  }

  /**
   * Expand existing section
   */
  async expandSection(
    sessionId: string,
    generationId: string,
    expansionInstruction: string,
    onStreamChunk?: (chunk: string) => void
  ): Promise<any> {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error('Session not found');

    try {
      const expanded = await this.generator.expandGeneration(
        generationId,
        expansionInstruction,
        onStreamChunk
          ? (response) => {
              if (!response.isDone) onStreamChunk(response.chunk);
            }
          : undefined
      );

      // Add assistant message
      session.conversationHistory.push({
        role: 'assistant',
        content: expanded.content,
        timestamp: new Date(),
      });

      // Update session
      await supabase
        .from('academic_ai_sessions')
        .update({
          total_expansions: (await supabase
            .from('ai_generations')
            .select('id')
            .eq('assignment_id', session.assignmentId)
            .eq('is_expansion', true)).data?.length || 0,
          total_messages: session.conversationHistory.length,
        })
        .eq('id', sessionId);

      return expanded;
    } catch (error) {
      console.error('Error expanding section:', error);
      throw error;
    }
  }

  /**
   * Get all generated content
   */
  async getGeneratedContent(sessionId: string): Promise<any> {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error('Session not found');

    return this.generator.getGenerations(session.assignmentId);
  }

  /**
   * Generate bibliography
   */
  async generateBibliography(
    sessionId: string,
    format: CitationFormat = 'APA'
  ): Promise<string> {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error('Session not found');

    const citations = await this.citationManager.getCitations(
      session.assignmentId,
      format
    );

    return citations.join('\n\n');
  }

  /**
   * Save session and end
   */
  async endSession(sessionId: string): Promise<void> {
    try {
      await supabase
        .from('academic_ai_sessions')
        .update({
          is_active: false,
          ended_at: new Date().toISOString(),
        })
        .eq('id', sessionId);

      this.sessions.delete(sessionId);
    } catch (error) {
      console.error('Error ending session:', error);
    }
  }

  /**
   * Get session analytics
   */
  async getSessionAnalytics(sessionId: string): Promise<any> {
    const { data } = await supabase
      .from('academic_ai_sessions')
      .select('*')
      .eq('id', sessionId)
      .single();

    return {
      totalMessages: data.total_messages,
      totalGenerations: data.total_generations,
      totalExpansions: data.total_expansions,
      startedAt: data.started_at,
      lastActivityAt: data.last_activity_at,
      duration: new Date(data.last_activity_at).getTime() - new Date(data.started_at).getTime(),
    };
  }

  /**
   * Save user edit to section
   */
  async saveEdit(generationId: string, editedContent: string): Promise<void> {
    await this.generator.applyEdits(generationId, editedContent);
  }

  /**
   * Save feedback on generation
   */
  async saveFeedback(generationId: string, satisfied: boolean, feedback?: string): Promise<void> {
    await this.generator.saveFeedback(generationId, satisfied, feedback);
  }

  /**
   * Process uploaded assignment document
   */
  async processAssignmentDocument(
    assignmentId: string,
    fileBuffer: Buffer,
    fileName: string,
    fileType: 'pdf' | 'docx' | 'image' | 'txt'
  ): Promise<any> {
    const result = await this.documentProcessor.processDocument(
      assignmentId,
      fileBuffer,
      fileName,
      fileType
    );

    return result;
  }
}

export function createAcademicSessionManager(
  model?: 'deepseek' | 'qwen' | 'llama'
): AcademicSessionManager {
  return new AcademicSessionManager(model);
}
