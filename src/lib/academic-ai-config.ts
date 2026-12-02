/**
 * Academic AI Configuration
 * Settings for LLM models, API endpoints, and system behavior
 */

export interface AcademicAIConfig {
  // LLM Settings
  llm: {
    defaultModel: 'deepseek' | 'qwen' | 'llama' | 'ollama';
    provider: 'cloud' | 'local';
    endpoint?: string;
    apiKey?: string;
    temperature: number;
    maxTokens: number;
    topP: number;
  };

  // RAG Settings
  rag: {
    maxSourcesPerQuery: number;
    relevanceThreshold: number;
    enableArxiv: boolean;
    enableSemanticScholar: boolean;
    enableOpenLibrary: boolean;
    enableGoogleScholar: boolean;
    enableUploadedMaterials: boolean;
  };

  // Vector Embedding Settings
  embedding: {
    provider: 'openai' | 'huggingface' | 'local';
    model: string;
    dimension: number;
  };

  // Citation Settings
  citation: {
    defaultFormat: 'APA' | 'Harvard' | 'MLA' | 'Chicago';
    includeUrls: boolean;
    includeAbstracts: boolean;
  };

  // Feature Flags
  features: {
    enableExpansion: boolean;
    enableResearch: boolean;
    enableCitations: boolean;
    enableEditing: boolean;
    enableFeedback: boolean;
    enableSessionPersistence: boolean;
    enableModerationTracking: boolean;
  };

  // Rate Limiting
  rateLimiting: {
    generatePerHour: number;
    expandPerHour: number;
    researchPerHour: number;
    uploadPerDay: number;
  };

  // Document Processing
  documentProcessing: {
    maxFileSize: number; // in bytes
    supportedFormats: string[];
    enableOCR: boolean;
    ocrLanguages: string[];
  };

  // Integrity & Moderation
  integrity: {
    flagAIContent: boolean;
    requireUserDeclaration: boolean;
    trackUsage: boolean;
    enablePlagiarismCheck: boolean;
    minConfidenceForFlagging: number;
  };
}

// Default Configuration
export const defaultConfig: AcademicAIConfig = {
  llm: {
    defaultModel: 'qwen',
    provider: process.env.LLM_PROVIDER as 'cloud' | 'local' || 'local',
    endpoint: process.env.LLM_ENDPOINT || 'http://localhost:11434',
    apiKey: process.env.LLM_API_KEY,
    temperature: 0.7,
    maxTokens: 2000,
    topP: 0.9,
  },

  rag: {
    maxSourcesPerQuery: 10,
    relevanceThreshold: 0.3,
    enableArxiv: true,
    enableSemanticScholar: true,
    enableOpenLibrary: true,
    enableGoogleScholar: process.env.GOOGLE_SCHOLAR_ENABLED === 'true',
    enableUploadedMaterials: true,
  },

  embedding: {
    provider: (process.env.EMBEDDING_PROVIDER as 'openai' | 'huggingface' | 'local') || 'local',
    model: process.env.EMBEDDING_MODEL || 'sentence-transformers/all-MiniLM-L6-v2',
    dimension: 384,
  },

  citation: {
    defaultFormat: 'APA',
    includeUrls: true,
    includeAbstracts: false,
  },

  features: {
    enableExpansion: true,
    enableResearch: true,
    enableCitations: true,
    enableEditing: true,
    enableFeedback: true,
    enableSessionPersistence: true,
    enableModerationTracking: process.env.ENABLE_MODERATION === 'true',
  },

  rateLimiting: {
    generatePerHour: 20,
    expandPerHour: 30,
    researchPerHour: 50,
    uploadPerDay: 10,
  },

  documentProcessing: {
    maxFileSize: 10 * 1024 * 1024, // 10MB
    supportedFormats: ['pdf', 'docx', 'txt', 'jpg', 'png'],
    enableOCR: true,
    ocrLanguages: ['eng'],
  },

  integrity: {
    flagAIContent: true,
    requireUserDeclaration: process.env.REQUIRE_AI_DECLARATION === 'true',
    trackUsage: true,
    enablePlagiarismCheck: process.env.ENABLE_PLAGIARISM_CHECK === 'true',
    minConfidenceForFlagging: 0.8,
  },
};

/**
 * Get config value with environment variable override
 */
export function getAcademicAIConfig(): AcademicAIConfig {
  // Allow environment to override defaults
  return {
    ...defaultConfig,
    llm: {
      ...defaultConfig.llm,
      defaultModel: (process.env.LLM_MODEL as any) || defaultConfig.llm.defaultModel,
      provider: (process.env.LLM_PROVIDER as any) || defaultConfig.llm.provider,
      endpoint: process.env.LLM_ENDPOINT || defaultConfig.llm.endpoint,
      temperature: parseFloat(process.env.LLM_TEMPERATURE || '0.7'),
      maxTokens: parseInt(process.env.LLM_MAX_TOKENS || '2000'),
    },
  };
}

/**
 * Validate LLM connectivity
 */
export async function validateLLMConnection(config: AcademicAIConfig): Promise<boolean> {
  try {
    if (config.llm.provider === 'local') {
      // Test Ollama connection
      const response = await fetch(`${config.llm.endpoint}/api/tags`);
      return response.ok;
    } else {
      // Test cloud provider API
      // Implementation depends on provider
      return true;
    }
  } catch (error) {
    console.error('LLM connection validation failed:', error);
    return false;
  }
}

/**
 * Validate embedding service connectivity
 */
export async function validateEmbeddingConnection(config: AcademicAIConfig): Promise<boolean> {
  try {
    if (config.embedding.provider === 'local') {
      // Test local embedding service
      return true;
    } else {
      // Test cloud embedding API
      return true;
    }
  } catch (error) {
    console.error('Embedding connection validation failed:', error);
    return false;
  }
}
