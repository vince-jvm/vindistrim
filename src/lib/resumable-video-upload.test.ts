import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  ensureFreshSession: vi.fn(),
  refreshSession: vi.fn(),
  getUser: vi.fn(),
  attempt: 0,
  status: 400,
  body: '{"message":"exp claim timestamp check failed"}',
}));

vi.mock('tus-js-client', () => {
  type UploadCallbacks = {
    onError: (error: Error) => void;
    onSuccess: () => void;
  };

  class DetailedError extends Error {
    originalResponse: unknown;

    constructor(response: unknown) {
      super('TUS request failed');
      this.originalResponse = response;
    }
  }

  class Upload {
    options: UploadCallbacks;

    constructor(_file: Blob, options: UploadCallbacks) {
      this.options = options;
    }

    findPreviousUploads() {
      return Promise.resolve([]);
    }

    start() {
      mocks.attempt += 1;
      if (mocks.attempt === 1) {
        const response = {
          getStatus: () => mocks.status,
          getBody: () => mocks.body,
          getHeader: () => null,
        };
        this.options.onError(new DetailedError(response));
        return;
      }

      this.options.onSuccess();
    }
  }

  return { DetailedError, Upload };
});

vi.mock('@/lib/supabase', () => ({
  ensureFreshSession: mocks.ensureFreshSession,
  supabase: {
    auth: {
      refreshSession: mocks.refreshSession,
      getUser: mocks.getUser,
    },
  },
  SUPABASE_URL: 'https://project.supabase.co',
}));

import { uploadVideoResumable } from './resumable-video-upload';

const accessToken = 'e30.eyJpc3MiOiJodHRwczovL3Byb2plY3Quc3VwYWJhc2UuY28vYXV0aC92MSJ9.signature';

describe('uploadVideoResumable', () => {
  beforeEach(() => {
    mocks.attempt = 0;
    mocks.status = 400;
    mocks.body = '{"message":"exp claim timestamp check failed"}';
    mocks.ensureFreshSession.mockClear();
    mocks.refreshSession.mockClear();
    mocks.getUser.mockClear();
    mocks.ensureFreshSession.mockResolvedValue({ access_token: accessToken });
    mocks.refreshSession.mockResolvedValue({
      data: { session: { access_token: accessToken } },
      error: null,
    });
    mocks.getUser.mockResolvedValue({ error: null });
  });

  it('refreshes and retries when Storage rejects an expired exp claim with HTTP 400', async () => {
    await expect(uploadVideoResumable('channel-video', 'channel/video.mp4', new Blob(['video'])))
      .resolves.toBeUndefined();

    expect(mocks.refreshSession).toHaveBeenCalledOnce();
    expect(mocks.attempt).toBe(2);
  });

  it('does not refresh the session for unrelated HTTP 400 upload errors', async () => {
    mocks.body = '{"message":"invalid upload metadata"}';

    await expect(uploadVideoResumable('channel-video', 'channel/video.mp4', new Blob(['video'])))
      .rejects.toThrow('Resumable upload failed (HTTP 400): invalid upload metadata');

    expect(mocks.refreshSession).not.toHaveBeenCalled();
    expect(mocks.attempt).toBe(1);
  });
});
