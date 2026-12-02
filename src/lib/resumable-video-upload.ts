import * as tus from 'tus-js-client';
import { ensureFreshSession, supabase, SUPABASE_URL } from '@/lib/supabase';

export const MAX_VIDEO_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024;

class ResumableUploadError extends Error {
  constructor(
    message: string,
    readonly responseBody: string,
    readonly status?: number,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ResumableUploadError';
  }
}

function getResumableUploadEndpoint(): string {
  const url = new URL(SUPABASE_URL);
  const projectHost = url.hostname.match(/^([^.]+)\.supabase\.co$/i);
  if (projectHost) url.hostname = `${projectHost[1]}.storage.supabase.co`;
  url.pathname = '/storage/v1/upload/resumable';
  url.search = '';
  url.hash = '';
  return url.toString().replace(/\/$/, '');
}

function getTokenIssuer(token: string): string | null {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(payload + '='.repeat((4 - payload.length % 4) % 4)));
    return typeof claims.iss === 'string' ? claims.iss.replace(/\/$/, '') : null;
  } catch {
    return null;
  }
}

async function getUploadAccessToken(): Promise<string> {
  let session = await ensureFreshSession();
  if (!session) throw new Error('Please sign in to upload videos.');

  const isCompactJwt = (token: string) => {
    const parts = token.trim().split('.');
    return parts.length === 3 && parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part));
  };

  if (!isCompactJwt(session.access_token)) {
    const { data, error } = await supabase.auth.refreshSession();
    if (error) throw error;
    session = data.session;
  }

  if (!session || !isCompactJwt(session.access_token)) {
    throw new Error('Supabase Auth returned an invalid access token. Verify the app is using the correct project and that Auth can issue valid JWTs.');
  }

  const token = session.access_token.trim();
  const issuer = getTokenIssuer(token);
  const expectedIssuer = `${new URL(SUPABASE_URL).origin}/auth/v1`;
  if (issuer && issuer !== expectedIssuer) {
    throw new Error(`The signed-in session belongs to ${issuer}, but this app uploads to ${expectedIssuer}. Sign out, clear the app's stored session, and sign in to the correct Supabase project.`);
  }

  return token;
}

export async function uploadVideoResumable(
  bucket: string,
  path: string,
  file: Blob,
  options: {
    onProgress?: (fraction: number) => void;
    contentType?: string;
  } = {},
): Promise<void> {
  if (file.size === 0) throw new Error('Video file is empty.');
  if (file.size > MAX_VIDEO_UPLOAD_BYTES) throw new Error('Maximum video file size is 2 GB.');

  const accessToken = await getUploadAccessToken();
  const endpoint = getResumableUploadEndpoint();

  const uploadWithToken = (token: string) => new Promise<void>((resolve, reject) => {
    const upload = new tus.Upload(file, {
      endpoint,
      chunkSize: 6 * 1024 * 1024,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      fingerprint: async () => `supabase-video:${bucket}:${path}:${file.size}:${file.type}`,
      headers: {
        authorization: `Bearer ${token}`,
        'x-upsert': 'false',
      },
      metadata: {
        bucketName: bucket,
        objectName: path,
        contentType: options.contentType || file.type || 'application/octet-stream',
        cacheControl: '3600',
      },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      onProgress: (bytesSent, bytesTotal) => options.onProgress?.(bytesSent / bytesTotal),
      onError: (error) => {
        const response = error instanceof tus.DetailedError ? error.originalResponse : null;
        const status = response?.getStatus();
        const responseBody = response?.getBody() || '';
        const requestId = response?.getHeader('sb-request-id') || response?.getHeader('x-request-id');
        let message = error.message;
        try {
          const parsed = JSON.parse(responseBody);
          message = parsed.message || parsed.error || responseBody || message;
        } catch {
          if (responseBody) message = responseBody;
        }

        if (status && status >= 400) {
          console.error(
            `[Supabase video upload] Storage rejected the TUS request (HTTP ${status}) at ${endpoint}${requestId ? ` [request ${requestId}]` : ''}: ${responseBody.trim().slice(0, 1000) || message}`,
          );
        }

        if (/exceed|too large|maximum.*size|size.*maximum|file.?size|payload too large/i.test(message) || status === 413) {
          reject(new Error('Supabase rejected this video because the project-wide or bucket upload limit is below 2 GB. Set both limits to 2 GB and apply the latest database migration.'));
        } else if (
          status === 401 ||
          /invalid compact jws|jwt expired|invalid jwt|exp claim timestamp check failed/i.test(message)
        ) {
          reject(new ResumableUploadError(message, responseBody, status, requestId));
        } else if (status === 403 || /row-level security|access denied|not authorized|unauthorized/i.test(message)) {
          const detail = responseBody.trim().slice(0, 500) || message;
          reject(new Error(`Supabase Storage denied this authenticated upload (HTTP 403). This is an authorization or bucket-policy denial, not a sign-in failure. Confirm the authenticated INSERT policy for bucket "${bucket}" is applied. Storage response: ${detail}`));
        } else {
          reject(new Error(`Resumable upload failed${status ? ` (HTTP ${status})` : ''}: ${message}`));
        }
      },
      onSuccess: () => {
        options.onProgress?.(1);
        resolve();
      },
    });

    void upload.findPreviousUploads().then((previousUploads) => {
      if (previousUploads.length) upload.resumeFromPreviousUpload(previousUploads[0]);
      upload.start();
    }).catch(reject);
  });

  try {
    await uploadWithToken(accessToken);
  } catch (error) {
    if (!(error instanceof ResumableUploadError)) throw error;

    const { data, error: refreshError } = await supabase.auth.refreshSession();
    const refreshedToken = data.session?.access_token;
    if (refreshError || !refreshedToken) {
      throw new Error(`Storage rejected the access token, and Supabase could not refresh it${refreshError ? `: ${refreshError.message}` : '.'}`);
    }

    try {
      await uploadWithToken(refreshedToken);
    } catch (retryError) {
      if (!(retryError instanceof ResumableUploadError)) throw retryError;

      const { error: authError } = await supabase.auth.getUser(refreshedToken);
      const storageDetail = `${retryError.responseBody.trim().slice(0, 500) || retryError.message}${retryError.requestId ? ` (request ${retryError.requestId})` : ''}`;
      if (authError) {
        throw new Error(`Supabase Auth also rejected the refreshed token: ${authError.message}. Storage response: ${storageDetail}`);
      }

      if (/exp claim timestamp check failed/i.test(retryError.message)) {
        throw new Error(`Supabase Storage rejected the refreshed access token because its exp claim failed timestamp validation. Check the device clock and confirm Auth and Storage use the same Supabase project. Storage response: ${storageDetail}`);
      }

      throw new Error(`Supabase Auth accepts the refreshed token, but the Storage TUS endpoint rejects it as an invalid compact JWS. This is not an RLS or file-size denial. Verify that the Authorization bearer token reaches the Storage endpoint; if it still fails, give Supabase Support this request ID and response: ${storageDetail}`);
    }
  }
}
