import { afterEach, describe, expect, it, vi } from 'vitest';
import { AceStepMusicProvider, MusicProviderError, type MusicProviderTrack } from './musicProvider';

const track: MusicProviderTrack = {
  id: 'track-1',
  title: 'Market Jingle',
  method: 'description',
  genre: 'Afrobeat / Afro-pop',
  mood: 'Celebratory',
  purpose: 'Business promotion',
  language: 'English',
  duration_seconds: 30,
  description: 'Bright drums and warm vocals.',
  lyrics: '',
  brand_name: '',
  mention_brand: false,
};

function successfulTask(taskId = 'ace-task-1') {
  return new Response(JSON.stringify({
    code: 200,
    data: [{
      task_id: taskId,
      status: 1,
      result: JSON.stringify([{ file: '/v1/audio?path=%2Ftmp%2Fgenerated.mp3', status: 1 }]),
    }],
  }));
}

afterEach(() => vi.unstubAllGlobals());

describe('AceStepMusicProvider', () => {
  it('submits a generation, polls its task, and downloads private audio', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: 200, data: { task_id: 'ace-task-1' } })))
      .mockResolvedValueOnce(successfulTask())
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3])));
    vi.stubGlobal('fetch', fetchMock);

    const result = await new AceStepMusicProvider(
      'https://music.example.com/ace-step',
      'test-api-key',
    ).createGeneration(track, AbortSignal.timeout(1000));

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://music.example.com/ace-step/release_task',
      'https://music.example.com/ace-step/query_result',
      'https://music.example.com/ace-step/v1/audio?path=%2Ftmp%2Fgenerated.mp3',
    ]);
    expect(fetchMock.mock.calls.every(([, request]) => request.headers.Authorization === 'Bearer test-api-key')).toBe(true);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      model: 'acestep-v15-turbo',
      audio_duration: 30,
      audio_format: 'mp3',
      vocal_language: 'en',
      thinking: true,
      lyrics: '',
    });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ task_id_list: ['ace-task-1'] });
    expect(Array.from(result.audio)).toEqual([1, 2, 3]);
    expect(result.providerJobId).toBe('ace-task-1');
  });

  it('passes supplied lyrics and an instrumental-only direction', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: 200, data: { task_id: 'ace-task-2' } })))
      .mockResolvedValueOnce(successfulTask('ace-task-2'))
      .mockResolvedValueOnce(new Response(new Uint8Array([4])));
    vi.stubGlobal('fetch', fetchMock);
    const provider = new AceStepMusicProvider('https://music.example.com', 'test-api-key');

    await provider.createGeneration({
      ...track,
      method: 'lyrics',
      lyrics: '[Verse]\nFresh food for every home',
      description: '',
      brand_name: 'Market Co',
      mention_brand: true,
    }, AbortSignal.timeout(1000));
    const lyricsRequest = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(lyricsRequest.lyrics).toBe('[Verse]\nFresh food for every home');
    expect(lyricsRequest.prompt).toContain('Mention the business or campaign name "Market Co" naturally in the vocals.');

    fetchMock.mockClear();
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: 200, data: { task_id: 'ace-task-3' } })))
      .mockResolvedValueOnce(successfulTask('ace-task-3'))
      .mockResolvedValueOnce(new Response(new Uint8Array([5])));
    await provider.createGeneration({ ...track, method: 'instrumental' }, AbortSignal.timeout(1000));
    const instrumentalRequest = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(instrumentalRequest.prompt).toContain('Instrumental only: no vocals, lyrics, or spoken words.');
    expect(instrumentalRequest.lyrics).toBe('');
  });

  it('continues polling queued tasks until ACE-Step reports completion', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: 200, data: { task_id: 'ace-task-5' } })))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        code: 200,
        data: [{ task_id: 'ace-task-5', status: 0 }],
      })))
      .mockResolvedValueOnce(successfulTask('ace-task-5'))
      .mockResolvedValueOnce(new Response(new Uint8Array([6])));
    vi.stubGlobal('fetch', fetchMock);

    await new AceStepMusicProvider('https://music.example.com', 'test-api-key', 0)
      .createGeneration(track, AbortSignal.timeout(1000));

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls[1][0]).toContain('/query_result');
    expect(fetchMock.mock.calls[2][0]).toContain('/query_result');
  });

  it('rejects insecure public endpoints and remote audio URLs', async () => {
    expect(() => new AceStepMusicProvider('http://music.example.com', 'test-key')).toThrow('must use HTTPS');

    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: 200, data: { task_id: 'ace-task-4' } })))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        code: 200,
        data: [{
          task_id: 'ace-task-4',
          status: 1,
          result: JSON.stringify([{ file: 'https://attacker.example/v1/audio?path=%2Ftmp%2Fbad.mp3', status: 1 }]),
        }],
      })));
    vi.stubGlobal('fetch', fetchMock);

    await expect(new AceStepMusicProvider('https://music.example.com', 'test-key')
      .createGeneration(track, AbortSignal.timeout(1000))).rejects.toMatchObject({
      name: MusicProviderError.name,
      status: 502,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
