export interface ParsedBackendResponse {
  content?: string;
  error?: string;
  tokens?: number;
  rawText?: string;
  data?: Record<string, unknown>;
}

function tryParseJson(value: string): ParsedBackendResponse | null {
  try {
    return JSON.parse(value) as ParsedBackendResponse;
  } catch {
    return null;
  }
}

export async function parseBackendResponse(response: Response): Promise<ParsedBackendResponse> {
  const contentType = response.headers.get('content-type') || '';
  const text = await response.text();

  if (!text) {
    return {};
  }

  const trimmed = text.trim();
  if (!trimmed) {
    return {};
  }

  if (contentType.includes('application/json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = tryParseJson(trimmed);
    if (parsed) {
      if (typeof parsed.content === 'string') {
        return { ...parsed, content: parsed.content, rawText: trimmed };
      }
      if (typeof (parsed as any).message === 'string') {
        return { error: (parsed as any).message, rawText: trimmed, data: parsed as Record<string, unknown> };
      }
      if (typeof (parsed as any).error === 'string') {
        return { error: (parsed as any).error, rawText: trimmed, data: parsed as Record<string, unknown> };
      }
      return { rawText: trimmed, data: parsed as Record<string, unknown> };
    }
  }

  if (contentType.includes('text/event-stream') || trimmed.includes('data:')) {
    const lines = trimmed.split(/\r?\n/).map((line) => line.trim());
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const payload = line.replace(/^data:\s*/, '').trim();
      if (!payload || payload === '[DONE]') continue;
      const parsed = tryParseJson(payload);
      if (parsed) {
        if (typeof parsed.content === 'string') {
          return { ...parsed, content: parsed.content, rawText: trimmed };
        }
        if (typeof (parsed as any).chunk === 'string') {
          return { content: (parsed as any).chunk, rawText: trimmed, data: parsed as Record<string, unknown> };
        }
        if (typeof (parsed as any).error === 'string') {
          return { error: (parsed as any).error, rawText: trimmed, data: parsed as Record<string, unknown> };
        }
      }
    }
  }

  if (contentType.includes('text/plain') || contentType.includes('text/html') || !contentType) {
    if (trimmed.startsWith('<')) {
      return { error: 'Backend returned HTML instead of JSON. Check that the backend server is running and the route is available.', rawText: trimmed };
    }

    return {
      content: trimmed,
      error: response.ok ? undefined : trimmed,
      rawText: trimmed,
    };
  }

  return { error: trimmed, rawText: trimmed };
}
