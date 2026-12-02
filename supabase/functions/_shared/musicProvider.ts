export interface MusicProviderTrack {
  id: string;
  title: string;
  method: 'description' | 'lyrics' | 'instrumental';
  genre: string;
  mood: string;
  purpose: string;
  language: string;
  duration_seconds: number;
  description: string;
  lyrics: string;
  brand_name: string;
  mention_brand: boolean;
}

export interface MusicProviderResult {
  audio: Uint8Array;
  providerJobId: string | null;
}

export interface MusicProvider {
  createGeneration(track: MusicProviderTrack, signal: AbortSignal): Promise<MusicProviderResult>;
  getGenerationStatus?(providerJobId: string): Promise<'processing' | 'completed' | 'failed'>;
  getGeneratedAudio?(providerJobId: string): Promise<Uint8Array>;
  cancelGeneration?(providerJobId: string): Promise<void>;
}

export class MusicProviderError extends Error {
  constructor(public readonly status: number) {
    super('Music provider request failed.');
    this.name = 'MusicProviderError';
  }
}

type ApiResponse<T> = {
  data?: T;
  code?: number;
  error?: string | null;
};

type AceStepTaskResult = {
  task_id: string;
  status: number;
  result?: string;
};

type AceStepAudioResult = {
  file?: string;
  status?: number;
};

const maxAudioBytes = 50 * 1024 * 1024;

export class AceStepMusicProvider implements MusicProvider {
  private readonly origin: string;
  private readonly basePath: string;

  constructor(
    apiUrl: string,
    private readonly apiKey: string,
    private readonly pollIntervalMs = 2500,
    private readonly timeoutMs = 115_000,
  ) {
    const endpoint = new URL(apiUrl);
    if (endpoint.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(endpoint.hostname)) {
      throw new Error('ACE-Step API must use HTTPS outside localhost.');
    }
    if (endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
      throw new Error('ACE-Step API URL must not include credentials, query parameters, or fragments.');
    }
    if (!apiKey.trim()) throw new Error('ACE-Step API key is required.');
    this.origin = endpoint.origin;
    this.basePath = endpoint.pathname.replace(/\/+$/, '');
  }

  async createGeneration(track: MusicProviderTrack, signal: AbortSignal): Promise<MusicProviderResult> {
    const brandInstruction = track.mention_brand && track.brand_name
      ? `Mention the business or campaign name "${track.brand_name}" naturally in the vocals.`
      : '';
    const instrumentalInstruction = track.method === 'instrumental'
      ? 'Instrumental only: no vocals, lyrics, or spoken words.'
      : '';
    const prompt = [
      `Create an original ${track.genre} song titled "${track.title}".`,
      `Mood: ${track.mood}. Purpose: ${track.purpose}.`,
      track.method === 'instrumental' ? instrumentalInstruction : `Use ${track.language} for vocals.`,
      track.description,
      brandInstruction,
    ].filter(Boolean).join('\n');
    const vocalLanguage = track.language.toLowerCase() === 'english' ? 'en' : track.language;
    const body = {
      task_type: 'text2music',
      model: 'acestep-v15-turbo',
      prompt,
      lyrics: track.method === 'lyrics' ? track.lyrics : '',
      ...(track.method !== 'instrumental' ? { vocal_language: vocalLanguage } : {}),
      audio_duration: track.duration_seconds,
      audio_format: 'mp3',
      thinking: true,
      inference_steps: 8,
    };

    const submitted = await this.request<{ task_id?: string }>('/release_task', body, signal);
    const taskId = submitted.data?.task_id;
    if (!taskId) throw new MusicProviderError(502);

    const deadline = Date.now() + this.timeoutMs;
    while (Date.now() < deadline) {
      const status = await this.request<AceStepTaskResult[]>('/query_result', { task_id_list: [taskId] }, signal);
      const task = status.data?.find((item) => item.task_id === taskId);
      if (!task) throw new MusicProviderError(502);
      if (task.status === 2) throw new MusicProviderError(500);
      if (task.status === 1) {
        const result = this.parseTaskResult(task.result);
        const audio = await this.downloadAudio(result.file, signal);
        return { audio, providerJobId: taskId };
      }
      await new Promise((resolve) => setTimeout(resolve, this.pollIntervalMs));
    }
    throw new MusicProviderError(504);
  }

  private async request<T>(path: string, body: Record<string, unknown>, signal: AbortSignal): Promise<ApiResponse<T>> {
    const response = await fetch(this.endpoint(path), {
      method: 'POST',
      signal,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new MusicProviderError(response.status);

    let result: ApiResponse<T>;
    try {
      result = await response.json() as ApiResponse<T>;
    } catch {
      throw new MusicProviderError(502);
    }
    if (result.code !== undefined && result.code !== 200) {
      throw new MusicProviderError(result.code);
    }
    return result;
  }

  private parseTaskResult(result: string | undefined): AceStepAudioResult {
    if (!result) throw new MusicProviderError(502);
    try {
      const parsed: unknown = JSON.parse(result);
      if (!Array.isArray(parsed) || !parsed[0] || typeof parsed[0] !== 'object') {
        throw new Error('Invalid task result.');
      }
      const audioResult = parsed[0] as AceStepAudioResult;
      if (audioResult.status === 2 || typeof audioResult.file !== 'string') {
        throw new Error('Missing audio result.');
      }
      return audioResult;
    } catch {
      throw new MusicProviderError(502);
    }
  }

  private async downloadAudio(file: string, signal: AbortSignal): Promise<Uint8Array> {
    let resultUrl: URL;
    try {
      resultUrl = new URL(file, this.origin);
    } catch {
      throw new MusicProviderError(502);
    }
    if (resultUrl.origin !== this.origin || resultUrl.pathname !== '/v1/audio' || !resultUrl.searchParams.has('path')) {
      throw new MusicProviderError(502);
    }

    const response = await fetch(this.endpoint(`/v1/audio${resultUrl.search}`), {
      signal,
      headers: { Authorization: `Bearer ${this.apiKey}` },
    });
    if (!response.ok) throw new MusicProviderError(response.status);
    const declaredSize = Number(response.headers.get('content-length') || 0);
    if (declaredSize > maxAudioBytes) throw new MusicProviderError(413);
    const audio = new Uint8Array(await response.arrayBuffer());
    if (!audio.byteLength) throw new MusicProviderError(502);
    if (audio.byteLength > maxAudioBytes) throw new MusicProviderError(413);
    return audio;
  }

  private endpoint(path: string): string {
    return `${this.origin}${this.basePath}${path}`;
  }
}
