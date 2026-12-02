/**
 * Academic AI - React Hooks
 * Custom hooks for managing academic AI session state and data
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { AcademicSessionManager } from '@/lib/academic-session-manager';
import type { SessionState } from '@/lib/academic-session-manager';

/**
 * useAcademicSession - Main hook for managing academic AI session
 */
export function useAcademicSession(
  assignmentId: string | null,
  userId: string | null,
  model: 'deepseek' | 'qwen' | 'llama' = 'qwen'
) {
  const [session, setSession] = useState<SessionState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const managerRef = useRef<AcademicSessionManager | null>(null);

  const initializeSession = useCallback(async () => {
    if (!assignmentId || !userId) return;

    try {
      setLoading(true);
      if (!managerRef.current) {
        managerRef.current = new AcademicSessionManager(model);
      }

      const newSession = await managerRef.current.getOrCreateSession(assignmentId, userId);
      setSession(newSession);
      setError(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [assignmentId, userId, model]);

  useEffect(() => {
    initializeSession();
  }, [initializeSession]);

  const addUserMessage = useCallback(
    async (message: string) => {
      if (!session) throw new Error('Session not initialized');
      await managerRef.current?.addUserMessage(session.sessionId, message);
    },
    [session]
  );

  const generateContent = useCallback(
    async (sectionName: string, prompt: string, onChunk?: (chunk: string) => void) => {
      if (!session) throw new Error('Session not initialized');
      return managerRef.current?.generateContent(session.sessionId, sectionName, prompt, onChunk);
    },
    [session]
  );

  const expandSection = useCallback(
    async (generationId: string, instruction: string, onChunk?: (chunk: string) => void) => {
      if (!session) throw new Error('Session not initialized');
      return managerRef.current?.expandSection(session.sessionId, generationId, instruction, onChunk);
    },
    [session]
  );

  const endSession = useCallback(async () => {
    if (!session) return;
    await managerRef.current?.endSession(session.sessionId);
    setSession(null);
  }, [session]);

  return {
    session,
    loading,
    error,
    addUserMessage,
    generateContent,
    expandSection,
    endSession,
  };
}

/**
 * useAssignmentDocument - Hook for handling assignment document uploads
 */
export function useAssignmentDocument(assignmentId: string | null) {
  const [extractedData, setExtractedData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const managerRef = useRef<AcademicSessionManager | null>(null);

  const getFileType = (mimeType: string): 'pdf' | 'docx' | 'image' | 'txt' => {
    if (mimeType.includes('pdf')) return 'pdf';
    if (mimeType.includes('word')) return 'docx';
    if (mimeType.includes('image')) return 'image';
    return 'txt';
  };

  const processDocument = useCallback(
    async (file: File) => {
      if (!assignmentId) return;

      try {
        setLoading(true);
        const buffer = await file.arrayBuffer();
        
        if (!managerRef.current) {
          managerRef.current = new AcademicSessionManager();
        }

        const fileType = getFileType(file.type);
        const result = await managerRef.current.processAssignmentDocument(
          assignmentId,
          Buffer.from(buffer),
          file.name,
          fileType
        );

        setExtractedData(result);
        setError(null);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [assignmentId]
  );

  return { extractedData, loading, error, processDocument };
}

/**
 * useGeneratedContent - Hook for fetching and managing generated content
 */
export function useGeneratedContent(assignmentId: string | null) {
  const [sections, setSections] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchGeneratedContent = useCallback(async () => {
    if (!assignmentId) return;

    try {
      setLoading(true);
      const { data } = await supabase
        .from('ai_generations')
        .select('*')
        .eq('assignment_id', assignmentId)
        .order('section_order', { ascending: true });

      const grouped = (data || []).reduce((acc: any, gen: any) => {
        acc[gen.section_name] = gen;
        return acc;
      }, {});

      setSections(grouped);
      setError(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [assignmentId]);

  useEffect(() => {
    fetchGeneratedContent();

    // Subscribe to changes
    const subscription = supabase
      .channel(`generations:${assignmentId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'ai_generations',
          filter: `assignment_id=eq.${assignmentId}`,
        },
        () => fetchGeneratedContent()
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [assignmentId, fetchGeneratedContent]);

  return { sections, loading, error, refetch: fetchGeneratedContent };
}

/**
 * useResearchSources - Hook for fetching research sources
 */
export function useResearchSources(assignmentId: string | null) {
  const [sources, setSources] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSources = useCallback(async () => {
    if (!assignmentId) return;

    try {
      setLoading(true);
      const { data } = await supabase
        .from('research_sources')
        .select('*')
        .eq('assignment_id', assignmentId)
        .order('relevance_score', { ascending: false });

      setSources(data || []);
      setError(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [assignmentId]);

  useEffect(() => {
    fetchSources();
  }, [assignmentId, fetchSources]);

  return { sources, loading, error, refetch: fetchSources };
}

/**
 * useCitations - Hook for managing citations
 */
export function useCitations(assignmentId: string | null, format: 'APA' | 'Harvard' | 'MLA' | 'Chicago' = 'APA') {
  const [citations, setCitations] = useState<string[]>([]);
  const [bibliography, setBibliography] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchCitations = useCallback(async () => {
    if (!assignmentId) return;

    try {
      setLoading(true);
      const { data } = await supabase
        .from('assignment_citations')
        .select('formatted_citation')
        .eq('assignment_id', assignmentId)
        .eq('citation_format', format);

      const cites = (data || []).map((c: any) => c.formatted_citation);
      setCitations(cites);
      setBibliography(cites.join('\n\n'));
      setError(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [assignmentId, format]);

  useEffect(() => {
    fetchCitations();
  }, [assignmentId, format, fetchCitations]);

  return { citations, bibliography, loading, error, refetch: fetchCitations };
}

/**
 * useConversationHistory - Hook for managing conversation history
 */
export function useConversationHistory(sessionId: string | null) {
  const [messages, setMessages] = useState<Array<{
    role: 'user' | 'assistant';
    content: string;
    timestamp: Date;
  }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchMessages = useCallback(async () => {
    if (!sessionId) return;

    try {
      setLoading(true);
      const { data } = await supabase
        .from('session_messages')
        .select('*')
        .eq('session_id', sessionId)
        .order('created_at', { ascending: true });

      setMessages(
        (data || []).map((m: any) => ({
          role: m.role,
          content: m.content,
          timestamp: new Date(m.created_at),
        }))
      );
      setError(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    fetchMessages();

    // Subscribe to new messages
    if (sessionId) {
      const subscription = supabase
        .channel(`messages:${sessionId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'session_messages',
            filter: `session_id=eq.${sessionId}`,
          },
          () => fetchMessages()
        )
        .subscribe();

      return () => {
        subscription.unsubscribe();
      };
    }
  }, [sessionId, fetchMessages]);

  return { messages, loading, error, refetch: fetchMessages };
}

/**
 * useStreamingGeneration - Hook for handling streaming responses
 */
export function useStreamingGeneration() {
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamedContent, setStreamedContent] = useState('');
  const [error, setError] = useState<string | null>(null);

  const startStreaming = useCallback((onChunk: (chunk: string) => void) => {
    setIsStreaming(true);
    setStreamedContent('');
    setError(null);

    return {
      onChunk,
      onComplete: () => setIsStreaming(false),
      onError: (err: Error) => {
        setError(err.message);
        setIsStreaming(false);
      },
    };
  }, []);

  return {
    isStreaming,
    streamedContent,
    error,
    startStreaming,
    appendContent: (chunk: string) => setStreamedContent((prev) => prev + chunk),
    reset: () => {
      setStreamedContent('');
      setError(null);
      setIsStreaming(false);
    },
  };
}

/**
 * useAssignmentAnalytics - Hook for session analytics
 */
export function useAssignmentAnalytics(sessionId: string | null) {
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const fetchAnalytics = useCallback(async () => {
    if (!sessionId) return;

    try {
      setLoading(true);
      const { data } = await supabase
        .from('academic_ai_sessions')
        .select('*')
        .eq('id', sessionId)
        .single();

      setAnalytics({
        totalMessages: data.total_messages,
        totalGenerations: data.total_generations,
        totalExpansions: data.total_expansions,
        startedAt: data.started_at,
        lastActivityAt: data.last_activity_at,
      });
    } catch (error) {
      console.error('Error fetching analytics:', error);
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    fetchAnalytics();
  }, [sessionId, fetchAnalytics]);

  return { analytics, loading, refetch: fetchAnalytics };
}
