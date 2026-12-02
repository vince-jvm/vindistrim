/**
 * Academic AI Error Handler & Middleware
 * Comprehensive error handling for production
 */

export class AcademicAIError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode: number = 500,
    public details?: Record<string, any>
  ) {
    super(message);
    this.name = 'AcademicAIError';
  }
}

export class DocumentProcessingError extends AcademicAIError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 'DOCUMENT_PROCESSING_ERROR', 400, details);
    this.name = 'DocumentProcessingError';
  }
}

export class RAGError extends AcademicAIError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 'RAG_ERROR', 500, details);
    this.name = 'RAGError';
  }
}

export class GenerationError extends AcademicAIError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 'GENERATION_ERROR', 500, details);
    this.name = 'GenerationError';
  }
}

export class AuthenticationError extends AcademicAIError {
  constructor(message: string = 'Unauthorized') {
    super(message, 'AUTH_ERROR', 401);
    this.name = 'AuthenticationError';
  }
}

export class RateLimitError extends AcademicAIError {
  constructor(message: string, retryAfter: number) {
    super(message, 'RATE_LIMIT_ERROR', 429, { retryAfter });
    this.name = 'RateLimitError';
  }
}

export class ValidationError extends AcademicAIError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 'VALIDATION_ERROR', 400, details);
    this.name = 'ValidationError';
  }
}

/**
 * Error response formatter
 */
export interface ErrorResponse {
  error: {
    message: string;
    code: string;
    statusCode: number;
    details?: Record<string, any>;
    timestamp: string;
  };
}

export function formatErrorResponse(error: Error | AcademicAIError): ErrorResponse {
  if (error instanceof AcademicAIError) {
    return {
      error: {
        message: error.message,
        code: error.code,
        statusCode: error.statusCode,
        details: error.details,
        timestamp: new Date().toISOString(),
      },
    };
  }

  // Generic error
  return {
    error: {
      message: error.message || 'Internal server error',
      code: 'INTERNAL_ERROR',
      statusCode: 500,
      timestamp: new Date().toISOString(),
    },
  };
}

/**
 * Logger with levels
 */
export enum LogLevel {
  DEBUG = 'DEBUG',
  INFO = 'INFO',
  WARN = 'WARN',
  ERROR = 'ERROR',
  FATAL = 'FATAL',
}

export class AcademicAILogger {
  private static level = process.env.LOG_LEVEL || 'INFO';

  static log(level: LogLevel, message: string, data?: any) {
    const timestamp = new Date().toISOString();
    const logEntry = {
      timestamp,
      level,
      message,
      data,
    };

    // Only log if level is equal or higher priority
    const levelPriority = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3, FATAL: 4 };
    if (levelPriority[level] >= levelPriority[this.level as LogLevel]) {
      console.log(JSON.stringify(logEntry));
    }

    // Send to monitoring service in production
    if (process.env.NODE_ENV === 'production' && level !== LogLevel.DEBUG) {
      this.sendToMonitoring(logEntry);
    }
  }

  static debug(message: string, data?: any) {
    this.log(LogLevel.DEBUG, message, data);
  }

  static info(message: string, data?: any) {
    this.log(LogLevel.INFO, message, data);
  }

  static warn(message: string, data?: any) {
    this.log(LogLevel.WARN, message, data);
  }

  static error(message: string, error?: Error | any, data?: any) {
    this.log(LogLevel.ERROR, message, {
      error: error?.message || error,
      stack: error?.stack,
      ...data,
    });
  }

  static fatal(message: string, error?: Error | any, data?: any) {
    this.log(LogLevel.FATAL, message, {
      error: error?.message || error,
      stack: error?.stack,
      ...data,
    });
  }

  private static sendToMonitoring(logEntry: any) {
    // Integration with Sentry, DataDog, etc.
    if (process.env.SENTRY_DSN) {
      // Send to Sentry
    }
  }
}

/**
 * Request validation middleware
 */
export function validateRequest(
  required: string[],
  data: Record<string, any>
): Record<string, any> | null {
  const missing = required.filter((key) => !(key in data) || data[key] === null);

  if (missing.length > 0) {
    throw new ValidationError(`Missing required fields: ${missing.join(', ')}`);
  }

  return data;
}

/**
 * Try-catch wrapper with error handling
 */
export async function withErrorHandler<T>(
  fn: () => Promise<T>,
  errorMessage: string = 'Operation failed'
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    AcademicAILogger.error(errorMessage, error);

    if (error instanceof AcademicAIError) {
      throw error;
    }

    throw new AcademicAIError(
      errorMessage,
      'OPERATION_FAILED',
      500,
      error instanceof Error ? { originalError: error.message } : { originalError: error }
    );
  }
}

/**
 * Retry logic with exponential backoff
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  initialDelay: number = 1000
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;

      if (attempt < maxRetries) {
        const delay = initialDelay * Math.pow(2, attempt);
        AcademicAILogger.warn(`Retry attempt ${attempt + 1}/${maxRetries} after ${delay}ms`, {
          error: lastError.message,
        });
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError || new Error('Max retries exceeded');
}
